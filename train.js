#!/usr/bin/env node
/* 用法见 README。只写入指定的新目录。无需安装包。 */
'use strict';
const fs=require('node:fs'),path=require('node:path'),M=require('./src/engine.js'),L=require('./src/learning.js');
const [dest='repro',source,stepsArg]=process.argv.slice(2);
const steps=Number(stepsArg||L.STEPS);
if(!Number.isInteger(steps)||steps<1||steps>5000)throw Error('步数须在 1–5000 之间');
const input=source&&source!=='-'?JSON.parse(fs.readFileSync(source,'utf8')):null;
const tr=input?L.resume(input):L.trainer();
if(tr.opt.step>=steps)throw Error('终点步数必须大于检查点步数');
fs.mkdirSync(dest,{recursive:false});
const put=(file,v)=>fs.writeFileSync(path.join(dest,file),typeof v==='string'?v:JSON.stringify(v)+'\n',{flag:'wx'});
const log=v=>fs.appendFileSync(path.join(dest,'train.jsonl'),JSON.stringify(v)+'\n');
const info={engine:'Echo-4 / 1.0',node:process.version,os:process.platform,arch:process.arch,seed:M.SEED,data:L.DATA_SEED,batchSeed:L.BATCH_SEED,
  batch:L.BATCH,params:M.count,split:L.split,start:tr.opt.step,steps,utc:new Date().toISOString()};
const sets=L.data(),curve=[],overfit=[],start=performance.now();
const sec=()=>Math.round((performance.now()-start))/1000;
log({info});
function measure(m={}){
  const point={step:tr.opt.step,train:L.score(tr.w,sets.train),valid:L.score(tr.w,sets.valid),seconds:sec(),...m};
  curve.push(point);log({point});
  if(tr.opt.step%300===0||tr.opt.step===steps)console.log('step',tr.opt.step,'loss',point.train.loss.toFixed(5),point.valid.loss.toFixed(5),'acc',point.valid.acc.toFixed(4),'s',point.seconds);
}
measure();
while(tr.opt.step<steps){
  const m=L.step(tr,sets.train),s=tr.opt.step;
  if(s%100===0||s===steps||s===25||s===50)measure(m);
  if(s%600===0||s===steps)put('step-'+s+'.json',L.checkpoint(tr));
  if(sec()>140){
    if(s%600!==0&&s!==steps)put('step-'+s+'.json',L.checkpoint(tr));
    throw Error('保留了检查点，分批续跑');
  }
}
// 固定终点，训练完成后才统计留出集。先统计随机初始化和 +1 平滑 bigram。
const trainSeconds=sec(),base=L.bigram(sets.train),initial=M.init(),results={};
for(const [name,set] of Object.entries(sets))results[name]={initial:L.score(initial,set),bigram:L.score(null,set,base),trained:L.score(tr.w,set)};
const memorizer=L.trainer(),tiny=sets.train.slice(0,4);
for(let i=0;i<=180;i++){
  if([0,10,20,40,80,120,180].includes(i)){
    const point={step:i,train:L.score(memorizer.w,tiny),valid:L.score(memorizer.w,sets.valid)};
    overfit.push(point);log({overfit:point});
  }
  if(i<180)L.step(memorizer,tiny,4,.006);
}
const checks=['春夏秋冬→','ABCD←D','AABB→A','海海星月←','春','山月星海→山月星海'].map(str=>{
  const ids=M.encode(str),t=M.forward(tr.w,ids);
  return {ids,logits:Array.from(t.next),p:Array.from(t.probs)};
});
const w=M.serialize(tr.w),id=L.stamp(w);
const meta={info,trainSeconds,seconds:sec(),curve,overfit,tiny:tiny.map(s=>s.ids),results,checks};
const bundle={format:'echo4.model.1',id,vocab:M.vocab,meta,w};
log({id,results,trainSeconds,seconds:meta.seconds});
put('vocab.json',M.vocab);
put('echo.js','/* 本机训练产物，可通过 train.js 复建 */\nconst Echo='+JSON.stringify(bundle)+';\nif(typeof module!=="undefined")module.exports=Echo;\n');
console.log('model',id,'time',meta.seconds,'s');
