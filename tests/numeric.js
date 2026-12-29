'use strict';
const assert=require('node:assert/strict');
const M=require('../src/engine'),L=require('../src/learning'),X=require('../src/experiments'),R=require('./reference');
const Echo=require('../model/echo'),w=L.model(Echo),sets=L.data();
const tol={forward:1e-10,grad:2e-7,cache:1e-10,sequence:0,softmax:1e-12,sampling:.008,hand:1e-12};
const err=Object.fromEntries(Object.keys(tol).map(k=>[k,0]));
const n={};
function test(k,a,b){const v=X.maxDiff(a,b);assert.ok(v<=tol[k],k+' '+v);err[k]=Math.max(err[k],v);n[k]=(n[k]||0)+a.length;}
const checkpoints=[M.init(),w];
for(const net of checkpoints){
  for(const ids of [[0],[2],[3,2,4],[2,2,14,0,15],...Echo.meta.checks.map(r=>r.ids),...sets.test.slice(0,12).map(r=>r.ids)]){
    const alt=R.reference(net,ids),t=M.forward(net,ids);
    test('forward',alt.logits.flat(),t.logits);
    test('forward',alt.probs.at(-1),t.probs);
    for(const [l,u] of alt.history.entries()){
      test('forward',u.p,t.layers[l].p);test('forward',u.h,t.layers[l].out);
    }
    const c=M.cache();
    for(let i=0;i<ids.length;i++){
      const r=M.forward(net,[ids[i]],{},c);
      test('cache',r.next,alt.logits[i]);
      test('sequence',[M.argmax(r.next)],[M.argmax(alt.logits[i])]);
      const bytes=c.layers.reduce((s,x)=>s+x.k.byteLength+x.v.byteLength,0);
      assert.equal(bytes,(i+1)*512);
    }
    const both=X.compare(net,ids,5);
    for(const r of both.rows){test('cache',r.a,r.b);test('sequence',[r.full],[r.cached]);}
    if(ids.length>1)assert.equal(X.future(net,ids,Math.floor((ids.length-1)/2)).early,0);
    for(const x of t.layers)for(let h=0;h<2;h++)for(let i=0;i<ids.length;i++){
      const p=X.row(x.p,h*ids.length+i,ids.length);
      assert.equal(p.slice(i+1).some(x=>x!==0),false);
      test('softmax',[p.reduce((a,b)=>a+b,0)],[1]);
    }
  }
  const s=sets.valid[17],a=M.forward(net,s.ids),b=M.backward(net,a,s.targets);
  for(const [index,k] of M.keys.entries()){
    const g=b.g[k],h=1e-5;
    for(const j of new Set([M.argmax(g.map(Math.abs)),(index*109+13)%g.length,Math.floor(g.length/2)])){
      const plus={...net,[k]:net[k].slice()},minus={...net,[k]:net[k].slice()};
      plus[k][j]+=h;minus[k][j]-=h;
      const fd=(R.loss(plus,s.ids,s.targets)-R.loss(minus,s.ids,s.targets))/(2*h);
      test('grad',[g[j]],[fd]);
    }
  }
}
test('softmax',M.softmax([-1e200,1e200,1e200]),[0,.5,.5]);
test('softmax',M.softmax([10000,10001]),[1/(1+Math.E),Math.E/(1+Math.E)]);
test('softmax',M.softmax([Infinity,0,Infinity]),[.5,0,.5]);
test('softmax',M.softmax([-10000,-10000,-Infinity]),[.5,.5,0]);
assert.throws(()=>M.softmax([-Infinity,-Infinity]));
assert.throws(()=>M.softmax([NaN,2]));
test('hand',M.linear([1,2,-1,0],[1,2,3,4],2,2,2),[7,10,-1,-2]);
test('hand',M.linear(M.softmax([Math.log(3),0]),[2,0,0,4],1,2,2),[1.5,1]);
test('hand',M.softmax([0,Math.log(3)]).map((v,i)=>v-+(i===1)),[.25,-.25]);
test('hand',M.linear([.25,-.25],[1,2,3,4],1,2,2),[-.5,-.5]);
for(const [z,temp,k,p,exact] of [
  [[Math.log(5),Math.log(3),Math.log(2)],1,3,.75,[.625,.375,0]],
  [[0,0,0,0],2,3,1,[1/3,1/3,1/3,0]],[[4,4,-1],0,2,.9,[1,0,0]],[[1,2,3],1e-320,3,1,[0,0,1]]]){
  const d=X.distribution(z,temp,k,p);
  test('softmax',d.out,exact);
  const a=X.frequency(d,4271,50000);test('sampling',a.hist.map(v=>v/50000),exact);
  assert.deepEqual(a,X.frequency(d,4271,50000));
}
for(const {ids,p,logits} of Echo.meta.checks){
  const t=M.forward(w,ids);test('forward',t.next,logits);test('forward',t.probs,p);
}
assert.equal(M.count,5024);
assert.throws(()=>M.forward(w,[]));
assert.throws(()=>M.forward(w,Array(10).fill(3)));
assert.throws(()=>M.forward(w,[99]));
const c=M.cache();M.forward(w,[2],{},c);assert.throws(()=>M.forward(M.init(),[3],{},c));
assert.throws(()=>M.forward(w,Array(9).fill(2),{},c));
const changed=M.forward(w,[2,3,4,5,14],{layer:1,head:0,blockKey:0});
assert.equal(changed.layers[1].p[20],0);assert.ok(changed.probs[2]<.01);
const zero=M.forward(w,[2,3,4,5,14],{offLayer:1,offHead:0});
assert.equal(zero.layers[1].cat.slice(64,72).every(x=>x===0),true);
for(const [opts,k] of [[{noPos:true},'embedding'],[{noRes:0},'next']]){
  const ids=[2,3,4,5,14];
  assert.ok(X.maxDiff(M.forward(w,ids,opts)[k],M.forward(w,ids)[k])>0);
}
const cases=Object.values(sets).map(rows=>new Set(rows.map(r=>r.template)));
for(let j=0;j<cases.length;j++)for(let i=0;i<j;i++)assert.ok(!Array.from(cases[i]).some(k=>cases[j].has(k)));
const all=Object.values(sets).flat();assert.equal(new Set(all.map(x=>x.ids.slice(0,5).join(','))).size,all.length);
const base=L.bigram(sets.train);
for(const [k,set] of Object.entries(sets)){
  for(const metrics of Object.values(Echo.meta.results[k]))for(const key of ['acc','body','exact'])assert.ok(metrics[key]>=0&&metrics[key]<=1);
  assert.deepEqual(L.score(w,set),Echo.meta.results[k].trained);
  assert.deepEqual(L.score(null,set,base),Echo.meta.results[k].bigram);
  assert.deepEqual(L.score(M.init(),set),Echo.meta.results[k].initial);
}
let correct=0;
for(const s of sets.test){
  const r=X.decodeRun(w,s.ids.slice(0,5),5,true);
  if(String(r.tokens)===String(s.targets.slice(4)))correct++;
}
assert.equal(correct,600);
const a=L.trainer();L.step(a,sets.train);
const b=L.resume(L.checkpoint(a));L.step(a,sets.train);L.step(b,sets.train);
assert.deepEqual(L.checkpoint(a),L.checkpoint(b));
assert.throws(()=>L.model({...Echo,id:'bad'}));
assert.throws(()=>M.restore({...Echo.w,E:[0]}));
assert.throws(()=>M.restore({...Echo.w,Y:Echo.w.Y.map(()=>NaN)}));
assert.throws(()=>L.resume({...L.checkpoint(a),step:-1}));
assert.throws(()=>L.step(a,sets.train,3,Infinity));
const g=M.blank();g.y[0]=NaN;assert.throws(()=>M.adam(w,g,a.opt,.01));
assert.match(L.warning([3,3,3,3,3,3]),/没有/);assert.match(L.warning([1,Infinity]),/发散/);
assert.ok(Echo.meta.overfit.at(-1).valid.loss>Echo.meta.overfit[1].valid.loss);
assert.equal(L.stamp(M.serialize(w)),Echo.id);
console.log(JSON.stringify({node:process.version,model:Echo.id,limits:tol,maxAbsolute:err,scalars:n,freeRunning:{correct,n:sets.test.length},split:cases.map(x=>x.size),status:'PASS'},null,2));
