'use strict';
/* 全部资料为本项目创作的虚构设定。关键词词典、评分与规则均显式列出。 */
const Pipeline=(()=>{
  const docs=[
    ['D01','星台开放公告','现行',[
      ['星台','开放','星台在每周三至周日的 19:30 开放，21:00 闭馆。'],
      ['星台','预约','星台的预约名额每天有 12 个，在当天 09:00 放出。'],
      ['星台','设备','星台提供一架折射望远镜，禁止闪光摄影。']]],
    ['D02','星台试运行单','旧版',[
      ['星台','开放','试运行时星台周末 18:00 开放，20:00 闭馆。'],
      ['星台','预约','试运行时星台每晚只接受 6 人预约。']]],
    ['D03','潮汐馆参观须知','现行',[
      ['潮汐馆','开放','潮汐馆每天 10:00 开放，16:40 闭馆。'],
      ['潮汐馆','票价','潮汐馆的票价是每张 8 枚贝币，儿童免票。'],
      ['潮汐馆','设备','潮汐馆的潮位计每十分钟记录一次水位。']]],
    ['D04','灯塔值班簿','现行',[
      ['灯塔','开放','灯塔只在周六的 15:00 至 17:00 开放。'],
      ['灯塔','设备','灯塔的信号灯使用蓝色滤片。'],
      ['灯塔','预约','参观灯塔需要在前一天预约。']]],
    ['D05','课程手册','现行',[
      ['分词课','教室','分词课在雾岛 2 号教室进行。'],
      ['缓存课','教室','缓存课在雾岛 7 号教室进行。'],
      ['缓存课','时长','缓存课时长 35 分钟，含计时练习。']]],
    ['D06','实验课安排','现行',[
      ['注意力课','教室','注意力课在雾岛 4 号教室进行。'],
      ['注意力课','时长','注意力课时长 45 分钟，含一次遮罩实验。'],
      ['分词课','时长','分词课时长 20 分钟，包含码点练习。']]],
    ['D07','雾岛交通图注','现行',[
      ['灯塔','交通','前往灯塔请在南码头乘二号船。'],
      ['星台','交通','前往星台请在北码头乘一号船。'],
      ['潮汐馆','交通','前往潮汐馆请从南码头步行。']]]
  ];
  const aliases={'天文台':'星台','观星台':'星台','潮水馆':'潮汐馆','灯楼':'灯塔','开门':'开放','营业':'开放','几点关门':'开放','闭馆':'开放','门票':'票价','多少钱':'票价','怎么去':'交通','预定':'预约','多长':'时长','多久':'时长','在哪上':'教室','上课地点':'教室','器材':'设备'};
  const entries=docs.flatMap(([doc,title,status,rows])=>rows.map(([site,topic,text],i)=>({site,topic,text,doc,title,status,ref:doc+'.'+(i+1)})));
  const unique=a=>Array.from(new Set(a));
  const sites=unique(entries.map(r=>r.site)),topics=unique(entries.map(r=>r.topic));
  function terms(s){
    const t=s.replace(/[^\u3400-\u9fffA-Za-z0-9]/gu,'').toLowerCase();
    return [...[...sites,...topics].filter(k=>t.includes(k)),...Array.from(t).slice(1).map((c,i)=>t[i]+c)];
  }
  function chunks(size){
    const a=[];
    for(const [doc,title,status,rows] of docs){
      const all=entries.filter(e=>e.doc===doc);
      for(let i=0;i<rows.length;i+=size){
        const lines=all.slice(i,i+size),text=lines.map(l=>l.text).join('');
        a.push({doc,title,status,lines,text,key:doc+'#'+(1+i/size),words:terms(text)});
      }
    }
    return a;
  }
  function lookup(input,{size=1,k=3,syn=true,rerank=true}={}){
    if(typeof input!=='string'||!input.trim()||input.length>240||![1,2,3].includes(size)||!Number.isInteger(k)||k<1||k>8)throw Error('请填写 1–240 字的问题并检查检索参数');
    let q=input.trim();const expanded=[];
    if(syn)for(const a of Object.keys(aliases).sort((a,b)=>b.length-a.length))if(q.includes(a)){
      q=q.split(a).join(aliases[a]);expanded.push(a+' → '+aliases[a]);
    }
    const foundSites=sites.filter(x=>q.includes(x)),foundTopics=topics.filter(x=>q.includes(x));
    const qwords=terms(q),pool=chunks(size),df=new Map();
    for(const c of pool)for(const token of unique(c.words))df.set(token,1+(df.get(token)||0));
    const idf=t=>1+Math.log((pool.length+1)/((df.get(t)||0)+1));
    const vector=words=>{
      const a=new Map();for(const t of words)a.set(t,(a.get(t)||0)+idf(t));
      return {a,n:Math.sqrt(Array.from(a.values()).reduce((s,x)=>s+x*x,0))||1};
    };
    const vq=vector(qwords);
    function matches(line){return foundSites.includes(line.site)&&foundTopics.includes(line.topic);}
    for(const c of pool){
      const v=vector(c.words);let dot=0;
      for(const [term,val] of vq.a)dot+=val*(v.a.get(term)||0);
      c.score=dot/(v.n*vq.n);c.matches=c.lines.filter(matches);
      c.adjust=c.matches.length?.4+(c.status==='现行'?.2:0):0;
      c.final=c.score+(rerank?c.adjust:0);
    }
    pool.sort((a,b)=>b.score-a.score);
    pool.forEach((c,i)=>c.rank=i+1);
    const candidates=pool.filter(c=>c.score>0).slice(0,Math.max(6,k)).sort((a,b)=>b.final-a.final);
    const chosen=candidates.slice(0,k);
    const context=chosen.map(c=>'['+c.key+' · '+c.status+'] '+c.text).join('\n');
    const evidence=chosen.flatMap(c=>c.matches);
    const conflict=evidence.some((a,i)=>evidence.some((b,j)=>j!==i&&a.site===b.site&&a.topic===b.topic&&a.text!==b.text));
    const incomplete=foundSites.length!==1||foundTopics.length!==1;
    const answer=incomplete?[]:evidence;
    const why=incomplete?'需明确且唯一的对象和属性':!answer.length?'选中片段没有同时匹配对象与属性的句子':'';
    return {pool,candidates,chosen,context,answer,why,conflict,foundSites,foundTopics,expanded,
      terms:unique(qwords).map(t=>({t,df:df.get(t)||0,idf:idf(t),qtf:qwords.filter(x=>x===t).length}))};
  }
  // 工具全是无副作用的纯函数。预算为可复验的逻辑时间，无真实等待。
  const routes={'北码头':[480,570,720,1050],'南码头':[510,620,840,1080]};
  const hhmm=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
  const tools={
    calc:{cost:2,keys:['a','op','b'],call(x){
      if(![x.a,x.b].every(v=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=1e6)||!['+','-','*','/'].includes(x.op))throw Error('需要两个绝对值 ≤ 10⁶ 的有限数和四则运算符');
      if(x.op==='/'&&x.b===0)throw Error('除数不能为零');
      const value=x.op==='+'?x.a+x.b:x.op==='-'?x.a-x.b:x.op==='*'?x.a*x.b:x.a/x.b;
      if(!Number.isFinite(value))throw Error('结果超出范围');
      return {value,ref:'算式 '+x.a+' '+x.op+' '+x.b};
    }},
    ferry:{cost:12,keys:['station','after'],call(x){
      if(!Object.hasOwn(routes,x.station)||typeof x.station!=='string'||typeof x.after!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(x.after))throw Error('码头或时间无效，需要北码头/南码头和 HH:MM');
      const t=Number(x.after.slice(0,2))*60+Number(x.after.slice(3)),minute=routes[x.station].find(n=>n>=t);
      if(minute===undefined)throw Error('当日已无后续班次');
      return {value:hhmm(minute),wait:minute-t,ref:'T01 · '+x.station+' '+routes[x.station].map(hhmm).join(' / ')};
    }},
    course:{cost:18,keys:['q'],call(x){
      if(typeof x.q!=='string'||x.q.length>80||!x.q.trim())throw Error('课程问题长度须为 1–80');
      const a=lookup(x.q);
      if(!a.answer.length||!a.answer[0].site.endsWith('课'))throw Error('缺少课程资料，请改写对象和属性');
      return {value:a.answer[0].text,ref:a.answer[0].ref+' · '+a.answer[0].title};
    }}
  };
  function invoke(name,args){
    if(typeof name!=='string'||!Object.hasOwn(tools,name))throw Error('工具不在白名单');
    const t=tools[name];
    if(!args||typeof args!=='object'||Array.isArray(args)||Object.keys(args).length!==t.keys.length||!t.keys.every(k=>Object.hasOwn(args,k)))throw Error('参数字段必须恰好为 '+t.keys.join(', '));
    return t.call(args);
  }
  function loop(name,raw,{confirm=false,budget=30,retry=false,limit=3}={}){
    if(typeof raw!=='string'||raw.length>512||!Number.isInteger(budget)||budget<0||budget>100||!Number.isInteger(limit)||limit<1||limit>4)throw Error('参数过长或执行预算无效');
    const events=[],refs=[];let elapsed=0,calls=0,attempt=0,value='',args;
    const event=(phase,detail)=>events.push({phase,detail,elapsed});
    const end=status=>({status,events,refs,value,elapsed,calls});
    event('路由','模拟策略选择 '+name);
    if(!Object.hasOwn(tools,name))return end('拒绝工具');
    try{args=JSON.parse(raw);}catch{event('拒绝','JSON 无效，修正后再试');return end('参数错误');}
    if(!confirm){event('等待','尚未执行，等待本地模拟确认');return end('待确认');}
    event('确认','已允许本次本地计算');
    while(attempt++<limit){
      event('请求',name+' '+JSON.stringify(args));
      if(elapsed+tools[name].cost>budget){event('超时','本次需 '+tools[name].cost+' ms，剩余 '+(budget-elapsed)+' ms');return end('超时');}
      elapsed+=tools[name].cost;
      let res;
      try{res=invoke(name,args);calls++;event('通过并返回',JSON.stringify(res));}
      catch(e){
        event('拒绝',e.message);
        if(retry&&attempt===1&&name==='ferry'&&typeof args?.after==='string'&&/^\d:[0-5]\d$/.test(args.after)){
          args={...args,after:'0'+args.after};event('重试','仅补齐一位小时的前导零');continue;
        }
        return end('校验或资料失败');
      }
      refs.push(res.ref);
      if(name==='ferry'){
        value='下一班 '+res.value;name='calc';args={a:res.wait,op:'/',b:60};event('继续','把等候分钟换算为小时');continue;
      }
      value+=value?'，等候 '+Number(res.value.toFixed(4))+' 小时':String(res.value);
      event('终止','已取得结果');return end('完成');
    }
    event('终止','达到 '+limit+' 步上限');return end('步数上限');
  }
  return {docs,entries,aliases,terms,chunks,lookup,invoke,loop};
})();
if(typeof module!=='undefined')module.exports=Pipeline;
