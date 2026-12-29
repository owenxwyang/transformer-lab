'use strict';
// 与发布参考值核对本机复跑。只解析新产物的 JSON 数据段。
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const M=require('../src/engine'),L=require('../src/learning'),X=require('../src/experiments'),ref=require('../model/echo');
function load(file){
  const src=fs.readFileSync(file,'utf8'),line=src.split('\n').find(l=>l.startsWith('const Echo='));
  assert.ok(line&&line.endsWith(';'),'需为 train.js 生成的 echo.js');
  return JSON.parse(line.slice(11,-1));
}
function verify(dir){
  const read=name=>fs.readFileSync(path.join(dir,name));
  const bundle=load(path.join(dir,'echo.js')),w=L.model(bundle),test=bundle.meta.results.test;
  assert.equal(bundle.meta.info.steps,1200);assert.deepEqual(JSON.parse(read('vocab.json')),M.vocab);
  let maxLogits=0,maxProb=0;
  for(const fixture of ref.meta.checks){
    const t=M.forward(w,fixture.ids);
    maxLogits=Math.max(maxLogits,X.maxDiff(t.next,fixture.logits));
    maxProb=Math.max(maxProb,X.maxDiff(t.probs,fixture.p));
    assert.equal(M.argmax(t.next),M.argmax(fixture.logits));
  }
  const maxWeight=Math.max(...M.keys.map(k=>X.maxDiff(w[k],ref.w[k])));
  const check=read('step-1200.json');
  const exactCheckpoint=check.equals(fs.readFileSync(path.join(__dirname,'../model/step-1200.json')));
  const state=L.resume(JSON.parse(check));assert.deepEqual(M.serialize(state.w),bundle.w);
  assert.equal(test.trained.exact,1);assert.equal(test.bigram.acc,ref.meta.results.test.bigram.acc);
  assert.ok(maxWeight<=1e-8&&maxLogits<=1e-7&&maxProb<=1e-8,'复跑超出参考容差，请对照 Node 版本和运行平台');
  const records=read('train.jsonl').toString().trim().split('\n').map(s=>JSON.parse(s));
  assert.equal(records.at(-1).id,bundle.id);
  return {id:bundle.id,start:bundle.meta.info.start,end:state.opt.step,seconds:bundle.meta.seconds,maxWeight,maxLogits,maxProb,exactCheckpoint,holdout:test.trained.acc};
}
if(require.main===module){
  const dirs=process.argv.slice(2);
  if(!dirs.length)throw Error('用法 node tests/verify-model.js 复跑目录 [续训目录]');
  console.log(JSON.stringify({status:'PASS',node:process.version,runs:dirs.map(verify)},null,2));
}
module.exports={verify,load};
