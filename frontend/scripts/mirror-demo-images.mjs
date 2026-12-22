// Optional: run only for images you have permission to redistribute.
// Downloads existing, explicitly referenced HTTPS images; failed downloads keep original URLs.
import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const snapshot=new URL('../src/demo/catalogue.json',import.meta.url);
const data=JSON.parse(await readFile(snapshot,'utf8'));
const target=new URL('../public/demo-images/',import.meta.url);
await mkdir(target,{recursive:true});
const refs=[];
for(const p of data.paintings){refs.push([p,'imageUrl'],[p,'thumbnailUrl']);if(p.artist)refs.push([p.artist,'portraitUrl']);}
for(const a of data.artists)refs.push([a,'portraitUrl']);
const urls=[...new Set(refs.map(([o,k])=>o[k]).filter(v=>v?.startsWith('https://')))];
const types={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif','image/avif':'avif'};
const done=new Map();
const maxBytes=15*1024*1024;
for(const url of urls){
 try{
  const response=await fetch(url,{signal:AbortSignal.timeout(20000),redirect:'follow'});
  const ext=types[(response.headers.get('content-type')||'').split(';')[0].trim().toLowerCase()];
  if(!response.ok||!ext||!response.body||Number(response.headers.get('content-length'))>maxBytes)throw new Error('Invalid or large image / HTTP '+response.status);
  const reader=response.body.getReader();const chunks=[];let size=0;
  try{while(true){const {value,done:end}=await reader.read();if(end)break;size+=value.length;if(size>maxBytes){await reader.cancel();throw new Error('Image exceeds size limit');}chunks.push(Buffer.from(value));}}finally{reader.releaseLock();}
  const name=createHash('sha256').update(url).digest('hex').slice(0,24)+'.'+ext;
  await writeFile(new URL(name,target),Buffer.concat(chunks));
  done.set(url,'/demo-images/'+name);
 }catch(e){console.warn('Kept external reference:',new URL(url).hostname,e.message);}
}
for(const [o,k] of refs)if(done.has(o[k])){o[k+'Original']=o[k];o[k]=done.get(o[k]);}
const tmp=new URL('../src/demo/catalogue.tmp',import.meta.url);
await writeFile(tmp,JSON.stringify(data,null,2)+'\n');await rename(tmp,snapshot);
console.log('Mirrored '+done.size+'/'+urls.length+' unique images. Commit catalogue.json AND public/demo-images/ together.');
