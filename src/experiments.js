'use strict';
function createExperiments(M){
  const {D,A,H,L,T,V,softmax,argmax,rng,forward}=M;
  const row=(a,i,width)=>a.slice(i*width,(i+1)*width);
  function dot(a,b){let v=0;for(let j=0;j<a.length;j++)v+=a[j]*b[j];return v;}
  function cosine(a,b){return dot(a,b)/(Math.sqrt(dot(a,a)*dot(b,b))||1);}
  function maxDiff(a,b){if(a.length!==b.length)throw Error('形状不匹配');let e=0;for(let j=0;j<a.length;j++)e=Math.max(e,Math.abs(a[j]-b[j]));return e;}
  function inspect(t,l,h,i){
    const a=t.layers[l],n=t.n,s=(h*n+i)*n,off=h*A;
    const Q=row(a.q,i,D).slice(off,off+A);
    return t.ids.map((id,j)=>{
      const K=row(a.k,j,D).slice(off,off+A),V=row(a.v,j,D).slice(off,off+A);
      const p=a.p[s+j], part=V.map(x=>x*p);
      return {id,i:j,Q,K,V,p,part,length:Math.sqrt(dot(part,part)),raw:dot(Q,K),score:a.score[s+j]};
    });
  }
  function future(w,ids,i){
    if(i>=ids.length-1)throw Error('请先选一个有后文的位置');
    const changed=ids.map((id,j)=>j<=i?id:(id+1)%V);
    const a=forward(w,ids),b=forward(w,changed),cut=(i+1)*V;
    return {changed,early:maxDiff(a.logits.slice(0,cut),b.logits.slice(0,cut)),late:maxDiff(a.logits.slice(cut),b.logits.slice(cut))};
  }
  function distribution(logits,temp=1,k=V,p=1,greedy=false){
    const n=logits.length;
    if(!n||!Number.isFinite(temp)||temp<0||temp>100||!Number.isInteger(k)||k<1||k>n||!Number.isFinite(p)||p<=0||p>1||!logits.every(Number.isFinite))throw Error('温度或截断参数不合法');
    const rank=Array.from({length:n},(_,i)=>i).sort((i,j)=>logits[j]-logits[i]||i-j);
    const best=rank[0],base=softmax(logits),hot=M.zeros(n);
    if(greedy||temp===0)hot[best]=1;
    else hot.set(softmax(Array.from(logits,x=>(x-logits[best])/temp)));
    const top=M.zeros(n),cum=M.zeros(n),out=M.zeros(n);
    const mass=rank.slice(0,k).reduce((s,i)=>s+hot[i],0);
    let total=0,bound=0;
    for(let t=0;t<k;t++){
      const i=rank[t];
      total+=top[i]=hot[i]/mass;cum[i]=total;
      if(bound===0&&(total>=p||t===k-1))bound=t+1;
    }
    const keep=cum[rank[bound-1]];
    for(let j=0;j<bound;j++)out[rank[j]]=top[rank[j]]/keep;
    return {rank,base,hot,top,cum,out,bound,mass,keep};
  }
  function draw(d,random){
    let u=random(),last=d.rank[0];
    for(const i of d.rank){if(d.out[i]>0)last=i;u-=d.out[i];if(u<0)return i;}
    return last;
  }
  function frequency(d,seed,n){
    if(!Number.isInteger(n)||n<1||n>1000000)throw Error('抽样数量无效');
    const r=rng(seed),hist=Array(d.out.length).fill(0),samples=[];
    for(let i=0;i<n;i++){const id=draw(d,r);hist[id]++;if(i<16)samples.push(id);}
    return {hist,samples,error:maxDiff(d.out,hist.map(x=>x/n))};
  }
  function decodeRun(w,ids,steps,cached,clock=()=>performance.now()){
    if(!M.validIds(ids)||!Number.isInteger(steps)||steps<1||steps>T)throw Error('前缀或步数无效');
    const prefix=ids.slice(),c=cached?M.cache():null,rows=[],tokens=[];
    let reason='达到步数';
    for(let i=0;i<steps;i++){
      const start=clock();
      const t=forward(w,c&&i?[prefix.at(-1)]:prefix,{},c);
      const next=argmax(t.next),ms=clock()-start;
      const bytes=c?c.layers.reduce((s,x)=>s+x.k.byteLength+x.v.byteLength,0):0;
      rows.push({n:prefix.length,bytes,ms,next,logits:Array.from(t.next)});
      tokens.push(next);
      if(next===1){reason='生成结束符';break;}
      if(prefix.length>=T){reason='上下文已满';break;}
      prefix.push(next);
    }
    return {rows,tokens,reason};
  }
  function compare(w,ids,steps=5,repeats=1){
    if(!Number.isInteger(repeats)||repeats<1||repeats>100)throw Error('重复次数无效');
    let cold,warm;
    const full=[],kv=[];
    for(let i=0;i<repeats;i++){
      if(i%2){warm=decodeRun(w,ids,steps,true);cold=decodeRun(w,ids,steps,false);}
      else{cold=decodeRun(w,ids,steps,false);warm=decodeRun(w,ids,steps,true);}
      for(const [j,r] of cold.rows.entries())full[j]=(full[j]||0)+r.ms;
      for(const [j,r] of warm.rows.entries())kv[j]=(kv[j]||0)+r.ms;
    }
    const rows=cold.rows.map((r,i)=>({n:r.n,full:r.next,cached:warm.rows[i]?.next,ms:full[i]/repeats,kvMs:kv[i]/repeats,
      bytes:warm.rows[i]?.bytes,diff:warm.rows[i]?maxDiff(r.logits,warm.rows[i].logits):Infinity,
      a:r.logits,b:warm.rows[i]?.logits}));
    return {repeats,rows,same:String(cold.tokens)===String(warm.tokens),reason:warm.reason,max:Math.max(...rows.map(r=>r.diff))};
  }
  function gradient(w,ids,label,key,rate){
    if(!M.keys.includes(key)||!Number.isFinite(rate)||rate<=0||rate>.5)throw Error('梯度配置错误');
    const t=forward(w,ids),targets=ids.map((_,i)=>i===ids.length-1?label:-1);
    const b=M.backward(w,t,targets,M.blank(),1,true),g=b.g[key],j=argmax(g.map(Math.abs));
    const fd=M.difference(w,ids,targets,key,j),before=w[key][j],after=before-rate*g[j];
    const alt={...w,[key]:w[key].slice()};alt[key][j]=after;
    const post=M.metrics(forward(alt,ids),targets).loss;
    return {b,j,fd,before,after,post,error:Math.abs(g[j]-fd),loss:b.m.loss,g:g[j],label,key,t};
  }
  return {row,dot,cosine,maxDiff,inspect,future,distribution,draw,frequency,decodeRun,compare,gradient};
}
const Exp=createExperiments(typeof module!=='undefined'?require('./engine.js'):Net);
if(typeof module!=='undefined')module.exports={...Exp,createExperiments};
