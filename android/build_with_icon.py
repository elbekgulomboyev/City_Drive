"""Rebuild the lightweight local WebView APK with a compiled mipmap resource."""
import sys, io, struct, zipfile, subprocess, hashlib
from pathlib import Path
import build_apk_base as base
from cryptography.hazmat.primitives import serialization

U16,U32=base.U16,base.U32
ICON_ID=0x7f010000
DENSITIES=((160,'mdpi',48),(240,'hdpi',72),(320,'xhdpi',96),(480,'xxhdpi',144),(640,'xxxhdpi',192))
PATHS=[f'res/mipmap-{name}/ic_launcher.png' for density,name,px in DENSITIES]
def header(typ,hsize,size):
    return U16(typ,hsize)+U32(size)
def pool(strings):
    data=bytearray();offsets=[]
    for s in strings:
        encoded=s.encode('utf-16le');n=len(encoded)//2
        assert n<32768
        offsets.append(len(data));data.extend(U16(n)+encoded+U16(0))
    base.align(data)
    start=28+4*len(strings)
    return header(1,28,start+len(data))+U32(len(strings),0,0,start,0)+U32(*offsets)+data
def resource_table():
    global_pool=pool(PATHS);types=pool(['mipmap']);keys=pool(['ic_launcher'])
    # Public resource flags and density variation.
    spec=header(0x0202,16,20)+bytes([1,0])+U16(0)+U32(1,0x40000100)
    variants=[]
    for index,(density,_,_) in enumerate(DENSITIES):
        cfg=bytearray(64)
        struct.pack_into('<I',cfg,0,len(cfg))
        struct.pack_into('<H',cfg,14,density)
        hs=20+len(cfg);entries_start=hs+4
        entry=U16(8,2)+U32(0)+U16(8)+bytes([0,3])+U32(index)
        variants.append(header(0x0201,hs,entries_start+len(entry))+bytes([1,0])+U16(0)+U32(1,entries_start)+cfg+U32(0)+entry)
    body=types+keys+spec+b''.join(variants)
    pname='uz.citydrive'.encode('utf-16le').ljust(256,b'\0')
    pkg=header(0x0200,288,288+len(body))+U32(0x7f)+pname+U32(288,1,288+len(types),1,0)+body
    return header(2,12,12+len(global_pool)+len(pkg))+U32(1)+global_pool+pkg

def aligned_write(z,name,data,stored=False):
    zi=zipfile.ZipInfo(name,(2026,12,22,0,0,0))
    zi.compress_type=zipfile.ZIP_STORED if stored else zipfile.ZIP_DEFLATED
    zi.external_attr=0o100644<<16
    if stored:
        start=z.fp.tell()+30+len(name.encode('utf-8'))
        pad=(-start)%4
        if pad:zi.extra=U16(0xd935,pad)+b'\0'*pad
        assert (start+len(zi.extra))%4==0
    z.writestr(zi,data,compresslevel=9 if not stored else None)

def signer_cert(apk):
    end=apk.rfind(b'PK\x05\x06')
    cd=struct.unpack_from('<I',apk,end+16)[0]
    size=struct.unpack_from('<Q',apk,cd-24)[0];start=cd-size-8
    def lp(b,i=0):
        n=struct.unpack_from('<I',b,i)[0];return b[i+4:i+4+n],i+4+n
    n,tag=struct.unpack_from('<QI',apk,start+8);assert tag==0x7109871a
    signers,_=lp(apk[start+20:start+16+n])
    signer,_=lp(signers);signed,_=lp(signer)
    _,i=lp(signed);certs,_=lp(signed,i)
    cert,_=lp(certs)
    return cert
def main():
    oldpath,iconpath,outpath,keypath=map(Path,sys.argv[1:])
    old=oldpath.read_bytes()
    base.verify(old)
    key,cert=base.key_and_cert(keypath)
    assert signer_cert(old)==cert.public_bytes(serialization.Encoding.DER),'Prior APK signing certificate must match'
    raw=io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(old)) as before, zipfile.ZipFile(raw,'w') as after:
        for f in before.infolist():
            if f.filename in ('AndroidManifest.xml','resources.arsc') or f.filename.startswith('res/'):continue
            aligned_write(after,f.filename,before.read(f.filename),f.compress_type==zipfile.ZIP_STORED)
        aligned_write(after,'AndroidManifest.xml',base.manifest(),True)
        aligned_write(after,'resources.arsc',resource_table(),True)
        for (density,name,px),respath in zip(DENSITIES,PATHS):
            data=subprocess.check_output(['magick',str(iconpath),'-resize',f'{px}x{px}','-gravity','center','-background','none','-extent',f'{px}x{px}','-strip','PNG32:-'])
            assert data[:8]==b'\x89PNG\r\n\x1a\n'
            assert struct.unpack_from('>II',data,16)==(px,px)
            aligned_write(after,respath,data,False)
    apk=base.sign_v2(raw.getvalue(),key,cert)
    base.verify(apk)
    assert signer_cert(old)==signer_cert(apk)
    outpath.write_bytes(apk)
    with zipfile.ZipFile(io.BytesIO(apk)) as z, zipfile.ZipFile(io.BytesIO(old)) as before:
        for f in before.namelist():
            if f.startswith('assets/') or f=='classes.dex':
                assert before.read(f)==z.read(f),f
        ri=z.getinfo('resources.arsc')
        fields=struct.unpack_from('<IHHHHHIIIHH',apk,ri.header_offset)
        assert (ri.header_offset+30+fields[-2]+fields[-1])%4==0 and ri.compress_type==zipfile.ZIP_STORED
        assert z.read('resources.arsc')==resource_table()
    print('PASS previous signer, byte-identical game scripts/models and DEX, five icon densities, aligned resources.arsc')
    print(outpath,len(apk),'bytes')
if __name__=='__main__':main()
