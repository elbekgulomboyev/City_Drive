#!/usr/bin/env python3
"""A small SDK-independent Android wrapper for the original offline CITY DRIVE.
The APK contains only local game assets, framework WebView code and an APK v2
signature. No internet, storage or tracking permissions. Android 7+.
Usage: python build_apk.py DIST OUTPUT.apk [private-signing-key.pem]
A test key is created locally if absent; retain that key privately to update.
"""
import sys, struct, hashlib, zlib, io, zipfile, datetime, math, os
from pathlib import Path
from cryptography import x509
from cryptography.x509.oid import NameOID
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa, padding

U16=lambda *x:struct.pack('<'+'H'*len(x),*x)
U32=lambda *x:struct.pack('<'+'I'*len(x),*x)
U64=lambda n:struct.pack('<Q',n)
NO=0xffffffff
def uleb(n):
 out=bytearray()
 while n>=128:out.append((n&127)|128);n>>=7
 out.append(n);return bytes(out)
def lp(b):return U32(len(b))+b
def align(b,n=4):b.extend(bytes((-len(b))%n))
def shorty(x):return x[0] if x[0] not in 'L[' else 'L'

# DEX is generated directly from these typed instruction sequences. All IDs
# are sorted according to the Android DEX specification before encoding.
V,Z,I='V','Z','I'
S='Ljava/lang/String;'; OBJ='Ljava/lang/Object;'; CH='Ljava/lang/CharSequence;'
ACT='Landroid/app/Activity;'; MAIN='Luz/citydrive/MainActivity;'
BUNDLE='Landroid/os/Bundle;'; CTX='Landroid/content/Context;'
WIN='Landroid/view/Window;'; VIEW='Landroid/view/View;'
WV='Landroid/webkit/WebView;'; WS='Landroid/webkit/WebSettings;'
WC='Landroid/webkit/WebViewClient;'; LOCAL='Luz/citydrive/AssetClient;'
CHROME='Landroid/webkit/WebChromeClient;'
AM='Landroid/content/res/AssetManager;'; INPUT='Ljava/io/InputStream;'
REQ='Landroid/webkit/WebResourceRequest;'; RESP='Landroid/webkit/WebResourceResponse;'
URI='Landroid/net/Uri;'; IOERR='Ljava/io/IOException;'; URLCON='Ljava/net/URLConnection;'
METHODS=set(); FIELDS=set(); STRINGS=set(); TYPES=set()
def method(c,n,r,*p):
 m=(c,n,r,tuple(p));METHODS.add(m);TYPES.update([c,r,*p]);return m
def field(c,n,t):
 f=(c,n,t);FIELDS.add(f);TYPES.update([c,t]);return f
class Body:
 def __init__(self,reg,ins):self.reg=reg;self.ins=ins;self.ops=[];self.labels={};self.pc=0;self.catches=[]
 def at(self,name):self.labels[name]=self.pc
 def add(self,size,fn):self.ops.append((self.pc,size,fn));self.pc+=size
 def raw(self,*x):self.add(len(x),lambda ids,pc:x)
 def invoke(self,op,m,*r):
  assert len(r)<=5 and max(r,default=0)<16
  regs=list(r)+[0]*(5-len(r));c,d,e,f,g=regs
  self.add(3,lambda ids,pc:(op|(g<<8)|(len(r)<<12),ids['m'][m],c|(d<<4)|(e<<8)|(f<<12)))
 def virtual(self,m,*r):self.invoke(0x6e,m,*r)
 def direct(self,m,*r):self.invoke(0x70,m,*r)
 def super(self,m,*r):self.invoke(0x6f,m,*r)
 def interface(self,m,*r):self.invoke(0x72,m,*r)
 def static(self,m,*r):self.invoke(0x71,m,*r)
 def obj(self,r):self.raw(0x0c|(r<<8))
 def value(self,r):self.raw(0x0a|(r<<8))
 def new(self,r,t):
  TYPES.add(t);self.add(2,lambda ids,pc:(0x22|(r<<8),ids['t'][t]))
 def string(self,r,s):
  STRINGS.add(s);self.add(2,lambda ids,pc:(0x1a|(r<<8),ids['s'][s]))
 def num(self,r,n):self.raw(0x13|(r<<8),n&0xffff)
 def get(self,r,owner,f):self.add(2,lambda ids,pc:(0x54|(r<<8)|(owner<<12),ids['f'][f]))
 def put(self,r,owner,f):self.add(2,lambda ids,pc:(0x5b|(r<<8)|(owner<<12),ids['f'][f]))
 def ifz(self,r,label):self.add(2,lambda ids,pc:(0x38|(r<<8),(self.labels[label]-pc)&0xffff))
 def ifnz(self,r,label):self.add(2,lambda ids,pc:(0x39|(r<<8),(self.labels[label]-pc)&0xffff))
 def goto(self,label):self.add(2,lambda ids,pc:(0x29,(self.labels[label]-pc)&0xffff))
 def ret(self,r=None):self.raw(0x0e if r is None else 0x11|(r<<8))
 def catch(self,start,end,handler,typ):TYPES.add(typ);self.catches.append((start,end,handler,typ))
 def encode(self,ids):
  units=[]
  for pc,n,fn in self.ops:
   assert pc==len(units);out=fn(ids,pc);assert len(out)==n;units.extend(out)
  b=bytearray(U16(self.reg,self.ins,5,len(self.catches))+U32(0,len(units))+U16(*units))
  if self.catches:
   if len(units)%2:b.extend(U16(0))
   handlers=bytearray(uleb(len(self.catches)))
   for start,end,h,typ in self.catches:
    b.extend(U32(self.labels[start])+U16(self.labels[end]-self.labels[start],len(handlers)))
    handlers.extend(uleb(1)+uleb(ids['t'][typ])+uleb(self.labels[h]))
   b.extend(handlers)
  return b

classes=[]
def ctor(c,parent):
 b=Body(1,1);b.direct(method(parent,'<init>',V),0);b.ret()
 return (method(c,'<init>',V),0x10001,b)

# MainActivity: native fullscreen, landscape set by manifest, WebView settings,
# local HTTPS-style asset origin, no unsafe JavaScript bridge.
b=Body(7,2) # v5=this v6=savedInstanceState
b.super(method(ACT,'onCreate',V,BUNDLE),5,6)
b.num(1,1);b.virtual(method(ACT,'requestWindowFeature',Z,I),5,1)
b.virtual(method(ACT,'getWindow',WIN),5);b.obj(0)
b.num(1,1024);b.virtual(method(WIN,'addFlags',V,I),0,1)
b.virtual(method(WIN,'getDecorView',VIEW),0);b.obj(0)
b.num(1,0x1706);b.virtual(method(VIEW,'setSystemUiVisibility',V,I),0,1)
b.new(0,WV);b.direct(method(WV,'<init>',V,CTX),0,5)
b.virtual(method(WV,'getSettings',WS),0);b.obj(1)
b.num(2,1)
for n in ['setJavaScriptEnabled','setDomStorageEnabled']:
 b.virtual(method(WS,n,V,Z),1,2)
b.num(2,0)
for n in ['setAllowFileAccess','setAllowContentAccess','setAllowFileAccessFromFileURLs','setAllowUniversalAccessFromFileURLs']:
 b.virtual(method(WS,n,V,Z),1,2)
b.new(1,LOCAL);b.virtual(method(ACT,'getAssets',AM),5);b.obj(2)
b.direct(method(LOCAL,'<init>',V,AM),1,2)
b.virtual(method(WV,'setWebViewClient',V,WC),0,1)
b.new(1,CHROME);b.direct(method(CHROME,'<init>',V),1)
b.virtual(method(WV,'setWebChromeClient',V,CHROME),0,1)
b.virtual(method(ACT,'setContentView',V,VIEW),5,0)
b.string(1,'https://appassets.androidplatform.net/assets/index.html')
b.virtual(method(WV,'loadUrl',V,S),0,1);b.ret()
classes.append((MAIN,ACT,[],[ctor(MAIN,ACT)],[(method(MAIN,'onCreate',V,BUNDLE),0x4,b)]))

# AssetClient: Android framework interception, restricted to this one local
# origin. All application data comes from the APK's own assets. No Internet permission.
f=field(LOCAL,'assets',AM)
b=Body(3,2);b.direct(method(WC,'<init>',V),1);b.put(2,1,f);b.ret()
lc=(method(LOCAL,'<init>',V,AM),0x10001,b)
b=Body(10,3) # v7=this v8=view v9=request
b.interface(method(REQ,'getUrl',URI),9);b.obj(0)
b.virtual(method(URI,'getHost',S),0);b.obj(1)
b.string(2,'appassets.androidplatform.net')
b.virtual(method(S,'equals',Z,OBJ),2,1);b.value(1);b.ifz(1,'missing')
b.virtual(method(URI,'getScheme',S),0);b.obj(1)
b.string(2,'https');b.virtual(method(S,'equals',Z,OBJ),2,1);b.value(1);b.ifz(1,'missing')
b.virtual(method(URI,'getPath',S),0);b.obj(0);b.ifz(0,'missing')
b.string(1,'/assets/');b.virtual(method(S,'startsWith',Z,S),0,1);b.value(1);b.ifz(1,'missing')
b.string(1,'..');b.virtual(method(S,'contains',Z,CH),0,1);b.value(1);b.ifnz(1,'missing')
b.num(1,8);b.virtual(method(S,'substring',S,I),0,1);b.obj(0)
b.get(1,7,f)
b.at('try_open');b.virtual(method(AM,'open',INPUT,S),1,0);b.obj(2);b.at('after_open')
# Exact MIME types for all web files. GLB and packed binary data use octet-stream.
for ext,mime in [('.html','text/html'),('.js','application/javascript'),('.css','text/css'),('.json','application/json'),('.png','image/png'),('.jpg','image/jpeg'),('.jpeg','image/jpeg'),('.webp','image/webp'),('.svg','image/svg+xml'),('.txt','text/plain'),('.ogg','audio/ogg'),('.wav','audio/wav'),('.glb','model/gltf-binary')]:
 b.string(1,ext);b.virtual(method(S,'endsWith',Z,S),0,1);b.value(3);b.ifz(3,'next'+ext)
 b.string(1,mime);b.goto('response');b.at('next'+ext)
b.string(1,'application/octet-stream')
b.at('response');b.string(3,'UTF-8');b.new(4,RESP);b.direct(method(RESP,'<init>',V,S,S,INPUT),4,1,3,2);b.ret(4)
b.at('io_error');b.raw(0x0d|(1<<8)) # move-exception
b.at('missing');b.num(0,0);b.ret(0)
b.catch('try_open','after_open','io_error',IOERR)
classes.append((LOCAL,WC,[(f,0x12)],[lc],[(method(LOCAL,'shouldInterceptRequest',RESP,WV,REQ),0x1,b)]))

def dex():
 for c,p,*_ in classes:TYPES.update([c,p])
 protos={(r,p) for c,n,r,p in METHODS}
 strings=set(TYPES)|STRINGS|{m[1] for m in METHODS}|{f[1] for f in FIELDS}|{shorty(r)+''.join(map(shorty,p)) for r,p in protos}
 strings=sorted(strings);s={v:i for i,v in enumerate(strings)}
 types=sorted(TYPES,key=s.get);t={v:i for i,v in enumerate(types)}
 protos=sorted(protos,key=lambda x:(t[x[0]],tuple(t[y] for y in x[1])));p={v:i for i,v in enumerate(protos)}
 fields=sorted(FIELDS,key=lambda f:(t[f[0]],s[f[1]],t[f[2]]));fi={v:i for i,v in enumerate(fields)}
 methods=sorted(METHODS,key=lambda m:(t[m[0]],s[m[1]],p[(m[2],m[3])]));mi={v:i for i,v in enumerate(methods)}
 cls=sorted(classes,key=lambda c:t[c[0]])
 ids={'s':s,'t':t,'p':p,'m':mi,'f':fi}
 sections=[(1,len(strings),4),(2,len(types),4),(3,len(protos),12),(4,len(fields),8),(5,len(methods),8),(6,len(cls),32)]
 offsets={};pos=112;maps=[(0,1,0)]
 for typ,n,size in sections:
  offsets[typ]=pos if n else 0
  if n:maps.append((typ,n,pos))
  pos+=n*size
 data_off=pos;b=bytearray(pos)
 def section(typ,n):
  if n:maps.append((typ,n,len(b)))
 section(0x2002,len(strings));sdata=[]
 for st in strings:
  sdata.append(len(b));b.extend(uleb(len(st.encode('utf-16le'))//2)+st.encode('utf-8')+b'\0')
 tl=sorted({args for _,args in protos if args},key=lambda a:tuple(t[x] for x in a));align(b);section(0x1001,len(tl));tl_off={}
 for args in tl:
  align(b);tl_off[args]=len(b);b.extend(U32(len(args))+U16(*[t[x] for x in args]))
 align(b);codes={};allcode=[m for c,par,fields_,direct,virtual in cls for m in direct+virtual];section(0x2001,len(allcode))
 for m,flags,body in allcode:
  align(b);codes[m]=len(b);b.extend(body.encode(ids))
 cd={};section(0x2000,len(cls))
 for c,par,fields_,direct,virtual in cls:
  cd[c]=len(b);b.extend(uleb(0)+uleb(len(fields_))+uleb(len(direct))+uleb(len(virtual)))
  prev=0
  for f,flags in sorted(fields_,key=lambda a:fi[a[0]]):
   i=fi[f];b.extend(uleb(i-prev)+uleb(flags));prev=i
  for ms in [direct,virtual]:
   prev=0
   for m,flags,_ in sorted(ms,key=lambda a:mi[a[0]]):
    i=mi[m];b.extend(uleb(i-prev)+uleb(flags)+uleb(codes[m]));prev=i
 align(b);mapoff=len(b);maps.append((0x1000,1,mapoff));maps.sort(key=lambda x:x[2])
 b.extend(U32(len(maps)))
 for typ,n,off in maps:b.extend(U16(typ,0)+U32(n,off))
 def write(typ,items):
  content=b''.join(items);off=offsets[typ];b[off:off+len(content)]=content
 write(1,[U32(x) for x in sdata])
 write(2,[U32(s[x]) for x in types])
 write(3,[U32(s[shorty(r)+''.join(map(shorty,args))],t[r],tl_off.get(args,0)) for r,args in protos])
 write(4,[U16(t[c],t[ty])+U32(s[n]) for c,n,ty in fields])
 write(5,[U16(t[c],p[(r,args)])+U32(s[n]) for c,n,r,args in methods])
 write(6,[U32(t[c],1,t[par],0,NO,0,cd[c],0) for c,par,*_ in cls])
 b[:8]=b'dex\n035\0'
 b[32:112]=U32(len(b),112,0x12345678,0,0,mapoff,*[x for typ,n,_ in sections for x in (n,offsets[typ])],len(b)-data_off,data_off)
 b[12:32]=hashlib.sha1(b[32:]).digest();b[8:12]=U32(zlib.adler32(b[12:])&0xffffffff)
 return bytes(b)

# Android binary XML. Attribute resource IDs are stable framework public IDs.
ANDROID='http://schemas.android.com/apk/res/android'
ATTR={'label':0x01010001,'icon':0x01010002,'name':0x01010003,'exported':0x01010010,'screenOrientation':0x0101001e,
 'configChanges':0x0101001f,'minSdkVersion':0x0101020c,'targetSdkVersion':0x01010270,
 'versionCode':0x0101021b,'versionName':0x0101021c,'allowBackup':0x01010280,'hardwareAccelerated':0x010102d3}
def manifest():
 # (name, typed data), attribute IDs placed first; no permissions.
 def A(n,v,typ=3):return (ANDROID,n,typ,v)
 def S(n,v):return (None,n,3,v)
 tree=('manifest',[S('package','uz.citydrive'),A('versionCode',163,0x10),A('versionName','1.0.63')],[
  ('uses-sdk',[A('minSdkVersion',24,0x10),A('targetSdkVersion',32,0x10)],[]),
  ('application',[A('label','City Drive'),A('icon',0x7f010000,1),A('allowBackup',0,0x12),A('hardwareAccelerated',1,0x12)],[
   ('activity',[A('name','uz.citydrive.MainActivity'),A('exported',1,0x12),A('screenOrientation',6,0x10),A('configChanges',0x04|0x20|0x80|0x400|0x800,0x11)],[
    ('intent-filter',[],[('action',[A('name','android.intent.action.MAIN')],[]),('category',[A('name','android.intent.category.LAUNCHER')],[])])
   ])
  ])
 ])
 strings=list(sorted(ATTR,key=ATTR.get));others={'android',ANDROID}
 def gather(node):
  n,attrs,kids=node;others.add(n)
  for ns,a,typ,v in attrs:
   others.add(a)
   if typ==3:others.add(v)
  for k in kids:gather(k)
 gather(tree);strings+=sorted(others-set(strings));ix={s:i for i,s in enumerate(strings)}
 data=bytearray();off=[]
 for s in strings:
  v=s.encode('utf-16le');off.append(len(data));data.extend(U16(len(v)//2)+v+U16(0))
 align(data);pool=U16(1,28)+U32(28+4*len(strings)+len(data),len(strings),0,0,28+4*len(strings),0)+U32(*off)+data
 rmap=U16(0x180,8)+U32(8+4*len(ATTR))+U32(*[ATTR[s] for s in strings[:len(ATTR)]])
 def node(typ,ext):return U16(typ,16)+U32(16+len(ext),1,NO)+ext
 nsstart=node(0x100,U32(ix['android'],ix[ANDROID]));nsend=node(0x101,U32(ix['android'],ix[ANDROID]))
 def render(nd):
  n,attrs,children=nd;a=bytearray()
  for ns,k,typ,v in sorted(attrs,key=lambda d:(0 if d[0] is None else 1,ATTR.get(d[1],0))):
   a.extend(U32(ix[ns] if ns else NO,ix[k],ix[v] if typ==3 else NO)+U16(8)+bytes([0,typ])+U32(ix[v] if typ==3 else v))
  ext=U32(NO,ix[n])+U16(20,20,len(attrs),0,0,0)+a
  return node(0x102,ext)+b''.join(render(c) for c in children)+node(0x103,U32(NO,ix[n]))
 body=pool+rmap+nsstart+render(tree)+nsend
 return U16(3,8)+U32(8+len(body))+body

def digest(sections):
 parts=[]
 for section in sections:
  for i in range(0,len(section),1048576):
   chunk=section[i:i+1048576];parts.append(hashlib.sha256(b'\xa5'+U32(len(chunk))+chunk).digest())
 return hashlib.sha256(b'\x5a'+U32(len(parts))+b''.join(parts)).digest()

def key_and_cert(file):
 if file.exists():key=serialization.load_pem_private_key(file.read_bytes(),password=None)
 else:
  key=rsa.generate_private_key(public_exponent=65537,key_size=2048)
  file.write_bytes(key.private_bytes(serialization.Encoding.PEM,serialization.PrivateFormat.PKCS8,serialization.NoEncryption()));file.chmod(0o600)
 # Deterministic certificate identity with this key, fixed subject and dates so
 # subsequent builds using same key can update. Sign RSA PKCS1 v1_5 deterministically.
 name=x509.Name([x509.NameAttribute(NameOID.COMMON_NAME,'City Drive Android Test')])
 serial=int.from_bytes(hashlib.sha256(key.public_key().public_bytes(serialization.Encoding.DER,serialization.PublicFormat.SubjectPublicKeyInfo)).digest()[:19],'big') or 1
 cert=x509.CertificateBuilder().subject_name(name).issuer_name(name).public_key(key.public_key()).serial_number(serial).not_valid_before(datetime.datetime(2024,1,1,tzinfo=datetime.timezone.utc)).not_valid_after(datetime.datetime(2050,1,1,tzinfo=datetime.timezone.utc)).sign(key,hashes.SHA256())
 return key,cert

def sign_v2(unsigned,key,cert):
 e=unsigned.rfind(b'PK\x05\x06');assert e>=0 and len(unsigned)-e==22
 cd=struct.unpack_from('<I',unsigned,e+16)[0]
 before,central,end=unsigned[:cd],unsigned[cd:e],unsigned[e:]
 alg=0x0103 # RSA PKCS1 SHA-256
 dg=digest([before,central,end]);der=cert.public_bytes(serialization.Encoding.DER)
 signed=lp(lp(U32(alg)+lp(dg)))+lp(lp(der))+lp(b'')
 sig=key.sign(signed,padding.PKCS1v15(),hashes.SHA256())
 pub=key.public_key().public_bytes(serialization.Encoding.DER,serialization.PublicFormat.SubjectPublicKeyInfo)
 signer=lp(signed)+lp(lp(U32(alg)+lp(sig)))+lp(pub)
 v2=lp(lp(signer));pair=U64(len(v2)+4)+U32(0x7109871a)+v2
 size=len(pair)+24
 block=U64(size)+pair+U64(size)+b'APK Sig Block 42'
 signed_end=end[:16]+U32(cd+len(block))+end[20:]
 return before+block+central+signed_end

def verify(apk):
 # Independently re-read APK central directory, signed data, key and digest.
 e=apk.rfind(b'PK\x05\x06');cd=struct.unpack_from('<I',apk,e+16)[0]
 assert apk[cd-16:cd]==b'APK Sig Block 42'
 size=struct.unpack_from('<Q',apk,cd-24)[0];start=cd-size-8
 assert struct.unpack_from('<Q',apk,start)[0]==size
 length,tag=struct.unpack_from('<QI',apk,start+8);assert tag==0x7109871a
 def readlp(b,i=0):
  n=struct.unpack_from('<I',b,i)[0];end=i+4+n;assert end<=len(b);return b[i+4:end],end
 signers,end=readlp(apk[start+20:start+16+length]);assert end==length-4
 signer,end=readlp(signers);assert end==len(signers)
 signed,i=readlp(signer);sigs,i=readlp(signer,i);pub,i=readlp(signer,i);assert i==len(signer)
 dgs,i=readlp(signed);certs,i=readlp(signed,i);attrs,i=readlp(signed,i);assert i==len(signed)
 dr,_=readlp(dgs);sr,_=readlp(sigs);der,_=readlp(certs)
 assert struct.unpack_from('<I',dr)[0]==struct.unpack_from('<I',sr)[0]==0x0103
 dg,_=readlp(dr,4);sig,_=readlp(sr,4)
 cert=x509.load_der_x509_certificate(der)
 assert cert.public_key().public_bytes(serialization.Encoding.DER,serialization.PublicFormat.SubjectPublicKeyInfo)==pub
 cert.public_key().verify(sig,signed,padding.PKCS1v15(),hashes.SHA256())
 old_end=apk[e:e+16]+U32(start)+apk[e+20:]
 assert dg==digest([apk[:start],apk[cd:e],old_end])
 with zipfile.ZipFile(io.BytesIO(apk)) as z:
  assert z.testzip() is None
  d=z.read('classes.dex');assert d[:8]==b'dex\n035\0' and struct.unpack_from('<I',d,32)[0]==len(d)
  assert d[12:32]==hashlib.sha1(d[32:]).digest()
  assert struct.unpack_from('<I',d,8)[0]==zlib.adler32(d[12:])&0xffffffff
  ax=z.read('AndroidManifest.xml');assert ax[:4]==U16(3,8) and struct.unpack_from('<I',ax,4)[0]==len(ax)
  assert 'assets/index.html' in z.namelist()
  print('PASS APK v2 RSA signature, SHA-256 content digest, ZIP CRC, DEX header, binary manifest,',len(z.namelist()),'entries')
 return True

def main():
 dist=Path(sys.argv[1]);output=Path(sys.argv[2]);keyfile=Path(sys.argv[3]) if len(sys.argv)>3 else output.with_suffix('.signing.pem')
 raw=io.BytesIO()
 with zipfile.ZipFile(raw,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=6) as z:
  z.writestr('AndroidManifest.xml',manifest(),compress_type=zipfile.ZIP_STORED)
  z.writestr('classes.dex',dex(),compress_type=zipfile.ZIP_STORED)
  for src in sorted(dist.rglob('*')):
   if src.is_file() and not src.name.startswith('test-') and src.name not in ('source.html','README.txt','file-list.json'):
    z.write(src,'assets/'+src.relative_to(dist).as_posix())
 key,cert=key_and_cert(keyfile);apk=sign_v2(raw.getvalue(),key,cert);verify(apk)
 output.write_bytes(apk);print(output,round(len(apk)/1024/1024,2),'MiB')
if __name__=='__main__':main()
