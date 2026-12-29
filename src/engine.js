/* Echo-4 · 同一计算核在 Node、浏览器主线程与临时 Worker 内运行。矩阵为行优先 Float64。 */
'use strict';
function createTransformer() {
  const D=16, H=2, A=D/H, F=32, L=2, T=9, EPS=1e-5, SEED=4271;
  const letters=Array.from('春夏秋冬山海星月ABCD');
  const vocab=['<未知>','<结束>',...letters,'→','←'], V=vocab.length;
  const shapes={E:[V,D],P:[T,D]};
  for(let l=0;l<L;l++){
    for(const k of ['g1','b1','g2','b2']) shapes[l+k]=[1,D];
    for(const k of ['Q','K','V','O']) shapes[l+k]=[D,D];
    shapes[l+'U']=[D,F]; shapes[l+'u']=[1,F];
    shapes[l+'W']=[F,D]; shapes[l+'w']=[1,D];
  }
  Object.assign(shapes,{g:[1,D],b:[1,D],Y:[D,V],y:[1,V]});
  const keys=Object.keys(shapes), count=keys.reduce((n,k)=>n+shapes[k][0]*shapes[k][1],0);
  const zeros=n=>new Float64Array(n);
  function map(fn){ const obj={}; for(const k of keys)obj[k]=fn(k,...shapes[k]); return obj; }
  const blank=()=>map((k,n,d)=>zeros(n*d));
  const serialize=w=>map(k=>Array.from(w[k]));
  function restore(raw,limit=1e4){
    if(!raw||typeof raw!=='object'||Object.keys(raw).length!==keys.length)throw Error('权重条目数量不符');
    return map((k,n,d)=>{
      const a=raw[k];
      if(!Array.isArray(a)||a.length!==n*d||!a.every(v=>Number.isFinite(v)&&Math.abs(v)<=limit))throw Error('无效的权重 '+k);
      return Float64Array.from(a);
    });
  }
  function rng(seed){
    let x=seed>>>0;
    const r=()=>{ x=(x+0x6d2b79f5)>>>0; let y=Math.imul(x^(x>>>15),1|x);
      y^=y+Math.imul(y^(y>>>7),61|y); return ((y^(y>>>14))>>>0)/4294967296; };
    r.state=()=>x; return r;
  }
  function init(seed=SEED){
    const r=rng(seed);
    return map((k,n,d)=>{
      const z=zeros(n*d);
      if(n===1) return z.fill(k.includes('g')?1:0);
      const bound=k==='E'||k==='P'?.32:Math.sqrt(6/(n+d))*(/[OW]$/.test(k)?.7:1);
      for(let i=0;i<z.length;i++) z[i]=(2*r()-1)*bound;
      return z;
    });
  }
  const encode=str=>Array.from(str,c=>Math.max(0,vocab.indexOf(c)));
  const decode=ids=>Array.from(ids,i=>vocab[i]??vocab[0]).join('');
  const validIds=ids=>Array.isArray(ids)&&ids.length>0&&ids.length<=T&&ids.every(i=>Number.isInteger(i)&&i>=0&&i<V);
  function softmax(x){
    let hi=-Infinity,sum=0; const p=zeros(x.length);
    for(const v of x){ if(Number.isNaN(v))throw Error('分数出现 NaN'); if(v>hi)hi=v; }
    if(hi===-Infinity)throw Error('至少保留一项可见分数');
    for(let i=0;i<x.length;i++) sum+=p[i]=hi===Infinity?+(x[i]===hi):Math.exp(x[i]-hi);
    for(let i=0;i<p.length;i++)p[i]/=sum; return p;
  }
  function argmax(x){ let j=0; for(let i=1;i<x.length;i++)if(x[i]>x[j]) j=i; return j; }
  function lossAt(x,id){ const m=x[argmax(x)]; let s=0; for(const v of x)s+=Math.exp(v-m); return (m-x[id])+Math.log(s); }
  function linear(x,w,n,d,m,b){
    const y=zeros(n*m);
    for(let i=0;i<n;i++){
      const t=i*m;
      if(b)y.set(b,t);
      for(let j=0;j<d;j++){
        const v=x[i*d+j], s=j*m;
        for(let k=0;k<m;k++)y[t+k]+=v*w[s+k];
      }
    }
    return y;
  }
  function linearBack(x,w,dy,n,d,m,dw,db){
    const dx=zeros(n*d);
    for(let i=0;i<n;i++){
      const t=i*m;
      if(db)for(let k=0;k<m;k++)db[k]+=dy[t+k];
      for(let j=0;j<d;j++){
        const v=x[i*d+j], s=j*m; let sum=0;
        for(let k=0;k<m;k++){const g=dy[t+k];sum+=w[s+k]*g;dw[s+k]+=v*g;}
        dx[i*d+j]=sum;
      }
    }
    return dx;
  }
  function norm(x,g,b,n){
    const h=zeros(x.length),y=zeros(x.length),inv=zeros(n),mu=zeros(n);
    for(let i=0;i<n;i++){
      const t=i*D; let m=0,v=0;
      for(let j=0;j<D;j++)m+=x[t+j]; m/=D; mu[i]=m;
      for(let j=0;j<D;j++)v+=(x[t+j]-m)**2;
      inv[i]=1/Math.sqrt(v/D+EPS);
      for(let j=0;j<D;j++){h[t+j]=(x[t+j]-m)*inv[i];y[t+j]=g[j]*h[t+j]+b[j];}
    }
    return {h,y,inv,mu};
  }
  function normBack(a,g,dy,dg,db){
    const dx=zeros(dy.length);
    for(let i=0;i<a.inv.length;i++){
      const t=i*D;let s=0,q=0;
      for(let j=0;j<D;j++){
        const v=dy[t+j], z=a.h[t+j]; dg[j]+=v*z; db[j]+=v; s+=v*g[j]; q+=v*g[j]*z;
      }
      for(let j=0;j<D;j++)dx[t+j]=a.inv[i]*(dy[t+j]*g[j]-(s+a.h[t+j]*q)/D);
    }
    return dx;
  }
  function add(a,b){const c=zeros(a.length);for(let i=0;i<a.length;i++)c[i]=a[i]+b[i];return c;}
  function gelu(x){return .5*x*(1+Math.tanh(.7978845608028654*(x+.044715*x*x*x)));}
  function dgelu(x){const t=Math.tanh(.7978845608028654*(x+.044715*x*x*x));return .5*(1+t)+.5*x*(1-t*t)*.7978845608028654*(1+.134145*x*x);}
  function cache(){return {ids:[],layers:Array.from({length:L},()=>({k:zeros(0),v:zeros(0)}))};}
  function extend(a,b){const c=zeros(a.length+b.length);c.set(a);c.set(b,a.length);return c;}
  // blockKey 仅对指定层/头和指定可见键做干预，保留至少一个键。未来位置始终为零。
  function forward(w,ids,o={},c=null){
    const n=ids.length, off=c?c.ids.length:0, len=n+off;
    if(!validIds(ids)||len>T)throw Error('上下文需要 1–'+T+' 个合法 token');
    if(c&&(c.owner&&c.owner!==w||Object.keys(o).length))throw Error('模型或设置变化后请重置缓存');
    let x=zeros(n*D);
    for(let i=0;i<n;i++)for(let j=0;j<D;j++)x[i*D+j]=w.E[ids[i]*D+j]+(o.noPos?0:w.P[(off+i)*D+j]);
    const embedding=x,layers=[];
    for(let l=0;l<L;l++){
      const ln1=norm(x,w[l+'g1'],w[l+'b1'],n);
      const q=linear(ln1.y,w[l+'Q'],n,D,D);
      let k=linear(ln1.y,w[l+'K'],n,D,D),v=linear(ln1.y,w[l+'V'],n,D,D);
      if(c){const prev=c.layers[l];k=prev.k=extend(prev.k,k);v=prev.v=extend(prev.v,v);}
      const score=zeros(H*n*len).fill(-Infinity), p=zeros(score.length),cat=zeros(n*D);
      for(let h=0;h<H;h++)for(let i=0;i<n;i++){
        const row=(h*n+i)*len, r=i*D+h*A, end=i+off;
        let max=-Infinity,sum=0;
        for(let j=0;j<=end;j++){
          if(l===o.layer&&h===o.head&&j===o.blockKey&&end>0)continue;
          let s=0; const u=j*D+h*A;
          for(let a=0;a<A;a++)s+=q[r+a]*k[u+a];
          score[row+j]=s/Math.sqrt(A); if(score[row+j]>max)max=score[row+j];
        }
        for(let j=0;j<=end;j++)sum+=p[row+j]=Math.exp(score[row+j]-max);
        for(let j=0;j<=end;j++){
          const f=p[row+j]/=sum, u=j*D+h*A;
          if(o.offLayer===l&&o.offHead===h)continue;
          for(let a=0;a<A;a++)cat[r+a]+=f*v[u+a];
        }
      }
      const att=linear(cat,w[l+'O'],n,D,D),r=o.noRes===l?att:add(x,att);
      const ln2=norm(r,w[l+'g2'],w[l+'b2'],n);
      const pre=linear(ln2.y,w[l+'U'],n,D,F,w[l+'u']), act=zeros(n*F);
      for(let i=0;i<pre.length;i++)act[i]=gelu(pre[i]);
      const mlp=linear(act,w[l+'W'],n,F,D,w[l+'w']),out=add(r,mlp);
      layers.push({x,ln1,q,k,v,score,p,cat,att,r,ln2,pre,act,mlp,out});x=out;
    }
    const last=norm(x,w.g,w.b,n), logits=linear(last.y,w.Y,n,D,V,w.y);
    if(c){c.owner=w;c.ids.push(...ids);}
    const next=logits.subarray((n-1)*V);
    return {ids,off,n,len,o,embedding,layers,last,logits,next,probs:softmax(next)};
  }
  function metrics(t,targets){
    let total=0,ok=0,loss=0,content=0,hit=0;
    for(let i=0;i<t.n;i++){
      const id=targets[i]; if(id===-1)continue;
      if(!Number.isInteger(id)||id<0||id>=V)throw Error('目标 ID 无效');
      const row=t.logits.subarray(i*V,(i+1)*V), right=+(argmax(row)===id);
      loss+=lossAt(row,id);ok+=right;total++;
      if(id!==1){hit+=right;content++;}
    }
    if(!total)throw Error('没有监督位置');
    return {loss:loss/total,acc:ok/total,exact:+(ok===total),body:hit/Math.max(1,content),total};
  }
  // 对未干预的完整前向求导。梯度累加到传入的 g，便于做小批次平均。
  function backward(w,t,targets,g=blank(),scale=1,trace=false){
    if(t.off||Object.keys(t.o).length)throw Error('反向传播需要完整、未干预的前向');
    const {n}=t, m=metrics(t,targets),dz=zeros(n*V), path=[];
    for(let i=0;i<n;i++)if(targets[i]!==-1){
      const p=softmax(t.logits.subarray(i*V,(i+1)*V));
      p[targets[i]]-=1;
      for(let j=0;j<V;j++)dz[i*V+j]=p[j]*scale/m.total;
    }
    const dy=linearBack(t.last.y,w.Y,dz,n,D,V,g.Y,g.y);
    let dx=normBack(t.last,w.g,dy,g.g,g.b);
    const lastGrad=dx;
    for(let l=L-1;l>=0;l--){
      const a=t.layers[l],dout=dx;
      const da=linearBack(a.act,w[l+'W'],dx,n,F,D,g[l+'W'],g[l+'w']);
      const dp=zeros(n*F);
      for(let i=0;i<n*F;i++)dp[i]=da[i]*dgelu(a.pre[i]);
      const dl2=linearBack(a.ln2.y,w[l+'U'],dp,n,D,F,g[l+'U'],g[l+'u']);
      const dr=add(dx,normBack(a.ln2,w[l+'g2'],dl2,g[l+'g2'],g[l+'b2']));
      const dc=linearBack(a.cat,w[l+'O'],dr,n,D,D,g[l+'O']);
      const dq=zeros(n*D),dk=zeros(n*D),dv=zeros(n*D),ds=zeros(H*n*n),dprob=zeros(H*n*n);
      for(let h=0;h<H;h++)for(let i=0;i<n;i++){
        const row=(h*n+i)*n,r=i*D+h*A; let dot=0;
        for(let j=0;j<=i;j++){
          const u=j*D+h*A;let v=0;
          for(let a0=0;a0<A;a0++){v+=dc[r+a0]*a.v[u+a0];dv[u+a0]+=a.p[row+j]*dc[r+a0];}
          dprob[row+j]=v;dot+=a.p[row+j]*v;
        }
        for(let j=0;j<=i;j++){
          const u=j*D+h*A;
          const v=ds[row+j]=a.p[row+j]*(dprob[row+j]-dot),f=v/Math.sqrt(A);
          for(let a0=0;a0<A;a0++){dq[r+a0]+=f*a.k[u+a0];dk[u+a0]+=f*a.q[r+a0];}
        }
      }
      const lin=(k,d)=>linearBack(a.ln1.y,w[l+k],d,n,D,D,g[l+k]);
      const dl1=add(add(lin('Q',dq),lin('K',dk)),lin('V',dv));
      dx=add(dr,normBack(a.ln1,w[l+'g1'],dl1,g[l+'g1'],g[l+'b1']));
      if(trace)path[l]={dout,da,dp,dl2,dr,dc,dq,dk,dv,ds,dprob,dl1,dx};
    }
    for(let i=0;i<n;i++)for(let j=0;j<D;j++){
      g.E[t.ids[i]*D+j]+=dx[i*D+j];g.P[i*D+j]+=dx[i*D+j];
    }
    return {g,m,dz,dy,lastGrad,path};
  }
  function difference(w,ids,targets,k,i,e=1e-5){
    const v=w[k][i],f=()=>metrics(forward(w,ids),targets).loss;
    try{w[k][i]=v+e;const hi=f();w[k][i]=v-e;const lo=f();return (hi-lo)/(2*e);}
    finally{w[k][i]=v;}
  }
  function normOf(g){let sum=0;for(const k of keys)for(const v of g[k])sum+=v*v;return Math.sqrt(sum);}
  function adam(w,g,state,rate,clip=1){
    const mag=normOf(g);
    if(!Number.isFinite(mag)||!Number.isFinite(rate)||rate<=0||rate>.1||!(clip>0))throw Error('发散或学习率无效，更新已拒绝');
    const scale=mag>clip?clip/mag:1,t=++state.step, c1=1-Math.pow(.9,t),c2=1-Math.pow(.999,t);
    for(const k of keys){
      const a=w[k],m=state.m[k],v=state.v[k];
      for(let i=0;i<a.length;i++){
        const d=g[k][i]*scale;
        m[i]=.9*m[i]+.1*d;v[i]=.999*v[i]+.001*d*d;
        a[i]-=rate*(m[i]/c1)/(Math.sqrt(v[i]/c2)+1e-8);
      }
    }
    return {mag,scale};
  }
  return {D,H,A,F,L,T,EPS,SEED,V,letters,vocab,shapes,keys,count,zeros,map,blank,serialize,restore,rng,init,encode,decode,validIds,softmax,argmax,lossAt,linear,norm,gelu,cache,forward,metrics,backward,difference,normOf,adam};
}
const Net=createTransformer();
if(typeof module!=='undefined')module.exports={...Net,createTransformer};
