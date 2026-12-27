// Public offline catalogue. No login, backend, AI provider or user data.
import raw from '../demo/catalogue.json';
const base=()=>new URL(import.meta.env.BASE_URL,window.location.origin);
const asset=value=>{
  if (!value) return null;
  if(value.startsWith('/uploads/')||value.startsWith('/demo-images/'))return new URL(value.slice(1),base()).href;
  return value;
};
const person=a=>a?{...a,portraitUrl:asset(a.portraitUrl)}:null;
const paintings=raw.paintings.map(p=>({...p,imageUrl:asset(p.imageUrl),thumbnailUrl:asset(p.thumbnailUrl),artist:person(p.artist),isFavorited:false}));
const artists=raw.artists.map(person);
const norm=x=>String(x??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/gi,'d').toLowerCase();
const byName=(a,b)=>String(a.name).localeCompare(String(b.name));
const text=p=>norm([p.title,p.description,p.artist?.name,p.style?.name,p.category?.name,p.medium,p.surface,p.year].join(' '));
const order=(rows,sort)=>[...rows].sort((a,b)=>sort==='popular'?Number(b.viewCount)-Number(a.viewCount):sort==='trending'?Number(b.trendingScore)-Number(a.trendingScore):(Date.parse(b.createdAt)-Date.parse(a.createdAt)||b.id-a.id));
function filter(q){
 return paintings.filter(p=>
  (!q.category||p.category?.slug===q.category)&&(!q.style||p.style?.slug===q.style)&&(!q.artist||p.artist?.slug===q.artist)&&
  (!q.surface||norm(p.surface)===norm(q.surface))&&(!q.color||(p.dominantColors||[]).some(c=>norm(c)===norm(q.color)))&&
  (!q.search||text(p).includes(norm(q.search))));
}
function page(rows,q,defaultLimit=12){
 const page=Math.max(1,Number.parseInt(q.page,10)||1),limit=Math.min(60,Math.max(1,Number.parseInt(q.limit,10)||defaultLimit)),total=rows.length;
 return {data:rows.slice((page-1)*limit,page*limit),meta:{page,limit,total,totalPages:Math.ceil(total/limit)||1,hasNext:page*limit<total}};
}
function ok(config,data,meta){return {config,status:200,statusText:'OK',headers:{},data:{success:true,data,...(meta?{meta}:{})}};}
function fail(config,message,status=403){
 const error=new Error(message);error.config=config;error.response={status,statusText:'Demo',headers:{},config,data:{success:false,error:{message}}};throw error;
}
export async function demoAdapter(config){
 const method=String(config.method||'get').toLowerCase();
 const url=new URL(config.url||'/', 'https://demo.invalid');
 const path=url.pathname.replace(/\/+$/,'');
 const q={...Object.fromEntries(url.searchParams),...(config.params||{})};
 const find=p=>paintings.find(x=>x.slug===p||String(x.id)===p);
 // Search is a local keyword demo, not an AI model.
 if(method==='post'&&path==='/search'){
  const body=typeof config.data==='string'?JSON.parse(config.data):config.data||{};
  const terms=norm(body.query).split(/[^a-z0-9]+/).filter(w=>w.length>2);
  const ranked=paintings.map(p=>({p,score:terms.filter(w=>text(p).includes(w)).length})).filter(x=>x.score>0).sort((a,b)=>b.score-a.score).map(x=>x.p);
  const result=page(ranked,q);return ok(config,result.data,{...result.meta,parsedFilters:{}});
 }
 if(method!=='get')fail(config,'Bản demo chỉ đọc; đăng nhập, tải ảnh và AI thật cần Backend.');
 if(path==='/paintings'){const r=page(order(filter(q),q.sort),q);return ok(config,r.data,r.meta);}
 if(path==='/artists'){const r=page([...artists].sort(byName),q,20);return ok(config,r.data,r.meta);}
 if(path==='/artists/popular'){
  return ok(config,artists.map(a=>({...a,totalViews:paintings.filter(p=>p.artistId===a.id).reduce((n,p)=>n+Number(p.viewCount||0),0)})).sort((a,b)=>b.totalViews-a.totalViews).slice(0,8));
 }
 if(path==='/categories')return ok(config,[...raw.categories].sort(byName));
 if(path==='/categories/styles')return ok(config,[...raw.styles].sort(byName));
 if(path==='/categories/surfaces'){
  const names=[...new Set(paintings.map(p=>p.surface).filter(Boolean))].sort();
  return ok(config,names.map(name=>({name,_count:{paintings:paintings.filter(p=>p.surface===name).length}})));
 }
 if(path==='/recommendations/preview')return ok(config,order(paintings,'trending').slice(0,6));
 let m=path.match(/^\/paintings\/([^/]+)\/(similar|ai-summary)$/);
 if(m){
  const selected=find(decodeURIComponent(m[1]));if(!selected)fail(config,'Không tìm thấy tác phẩm.',404);
  if(m[2]==='ai-summary'){
   const language=q.lang==='vi'?'vi':'en';
   const summary=selected.translations?.aiSummaries?.[language]?.text||(language==='en'?selected.aiSummary:null);
   if(!summary)fail(config,'Bản demo chưa có tóm tắt AI lưu sẵn cho ngôn ngữ này.');
   return ok(config,{summary,cached:true,language});
  }
  const similar=paintings.filter(p=>p.id!==selected.id&&(p.categoryId===selected.categoryId||(selected.styleId!=null&&p.styleId===selected.styleId)));
  return ok(config,order(similar,'trending').slice(0,6));
 }
 m=path.match(/^\/paintings\/([^/]+)$/);
 if(m){const p=find(decodeURIComponent(m[1]));if(p)return ok(config,p);fail(config,'Không tìm thấy tác phẩm.',404);}
 m=path.match(/^\/artists\/([^/]+)$/);
 if(m){const a=artists.find(x=>x.slug===decodeURIComponent(m[1]));if(a)return ok(config,{...a,paintings:paintings.filter(p=>p.artistId===a.id)});}
 fail(config,'API này không hỗ trợ trên GitHub Pages demo.');
}
