'use strict';
const storageKey='echo4.lens.session.v1';
let S=Session.initial(),storageOK=true,invalidSave=false,brokenModel=false,trainedWeights,initWeights=M.init();
try{trainedWeights=L.model(Echo);}catch{brokenModel=true;trainedWeights=initWeights;}
let checkpointWeights=null,checkpointRef=null;
try{
  const raw=localStorage.getItem(storageKey);
  if(raw){try{S=Session.unpack(raw);}catch{invalidSave=true;}}
}catch{storageOK=false;}
if(brokenModel&&S.model===0)S.model=1;
function save(){
  if(!storageOK||invalidSave)return;
  try{localStorage.setItem(storageKey,Session.pack(S));}
  catch{storageOK=false;notice();}
}
function notice(){
  $('notice').innerHTML=(brokenModel?note('权重校验失败。已隔离损坏的权重，随机初始化仍可探索。请从完整离线包恢复 model/echo.js 后重新打开。','bad'):'')+
    (invalidSave?note('学习记录损坏，已保留原件并暂停写入。可导入备份或'+btn('clear-invalid','从空记录开始','','link')+'。','warn'):'')+
    (!storageOK?note('当前浏览器禁用了本地存储。本次学习照常进行，请从「记录」导出备份。','warn'):'');
}
let timerToast;
function toast(s){
  const t=$('toast');clearTimeout(timerToast);t.textContent=s;t.hidden=false;timerToast=setTimeout(()=>{t.hidden=true;},3300);
}
const sampleText=[
  ['星海星海 星海星海\n海风海风','星海星海 海风'],
  ['AI AI 你好\n你好🙂🙂<结束>','AI 𠮷🙂\n你好<结束>']
];
const questions=['星台几点开放？','天文台什么时候开门？'];
let sharedText='',tab=0,guide=-1,armed=false,job=null,undoImport=null,pathView='quick',lastDialogFocus=null;
let liveTimer,composition=false;
function makeU(){
  const i=S.presets[S.page],preset=Course[S.page].input?.[i];
  const text=preset?sharedText||preset:'春夏秋冬→';
  return {text,index:S.page===1&&!sharedText?(i?2:0):Array.from(text).length-1,mask:0,custom:!!preset&&text!==preset,
    source:sampleText[i][1],corpus:sampleText[i][0],piece:0,
    question:questions[i],args:i===1&&S.settings.tool===0?'{"station":"北码头","after":"8:20"}':ToolExamples[S.settings.tool],plot:0};
}
let U=makeU();
function resetSettings(page,i){
  const a=S.settings;
  const values=[
    {merge:i?8:5,special:true},
    {compare:i?0:2,rep:2},
    {layer:1,head:0,both:false,flow:0},
    {block:i?0:1,head:0,intervene:i?3:0,act:i?0:12},
    {grad:i?5:0,lr:i?3:2},
    {miniSize:S.checkpoint?a.miniSize:i,miniRate:S.checkpoint?a.miniRate:i?3:2,miniBatch:S.checkpoint?a.miniBatch:i?4:8},
    {temp:i?4:1,k:i?6:16,p:i?.92:1,greedy:!i,seed:42,samples:1000},
    {steps:5},
    {size:1,top:3,syn:!i,rerank:true},
    {tool:0,budget:30,retry:false,limit:3}
  ];
  Object.assign(a,values[page]);
}
function weights(){
  if(S.model===2&&S.checkpoint){
    if(checkpointRef!==S.checkpoint){checkpointWeights=M.restore(S.checkpoint.w);checkpointRef=S.checkpoint;}
    return checkpointWeights;
  }
  return S.model===1?initWeights:trainedWeights;
}
function context(){
  const ids=M.encode(U.text),w=weights(),t=M.forward(w,ids);
  const i=clamp(U.index,0,ids.length-1);
  return {ids,t,i,w,task:L.task(ids),pred:M.argmax(t.probs)};
}
function halt(){
  clearTimeout(liveTimer);
  if(job){job();job=null;}
  if(U.running){U.running=false;save();}
  U.pending=false;
}
function setPreset(i){
  halt();S.presets[S.page]=i;
  resetSettings(S.page,i);sharedText='';U=makeU();
  if(S.page===1)U.index=i?2:0;
  if(S.page===3)U.weight=i?1:0;
  tableState.clear();
}
function linkTo(page,lesson=0){
  halt();closeModal();navClose();armed=false;tab=lesson;guide=-1;
  S.page=page;U=makeU();tableState.clear();render({top:true,main:true});
}
function correctCount(page){
  return Course[page].quiz.filter((q,i)=>S.answers[page*3+i]===q[2]).length;
}
const doneCount=()=>S.done.filter(Boolean).length;
const totalCorrect=()=>Course.reduce((s,_,i)=>s+correctCount(i),0);
function side(){
  return '<div class="brand"><svg width="35" height="37" viewBox="0 0 40 42" aria-hidden="true"><path fill="#53dfc1" d="M20 1 39 11 20 21 1 11Z"/><path fill="#a2fae6" d="M20 8 26 11 20 14 14 11Z"/><path d="M2 20 20 30 38 20" stroke="#60c4c3" fill="none" stroke-width="4.2"/><path d="M2 29 20 39 38 29" stroke="#9a9afa" fill="none" stroke-width="4.2"/></svg><div><b>看见</b><strong>Transformer</strong></div>'+iconBtn('nav-close','close','关闭菜单','','mobile')+'</div>'+
  '<nav aria-label="十个实验工作台">'+Course.map((p,i)=>
    ([0,4,8].includes(i)?'<div class="nav-label">'+({0:'表示与网络',4:'学习与推理',8:'应用与边界'})[i]+'</div>':'')+
    btn('go',ic(p.icon,18)+'<span>'+p.name+'</span><small>'+(S.done[i]?ic('check',14):pad(i+1))+'</small>',i,'nav-item '+(i===S.page?'active':''),i===S.page?'aria-current="page"':'')).join('')+
    '</nav><div class="rail-foot">'+btn('records','<span>学习进度</span><b>'+doneCount()+' / 10</b><span class="track"><i style="width:'+doneCount()*10+'%"></i></span><small>挑战完成数 · 测验答对 '+totalCorrect()+' / 30</small>','','prog')+
    btn('about',ic('help')+' 实验说明与来源','','nav-about')+'</div>';
}
function toolbar(){
  return iconBtn('nav','menu','打开工作台菜单','','mobile')+
    '<div class="model-pill">'+ic('cpu',19)+'<strong>Echo-4</strong><select aria-label="选择实际计算模型" id="model" data-param="model">'+modelNames.map((name,i)=>'<option value="'+i+'" '+(S.model===i?'selected':'')+' '+(i===2&&!S.checkpoint||i===0&&brokenModel?'disabled':'')+'>'+esc(i===2&&S.checkpoint?'我的训练 · '+S.checkpoint.step+' 步':name)+'</option>').join('')+'</select></div>'+
    '<span class="local"><i></i>本地计算</span><div class="tools">'+btn('tour',ic('play',15)+'<span>一分钟导览</span>','','tour-btn','aria-label="一分钟导览"')+
    btn('guide',ic('book')+'<span>课程</span>','','','aria-label="课程与学习路径"')+
    btn('records',ic('log')+'<span>记录</span>','','','aria-label="实验记录和导入导出"')+'</div>';
}
function tourPanel(){
  const [label,page,tip]=Paths.quick[guide];
  return '<div class="tour"><div><b>一分钟导览　'+(guide+1)+' / 5　'+label+'</b><p>'+tip+'</p></div>'+actionRow(
    (guide>0?btn('tour-step','上一步',guide-1,'small'):'')+btn('tour-step',guide===4?'完成导览':'下一步',guide+1,'primary small')+iconBtn('tour-exit','close','退出导览'))+'</div>';
}
function main(){
  const p=Course[S.page],num=S.page;
  const intro='<div class="page-head"><div class="title"><h1>'+p.name+'</h1><span>'+p.en+'</span></div>'+
    group('tab',['实验台','原理与代码','挑战与测验'],tab,'工作台视图','tabs')+'</div><div class="intro"><p>'+esc(p.brief)+'</p>'+
    (tab===0?btn('mark',ic('save',15)+'记录实验','','link mark-btn'):'')+'</div>';
  const c=p.input?context():null;
  const view=tab===1?principle():tab===2?quizView():
    ((guide>=0?tourPanel():'')+(armed?challengePanel():'')+(p.input?predictor(c):'')+
    (num===5&&brokenModel?panel('<div id="live">'+trainLive()+'</div>'):viewFns[num](c))+
    '<div class="bottom-nav">'+btn('tab',ic('code')+'查看原理与代码',1,'outline')+btn('tab',ic('flag')+'挑战与测验',2,'primary')+'</div>');
  return intro+view;
}
function remember(){
  const el=document.activeElement,main=$('content');
  return {id:el?.id,action:el?.dataset?.do,value:el?.dataset?.val,start:el?.selectionStart,end:el?.selectionEnd,
    expanded:Array.from(main.querySelectorAll('details[open]')).map(d=>d.id),
    scroll:Array.from(main.querySelectorAll('.overflow')).map(d=>[d.scrollLeft,d.scrollTop])};
}
function restoreFocus(a,scope=document){
  let el=a.id?$(a.id):a.action?Array.from(scope.querySelectorAll('[data-do]')).find(e=>e.dataset.do===a.action&&e.dataset.val===a.value):null;
  if(!el||el.disabled||el.hidden)return;
  el.focus({preventScroll:true});
  if(a.start!==null&&a.start!==undefined&&el.setSelectionRange)el.setSelectionRange(a.start,a.end);
}
function render(opts={}){
  const memo=remember();
  tables.clear();
  $('rail').innerHTML=side();$('toolbar').innerHTML=toolbar();notice();
  $('content').innerHTML=main();
  document.title=Course[S.page].name+' · 看见 Transformer';
  if(!opts.top){
    memo.expanded.forEach(id=>{if($(id))$(id).open=true;});
    document.querySelectorAll('#content .overflow').forEach((el,i)=>{const [x,y]=memo.scroll[i]||[];if(x)el.scrollLeft=x;if(y)el.scrollTop=y;});
  }
  if(opts.main)$('content').focus({preventScroll:true});else if(!opts.skipFocus)restoreFocus(memo);
  if(opts.top)window.scrollTo(0,0);
  save();
}
function navClose(){
  document.body.classList.remove('nav-open');$('shade').hidden=true;
  $('content').inert=false;$('toolbar').inert=false;
}
function navOpen(){
  document.body.classList.add('nav-open');$('shade').hidden=false;
  $('content').inert=true;$('toolbar').inert=true;
  $('rail').querySelector('.active')?.focus();
}
function closeModal(){if($('popup').open)$('popup').close();}
function modal(title,body){
  const d=$('popup');
  if(!d.open)lastDialogFocus=remember();
  d.innerHTML='<div class="dialog-head"><h2 id="modalTitle">'+esc(title)+'</h2>'+iconBtn('close','close','关闭窗口')+'</div><div class="dialog-body">'+body+'</div>';
  if(!d.open)d.showModal();d.scrollTop=0;
}
function guideModal(){
  const current=pathView,ix=['quick','dev','week'].indexOf(current),offset=[0,5,15][ix];
  modal('学习路径',group('guide-mode',['一分钟导览','30 分钟开发课','七天自学'],ix,'选择学习路径')+
  '<div class="path-list">'+Paths[current].map(([title,p,body],i)=>'<article><label class="toggle"><input type="checkbox" data-course="'+(offset+i)+'" '+(S.paths[offset+i]?'checked':'')+' aria-label="完成 '+title+'"></label><div><strong>'+title+'</strong><p>'+body+'</p></div>'+
    btn(current==='quick'?'tour-step':'go',Course[p].name+' '+ic('arrow',14),current==='quick'?i:p,'link')+'</article>').join('')+'</div>'+
    note('进度通过左侧复选框标记。练习通过情况由工作台实际判定。')+
    actionRow(btn('tour','启动一分钟导览','','primary')+btn('about','模型与来源','','outline')));
}
function tourStep(i){
  closeModal();halt();navClose();tab=0;armed=false;
  if(guide>=0&&i>guide)S.paths[guide]=true;
  if(i>=Paths.quick.length){guide=-1;pathView='dev';render({top:true});guideModal();return;}
  const page=Paths.quick[i][1];
  if(guide<0||page!==S.page||i===0){S.page=page;S.model=brokenModel?1:0;setPreset(0);}
  guide=i;U.future=null;
  if(i===1||i===3){U.index=Math.min(2,Array.from(U.text).length-1);}
  if(i===2){U.index=Array.from(U.text).length-1;U.mask=0;S.settings.layer=1;S.settings.head=0;}
  render({top:true,main:true});
  if(i===3)$('content').querySelector('[data-do="future"]')?.scrollIntoView({block:'center'});
}

const summaryLabels=[
  ['UTF-8 字节','码点','token','合并轮数'],['第一位置','第二位置','最终差值'],['原始概率','干预概率','差值（百分点）'],['最大差值','原始损失','干预损失'],
  ['梯度误差','原始损失','更新损失'],['浏览器步数','小批次损失','训练子集损失','验证子集损失','验证子集准确率'],['保留项','概率和','频率误差'],
  ['测量步数','最大差值','末步字节'],['分块数','候选数','引用句数','版本冲突'],['成功调用数','逻辑毫秒','事件数']
];
function takeSnapshot(){
  const k=S.page,v=[()=>[U.codec.bytes,U.codec.count,U.codec.n,U.codec.merges],()=>[U.emb.i+1,U.emb.j+1,U.emb.diff],
    ()=>U.delta&&[U.delta.base,U.delta.post,U.delta.delta],()=>[U.model.delta,U.model.loss,U.model.other],()=>[U.grad.error,U.grad.loss,U.grad.post],
    ()=>S.run.at(-1)?.slice(),()=>[U.sample.count,U.sample.mass,U.sample.error],()=>U.kv&&[U.kv.rows.length,U.kv.max,U.kv.rows.at(-1).bytes],
    ()=>[U.rag.pool.length,U.rag.candidates.length,U.rag.answer.length,+U.rag.conflict],
    ()=>U.agent&&[U.agent.calls,U.agent.elapsed,U.agent.events.length]][k]();
  if(!v){toast(['','', '请选第二个或之后的查询位置','','','请先启动浏览器训练','','请先完成一次实测','','请先检查或执行请求'][k]);return;}
  S.snapshots.unshift({page:k,preset:S.presets[k],model:S.model,custom:U.custom,settings:{...S.settings},values:v,
    position:[U.index,U.mask,U.target??-1,U.key??-1,U.plot||0],
    weights:[0,8,9].includes(k)?'none':k===5?L.stamp(S.checkpoint.w):S.model===0?Echo.id:S.model===1?'initial':L.stamp(S.checkpoint.w),
    step:(k===5||S.model===2)?S.checkpoint?.step||0:0});
  S.snapshots.length=Math.min(30,S.snapshots.length);save();toast('已记录设置和数值摘要，未保存输入原文。');
}
function records(){
  const wrong=S.mistakes.flatMap((m,i)=>m?[i]:[]);
  const snaps=S.snapshots.map((x,i)=>'<div class="logrow"><div><b>'+Course[x.page].name+' · '+(x.custom?'自由输入':Course[x.page].presets[x.preset])+'</b><small>'+(x.weights==='none'?'独立实验':x.weights==='initial'?'随机初始化':(x.page===5||x.model===2?'自训 '+x.step+' 步':'预训练模型')+' · '+x.weights)+'</small><p>'+
    x.values.map((v,j)=>summaryLabels[x.page][j]+' '+fmt(v,6)).join('　')+'</p></div>'+btn('replay','带入设置',i,'small')+'</div>').join('');
  modal('记录与进度','<div class="stats">'+stat('挑战通过',doneCount()+' / 10')+stat('当前答对',totalCorrect()+' / 30')+stat('曾经答错',wrong.length)+'</div>'+
    actionRow(btn('export',ic('download')+'导出 JSON','','primary')+btn('import',ic('upload')+'导入记录','','outline')+
    (undoImport?btn('undo-import','撤回导入','','link'):'')+btn('clear-start','重置进度','','link muted'))+
    note('导出含预设、控件参数、答题与错题、课程进度、最多 30 份数值摘要和合成任务自训检查点。自由输入、问题及工具参数不写入记录。重新载入时使用预设文字。')+
    '<h3>实验记录 · '+S.snapshots.length+' / 30</h3>'+(snaps||'<p class="hint">在工作台点「记录实验」保存一次设置与测量。</p>')+
    '<h3>错题回顾</h3>'+(wrong.length?wrong.map(j=>'<div class="logrow"><div>'+chip(Course[Math.floor(j/3)].quiz[j%3][2]===S.answers[j]?'已订正':'待复习')+' '+esc(Course[Math.floor(j/3)].quiz[j%3][0])+'</div>'+btn('review','重做',j,'link')+'</div>').join(''):'<p class="hint">还没有错题。每一站均有三道带解析的题目。</p>')+
    '<h3>各站进度</h3>'+Course.map((p,i)=>'<div class="logrow">'+btn('go',pad(i+1)+' '+p.name,i,'link')+'<span>'+(S.done[i]?'挑战通过':'挑战未完成')+' · 答对 '+correctCount(i)+'/3</span></div>').join(''));
}
function about(){
  modal('模型说明与来源',note('<b>Echo-4 · 1.0</b>　2 层 × 2 头，宽度 16，5,024 个参数。只能做四符号回声实验，没有通用聊天能力。对话、联网和遥测均未启用。')+
    '<p>输入「春夏秋冬→」后反复接上预测，或改为「ABCD←」。模型只在提示和标准答案前缀上受过监督。训练资料、雾岛知识库与时刻表均为原创合成内容。</p>'+
    '<p>预训练模型采用可学习位置、Pre-LN、GELU 和 Adam，使用自写 JavaScript Float64 前反向。分词教学、检索和工具是独立实验。应用版本 1.0.0，完整出处、实现差异与许可证见离线包 docs 文件夹。</p>'+
    '<h3>公开原始资料 · 主动点击才会联网</h3><ul class="refs">'+[
      ['1706.03762','Attention Is All You Need'],['1607.06450','Layer Normalization'],['2002.04745','On Layer Normalization in the Transformer Architecture'],['1606.08415','Gaussian Error Linear Units (GELUs)'],['1412.6980','Adam: A Method for Stochastic Optimization'],
      ['1904.09751','The Curious Case of Neural Text Degeneration'],['1902.10186','Attention is not Explanation'],['1911.02150','Fast Transformer Decoding: One Write-Head is All You Need'],['2005.11401','Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks'],['2210.03629','ReAct: Synergizing Reasoning and Acting in Language Models']
    ].map(([id,title])=>'<li><a target="_blank" rel="noopener noreferrer" href="https://arxiv.org/abs/'+id+'">'+title+'</a></li>').join('')+
    '<li><a target="_blank" rel="noopener noreferrer" href="https://aclanthology.org/P16-1162/">Neural Machine Translation of Rare Words with Subword Units</a></li></ul>'+
    '<p class="hint">键盘使用 Tab 移动、Enter 提交、空格选择、Esc 关闭弹窗。横向矩阵聚焦后可用方向键滚动。记录存储在当前浏览器，禁用存储时可用 JSON 带走。</p>');
}
function download(file,txt,type){
  const blob=new Blob([txt],{type:type+';charset=utf-8'}),url=URL.createObjectURL(blob);
  const a=document.createElement('a');a.href=url;a.download=file;document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),5000);
}
function restore(next){
  halt();closeModal();navClose();undoImport=S;S=next;if(brokenModel&&S.model===0)S.model=1;
  invalidSave=false;tab=0;guide=-1;armed=false;sharedText='';U=makeU();tableState.clear();render({top:true,main:true});
}
function judge(){
  const settings=S.settings;
  const checks=[
    ()=>U.codec?.equal&&U.codec.merges>=2&&U.codec.n<U.codec.count&&S.presets[0]===0,
    ()=>U.emb?.i===0&&U.emb.j===2&&U.emb.same&&U.emb.diff>1e-8,
    ()=>U.future?.early===0&&U.future.late>0,
    ()=>settings.intervene===3&&U.model?.delta>1e-8&&M.count===5024,
    ()=>[3,4,9].includes(settings.grad)&&U.grad?.error<1e-6,
    ()=>!U.running&&S.checkpoint?.step>=3&&Number.isFinite(S.run.at(-1)?.[1]),
    ()=>!settings.greedy&&settings.temp===4&&settings.k===3&&settings.p===1&&U.sample?.count===3&&Math.abs(U.sample.mass-1)<1e-10,
    ()=>S.presets[7]===0&&U.kv?.same&&U.kv.max<1e-10&&U.kv.rows.length>=2,
    ()=>U.rag?.foundSites.includes('星台')&&U.rag.foundTopics.includes('票价')&&U.rag.chosen.length>0&&!U.rag.answer.length,
    ()=>S.presets[9]===1&&U.agent?.status==='完成'&&U.agent.calls===2&&U.agent.events.some(e=>e.phase==='重试')
  ];
  U.pass=!U.message&&!!checks[S.page]();
  if(U.pass)S.done[S.page]=true;
  const hints=['用第一预设，将合并上限调到 2 或更大。','用「同字异位」，点第 1 位并把比较对象设为第 3 位。','选前几个位置，再按「替换未来词」。','在单变量干预中选择「关闭位置表示」。','参数名中的 g 表示归一化增益，例如 L1 · g1。','开始浏览器训练，等首个测量点出现后点击暂停。','关闭贪心，设 T=4、k=3、p=1。','选择短前缀，生成至少两步。若提前结束，切回预训练模型。','尝试「星台的票价是多少？」并点击检索。','选择错误恢复，开启自动补零，检查后再确认。'];
  U.judgement=U.pass?'通过。已验证本次实验的实际结果，进度已更新。':'还没达到目标。'+hints[S.page];render();
}
function updateLive(){
  if(!$('live'))return;
  const memo=remember(),show=$('runTable')?.open;
  $('live').innerHTML=trainLive();if(show&&$('runTable'))$('runTable').open=true;
  restoreFocus(memo);
}
function train(){
  if(U.running)return;U.prevRun=null;
  const a=S.settings;U.running=true;U.trainError='';U.judgement='';updateLive();
  job=startJob({kind:'train',cp:S.checkpoint,tiny:a.miniSize===1,batch:a.miniBatch,rate:trainRates[a.miniRate]},m=>{
    S.checkpoint=m.cp;S.run.push(m.point);if(S.run.length>81)S.run.shift();U.gradMag=m;
    if(m.complete){job=null;U.running=false;toast('本批训练已完成，检查点可继续使用。');}
    updateLive();
    if(m.complete||m.cp.step%20===0)save();
    if(S.model===2)$('toolbar').innerHTML=toolbar();
  },err=>{job=null;U.running=false;U.trainError=err;updateLive();});
  $('live').querySelector('[data-do="pause"]')?.focus({preventScroll:true});
}
function measure(){
  halt();const c=context();U.kv=null;U.pending=true;U.kvError='';U.judgement='';render();
  job=startJob({kind:'cache',w:M.serialize(c.w),ids:c.ids,steps:S.settings.steps},m=>{
    job=null;U.pending=false;U.kv={...m.result,via:m.via};render();
  },err=>{job=null;U.pending=false;U.kvError=err;render();});
}
function predict(raw,user=true){
  const n=Array.from(raw).length;
  if(!n||n>M.T){
    U.message=n?'输入超过 9 个码点。请缩短后重新预测，当前保留上次结果。':'输入不能为空。请填写 1–9 个码点，当前保留上次结果。';
    U.draft=raw;return false;
  }
  halt();U.kv=null;U.message='';U.draft=undefined;U.future=null;U.key=null;U.mask=0;U.target=null;U.judgement='';
  U.index=n-1;U.text=raw;sharedText=raw;
  U.custom=user&&raw!==Course[S.page].input?.[S.presets[S.page]];
  return true;
}
function executeAgent(confirm){
  const a=S.settings;
  const raw=$('args').value;
  if(confirm&&raw!==U.args){confirm=false;toast('参数已变化，请重新确认。');}
  if(raw!==U.args)U.custom=true;
  U.args=raw;U.agent=Pipeline.loop(ToolNames[a.tool],raw,{budget:a.budget,limit:a.limit,retry:a.retry,confirm});U.judgement='';
  render();
  if(!confirm&&U.agent.status==='待确认')document.querySelector('[data-do="approve"]')?.focus();
}
function runCodec(){
  const s=$('source').value,corpus=$('corpus').value;
  U.message='';
  if(!corpus||Array.from(corpus).length>2048){U.message='语料需为 1–2048 个码点。原计算结果保持不变。';U.corpusDraft=corpus;U.sourceDraft=s;return;}
  U.custom=corpus!==sampleText[S.presets[0]][0]||s!==sampleText[S.presets[0]][1];
  U.corpus=corpus;U.source=s;U.corpusDraft=undefined;U.sourceDraft=undefined;U.piece=0;
}
function runRag(){
  const q=$('question').value;
  if(!q.trim()){U.message='请填写非空问题，以下保留上次的检索。';U.queryDraft=q;return;}
  U.question=q;U.message='';U.queryDraft=undefined;U.custom=q!==questions[S.presets[8]];
}


function clickAction(action,val,element){
  const a=S.settings,k=Number(val);
  switch(action){
    case 'nav':navOpen();return;
    case 'nav-close':navClose();document.querySelector('[data-do="nav"]')?.focus();return;
    case 'go':linkTo(k);return;
    case 'tab':halt();navClose();tab=k;guide=-1;armed=false;U.judgement='';render({top:true,main:true});return;
    case 'preset':setPreset(k);break;
    case 'reset':setPreset(0);toast('本工作台已恢复默认预设。');break;
    case 'tour':tourStep(0);return;
    case 'tour-step':tourStep(k);return;
    case 'tour-exit':guide=-1;break;
    case 'guide':pathView='dev';guideModal();return;
    case 'guide-mode':pathView=['quick','dev','week'][k];guideModal();return;
    case 'close':closeModal();return;
    case 'about':about();return;
    case 'records':records();return;
    case 'mark':takeSnapshot();return;
    case 'review':linkTo(Math.floor(k/3),2);document.querySelectorAll('.question')[k%3].scrollIntoView({block:'center'});return;
    case 'replay':{
      const x=S.snapshots[k];halt();S.page=x.page;S.presets[x.page]=x.preset;
      if(x.model!==2||S.checkpoint)S.model=x.model;
      const size=a.miniSize;
      S.settings={...x.settings};if(S.checkpoint)S.settings.miniSize=size;
      if(brokenModel&&S.model===0)S.model=1;
      sharedText='';linkTo(x.page);
      const [pos,mask,target,key,plot]=x.position;
      if(!x.custom){U.index=pos;U.mask=mask;U.target=target<0?null:target;U.key=key<0?null:key;U.plot=plot;}
      render({top:true,main:true});toast('已带入参数。自由文本恢复为预设，权重沿用当前可用版本。');return;
    }
    case 'export':save();download('echo4-experiments.json',Session.pack(S),'application/json');return;
    case 'import':$('file').value='';$('file').click();return;
    case 'clear-invalid':case 'clear-start':
      modal('重置学习数据',note('将重置进度、当前自训副本与实验记录。重置后可在记录里撤回一次。','warn')+actionRow(btn('clear','确认重置','','primary')+btn('close','取消','','outline')));return;
    case 'clear':restore(Session.initial());toast('已重置，可在记录中撤回。');return;
    case 'undo-import':if(undoImport){const prev=undoImport;restore(prev);undoImport=null;toast('已恢复上一次记录。');}return;
    case 'alphabet':modal('Echo-4 固定字符表',note('前四项从「春夏秋冬山海星月ABCD」中选，→ 原序，← 反序。表外码点均映射为 0，结束符只作输出目标。')+
      table('vocab','模型词表',['ID','token','用途','UTF-8 字节'],M.vocab.map((s,i)=>[i,s,i<2?'保留位':i>=14?'方向':'任务字符',i<2?'—':Codec.bytes(s)]),true));return;
    case 'probs':modal('全部预测概率',probabilities(context()));return;
    case 'append':{const c=context();if(c.ids.length<9&&c.pred>1)predict(U.text+M.vocab[c.pred]);break;}
    case 'pick':U.index=k;U.mask=0;U.key=null;U.future=null;break;
    case 'mask':U.mask=k;break;
    case 'key':U.key=k;break;
    case 'compare-heads':$('headsCompare').open=true;$('headsCompare').scrollIntoView({block:'center'});$('headsCompare').querySelector('summary').focus({preventScroll:true});return;
    case 'focus-head':a.layer=Math.floor(k/2);a.head=k%2;a.both=false;U.key=null;render();document.querySelector('.attention-grid').scrollIntoView({block:'center'});return;
    case 'head':a.both=k===2;if(!a.both)a.head=k;U.key=null;break;
    case 'layer':case 'flow':case 'rep':a[action]=k;U.key=null;break;
    case 'future':{const c=context();U.future=X.future(c.w,c.ids,c.i);break;}
    case 'piece':U.piece=k;break;
    case 'stage':a.block=k===0?0:k===3?1:k-1;a.act=k===0?0:k===3?13:12;break;
    case 'params':$('paramTable').open=true;$('paramTable').scrollIntoView({block:'start'});return;
    case 'pathAt':U.gradLevel=k;break;
    case 'jump-train':$('live').scrollIntoView({block:'start'});$('live').querySelector('.primary')?.focus({preventScroll:true});return;
    case 'train':train();return;
    case 'pause':halt();U.judgement='';updateLive();$('toolbar').innerHTML=toolbar();$('live').querySelector('[data-do="train"]')?.focus({preventScroll:true});return;
    case 'train-reset':
      halt();U.prevRun={cp:S.checkpoint,run:S.run,model:S.model,size:a.miniSize};
      S.run=[];S.checkpoint=null;U.gradMag=null;U.trainError='';
      if(S.model===2)S.model=brokenModel?1:0;break;
    case 'train-undo':if(U.prevRun){S.checkpoint=U.prevRun.cp;S.run=U.prevRun.run;S.model=U.prevRun.model;a.miniSize=U.prevRun.size;U.prevRun=null;}break;
    case 'adopt':if(S.checkpoint){S.model=2;sharedText='';linkTo(2);toast('已使用浏览器自训权重。');}return;
    case 'plot':U.plot=k;break;
    case 'seed':a.seed=(Math.imul(1664525,a.seed)+1013904223)>>>0;break;
    case 'kv':measure();return;
    case 'kv-reset':halt();U.kv=null;U.kvError='';break;
    case 'miss':U.question='星台的票价是多少？';U.queryDraft=undefined;U.message='';U.custom=true;break;
    case 'cite':{
      const r=Pipeline.entries.find(x=>x.ref===val);if(r)modal('原句 '+r.ref,chip(r.status)+' <b>'+r.title+'</b><p>'+r.text+'</p>'+note('人工标签 · '+r.site+' / '+r.topic));return;
    }
    case 'chunk':{
      const r=U.rag.pool.find(x=>x.key===val);if(r)modal('分块 '+r.key,chip(r.status)+' <b>'+r.title+'</b><p>'+r.text+'</p>'+note('对应 '+r.lines.map(x=>x.ref).join('、'))+'<h3>索引特征</h3><pre>'+esc(r.words.join(' · '))+'</pre>');return;
    }
    case 'approve':executeAgent(true);return;
    case 'deny':U.agent={status:'已取消',events:[...U.agent.events,{phase:'取消',detail:'未调用工具',elapsed:0}],calls:0,elapsed:0,refs:[]};break;
    case 'agent-reset':U.agent=null;break;
    case 'tool-example':U.args=ToolExamples[a.tool];U.agent=null;U.custom=true;break;
    case 'tool-bad':U.args=['{"station":"北码头","after":"8:20"}','{"a":9,"op":"/","b":0}','{"q":"量子课的教室？"}'][a.tool];U.agent=null;U.custom=true;break;
    case 'challenge':armed=true;tab=0;U.judgement='';render({top:true,main:true});return;
    case 'challenge-end':armed=false;break;
    case 'judge':judge();return;
    case 'answer':{const [j,i]=val.split('|').map(Number);S.answers[j]=i;if(i!==Course[S.page].quiz[j%3][2])S.mistakes[j]=true;render();return;}
    case 'sort':{
      const [id,index]=val.split('|'),state=tableState.get(id);
      state.dir=state.key===+index?-state.dir:1;state.key=+index;
      $('grid-'+id).innerHTML=tableInner(id);
      $('grid-'+id).querySelectorAll('th button')[index]?.focus({preventScroll:true});return;
    }
    case 'csv':{
      const g=tables.get(val);if(!g)return;download('echo4-'+val+'.csv',Session.csv([g.cols,...tableRows(val).map(r=>r.map(cellRaw))]),'text/csv');return;
    }
    default:return;
  }
  U.judgement='';render();
}
function changed(el){
  const k=el.dataset.param;
  if(!k)return;
  const v=el.type==='checkbox'?el.checked:Number(el.value);
  if(k==='model'){
    halt();S.model=v;U.kv=null;U.future=null;U.target=null;U.judgement='';render();return;
  }
  if(k==='target'||k==='weight'||k==='gradLevel'){U[k]=v;U.judgement='';render();return;}
  if(!Session.validSetting(k,v)||el.value===''){
    toast('数值超出有效范围，已恢复上一个设置。');el.value=S.settings[k];return;
  }
  if(S.page===0&&$('corpus'))runCodec();
  if(S.page===8&&$('question'))runRag();
  if(S.page===9){U.args=$('args').value;U.agent=null;if(k==='tool'){U.args=ToolExamples[v];U.custom=true;}}
  if(k==='steps'){halt();U.kv=null;}
  S.settings[k]=v;U.judgement='';render();
}
function submitForm(form){
  if(composition)return;
  U.judgement='';
  switch(form.id){
    case 'predict':predict($('prompt').value);break;
    case 'codec':runCodec();break;
    case 'rag':runRag();break;
    case 'agent':executeAgent(false);return;
    default:return;
  }
  render();
}
function safe(handler){
  return function(e){try{handler(e);}catch(err){toast('操作未完成 · '+err.message);console.error(err);}};
}
document.addEventListener('compositionstart',()=>{composition=true;clearTimeout(liveTimer);});
document.addEventListener('compositionend',e=>{composition=false;if(e.target.id==='prompt')draft(e.target);});
document.addEventListener('click',safe(e=>{
  const el=e.target.closest('[data-do]');if(!el||el.disabled)return;
  clickAction(el.dataset.do,el.dataset.val,el);
}));
document.addEventListener('submit',safe(e=>{e.preventDefault();submitForm(e.target);}));
document.addEventListener('change',safe(e=>{
  const el=e.target;
  if(el.dataset.course!==undefined){S.paths[+el.dataset.course]=el.checked;save();return;}
  if(el.dataset.param)changed(el);
}));
function draft(el){
  const n=Array.from(el.value).length;U.draft=el.value;
  $('tokenCount').textContent=n+' / 9';
  clearTimeout(liveTimer);
  if(!composition)liveTimer=setTimeout(()=>{
    if($('prompt')&&!composition&&($('prompt').value!==U.text||U.message)){predict($('prompt').value);render();}
  },360);
}
document.addEventListener('input',safe(e=>{
  const el=e.target;
  if(el.dataset.filter){
    const id=el.dataset.filter;tableState.get(id).filter=el.value;$('grid-'+id).innerHTML=tableInner(id);
  }else if(el.id==='prompt')draft(el);
  else if(el.type==='range'){el.parentElement.querySelector('output').textContent=el.value;}
  else if(el.id==='args'){
    U.args=el.value;U.custom=true;
    if(U.agent){U.agent=null;U.judgement='';render();}
  }else if(el.id==='source')U.sourceDraft=el.value;
  else if(el.id==='corpus')U.corpusDraft=el.value;
  else if(el.id==='question')U.queryDraft=el.value;
}));
document.addEventListener('keydown',e=>{
  if(e.isComposing||composition)return;
  if(e.key==='Escape'&&!$('popup').open&&document.body.classList.contains('nav-open')){navClose();document.querySelector('[data-do="nav"]')?.focus();}
});
$('file').addEventListener('change',async e=>{
  const f=e.target.files[0];if(!f)return;
  try{
    if(f.size>1400000)throw Error('记录文件过大');
    const next=Session.unpack(await f.text());restore(next);toast('已导入，可在「记录」中撤回。');
  }catch(err){modal('导入未完成',note(esc(err.message)+'。原记录保持不变。','bad')+actionRow(btn('import','重新选择','','primary')+btn('records','返回记录','','outline')));}
});
$('popup').addEventListener('close',()=>{if(lastDialogFocus)restoreFocus(lastDialogFocus);lastDialogFocus=null;});
window.addEventListener('pagehide',()=>{halt();save();});
window.addEventListener('pageshow',e=>{if(e.persisted)render();});
window.addEventListener('resize',()=>{if(innerWidth>=950)navClose();});
try{render({skipFocus:true});}
catch(error){
  console.error(error);
  $('content').innerHTML=panel(head('加载未完成')+note('请确认离线包包含完整的 src 和 model 目录。'+esc(error.message),'bad')+btn('clear-start','重置本地记录','','outline'));
}

