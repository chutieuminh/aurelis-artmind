import {mkdir,writeFile,rename,stat} from 'node:fs/promises';
const api=(process.env.DEMO_SOURCE_API||'http://localhost:4000/api').replace(/\/+$/,'');
const pick=(o,keys)=>Object.fromEntries(keys.filter(k=>Object.hasOwn(o,k)).map(k=>[k,o[k]]));
async function image(value){
 if(!value)return null;
 const url=new URL(value,api+'/');
 // Local /uploads may carry an old host/port; only use if the local file exists.
 if(url.pathname.startsWith('/uploads/')){
  const name=decodeURIComponent(url.pathname.slice(9));
  if(/^[\w.-]+$/.test(name)&&name!=='.'&&name!=='..'){
   try{if((await stat(new URL('../../backend/uploads/'+encodeURIComponent(name),import.meta.url))).isFile())return '/uploads/'+encodeURIComponent(name);}catch{}
  }
  if(value.startsWith('/')||['localhost','127.0.0.1','[::1]'].includes(url.hostname))throw new Error('Missing upload: '+url.pathname);
 }
 if(url.protocol==='https:')return url.href;
 return null;
}
async function get(path){
 const res=await fetch(api+path,{signal:AbortSignal.timeout(20000)});
 if(!res.ok)throw new Error(path+' HTTP '+res.status);
 const json=await res.json();if(!json.success||json.data==null)throw new Error('Invalid API response: '+path);
 return json;
}
async function list(path){
 const rows=[];
 for(let page=1;page<=10000;page++){
  const r=await get(path+'?page='+page+'&limit=60');
  if(!Array.isArray(r.data))throw new Error('Invalid list: '+path);
  rows.push(...r.data);
  if(!r.meta?.hasNext && (!r.meta?.totalPages || page>=r.meta.totalPages))return rows;
 }
 throw new Error('Pagination limit exceeded');
}
const tax=o=>o?pick(o,['id','name','slug']):null;
async function artist(o){return o?{...pick(o,['id','name','slug','nationality','bornYear','diedYear','bio','createdAt']),portraitUrl:await image(o.portraitUrl)}:null;}
async function main(){
 const paintings=[];
 for(const p of await list('/paintings')){
  if(p.uploadedById!=null&&!p.featured)continue;
  const item={...pick(p,['id','title','slug','description','medium','surface','dominantColors','widthCm','heightCm','year','price','viewCount','trendingScore','aiSummary','featured','createdAt','artistId','categoryId','styleId']),imageUrl:await image(p.imageUrl),thumbnailUrl:await image(p.thumbnailUrl),artist:await artist(p.artist),category:tax(p.category),style:tax(p.style)};
  const summaries=Object.fromEntries(['en','vi']
   .map(lang=>[lang,p.translations?.aiSummaries?.[lang]?.text])
   .filter(([,text])=>typeof text==='string'&&text.trim())
   .map(([lang,text])=>[lang,{text}]));
  if(Object.keys(summaries).length)item.translations={aiSummaries:summaries};
  if(!item.imageUrl)throw new Error('Missing HTTPS/local image for '+p.title);
  paintings.push(item);
 }
 const artists=await Promise.all((await list('/artists')).map(artist));
 const categories=(await get('/categories')).data.map(tax);
 const styles=(await get('/categories/styles')).data.map(tax);
 if(!paintings.length||!categories.length||!artists.length)throw new Error('Empty catalogue; original snapshot kept.');
 for(const [rows,key] of [[artists,'artistId'],[categories,'categoryId'],[styles,'styleId']])for(const item of rows)item._count={paintings:paintings.filter(p=>p[key]===item.id).length};
 const data={source:'Public catalogue from local API',paintings,artists,categories,styles};
 const dir=new URL('../src/demo/',import.meta.url);await mkdir(dir,{recursive:true});
 const temp=new URL('catalogue.tmp',dir);await writeFile(temp,JSON.stringify(data,null,2)+'\n');await rename(temp,new URL('catalogue.json',dir));
 console.log('Exported '+paintings.length+' artworks, '+artists.length+' artists, '+categories.length+' categories, '+styles.length+' styles. Images: '+paintings.filter(x=>x.imageUrl).length+'/'+paintings.length);
}
main().catch(e=>{console.error(e.message,e.cause?.message||'');process.exitCode=1;});
