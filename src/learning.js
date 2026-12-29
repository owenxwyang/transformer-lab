/* 自制回声任务。先按相等关系分组，再抽样，再加上两个方向。 */
'use strict';
function createLearning(M){
  const {vocab,V,SEED,decode,encode,rng,init,forward,metrics,blank,backward,adam,serialize,restore}=M;
  const DATA_SEED=2607, BATCH_SEED=9173, STEPS=1200, BATCH=16;
  const split={train:{ABCD:384,ABAC:192,ABCB:192,ABBA:120,AABB:120},
    valid:{ABBC:96,ABAB:96},test:{AABC:96,ABCC:96,ABCA:96,AAAA:12}};
  function pattern(xs){
    const seen=new Map();let s='';
    for(const x of xs){if(!seen.has(x))seen.set(x,String.fromCharCode(65+seen.size));s+=seen.get(x);}
    return s;
  }
  function sample(xs,dir){
    const y=dir===14?xs.slice():xs.slice().reverse();
    return {ids:[...xs,dir,...y],targets:[-1,-1,-1,-1,...y,1],template:pattern(xs)};
  }
  function task(ids){
    if(ids.length<5||ids.length>9||!ids.slice(0,4).every(i=>i>1&&i<=13)||![14,15].includes(ids[4]))return null;
    const a=sample(ids.slice(0,4),ids[4]);
    return {target:a.targets[ids.length-1],correct:ids.every((id,i)=>id===a.ids[i]),answer:decode(a.ids.slice(5)),template:a.template};
  }
  function shuffle(xs,r){for(let i=xs.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[xs[i],xs[j]]=[xs[j],xs[i]];}return xs;}
  function data(){
    const groups={},r=rng(DATA_SEED),result={};
    for(let i=0;i<12**4;i++){
      let n=i;const xs=[];
      for(let j=0;j<4;j++){xs.push(n%12+2);n=Math.floor(n/12);}
      (groups[pattern(xs)]??=[]).push(xs);
    }
    for(const [name,quotas] of Object.entries(split)){
      const items=[];
      for(const [key,size] of Object.entries(quotas)){
        const list=shuffle(groups[key],r);
        if(list.length<size)throw Error('模板不足');
        for(let i=0;i<size;i++)items.push(sample(list[i],14),sample(list[i],15));
      }
      result[name]=shuffle(items,r);
    }
    return result;
  }
  function score(w,items,baseline){
    if(!items.length)throw Error('评估样本不能为空');
    let loss=0,all=0,correct=0,body=0,bodyCorrect=0,exact=0;
    for(const s of items){
      const t=baseline?baseline(s.ids):forward(w,s.ids);
      const m=metrics(t,s.targets),k=s.targets.filter(x=>x!==-1&&x!==1).length;
      loss+=m.loss*m.total;
      correct+=Math.round(m.acc*m.total);all+=m.total;
      bodyCorrect+=Math.round(m.body*k);body+=k;exact+=m.exact;
    }
    return {loss:loss/all,acc:correct/all,body:bodyCorrect/Math.max(1,body),exact:exact/items.length,n:items.length};
  }
  function bigram(items){
    const counts=Array.from({length:V},()=>Array(V).fill(1));
    for(const {ids,targets} of items)for(let i=4;i<9;i++)counts[ids[i]][targets[i]]++;
    const log=counts.map(row=>row.map(Math.log));
    return ids=>({n:ids.length,logits:Float64Array.from(ids.flatMap(x=>log[x]))});
  }
  function trainer(w=init(),seed=BATCH_SEED){return {w,r:rng(seed),opt:{m:blank(),v:blank(),step:0}};}
  function checkpoint(t){return {format:'echo4.resume.1',step:t.opt.step,random:t.r.state(),m:serialize(t.opt.m),v:serialize(t.opt.v),w:serialize(t.w)};}
  function resume(a){
    if(!a||a.format!=='echo4.resume.1'||!Number.isInteger(a.step)||a.step<0||a.step>1e6||!Number.isInteger(a.random)||a.random<0||a.random>4294967295)throw Error('检查点元数据无效');
    const t=trainer(restore(a.w),a.random);t.opt={m:restore(a.m),v:restore(a.v),step:a.step};
    for(const k of M.keys)if(t.opt.v[k].some(x=>x<0))throw Error('二阶矩无效');
    return t;
  }
  function rate(step){return .004*Math.min(1,step/40)*(.15+.85*(1+Math.cos(Math.PI*Math.min(1,step/STEPS)))/2);}
  function step(t,items,batch=BATCH,lr=rate(t.opt.step+1)){
    if(!Number.isInteger(batch)||batch<1||batch>64||!items.length)throw Error('小批次大小无效');
    const g=blank();let loss=0,acc=0;
    for(let b=0;b<batch;b++){
      const s=items[Math.floor(t.r()*items.length)],a=forward(t.w,s.ids),m=backward(t.w,a,s.targets,g,1/batch).m;
      loss+=m.loss/batch; acc+=m.acc/batch;
    }
    if(!Number.isFinite(loss)||loss>1000)throw Error('损失发散，已停止');
    return {loss,acc,lr,...adam(t.w,g,t.opt,lr)};
  }
  function warning(series){
    if(!series.length)return '';
    const last=series.at(-1), first=series[0];
    if(!Number.isFinite(last)||last>Math.max(20,first*5))return '损失发散';
    if(series.length>=6&&Math.min(...series.slice(-5))>=series.at(-6)-1e-5)return '近五次记录没有明显进步';
    return '';
  }
  // 仅检查意外损坏，不作为认证。
  function stamp(obj){
    let n=2166136261;const s=JSON.stringify(obj);
    for(let i=0;i<s.length;i++)n=Math.imul(n^s.charCodeAt(i),16777619)>>>0;
    return n.toString(16).padStart(8,'0');
  }
  function model(bundle){
    if(!bundle||bundle.format!=='echo4.model.1'||JSON.stringify(bundle.vocab)!==JSON.stringify(vocab)||stamp(bundle.w)!==bundle.id)throw Error('权重、词表或校验值损坏');
    return restore(bundle.w);
  }
  return {DATA_SEED,BATCH_SEED,STEPS,BATCH,split,pattern,sample,task,data,score,bigram,trainer,checkpoint,resume,rate,step,warning,stamp,model};
}
const Learn=createLearning(typeof module!=='undefined'?require('./engine.js'):Net);
if(typeof module!=='undefined')module.exports={...Learn,createLearning};
