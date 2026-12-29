'use strict';
// 在一个共享脚本上下文内预检静态入口和全部视图。真正 DOM 交互另见 browser.js。
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.join(__dirname,'..'),html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const sources=Array.from(html.matchAll(/<script src="([^"]+)"/g),x=>x[1]);
const nop=()=>{},nodes={};
const el=()=>({addEventListener:nop,focus:nop,querySelectorAll:()=>[],innerHTML:''});
const doc={getElementById:k=>nodes[k]??=el(),addEventListener:nop,querySelectorAll:()=>[],body:{classList:{remove:nop}}};
const realm=vm.createContext({document:doc,window:{addEventListener:nop,scrollTo:nop},TextEncoder,clearTimeout,setTimeout,console,performance});
for(const src of sources){
  assert.ok(/^((src|model)\/[\w-]+\.js)$/.test(src));const code=fs.readFileSync(path.join(root,src),'utf8');
  vm.runInContext(code,realm,{filename:src});
}
assert.ok(nodes.content.innerHTML.includes('注意力流向'));
const result=vm.runInContext('Course.map((p,i)=>{S.page=i;return [0,1].map(n=>{setPreset(n);return [0,1,2].map(k=>{tab=k;const s=main();if(!s.includes(p.name)||s.includes("undefined")||s.includes("NaN"))throw Error(p.name+" / "+k);return s.length})})})',realm);
assert.equal(result.length,10);
console.log('PASS ·',sources.length,'scripts ·',result.flat(2).length,'views');
