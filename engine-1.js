
const getAsset=async(name)=>{
 const res=await fetch('./'+name+'.pack');
 if(!res.ok)throw Error('Xarita fayli yuklanmadi: '+name);
 if(typeof DecompressionStream==='undefined')throw Error('Chrome yoki Edge brauzerini yangilang.');
 return new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
};
const getJSON=async(name)=>JSON.parse(new TextDecoder().decode(await getAsset(name)));
const getHeight=async(name)=>{
 const b=new Uint8Array(await getAsset(name)),n=2001,size=n*n;
 if(b.length!==2*size)throw Error('Balandlik ma’lumoti buzilgan');
 const out=new Int16Array(size);
 for(let j=0;j<n;j++)for(let i=0,k=j*n;i<n;i++,k++){
  const d=(b[k]|(b[k+size]<<8))<<16>>16;
  out[k]=d+(i?out[k-1]:0)+(j?out[k-n]:0)-(i&&j?out[k-n-1]:0);
 }
 for(let k=0;k<size;k++)out[k]*=5;
 return out.buffer;
};
const localGLB=(loader,name,ok,err)=>getAsset(name).then(b=>loader.parse(b,'',ok,err)).catch(err);
