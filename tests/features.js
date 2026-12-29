'use strict';
const assert=require('node:assert/strict');
const M=require('../src/engine'),L=require('../src/learning'),C=require('../src/codec'),X=require('../src/experiments'),P=require('../src/pipeline'),S=require('../src/session');
const w=L.model(require('../model/echo'));
const fixtures=['','春夏秋冬→','ABC D','𠮷野家','  空 格  ','\nA\r\n\tB','🙂','👨‍👩‍👦','e\u0301','<未知><结束>','汉A 𠮷\n🌙<结束>'];
let roundtrips=0;
for(const protect of [false,true])for(const limit of [0,2,12]){
  const table=C.train('回声回声回声\nAA AA 🙂🙂 <结束>𠮷',limit,protect);
  for(const s of fixtures){
    const units=C.encode(s,table);assert.equal(C.decode(units,table),s);
    assert.equal(C.bytes(s),Buffer.byteLength(s));
    let ch=0,b=0;
    for(const t of units){
      assert.equal(t.cp,ch);assert.equal(t.offset,b);
      assert.equal(Buffer.from(s).subarray(b,b+t.width).toString(),t.text);
      ch+=t.chars;b+=t.width;
    }
    assert.equal(ch,Array.from(s).length);assert.equal(b,C.bytes(s));roundtrips++;
  }
}
assert.equal(C.bytes('春A𠮷🙂'),12);
assert.deepEqual(C.train('aaaa',1,false).merges,[{a:'a',b:'a',n:3,id:1,length:2}]);
assert.equal(C.train('ABABxyxy',1).merges[0].a,'A');
assert.equal(C.encode('<结束>',C.train('A',0,true)).length,1);
assert.notEqual(M.encode('<结束>').length,1);
assert.equal(M.encode('𠮷')[0],0);assert.throws(()=>C.train('',2));
assert.throws(()=>C.train('a'.repeat(2049),2));
const current=L.task(M.encode('ABCD←D'));assert.equal(current.target,M.encode('C')[0]);assert.ok(current.correct);
assert.equal(L.task(M.encode('ABCD→BA')).correct,false);
assert.equal(L.task([0]),null);
assert.equal(X.distribution([1,1,1],1,3,.1,true).out[0],1);
for(const a of [[-1,1,1],[1,2,1],[1,0,1],[2,1,0],[Infinity,1,1],[0,1,2]])assert.throws(()=>X.distribution([1],...a));
for(const k of [1,2,16])for(const p of [.01,.25,.75,1])for(const temp of [0,.5,1,8]){
  const d=X.distribution(M.forward(w,[2,3,4,5,14]).next,temp,k,p);
  for(const s of [d.base,d.hot,d.top,d.out])assert.ok(Math.abs(s.reduce((a,b)=>a+b)-1)<1e-12);
  assert.ok(d.bound<=k&&d.bound>=1);
  if(d.bound>1)assert.ok(d.cum[d.rank[d.bound-2]]<p);
}
assert.throws(()=>X.compare(w,[],5));
assert.throws(()=>X.compare(w,[3],0));
assert.throws(()=>X.future(w,[3],0));
const q=P.lookup('星台几点开放？');
assert.equal(q.conflict,true);assert.equal(q.answer[0].ref,'D01.1');assert.ok(q.context.includes(q.answer[0].text));
assert.equal(P.lookup('星台几点开放？',{k:1}).conflict,false);
assert.equal(P.lookup('天文台开门吗',{syn:false}).answer.length,0);
assert.ok(P.lookup('天文台开门吗',{syn:true}).answer.length);
assert.equal(P.lookup('气象站的温度').chosen.length,0);
assert.equal(P.lookup('星台的票价是多少？').answer.length,0);
assert.equal(P.lookup('星台灯塔开放时间？').answer.length,0);
assert.equal(P.lookup('缓存课时长').answer[0].ref,'D05.3');
assert.equal(P.entries.length,20);
for(const size of [1,2,3])for(const k of [1,3,8])for(const rerank of [true,false]){
  const z=P.lookup('星台开放',{size,k,rerank});
  assert.ok(z.chosen.length<=k);
  assert.deepEqual(z.pool.flatMap(x=>x.lines.map(y=>y.ref)).sort(),P.entries.map(y=>y.ref).sort());
  assert.ok(z.answer.every(x=>z.context.includes(x.text)&&x.site==='星台'&&x.topic==='开放'));
  assert.ok(z.chosen.every((c,i)=>c.score>0&&c.score<=1+1e-12&&(i===0||c.final<=z.chosen[i-1].final)));
}
for(const s of ['','   ','x'.repeat(241)])assert.throws(()=>P.lookup(s));
const raw='{"station":"北码头","after":"8:20"}',run=(r={})=>P.loop('ferry',raw,{confirm:true,retry:true,...r});
assert.equal(run().status,'完成');assert.equal(run().calls,2);assert.equal(run().elapsed,26);assert.ok(run().value.includes('09:30'));
assert.equal(run({confirm:false}).calls,0);assert.equal(run({retry:false}).status,'校验或资料失败');
assert.equal(run({budget:25}).status,'超时');assert.equal(run({budget:1}).calls,0);
assert.equal(run({limit:2}).status,'步数上限');
assert.equal(P.loop('calc','{',{confirm:true}).status,'参数错误');
for(const name of ['network','constructor','__proto__','exec'])assert.equal(P.loop(name,'{}',{confirm:true}).status,'拒绝工具');
for(const x of [{a:1,op:'/',b:0},{a:'1',op:'+',b:1},{a:1,b:0,op:'+',extra:true},{a:1,b:0,op:'pow'},{a:Infinity,op:'-',b:1},null,[],JSON.parse('{"a":1,"b":0,"op":"+","__proto__":{}}')])assert.throws(()=>P.invoke('calc',x));
assert.throws(()=>P.invoke('ferry',{station:'北码头',after:'23:00'}));assert.throws(()=>P.invoke('course',{q:'语言课教室'}));
assert.equal(P.invoke('course',{q:'分词课教室'}).value,'分词课在雾岛 2 号教室进行。');
assert.equal(P.invoke('calc',{a:6,b:7,op:'*'}).value,42);
const s=S.initial();assert.deepEqual(S.unpack(S.pack(s)),s);
assert.throws(()=>S.unpack('{"bad":1}'));assert.throws(()=>S.unpack('!'));assert.throws(()=>S.unpack('x'.repeat(1400001)));
assert.throws(()=>S.unpack(S.pack({...s,raw:'私密的自由输入'})));
assert.throws(()=>S.unpack(S.pack({...s,settings:{...s.settings,p:3}})));
assert.throws(()=>S.unpack(S.pack({...s,model:2})));
const t=L.trainer();s.checkpoint=L.checkpoint(t);assert.deepEqual(S.unpack(S.pack(s)),s);
s.checkpoint.v.E[0]=-1;assert.throws(()=>S.unpack(S.pack(s)));
assert.equal(S.csv([['云,海','"双引"','\n换行','  =2+2','@cmd','+1','-3',-2]]),'\ufeff"云,海","""双引""","\n换行","\'  =2+2","\'@cmd","\'+1","\'-3","-2"\r\n');
console.log(JSON.stringify({status:'PASS',roundtrips,distributions:48,retrievalConfigs:18,
  coverage:['codec offsets','special tokens','support','cutoff','KV limits','conflict','no evidence','tool allowlist','retry','budget','consent','checkpoint','session','CSV']}));
