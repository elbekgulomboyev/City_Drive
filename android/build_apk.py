"""Full local City Drive release, preserving all original asset files and native-resolution graphics."""
import io,sys,zipfile,struct,subprocess,tempfile,hashlib,base64
from pathlib import Path
import build_with_icon as icon
from build_compat import signatures
from build_with_icon import base
from cryptography.hazmat.primitives import serialization

def main():
    old,dist,source,dest,keyfile=map(Path,sys.argv[1:])
    old_bytes=old.read_bytes();base.verify(old_bytes)
    key,cert=base.key_and_cert(keyfile)
    assert icon.signer_cert(old_bytes)==cert.public_bytes(serialization.Encoding.DER)
    # Same app ID and signature; allow updating the previous release without removing saves.
    code=Path(base.__file__).read_text()
    code=code.replace("A('versionCode',163,0x10),A('versionName','1.0.63')","A('versionCode',167,0x10),A('versionName','1.0.67')")
    namespace={'__name__':'manifest_full'}
    exec(compile(code,base.__file__,'exec'),namespace)
    icon.DENSITIES=((0,'default',48),)+icon.DENSITIES
    icon.PATHS=['res/mipmap/ic_launcher.png']+icon.PATHS
    entries={}
    with zipfile.ZipFile(io.BytesIO(old_bytes)) as z:
        entries['classes.dex']=z.read('classes.dex')
    for p in sorted(dist.rglob('*')):
        if p.is_file() and not p.name.startswith('test-') and p.name not in ('source.html','README.txt'):
            entries['assets/'+p.relative_to(dist).as_posix()]=p.read_bytes()
    # No geometry reduction or assets deleted. The "sharp" mode uses a lightweight scene
    # with a native pixel buffer up to 2.65 megapixels (e.g. 1080 x 2400).
    assert b'value="auto" selected' in entries['assets/index.html']
    entries['AndroidManifest.xml']=namespace['manifest']()
    entries['resources.arsc']=icon.resource_table()
    for (_,_,px),path in zip(icon.DENSITIES,icon.PATHS):
        entries[path]=subprocess.check_output(['magick',str(source),'-resize',f'{px}x{px}','-gravity','center','-background','none','-extent',f'{px}x{px}','-strip','PNG32:-'])
        assert struct.unpack_from('>II',entries[path],16)==(px,px)
    sigfiles=signatures(entries,key,cert)
    buf=io.BytesIO()
    with zipfile.ZipFile(buf,'w') as z:
        for n,b in sigfiles.items():icon.aligned_write(z,n,b)
        # Store the game assets directly to remove any decompression penalty in WebView.
        # For broader Android compatibility, the resource table and DEX are stored and aligned.
        for n,b in entries.items(): icon.aligned_write(z,n,b,True)
    apk=base.sign_v2(buf.getvalue(),key,cert)
    base.verify(apk);assert icon.signer_cert(apk)==icon.signer_cert(old_bytes)
    dest.write_bytes(apk)
    with tempfile.TemporaryDirectory() as tmp:
        td=Path(tmp)
        for n,b in sigfiles.items():(td/Path(n).name).write_bytes(b)
        subprocess.run(['openssl','cms','-verify','-binary','-inform','DER','-in',str(td/'CITY.RSA'),'-content',str(td/'CITY.SF'),'-noverify','-out',str(td/'out')],check=True,capture_output=True)
        assert (td/'out').read_bytes()==sigfiles['META-INF/CITY.SF']
    with zipfile.ZipFile(dest) as z:
        assert z.testzip() is None
        for n,b in entries.items():
            assert z.read(n)==b
            i=z.getinfo(n);nl,el=struct.unpack_from('<HH',apk,i.header_offset+26)
            assert i.compress_type==zipfile.ZIP_STORED and (i.header_offset+30+nl+el)%4==0
        # Verify every digest in the JAR manifest independently.
        sections=z.read('META-INF/MANIFEST.MF').replace(b'\r\n ',b'').split(b'\r\n\r\n')[1:]
        digest_count=0
        for section in sections:
            if not section:continue
            fields=dict(line.split(b': ',1) for line in section.split(b'\r\n'))
            n=fields[b'Name'].decode();d=base64.b64decode(fields[b'SHA-256-Digest'])
            assert hashlib.sha256(z.read(n)).digest()==d
            digest_count+=1
        assert digest_count==len(entries)
    print('PASS all assets, six icon resources, all ZIP entries verified, v1 and v2 verified, stored and aligned asset files, previous signing certificate')
    print(dest,dest.stat().st_size,'bytes',len(entries),'files')
if __name__=='__main__':main()
