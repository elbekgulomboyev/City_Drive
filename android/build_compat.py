"""Compatibility package with default icon density, v1 and v2 signatures."""
from pathlib import Path
import sys, io, zipfile, struct, hashlib, base64, subprocess, tempfile
from cryptography.hazmat.primitives import hashes,serialization
from cryptography.hazmat.primitives.serialization import pkcs7
from cryptography.hazmat.primitives.asymmetric import padding
import build_with_icon as icon
from build_with_icon import base

def wrap(name,value):
    data=(name+': '+value).encode('utf-8')
    lines=[data[:70]]
    data=data[70:]
    while data:
        lines.append(b' '+data[:69]);data=data[69:]
    return b'\r\n'.join(lines)+b'\r\n'
def digest(b):return base64.b64encode(hashlib.sha256(b).digest()).decode('ascii')
def signatures(entries,key,cert):
    main=wrap('Manifest-Version','1.0')+wrap('Created-By','City Drive')+b'\r\n'
    sections=[]
    for n,content in entries.items():
        sections.append((n,wrap('Name',n)+wrap('SHA-256-Digest',digest(content))+b'\r\n'))
    mf=main+b''.join(x[1] for x in sections)
    sf=wrap('Signature-Version','1.0')+wrap('Created-By','City Drive')+wrap('X-Android-APK-Signed','2')+wrap('SHA-256-Digest-Manifest',digest(mf))+wrap('SHA-256-Digest-Manifest-Main-Attributes',digest(main))+b'\r\n'
    for n,section in sections:
        sf+=wrap('Name',n)+wrap('SHA-256-Digest',digest(section))+b'\r\n'
    rsa=pkcs7.PKCS7SignatureBuilder().set_data(sf).add_signer(cert,key,hashes.SHA256()).sign(serialization.Encoding.DER,[pkcs7.PKCS7Options.DetachedSignature,pkcs7.PKCS7Options.Binary,pkcs7.PKCS7Options.NoCapabilities])
    return {'META-INF/MANIFEST.MF':mf,'META-INF/CITY.SF':sf,'META-INF/CITY.RSA':rsa}

def main():
    old,source,dest,keyfile=map(Path,sys.argv[1:])
    old_bytes=old.read_bytes()
    base.verify(old_bytes)
    key,cert=base.key_and_cert(keyfile)
    assert icon.signer_cert(old_bytes)==cert.public_bytes(serialization.Encoding.DER)
    # Keep original package ID and sign with the last APK's certificate.
    code=Path(base.__file__).read_text()
    code=code.replace("A('versionCode',163,0x10),A('versionName','1.0.63')","A('versionCode',164,0x10),A('versionName','1.0.64')")
    namespace={'__name__':'manifest_compat'}
    exec(compile(code,base.__file__,'exec'),namespace)
    # Provide a default resource config, as well as launcher density variants.
    icon.DENSITIES=((0,'default',48),)+icon.DENSITIES
    icon.PATHS=['res/mipmap/ic_launcher.png']+icon.PATHS
    entries={}
    with zipfile.ZipFile(io.BytesIO(old_bytes)) as z:
        for n in z.namelist():
            if n.startswith('assets/') or n=='classes.dex':entries[n]=z.read(n)
    entries['AndroidManifest.xml']=namespace['manifest']()
    entries['resources.arsc']=icon.resource_table()
    for (_,_,px),path in zip(icon.DENSITIES,icon.PATHS):
        entries[path]=subprocess.check_output(['magick',str(source),'-resize',f'{px}x{px}','-gravity','center','-background','none','-extent',f'{px}x{px}','-strip','PNG32:-'])
        assert struct.unpack_from('>II',entries[path],16)==(px,px)
    sigfiles=signatures(entries,key,cert)
    buf=io.BytesIO()
    with zipfile.ZipFile(buf,'w') as z:
        for n,b in sigfiles.items():icon.aligned_write(z,n,b)
        for n,b in entries.items():icon.aligned_write(z,n,b,n in ('AndroidManifest.xml','classes.dex','resources.arsc'))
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
        for n,b in entries.items():assert z.read(n)==b
        for n in ('resources.arsc','classes.dex','AndroidManifest.xml'):
            info=z.getinfo(n);nl,el=struct.unpack_from('<HH',apk,info.header_offset+26)
            assert info.compress_type==zipfile.ZIP_STORED and (info.header_offset+30+nl+el)%4==0
        # Compare all game files against the older package.
        with zipfile.ZipFile(old) as prior:
            for n in prior.namelist():
                if n.startswith('assets/') or n=='classes.dex':assert prior.read(n)==z.read(n)
    print('PASS v1 CMS signature, v2 signature, same signer, default icon plus 5 density choices, aligned resources; all game files unchanged.')
    print(dest,dest.stat().st_size,'bytes')
if __name__=='__main__':main()
