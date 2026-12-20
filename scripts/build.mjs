import { readFile,writeFile,mkdir } from 'node:fs/promises';
const root=new URL('../',import.meta.url);
let page=await readFile(new URL('src/index.html',root),'utf8');
for(const [tag,path] of [['CSS','src/style.css'],['CORE','src/core.cjs'],['APP','src/app.js']]){
  const contents=await readFile(new URL(path,root),'utf8');
  page=page.replace('/*'+tag+'*/',()=>contents.trimEnd());
}
await mkdir(new URL('dist/',root),{recursive:true});
await writeFile(new URL('dist/Wallbatch.html',root),page);
