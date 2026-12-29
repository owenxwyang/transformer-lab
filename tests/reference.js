'use strict';
// 独立、慢速、嵌套数组实现。不导入模型代码，不使用主程序矩阵操作。
const seq=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const sum=a=>a.reduce((s,v)=>v+s,0);
const inner=(u,v)=>sum(u.map((x,j)=>x*v[j]));
const plus=(a,b)=>a.map((r,i)=>r.map((x,j)=>x+b[i][j]));
const soft=a=>{const hi=Math.max(...a),p=a.map(x=>Math.exp(x-hi));return p.map(x=>x/sum(p));};
function reference(w,ids){
  const n=ids.length,history=[];
  function project(u,name,m=16,bias){
    const col=seq(m,j=>seq(u[0].length,i=>w[name][i*m+j]));
    return u.map(x=>col.map((c,j)=>inner(x,c)+(bias?w[bias][j]:0)));
  }
  const norm=(a,g,b)=>a.map(r=>{
    const mu=sum(r)/16,center=r.map(x=>x-mu);
    const stdev=Math.sqrt(inner(center,center)/16+.00001);
    return center.map((x,j)=>x/stdev*w[g][j]+w[b][j]);
  });
  let h=ids.map((id,i)=>seq(16,j=>w.E[id*16+j]+w.P[i*16+j]));
  for(const z of ['0','1']){
    const inp=norm(h,z+'g1',z+'b1'),q=project(inp,z+'Q'),k=project(inp,z+'K'),v=project(inp,z+'V');
    const heads=seq(2,j=>{
      const part=r=>r.slice(j*8,j*8+8);
      const probs=q.map((u,i)=>soft(k.map((a,t)=>t>i?-Infinity:inner(part(u),part(a))/Math.sqrt(8))));
      const out=probs.map(p=>seq(8,c=>inner(p,v.map(r=>r[j*8+c]))));
      return {probs,out};
    });
    const att=project(seq(n,i=>heads.flatMap(x=>x.out[i])),z+'O');
    const r=plus(h,att),mid=norm(r,z+'g2',z+'b2');
    const act=project(mid,z+'U',32,z+'u').map(row=>row.map(x=>x*(1+Math.tanh(Math.sqrt(2/Math.PI)*(x+.044715*x**3)))/2));
    h=plus(r,project(act,z+'W',16,z+'w'));
    history.push({p:heads.flatMap(x=>x.probs.flat()),h:h.flat()});
  }
  const logits=project(norm(h,'g','b'),'Y',16,'y');
  return {logits,history,probs:logits.map(soft)};
}
function loss(w,ids,ys){
  const m=reference(w,ids);
  const ce=ys.map((y,i)=>y===-1?null:-Math.log(m.probs[i][y])).filter(x=>x!==null);
  return sum(ce)/ce.length;
}
module.exports={reference,loss};
