import {readFile,mkdir,copyFile,stat} from 'node:fs/promises';
const data=JSON.parse(await readFile(new URL('../src/demo/catalogue.json',import.meta.url),'utf8'));
const refs=[...data.paintings.flatMap(p=>[p.imageUrl,p.thumbnailUrl,p.artist?.portraitUrl]),...data.artists.map(a=>a.portraitUrl)];
const names=new Set();
const bundledImages = new Set();
for(const ref of refs){
 if (ref?.startsWith('/demo-images/')) {
   const name = ref.slice('/demo-images/'.length);
   if (!/^[\w.-]+\.webp$/i.test(name)) throw new Error('Invalid demo image ' + name);
   bundledImages.add(name);
 }
 if(!ref?.startsWith('/uploads/'))continue;
 const name=decodeURIComponent(new URL(ref,'https://demo.invalid').pathname.slice(9));
 if(!/^[\w.-]+\.(png|jpe?g|webp|gif|avif)$/i.test(name))throw new Error('Invalid upload '+name);
 names.add(name);
}
for (const name of bundledImages) {
  const image = new URL('../public/demo-images/' + encodeURIComponent(name), import.meta.url);
  if (!(await stat(image)).isFile()) throw new Error('Missing demo image ' + name);
}
const dir=new URL('../public/uploads/',import.meta.url);
if (names.size) await mkdir(dir,{recursive:true});
for(const name of names){
 const source=new URL('../../backend/uploads/'+encodeURIComponent(name),import.meta.url);
 if(!(await stat(source)).isFile())throw new Error('Missing file '+name);
 await copyFile(source,new URL(encodeURIComponent(name),dir));
}
console.log('Verified ' + bundledImages.size + ' bundled demo images and prepared ' + names.size + ' uploaded files.');
