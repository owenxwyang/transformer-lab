'use strict';
// 使用函数源码构成同源 Blob Worker，不从 file:// 拉取额外模块。
function createJobRunner(M,L,X){
  function run(job,send,next){
    if(job.kind==='cache'){
      const w=M.restore(job.w);
      X.compare(w,job.ids,job.steps,2);
      send({complete:true,result:X.compare(w,job.ids,job.steps,40)});return;
    }
    if(job.kind!=='train')throw Error('未知计算任务');
    const t=job.cp?L.resume(job.cp):L.trainer(),data=L.data(),items=job.tiny?data.train.slice(0,4):data.train;
    const stop=Math.min(10000,t.opt.step+120);
    const tick=()=>{
      let m;
      for(let i=0;i<4&&t.opt.step<stop;i++)m=L.step(t,items,job.batch,job.rate);
      if(!m)throw Error('已达 10,000 步上限，请重置');
      const valid=L.score(t.w,data.valid.slice(0,48)),train=L.score(t.w,items.slice(0,48));
      const point=[t.opt.step,m.loss,train.loss,valid.loss,valid.acc];
      send({complete:t.opt.step===stop,cp:L.checkpoint(t),point,mag:m.mag,scale:m.scale});
      if(t.opt.step<stop)next(tick,110);
    };
    next(tick,10);
  }
  return run;
}
function startJob(job,onData,onError){
  let worker,url,timer,closed=false,first=true;
  const cancel=()=>{closed=true;worker?.terminate();clearTimeout(timer);if(url)URL.revokeObjectURL(url);};
  const receive=m=>{if(!closed){first=false;if(m.error){cancel();onError(m.error);return;}if(m.complete)cancel();onData(m);}};
  const fallback=()=>{
    worker?.terminate();
    const guarded=f=>{try{if(!closed)f();}catch(e){receive({error:e.message});}};
    const later=(fn,ms)=>{timer=setTimeout(()=>guarded(fn),ms);};
    later(()=>createJobRunner(Net,Learn,Exp)(job,m=>receive({...m,via:'分片'}),later),10);
  };
  try{
    const code=[createTransformer,createLearning,createExperiments,createJobRunner].map(f=>f.toString()).join('\n')+
      '\nconst M=createTransformer(),L=createLearning(M),X=createExperiments(M);'+
      'function safe(f){try{f()}catch(e){postMessage({error:e.message})}}'+
      'onmessage=e=>safe(()=>createJobRunner(M,L,X)(e.data,m=>postMessage(m),(f,ms)=>setTimeout(()=>safe(f),ms)));';
    url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));
    worker=new Worker(url);
    worker.onmessage=({data})=>receive({...data,via:'Worker'});
    worker.onerror=e=>{e.preventDefault();if(first)fallback();else receive({error:'计算中断，可从最近检查点继续'});};
    worker.postMessage(job);
  }catch{fallback();}
  return cancel;
}
