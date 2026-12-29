'use strict';
function createSession(M,L){
  const defaults={
    layer:1,head:0,flow:0,both:false,vector:0,compare:2,rep:2,intervene:0,act:12,block:1,grad:0,lr:2,merge:5,special:true,
    temp:1,k:16,p:1,greedy:true,seed:42,samples:1000,steps:5,size:1,top:3,syn:true,rerank:true,tool:0,budget:30,retry:false,limit:3,
    miniBatch:8,miniRate:2,miniSize:0
  };
  const ranges={
    layer:[0,1],head:[0,1],flow:[0,1],vector:[0,15],compare:[0,8],rep:[0,2],intervene:[0,3],act:[0,13],block:[0,1],
    grad:[0,9],lr:[0,4],merge:[0,32],temp:[0,8,false],k:[1,16],p:[.01,1,false],seed:[0,4294967295],samples:[1,10000],steps:[1,9],
    size:[1,3],top:[1,8],tool:[0,2],budget:[0,100],limit:[1,4],miniBatch:[1,16],miniRate:[0,4],miniSize:[0,1]
  };
  const initial=()=>({version:'lens.session.1',page:2,model:0,presets:Array(10).fill(0),settings:{...defaults},
    done:Array(10).fill(false),answers:Array(30).fill(-1),mistakes:Array(30).fill(false),paths:Array(22).fill(false),
    snapshots:[],checkpoint:null,run:[]});
  const range=(x,lo,hi,integer=true)=>Number.isFinite(x)&&x>=lo&&x<=hi&&(!integer||Number.isInteger(x));
  const exact=(a,keys)=>a&&typeof a==='object'&&!Array.isArray(a)&&Object.keys(a).length===keys.length&&keys.every(k=>Object.hasOwn(a,k));
  const same=(a,b)=>exact(a,Object.keys(b));
  const list=(a,n,p)=>Array.isArray(a)&&a.length===n&&a.every(p);
  const bool=x=>typeof x==='boolean';
  function validSetting(k,v){return Object.hasOwn(defaults,k)&&(typeof defaults[k]==='boolean'?bool(v):range(v,...ranges[k]));}
  function check(s){
    if(!same(s,initial())||s.version!=='lens.session.1'||!range(s.page,0,9)||!range(s.model,0,2)
        ||!list(s.presets,10,x=>range(x,0,1))||!list(s.answers,30,x=>range(x,-1,2))||!list(s.done,10,bool)||!list(s.mistakes,30,bool)
        ||!list(s.paths,22,bool)||!same(s.settings,defaults)||!Object.entries(s.settings).every(([k,v])=>validSetting(k,v)))
      throw Error('记录版本、练习或参数超出有效范围');
    if(!Array.isArray(s.snapshots)||s.snapshots.length>30||!s.snapshots.every(x=>exact(x,['page','preset','model','values','custom','settings','position','weights','step'])&&range(x.page,0,9)&&range(x.preset,0,1)&&range(x.model,0,2)&&bool(x.custom)
        &&typeof x.weights==='string'&&/^(?:[0-9a-f]{8}|initial|none)$/.test(x.weights)&&range(x.step,0,10000)
        &&list(x.position,5,v=>Number.isInteger(v))&&x.position.every((v,i)=>range(v,...[[0,8],[0,8],[-1,15],[-1,8],[0,1]][i]))
        &&same(x.settings,defaults)&&Object.entries(x.settings).every(([k,v])=>validSetting(k,v))&&Array.isArray(x.values)&&x.values.length<=6&&x.values.every(v=>range(v,-1e12,1e12,false))))throw Error('实验摘要无效');
    if(!Array.isArray(s.run)||s.run.length>81||!s.run.every(r=>list(r,5,x=>range(x,0,1e6,false))))throw Error('训练记录无效');
    if(s.checkpoint!==null){
      const cp=s.checkpoint;
      if(!exact(cp,['format','step','random','m','v','w']))throw Error('检查点字段不完整');
      const t=L.resume(cp);if(cp.step>10000)throw Error('检查点超过浏览器步数上限');
      for(const k of M.keys){
        if(t.w[k].some(x=>Math.abs(x)>100)||t.opt.m[k].some(x=>Math.abs(x)>100))throw Error('权重超出允许范围');
      }
      if(!Number.isFinite(M.forward(t.w,[2,3,4,5,14]).probs[0]))throw Error('检查点试算失败');
      if(s.run.length&&s.run.at(-1)[0]!==cp.step)throw Error('检查点与步数记录不一致');
    }else if(s.model===2||s.run.length)throw Error('缺少自训权重');
    return s;
  }
  const pack=s=>JSON.stringify({data:s,check:L.stamp(s)});
  function unpack(text){
    if(typeof text!=='string'||text.length>1400000)throw Error('文件需小于 1.4 MB');
    let obj;try{obj=JSON.parse(text);}catch{throw Error('不是合法 JSON');}
    if(!exact(obj,['data','check'])||L.stamp(obj.data)!==obj.check)throw Error('校验不一致，文件可能已损坏');
    return check(obj.data);
  }
  function csv(rows){
    function quote(v){
      let s=String(v??'');
      if(typeof v!=='number'&&/^[\s\u0000-\u001f\uFEFF]*[=+@\-＝＋＠－]/u.test(s))s="'"+s;
      return '"'+s.replace(/"/g,'""')+'"';
    }
    return '\uFEFF'+rows.map(r=>r.map(quote).join(',')).join('\r\n')+'\r\n';
  }
  return {defaults,initial,validSetting,check,pack,unpack,csv};
}
const Session=createSession(typeof module!=='undefined'?require('./engine'):Net,typeof module!=='undefined'?require('./learning'):Learn);
if(typeof module!=='undefined')module.exports=Session;
