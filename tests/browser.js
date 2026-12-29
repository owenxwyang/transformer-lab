'use strict';
/*
  node tests/browser.js 临时目录 full|layout|package
  通过真实鼠标、键盘、表单事件与下载回读测试隔离本地页。无第三方模块。
*/
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const {withChrome}=require('./chrome'),M=require('../src/engine'),X=require('../src/experiments'),L=require('../src/learning'),SStore=require('../src/session'),Echo=require('../model/echo');
const root=path.resolve(__dirname,'..'),index=path.join(root,'index.html');
const mode=process.argv[3]||'full',folder=process.argv[2];
if(!['full','layout','package'].includes(mode))throw Error('未知测试模式');
const report={mode,model:Echo.id,engine:process.version,actions:0,checks:0,passed:[],status:'RUNNING'};
const tag=(a,v)=>'[data-do="'+a+'"]'+(v===undefined?'':'[data-val="'+v+'"]');
const q=JSON.stringify;
async function run(c){
  const {js,send,open,shot,resize,wait,pause,scratch}=c;
  report.browser=c.version;
  const start=Date.now();
  let step='启动';report.nativeClicks=0;report.domClicks=0;
  const physical=()=>step==='分辨率与控件'&&report.nativeClicks<3||step==='首次引导和课程'||step==='冻结权重的脚本与浏览器一致性'||step==='输入边界与局部对照'&&report.nativeClicks<16;

  const verify=(flag,msg)=>{report.checks++;assert.ok(flag,msg);};
  const eq=async(expr,expected)=>{const val=await js(expr);report.checks++;assert.deepEqual(val,expected,step+' · '+expr+' · 得到 '+JSON.stringify(val)?.slice(0,150));};
  const check=async(expr)=>eq('!!('+expr+')',true);
  function section(label){if(step)report.passed.push(step);step=label;fs.writeFileSync(path.join(scratch,'progress.json'),JSON.stringify({step,actions:report.actions,ms:Date.now()-start}));}
  function clean(){verify(c.external.length===0,'检测到外部请求');verify(!c.errors.length,c.errors.join(' / ').slice(0,300));}
  const elCode=s=>'document.querySelector('+q(s)+')';
  async function click(s){
    if(!physical()&&!s.includes('import')&&!s.includes('export')&&!s.includes('csv')){
      const activated=await js('(()=>{const e='+elCode(s)+';if(!e||!e.getClientRects().length||e.disabled)return false;e.click();return true})()');
      if(!activated)throw Error(step+' 无法激活 '+s);
      report.domClicks++;report.actions++;return;
    }
    report.nativeClicks++;
    const [x,y,hit]=await js('(()=>{const b='+elCode(s)+';if(!b||b.disabled||!b.getClientRects().length)return [0,0,"invisible"];b.scrollIntoView({block:"center",inline:"nearest"});const r=b.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,k=document.elementFromPoint(x,y);return [x,y,b.contains(k)?"ok":k?.outerHTML.slice(0,90)]})()');
    if(hit!=='ok')throw Error(step+' 无法点击 '+s+' '+hit);
    await send('Input.dispatchMouseEvent',{type:'mouseMoved',x,y});
    await send('Input.dispatchMouseEvent',{type:'mousePressed',x,y,button:'left',clickCount:1});
    await send('Input.dispatchMouseEvent',{type:'mouseReleased',x,y,button:'left',clickCount:1});
    report.actions++;
  }
  const act=(a,v,prefix='')=>click(prefix+tag(a,v));
  const key=async(name,code)=>{
    for(const type of ['keyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,key:name,code:name,windowsVirtualKeyCode:code,nativeVirtualKeyCode:code,...(name==='Enter'&&type==='keyDown'?{text:'\r'}:{})});
    report.actions++;
  };
  const fill=async(s,val)=>{
    await js('(()=>{const e='+elCode(s)+';e.scrollIntoView({block:"center"});e.focus();e.select()})()');
    if(val)await send('Input.insertText',{text:val});else await key('Backspace',8);
    report.actions++;
  };
  const change=async(s,value)=>{
    const got=await js('(()=>{const b='+elCode(s)+';if(!b||b.disabled)return "DISABLED";b.value='+q(String(value))+';b.dispatchEvent(new Event("input",{bubbles:true}));b.dispatchEvent(new Event("change",{bubbles:true}));return b.value})()');
    verify(got===String(value),'控件值 '+s+'='+value+'，实际 '+got);report.actions++;
  };
  const param=(k,v)=>change('#cfg-'+k,v);
  const goto=async i=>{
    if(await js('innerWidth<950'))await act('nav');
    await act('go',i,'#rail ');await eq('S.page',i);await check('document.querySelector("h1").textContent===Course[S.page].name');
    clean();
  };
  const text=async s=>{await fill('#prompt',s);await key('Enter',13);await eq('U.text',s);};
  const close=async()=>{await key('Escape',27);await wait('!document.querySelector("dialog").open');};
  const toggle=async(k,on)=>{
    if(await js('document.getElementById("cfg-'+k+'").checked')!==on)await click('#cfg-'+k);
    await eq('S.settings.'+k,on);
  };
  async function fileAt(name){
    const f=path.join(scratch,name);
    for(let i=0;i<120&&!fs.existsSync(f);i++)await pause(30);
    verify(fs.existsSync(f),'文件未下载 '+name);return f;
  }
  async function upload(file){
    const prev=c.events.length;
    await act('import',undefined,'#popup ');
    for(let j=0;j<25&&!c.events.slice(prev).includes('fileChooser');j++)await pause(20);
    const {root:doc}=await send('DOM.getDocument',{depth:1});
    const {nodeId}=await send('DOM.querySelector',{nodeId:doc.nodeId,selector:'#file'});
    await send('DOM.setFileInputFiles',{nodeId,files:[file]});
  }
  async function layout(){
    const widths=[[1440,920],[1280,800],[1920,1080],[1024,768],[390,844],[640,450],[320,680]];
    report.resolutions=[];
    for(const [width,height] of widths){
      await resize(width,height,width===640?2:1);
      const dim={width,height,views:0,spill:0};report.resolutions.push(dim);
      for(const i of [2,0,1,3,4,5,6,7,8,9]){
        await goto(i);await act('preset',0);
        if(i===2&&width===1440)await shot('preview.png');
        if(i===5&&width===1440){await act('preset',1);await shot('overfit.png');await act('preset',0);}
        if(i===8&&width===1440)await shot('retrieval.png');
        if(i===2&&width===390)await shot('narrow.png');
        if(i===2&&width===1280)await shot('laptop.png');
        if(i===2&&width===1920)await shot('wide.png');
        if(width===1280&&[0,4,5,8,9].includes(i))await shot('bench-'+i+'.png');
        if(width===390&&[3,5,8,9].includes(i))await shot('narrow-'+i+'.png');
        if(width===640&&i===2)await shot('zoom.png');
        for(const view of [0,1,2]){
          if(view)await act('tab',view);
          const b=await js('({spill:document.documentElement.scrollWidth-document.documentElement.clientWidth,nav:document.querySelector("#rail").getBoundingClientRect().width,clipped:Array.from(document.querySelectorAll("main button:not([hidden])")).filter(e=>e.offsetWidth&&e.scrollWidth>e.clientWidth+2&&!e.closest(".overflow")).map(e=>e.textContent.slice(0,20))})');
          dim.views++;dim.spill=Math.max(dim.spill,b.spill);
          verify(!b.spill&&!b.clipped.length,'布局 '+[width,i,view]+' '+JSON.stringify(b));
          verify(width>=950?b.nav>0:b.nav===0,'侧栏模式错误');
        }
      }
      if(width===390||width===640){
        await goto(2);await text('春夏秋冬→春夏秋冬');await act('flow',1);await check('!!document.querySelector(".focus-map")');
        await check('[...document.querySelectorAll(".overflow")].some(d=>d.scrollWidth>d.clientWidth)');
        await act('flow',0);await act('pick',2,'.ports ');await act('future');await eq('U.future.early',0);
        await act('reset');await act('records',undefined,'#toolbar ');await check('document.querySelector("dialog").getBoundingClientRect().width<innerWidth');await close();
        await goto(5);await act('train');await wait('S.run.length>0');await act('pause');await act('train-reset');
      }
    }
    clean();
  }
  try{
    await open(index);
    await eq('navigator.onLine',false);await check('document.querySelectorAll("script[src]").length===13');await eq('document.location.protocol','file:');await eq('document.title','自注意力 · 看见 Transformer');
    await check('!brokenModel&&storageOK&&S.page===2&&!invalidSave');
    await eq('document.querySelector(".token-large").textContent','春');await check('U.delta.base>.999&&U.delta.post<.0021');
    report.offline=true;
    if(mode==='layout'){section('分辨率与控件');await layout();section('');return;}
    section('首次引导和课程');
    await act('tour');await eq('guide',0);
    for(let i=1;i<=4;i++){
      await act('tour-step',i,'.tour ');await eq('guide',i);
      if(i===1){await act('pick',2,'.ports ');await check('document.querySelectorAll(".port.future").length===2');}
      if(i===2)await act('mask',0,'.mask ');
      if(i===3){await act('future');await eq('U.future.early',0);}
    }
    await act('tour-step',5,'.tour ');await eq('document.querySelectorAll(".path-list article").length',10);
    await act('guide-mode',2);await eq('document.querySelectorAll(".path-list article").length',7);
    await click('.path-list input');await check('S.paths[15]');await close();
    section('冻结权重的脚本与浏览器一致性');
    await goto(2);let err=0;
    for(const z of Echo.meta.checks){
      await text(M.decode(z.ids));
      const {logits,p}=await js('(()=>{const t=context().t;return {logits:Array.from(t.next),p:Array.from(t.probs)}})()');
      err=Math.max(err,X.maxDiff(z.logits,logits),X.maxDiff(z.p,p));
    }
    report.nodeVsBrowser={prefixes:Echo.meta.checks.length,tol:1e-10,max:err};verify(err<1e-10,'Node 与浏览器不一致');
    await act('preset',0);await act('append');await eq('U.text','春夏秋冬→春');await act('probs');await eq('document.querySelectorAll("#grid-allprobs tbody tr").length',16);await close();
    await change('#model',1);await eq('S.model',1);await check('context().t.probs[2]<.8');
    await change('#model',0);await act('preset',0);
    section('输入边界与局部对照');
    await fill('#prompt','');await key('Enter',13);await check('U.message.includes("为空")&&U.text==="春夏秋冬→"');
    await fill('#prompt','1234567890');await key('Enter',13);await check('U.message.includes("超过")');
    await text('🙂');await check('document.querySelector("#inputhint").textContent.includes("UNK")');
    await js('(()=>{const t=document.querySelector("#prompt");t.dispatchEvent(new CompositionEvent("compositionstart",{bubbles:true}));t.value="春夏";t.dispatchEvent(new Event("input",{bubbles:true}))})()');
    await pause(390);await eq('U.text','🙂');
    await js('document.querySelector("#prompt").dispatchEvent(new CompositionEvent("compositionend",{bubbles:true}))');await wait('U.text==="春夏"');
    await text('春夏秋冬→');await act('layer',0);await act('head',1);await act('mask',3,'.mask ');await check('U.delta.post>.53&&U.delta.post<.55');
    await act('mask',2,'.mask ');await eq('U.mask',2);
    await act('compare-heads');await eq('document.querySelectorAll("#grid-cross tbody tr").length',4);
    await act('focus-head',2);await check('S.settings.layer===1&&S.settings.head===0');await act('head',2);await act('flow',1);
    await eq('document.querySelectorAll(".focus-map").length',2);await act('flow',0);
    await act('head',0);await act('pick',0,'.ports ');await check('U.delta===null');
    await act('pick',2,'.ports ');await act('future');await check('U.future.early===0&&U.future.late>0');
    await click('#qkvFull summary');await check('document.querySelectorAll("#qkvFull .matrix").length===3');
    await act('sort','qkv|2');await fill('#find-qkv','春');await eq('document.querySelectorAll("#grid-qkv tbody tr").length',1);
    await act('reset');clean();
    section('十个工作台、二十预设、十项挑战与三十题');
    report.stations=[];
    const answers=[[1,0,2],[1,0,2],[1,2,0],[1,0,2],[1,2,0],[1,0,2],[1,0,2],[1,2,0],[1,2,0],[1,2,0]];
    for(let i=0;i<10;i++){
      await goto(i);
      const station={i:i+1,presets:[],challenge:false,quiz:0};report.stations.push(station);
      const signatures=[];
      for(let j=0;j<2;j++){
        await act('preset',j);
        await eq('S.presets[S.page]',j);
        signatures.push(await js('document.querySelector("main").innerText+Array.from(document.querySelectorAll("main input,main textarea")).map(d=>d.value).join("|")'));
        station.presets.push(await js('Course[S.page].presets['+j+']'));
        if(i===0)await check('U.codec.equal');
        if(i===1)await check('U.emb.diff>0');
        if(i===4)await check('U.grad.error<1e-6');
        if(i===5)await check('document.querySelector(".chart svg")');
        if(i===6)await check('Math.abs(U.sample.mass-1)<1e-10');
        if(i===7){await act('kv');await wait('!!U.kv');await check('U.kv.same&&U.kv.max<1e-10');await act('kv-reset');await check('!U.kv');}
        if(i===8)await check(j?'U.rag.answer.length===0':'U.rag.conflict');
        if(i===9){await click('#agent button[type=submit],#agent .primary');await act('approve');await eq('U.agent.status',j?'校验或资料失败':'完成');}
      }
      verify(signatures[0]!==signatures[1],'预设无区别 '+i);
      await act('tab',1);await click('main details summary');await check('document.querySelector("pre.source").textContent.length>30');
      await act('tab',2);await act('challenge');await check('armed&&tab===0');
      if(i!==9)await act('preset',0);
      switch(i){
        case 0:
          await param('merge',2);await click('#codec button[type=submit]');await act('piece',1,'.piece-list ');await eq('U.piece',1);
          await fill('#source','A𠮷🙂 你好\n<结束>');await click('#codec button[type=submit]');await check('U.codec.equal&&U.source.includes("\\n")');
          await act('preset',0);break;
        case 1:
          await act('pick',0,'.tiles ');await param('compare',2);await eq('U.emb.same',true);break;
        case 2:
          await act('judge');await check('!U.pass');await act('pick',2,'.ports ');await act('future');break;
        case 3:
          for(const n of [1,2,3]){await param('intervene',n);await check('U.model.delta>0');}
          await act('params');await param('weight',4);await check('document.querySelector("#paramTable").open');break;
        case 4:
          for(const n of [0,6,3]){await param('grad',n);await check('U.grad.error<1e-6');}await param('lr',4);await param('gradLevel',7);break;
        case 5:{
          await act('jump-train');await act('train');await wait('S.checkpoint?.step>=4');await act('pause');
          const n=await js('S.checkpoint.step');await pause(180);await eq('S.checkpoint.step',n);
          await act('train');await wait('S.checkpoint.step>'+n);await act('pause');
          report.trainSteps=await js('S.checkpoint.step');
          await eq('U.gradMag.via','Worker');
          const expected=L.trainer(),dataset=L.data();
          for(let a=0;a<report.trainSteps;a++)L.step(expected,dataset.train,8,.004);
          const stamp=await js('Learn.stamp(M.serialize(Learn.resume(S.checkpoint).w))');
          const browserW=M.restore(await js('S.checkpoint.w'));
          report.training={via:'Worker',steps:report.trainSteps,stamp,max:Math.max(...M.keys.map(key=>X.maxDiff(expected.w[key],browserW[key])))};
          verify(report.training.max<1e-10,'训练 Worker 与 Node 的步数对照失败');
          await act('train-reset');await eq('S.checkpoint',null);await act('train-undo');await eq('S.checkpoint.step',report.trainSteps);break;
        }
        case 6:
          await toggle('greedy',false);await param('temp',4);await param('k',3);await param('p',1);await act('seed');await check('U.sample.count===3');break;
        case 7:
          await act('kv');await wait('!!U.kv');report.kv=await js('({max:U.kv.max,repeats:U.kv.repeats,same:U.kv.same,rows:U.kv.rows.map(({n,ms,kvMs,bytes,diff})=>({n,ms,kvMs,bytes,diff}))})');
          await eq('U.kv.via','Worker');
          await js('document.getElementById("toast").hidden=true;document.querySelector("#grid-kv").closest("section").scrollIntoView({block:"center"});document.activeElement.blur()');
          await shot('cache.png');break;
        case 8:
          await act('preset',1);await toggle('syn',true);await check('U.rag.conflict');
          await param('size',2);await param('top',1);await check('U.rag.answer.length===1');await act('cite','D01.1');await close();
          await param('top',3);await toggle('rerank',false);await fill('#question','星台的票价是多少？');await click('#rag .primary');await check('U.rag.answer.length===0&&U.rag.chosen.length>0');break;
        case 9:
          await act('preset',1);await toggle('retry',true);await click('#agent .primary');await check('U.agent.calls===0');await act('approve');await check('U.agent.calls===2');break;
      }
      await act('judge');await check('S.done[S.page]&&U.pass');station.challenge=true;
      await act('mark');await act('tab',2);
      for(let j=0;j<3;j++){
        const id=i*3+j,v=answers[i][j];await act('answer',id+'|'+((v+1)%3));await check('S.mistakes['+id+']');
        await act('answer',id+'|'+v);await check('document.querySelectorAll(".options .correct").length==='+ (j+1));station.quiz++;
      }
      clean();
    }
    await check('doneCount()===10&&totalCorrect()===30&&S.mistakes.every(Boolean)&&S.snapshots.length===10');
    section('训练权重切换与持久化');
    await goto(5);await act('adopt');await eq('S.model',2);
    const digest=await js('Learn.stamp(M.serialize(context().w))');verify(digest!==Echo.id,'未切换模型');
    await js('location.reload()');await pause(120);await wait('document.readyState==="complete"&&!!document.querySelector(".token-large")');
    await eq('Learn.stamp(M.serialize(context().w))',digest);await check('S.model===2&&doneCount()===10&&totalCorrect()===30');
    await change('#model',0);
    section('工具失败、超时与确认');
    await goto(9);await act('preset',0);await click('#agent .primary');await act('deny');await eq('U.agent.calls',0);
    await param('budget',1);await click('#agent .primary');await act('approve');await eq('U.agent.status','超时');
    await param('budget',30);await param('limit',1);await click('#agent .primary');await act('approve');await eq('U.agent.status','步数上限');
    await param('tool',1);await act('tool-bad');await click('#agent .primary');await act('approve');await eq('U.agent.status','校验或资料失败');
    await param('tool',2);await click('#agent .primary');await act('approve');await check('U.agent.value.includes("7")');
    await act('tool-bad');await click('#agent .primary');await act('approve');await eq('U.agent.status','校验或资料失败');
    await fill('#args','{not JSON');await click('#agent .primary');await eq('U.agent.status','参数错误');
    section('CSV、JSON 与隐私');
    await goto(5);await act('csv','baselines');
    const csv=fs.readFileSync(await fileAt('echo4-baselines.csv'),'utf8');
    verify(csv.startsWith('\ufeff"数据"')&&csv.includes('"留出","Echo-4","600"')&&csv.split('\r\n').length===11,'CSV 回读异常');
    await goto(2);await text('离线私测甲');await act('mark');
    await check('!location.href.includes("私测")&&!location.search&&!location.hash&&!localStorage.getItem(storageKey).includes("私测")');
    await act('records',undefined,'#toolbar ');await act('export');
    const file=await fileAt('echo4-experiments.json'),raw=fs.readFileSync(file,'utf8');
    verify(!raw.includes('离线私测甲')&&!raw.includes('not JSON'),'分享文件泄露输入');
    const checked=SStore.unpack(raw);verify(checked.answers.length===30&&checked.snapshots.length===11&&checked.done.every(Boolean),'导出不完整');
    report.export={bytes:Buffer.byteLength(raw),snapshots:checked.snapshots.length,csvLines:10};
    await act('clear-start');await act('clear');await eq('doneCount()',0);
    await act('records',undefined,'#toolbar ');await upload(file);await wait('doneCount()===10&&!document.querySelector("dialog").open');
    await check('U.text!=="离线私测甲"&&S.checkpoint&&totalCorrect()===30');
    const bad=path.join(scratch,'broken.json');fs.writeFileSync(bad,raw.slice(0,-5));
    await act('records',undefined,'#toolbar ');await upload(bad);await wait('document.querySelector("#modalTitle").textContent.includes("导入未完成")');
    await eq('doneCount()',10);await close();clean();
    await act('records',undefined,'#toolbar ');await act('replay',0);await check('S.page===2&&U.text==="春夏秋冬→"');
    await act('records',undefined,'#toolbar ');await act('review',0);await eq('tab',2);await eq('S.page',0);
    await goto(2);await act('preset',0);
    section('禁用存储、损坏记录与权重');

    await send('Page.addScriptToEvaluateOnNewDocument',{source:'Object.defineProperty(window,"localStorage",{get(){throw new DOMException("Blocked","SecurityError")}});Object.defineProperty(window,"Worker",{value:undefined})'})
      .then(r=>{report.storageHook=r.identifier;});
    await open(index);await check('!storageOK&&document.getElementById("notice").innerText.includes("禁用")');await act('append');
    await goto(7);await act('kv');await wait('!!U.kv');await check('U.kv.same');await eq('U.kv.via','分片');await goto(1);await act('tab',2);await act('answer','3|1');await eq('totalCorrect()',1);
    await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:report.storageHook});delete report.storageHook;

    await send('Page.addScriptToEvaluateOnNewDocument',{source:'localStorage.setItem("echo4.lens.session.v1","broken")'}).then(r=>{report.dataHook=r.identifier;});
    await open(index);await check('invalidSave&&document.getElementById("notice").innerText.includes("损坏")');
    await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:report.dataHook});delete report.dataHook;
    await act('clear-invalid');await act('clear');await check('!invalidSave&&S.page===2');
    const sub=fs.mkdtempSync(path.join(scratch,'damaged-'));
    fs.cpSync(path.join(root,'src'),path.join(sub,'src'),{recursive:true});
    fs.copyFileSync(index,path.join(sub,'index.html'));fs.mkdirSync(path.join(sub,'model'));
    fs.writeFileSync(path.join(sub,'model','echo.js'),fs.readFileSync(path.join(root,'model','echo.js'),'utf8').replace(Echo.id,'00000000'));
    await open(path.join(sub,'index.html'));await check('brokenModel&&S.model===1&&document.getElementById("notice").innerText.includes("校验失败")');
    await text('ABCD→');await check('context().t.probs.every(Number.isFinite)');clean();
    if(mode==='package'){
      section('空目录复建页面实际启动');
      if(!process.argv[4])throw Error('package 模式需要指定复建的运行目录');
      await open(path.resolve(process.argv[4],'index.html'));
      await check('!brokenModel&&navigator.onLine===false');
      await goto(2);await change('#model',0);await act('preset',0);
      await eq('Echo.id',Echo.id);await eq('document.querySelector(".token-large").textContent','春');
      for(let i=0;i<4;i++)await act('append');
      await eq('U.text','春夏秋冬→春夏秋冬');await eq('context().pred',1);
      await goto(7);await act('preset',0);await act('kv');await wait('!!U.kv');await check('U.kv.same&&U.kv.max<1e-10');
      await goto(8);await act('preset',0);await check('U.rag.conflict&&U.rag.answer.length===2');
      await goto(9);await act('preset',1);await toggle('retry',true);await click('#agent .primary');await act('approve');await eq('U.agent.status','完成');
      report.rebuilt={model:Echo.id,generated:4,end:true,cache:true,conflictingSources:2,toolRecovery:true};
      clean();
    }
    section('');
  }catch(e){
    report.status='FAIL';report.failedStep=step;report.message=e.message.slice(0,380);await shot('failure.png').catch(()=>{});throw e;
  }finally{
    report.elapsedMs=Date.now()-start;report.runtimeErrors=c.errors.length;report.externalRequests=c.external.length;
    if(report.status!=='FAIL')report.status='PASS';
    fs.writeFileSync(path.join(scratch,'report.json'),JSON.stringify(report,null,2)+'\n');
  }
}
withChrome(folder,run).then(()=>console.log(JSON.stringify({mode,actions:report.actions,checks:report.checks,passed:report.passed.length,status:report.status}))).catch(e=>{console.error(report.failedStep||'启动',e.message.slice(0,500));process.exitCode=1;});
