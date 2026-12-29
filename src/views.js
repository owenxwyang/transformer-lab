
function codecView(){
  const a=S.settings,model=Codec.train(U.corpus,a.merge,a.special),pieces=Codec.encode(U.source,model);
  const result=Codec.decode(pieces,model),count=Array.from(U.source).length,bytes=Codec.bytes(U.source);
  U.codec={equal:result===U.source,merges:model.merges.length,count,n:pieces.length,bytes};
  U.piece=clamp(U.piece,0,Math.max(0,pieces.length-1));
  const part=pieces[U.piece],string=Array.from(U.source),selected=string.slice(part?.cp,(part?.cp||0)+(part?.chars||0)).join('');
  const views='<div class="two"><label class="field"><span>训练语料 · 最多 2,048 码点</span><textarea id="corpus" rows="3" maxlength="4096" spellcheck="false">'+esc(U.corpusDraft??U.corpus)+'</textarea></label>'+
    '<label class="field"><span>待编码文本 · 保留空格与换行</span><textarea id="source" rows="3" maxlength="1024" spellcheck="false">'+esc(U.sourceDraft??U.source)+'</textarea></label></div>';
  let cp=0;
  return panel(head('训练一张 BPE 词表',presets())+note('教学用码点 BPE · 模型推理仍用 16 项字符表。'+btn('alphabet','对照模型词表','','link'))+
    '<form id="codec">'+views+actionRow(slider('merge','合并上限',0,32)+checkbox('special','保护特殊 token')+'<button type="submit" class="primary">'+ic('play')+'训练并编码</button>')+'</form>'+
    (U.message?note(esc(U.message),'bad'):'')+
    '<div class="stats">'+stat('UTF-8 字节',bytes)+stat('Unicode 码点',count)+stat('输出 token',pieces.length)+stat('词表条目',model.vocab.length,'初始 '+model.base+' 项')+'</div>')+
    panel(head('双向映射',chip(result===U.source?'无损还原':'还原失败','teal'),'点选任一 token 或原文中的码点。字节区间左闭右开，从 0 计。')+
    (pieces.length?'<div class="piece-list">'+pieces.map((p,i)=>btn('piece','<b>'+esc(Array.from(p.text,showChar).join(''))+'</b><small>'+(p.id===-1?'字面量':'#'+p.id)+'</small>',i,i===U.piece?'active':'')).join('')+'</div>'+
    '<div class="codepoints">'+pieces.map((p,i)=>Array.from(p.text,s=>btn('piece',esc(showChar(s)),i,i===U.piece?'sel':'','title="码点 '+cp+++'"')).join('')).join('')+'</div>'+
    note('选中「'+esc(selected)+'」，'+(part.tag?'受保护特殊符号，':'')+'码点 ['+part.cp+', '+(part.cp+part.chars)+')，UTF-8 字节 ['+part.offset+', '+(part.offset+part.width)+')。'+(part.id===-1?'未见码点保留字面量，其额外存储没有计入词表。':''))+
    '<h3>解码回读</h3><pre>'+esc(result)+'</pre>':note('空文本对应 0 个 token。可输入空格或换行再试。'))+
    '<p class="hint">␣ 表示空格，↵ 表示换行。教学表可保护 &lt;结束&gt; 与 &lt;未知&gt;；模型的普通输入按码点编码，不将字面字符串当控制符。</p>')+
    panel(table('joins','按频次合并 · '+model.merges.length+' 轮',['轮次','左项','右项','相邻频次','新 ID','语料剩余项'],model.merges.map((r,i)=>[i+1,JSON.stringify(r.a),JSON.stringify(r.b),r.n,r.id,r.length]))+
    (!model.merges.length?'<p class="hint">没有频次达到 2 的可合并项，或上限为 0。</p>':'')+
    details('bpeDict','查看教学词表与来源',table('bpe','词表',['ID','字面值','来源','字节数'],model.vocab.map((s,i)=>[i,JSON.stringify(s),model.protect&&i<2?'保留':i<model.base?'语料码点':'第 '+(model.merges.findIndex(m=>m.id===i)+1)+' 轮',Codec.bytes(s)]))));
}
function embeddingView(c){
  const {ids,t,i,w}=c,n=ids.length,a=S.settings,j=Math.min(a.compare,n-1);
  const names=ids.map(formatID),token=idx=>X.row(w.E,ids[idx],16);
  const variants=[ids.flatMap((v,i)=>Array.from(token(i))),t.embedding,t.layers[1].out];
  const rows=variants.map(z=>[X.row(z,i,16),X.row(z,j,16)]);
  const ran=initWeights;
  const after=trainedWeights;
  const points=(weights,id)=>M.vocab.map((_,index)=>[index,X.cosine(X.row(weights.E,id,16),X.row(weights.E,index,16))]).filter(([k])=>k!==id).sort((u,v)=>v[1]-u[1]);
  const nb=points(ran,ids[i]),na=points(after,ids[i]);
  const swap=ids.slice();if(i>0)swap[0]=(ids[0]-1+12)%12+2;
  const t2=M.forward(w,swap),dist=X.maxDiff(X.row(t2.layers[1].out,i,16),X.row(t.layers[1].out,i,16));
  U.emb={same:ids[i]===ids[j],diff:X.maxDiff(...rows[2]),i,j};
  return panel(head('位置与查表',chip('E [16,16] · P [9,16]'))+tiles(promptChars(ids),i,'pick','查表位置')+
    '<p>选中第 '+(i+1)+' 位 · 模型 ID <b>'+ids[i]+'</b> · 位置下标 <b>'+i+'</b></p>'+
    heat([...token(i),...X.row(w.P,i,16),...X.row(t.embedding,i,16)],3,16,['E['+ids[i]+']','P['+i+']','E + P'],'逐维相加')+
    '<p class="hint">例如第 1 维，'+fmt(token(i)[0],6)+' + ('+fmt(w.P[i*16],6)+') = '+fmt(t.embedding[i*16],6)+'。矩阵支持横向滚动。</p>')+
    panel(head('对照两个位置',select('compare','比较对象',names,j))+
    table('emb','选中 '+names[i]+' 与 '+names[j],['表示','点积','余弦','最大绝对差'],rows.map(([x,y],r)=>[['仅词嵌入','加上位置','第 2 层输出'][r],X.dot(x,y),X.cosine(x,y),X.maxDiff(x,y)]))+
    actionRow(group('rep',['原始查表','加位置','最终表示'],a.rep,'表示层'))+heat(rows[a.rep].flatMap(x=>Array.from(x)),2,16,[names[i],names[j]],'两个位置的向量')+
    '<h3>固定同一位置，换掉首个词</h3>'+(i>0?note('将前缀开头改为 '+esc(glyph(swap[0]))+'，第 '+(i+1)+' 位仍为 '+esc(glyph(ids[i]))+'。查表向量不变，最终表示最大绝对差为 <b>'+fmt(dist,6)+'</b>。'):note('首位之前没有上下文。选择后面的位置再比较。')))+
    panel(brokenModel?note('预训练权重无法验证，已隐藏近邻比较。','warn'):table('neighbor','词嵌入近邻 · '+esc(glyph(ids[i])),['名次','随机初始','余弦 · 初始','预训练模型','余弦 · 训练后'],na.map(([id,score],r)=>[r+1,M.vocab[nb[r][0]],nb[r][1],M.vocab[id],score]))+
    '<p class="hint">该表始终比较种子 4271 的初值和预训练权重，不随自训模型变化。使用 16 维原向量，没有二维投影。近邻只反映本任务的参数关系。</p>');
}
function targetNote(c){
  return '<p class="hint">'+(U.target!==null&&U.target!==undefined?'当前按手选标签计算最后一行损失。':c.task?'默认标签为回声任务的这一位置答案。':'此输入没有标准答案，已选择演示标签，可用「目标」选择器修改。')+'</p>';
}
function targetFor(c){return U.target??c.task?.target??(c.pred===2?3:2);}
function getActs(t,l){
  const x=t.layers[l];return [
    ['层输入 X',x.x,16],['LN₁',x.ln1.y,16],['Q',x.q,16],['K',x.k,16],['V',x.v,16],
    ['双头拼接',x.cat,16],['输出投影',x.att,16],['残差 R',x.r,16],['LN₂',x.ln2.y,16],
    ['MLP 线性',x.pre,32],['GELU',x.act,32],['MLP 投影',x.mlp,16],['层输出 H',x.out,16],['输出归一化',t.last.y,16]
  ];
}
function modelView(c){
  const {ids,t,w}=c,a=S.settings,l=a.block,y=targetFor(c),opts=[{},{offHead:a.head,offLayer:l},{noRes:l},{noPos:true}][a.intervene];
  const alt=a.intervene?M.forward(w,ids,opts):t,acts=getActs(alt,l),[title,h,width]=acts[a.act];
  const delta=X.maxDiff(t.next,alt.next),loss=M.lossAt(t.next,y),other=M.lossAt(alt.next,y);
  U.model={delta,loss,other};
  const parameters=M.keys.map(k=>[k,M.shapes[k].join(' × '),w[k].length,Math.min(...w[k]),Math.max(...w[k])]);
  const layerN=l=>M.keys.filter(k=>k.startsWith(l)).reduce((s,k)=>s+w[k].length,0);
  return panel(head('前向路径',chip('5,024 个参数','teal'))+
    '<div class="stages" tabindex="0" role="region" aria-label="前向路径">'+[['词与位置',400],['第 1 层',layerN('0')],['第 2 层',layerN('1')],['LN + 输出',304]].map(([v,p],i)=>
    (i?ic('arrow',18):'')+btn('stage','<b>'+v+'</b><small>'+ids.length+' × 16 · '+p+' 参数</small>',i,i===l+1?'chosen':'')).join('')+'</div>'+
    actionRow(select('block','检查层',['第 1 层','第 2 层'])+select('act','中间张量',acts.map(r=>r[0]))+btn('params','参数明细','','outline'))+
    heat(h,t.n,width,ids.map(formatID),'第 '+(l+1)+' 层 · '+title+(a.intervene?' · 已干预':''))+
    details('modelNorm','检查归一化、注意力与输出',table('mean','当前层逐行统计',['位置','LN₁ 均值','LN₁ 标准差含 ε','LN₂ 均值','LN₂ 标准差含 ε'],ids.map((id,i)=>[formatID(id,i),alt.layers[l].ln1.mu[i],1/alt.layers[l].ln1.inv[i],alt.layers[l].ln2.mu[i],1/alt.layers[l].ln2.inv[i]]))+
    [0,1].map(j=>heat(alt.layers[l].p.slice(j*t.n*t.n,(j+1)*t.n*t.n),t.n,t.n,ids.map(formatID),'头 '+(j+1)+' 的注意力概率')).join('')+heat(alt.logits,t.n,16,ids.map(formatID),'最后投影 logits · 列次序同词表 ID 0–15')))+
    panel(head('单变量干预',chip('推理时修改','amber'))+
    actionRow(select('intervene','开关',['原始计算','关闭选定头','断开注意力残差','关闭位置表示'])+select('head','选定头',['头 1','头 2'])+select('target','损失目标',M.vocab,y))+targetNote(c)+
    '<div class="stats">'+stat('原始首选',esc(glyph(c.pred)),pctText(t.probs[c.pred]))+stat('对照首选',esc(glyph(M.argmax(alt.next))),pctText(Math.max(...alt.probs)))+
    stat('logits 最大差',fmt(delta,5))+stat('目标交叉熵',fmt(other,6),'原始 '+fmt(loss,6))+'</div>'+
    note('关头将第 '+(l+1)+' 层该头的拼接分量置零。断残差只移除该层注意力分支的输入直连。位置开关影响全部行。页面顶部的预测始终为未干预版本。')+
    table('logit','最后一个位置 · 对照',['ID','符号','原始 logit','对照 logit','原始概率','对照概率','变化量'],M.vocab.map((s,i)=>[i,s,t.next[i],alt.next[i],cellPct(t.probs[i],4),cellPct(alt.probs[i],4),alt.probs[i]-t.probs[i]])))+
    panel(details('paramTable','全部 '+M.keys.length+' 个可训练张量 · 参数形状和范围',table('params','按源码键定位',['权重键','形状','个数','最小值','最大值'],parameters,true)+
    select('weight','打开参数',M.keys,U.weight??0)+heat(w[M.keys[U.weight??0]],...M.shapes[M.keys[U.weight??0]],[],'参数 '+M.keys[U.weight??0])));
}

function gradView(c){
  const {ids,w,t}=c,y=targetFor(c),a=S.settings,key=gradKeys[a.grad],rate=gradRates[a.lr],g=X.gradient(w,ids,y,key,rate);
  U.grad={error:g.error,loss:g.loss,post:g.post};
  const {b,j}=g,[height,width]=M.shapes[key],r=Math.floor(j/width),col=j%width,l=key[0]==='0'?0:1;
  const norm=z=>Math.sqrt(X.dot(z,z));
  const q=b.path[l],u=t.layers[l];
  const levels=[['∂ℓ/∂logits',b.dz,16],['∂ℓ/∂LN末',b.dy,16],['∂ℓ/∂H₂',b.lastGrad,16]];
  for(let i=1;i>=0;i--){
    const p=b.path[i],name='L'+(i+1)+' · ';
    levels.push([name+'MLP 激活',p.da,32],[name+'MLP 线性',p.dp,32],[name+'残差 R',p.dr,16],[name+'双头拼接',p.dc,16],
      [name+'缩放分数',p.ds,ids.length],[name+'Q',p.dq,16],[name+'K',p.dk,16],[name+'V',p.dv,16],[name+'块输入',p.dx,16]);
  }
  const product={'Q':[u.ln1.y,q.dq,16],'K':[u.ln1.y,q.dk,16],'V':[u.ln1.y,q.dv,16],'U':[u.ln2.y,q.dp,16],'W':[u.act,q.dout,32],'Y':[t.last.y,b.dz,16]}[key.at(-1)];
  let terms=[],rule='';
  for(let i=0;i<t.n;i++){
    if(product){const [x,v,n]=product;terms.push(x[i*n+r]*v[i*width+col]);rule='Σᵢ 输入[i,'+r+'] × 上游梯度[i,'+col+']';}
    else if(key==='E'){terms.push(ids[i]===r?b.path[0].dx[i*16+col]:0);rule='Σᵢ 1[idᵢ='+r+'] × ∂ℓ/∂X[i,'+col+']';}
    else{
      const [ln,dy]=key==='g'?[t.last,b.dy]:key.endsWith('1')?[u.ln1,q.dl1]:[u.ln2,q.dl2];
      terms.push(ln.h[i*16+col]*dy[i*16+col]);rule='Σᵢ 标准化值[i,'+col+'] × 上游梯度[i,'+col+']';
    }
  }
  const level=levels[U.gradLevel||0];
  return panel(head('从损失回到参数',chip('单位置监督','teal'))+
    actionRow(select('target','目标 token',M.vocab,y)+select('grad','参数',gradKeys.map(valueName))+select('lr','学习率 η',gradRates))+targetNote(c)+
    '<div class="stats">'+stat('交叉熵 ℓ',fmt(g.loss,7))+stat('解析梯度',fmt(g.g,7))+stat('中心差分',fmt(g.fd,7))+stat('绝对误差',fmt(g.error,9))+'</div>'+
    '<h3>① 最后一个位置的输出梯度</h3>'+formula('ℓ = −ln P('+glyph(y)+') = −ln('+fmt(t.probs[y],9)+')\n∂ℓ/∂z = p − onehot('+y+')\n'+vec(X.row(b.dz,t.n-1,16),5))+
    '<h3>② 穿过两层与残差分支</h3>'+actionRow(select('gradLevel','逐层追踪',levels.map(v=>v[0]),U.gradLevel||0))+
    heat(level[1],level[1].length/level[2],level[2],[],level[0]+' · 反向梯度，分数行按头分组')+
    details('pathNorm','查看反向路径及范数',table('path','各节点 · 分支在残差处相加',['路径节点','形状','L₂ 范数','最大绝对值'],levels.map(([v,z,d],i)=>[cell(i,btn('pathAt',esc(v),i,'link'),v),z.length/d+' × '+d,norm(z),Math.max(...z.map(Math.abs))])))+
    '<h3>③ 汇总至 '+esc(key)+'['+r+','+col+'] · 下标从 0 开始</h3>'+formula(rule+'\n= '+terms.map(x=>fmt(x,7)).join(' + ')+'\n= '+fmt(sum(terms),9))+
    details('gradAll','打开该参数的全部梯度',heat(b.g[key],height,width,[],key+' 的梯度')))+
    panel(head('④ 单步更新与回读',chip('只改副本'))+formula('θ′ = '+fmt(g.before,8)+' − '+rate+' × ('+fmt(g.g,8)+') = '+fmt(g.after,8))+
    '<div class="stats">'+stat('更新前损失',fmt(g.loss,9))+stat('更新后损失',fmt(g.post,9))+stat('损失变化',signed(g.post-g.loss,10))+'</div>'+
    note('每次选中绝对梯度最大的一项。用 h = 10⁻⁵ 分别加减后重新前向。这里没有应用裁剪或 Adam；训练场才使用它们。'));
}
function trainLive(){
  const r=S.run.at(-1),n=S.checkpoint?.step||0,playing=!!U.running;
  const points=S.run.map(([step,batch,train,valid,acc])=>({step,batch,train,valid,acc}));
  const warning=L.warning(points.map(p=>p.train));
  return head('浏览器训练',chip(playing?'更新中':n?'已暂停 · 可继续':'待开始',playing?'teal':''),'单独的随机初始副本，每批最多 120 步，每 4 步保留一次状态。')+
    actionRow(select('miniSize','训练集',['完整训练集','仅前 4 条'],S.settings.miniSize,playing||n?'disabled':'')+
    select('miniBatch','批量',[1,4,8,16].map(n=>[n,n]),S.settings.miniBatch,playing?'disabled':'')+select('miniRate','固定学习率',trainRates,S.settings.miniRate,playing?'disabled':''))+
    actionRow(playing?btn('pause',ic('stop')+'暂停','','primary'):btn('train',ic('play')+(n?'继续训练':'开始训练'),'','primary'))+
    actionRow(btn('train-reset',ic('reset')+'复位','','outline',playing||!n?'disabled':'')+
    btn('adopt',ic('cpu')+'使用这份权重','','soft',!n||playing?'disabled':'')+
    btn('train-undo','撤回复位','','link',U.prevRun&&!playing?'':'disabled hidden'))+
    '<div class="stats">'+stat('已更新步数',n)+stat('小批次损失',r?fmt(r[1],5):'—')+
    stat('验证损失',r?fmt(r[3],5):'—')+stat('验证准确率',r?pctText(r[4],1):'—')+'</div>'+
    (S.checkpoint&&S.settings.miniSize!==S.presets[5]?note('已有检查点沿用上次选定的训练集。如需切换，请先复位，再选择新的训练集。','warn'):'')+
    (U.trainError?note(esc(U.trainError),'bad'):'')+(warning?note(warning+'。可降低学习率或复位。','warn'):'')+
    (r?plot(points,['train','valid'],['训练子集损失','验证子集损失'])+
    '<p class="hint">每次评估固定取打乱后前 48 条，四样本模式取全部 4 条训练样本。'+(U.gradMag?U.gradMag.via+' · 最近一步梯度范数 '+fmt(U.gradMag.mag)+'，裁剪系数 '+fmt(U.gradMag.scale)+'。':'')+'记录最多保留 81 个点。</p>':
    note('在本设备上实际更新 5,024 个参数，随机种子 4271。离开工作台会暂停。固定学习率和批量由你选择，与预训练曲线分开。'))+
    (r?details('runTable','查看自训记录',table('runlog','浏览器训练',['步','小批次损失','训练子集损失','验证子集损失','验证准确率'],S.run.map(x=>[...x.slice(0,4),cellPct(x[4])]),true)):'');
}
function trainView(){
  const {info,curve,overfit,results,trainSeconds}=Echo.meta,tiny=S.presets[5]===1;
  const data=tiny?overfit:curve,last=data.at(-1);
  const points=data.map(d=>({step:d.step,tr:d.train.loss,va:d.valid.loss,a:d.train.acc,b:d.valid.acc}));
  const rows=Object.entries(results).flatMap(([code,group],i)=>Object.entries(group).map(([k,v],j)=>
    [['训练','验证','留出'][i],['随机初始','二元 +1','Echo-4'][j],v.n,v.loss,cellPct(v.acc),cellPct(v.body),cellPct(v.exact)]));
  return panel(head(tiny?'过拟合反例':'本机实验记录',presets(),(tiny?'独立副本 · 4 条样本':'预训练权重 '+Echo.id)+' · '+info.node+' / '+info.arch+' · '+info.params.toLocaleString('en-US')+' 参数')+
    '<div class="stats">'+stat('训练步数',last.step)+stat('训练损失',fmt(last.train.loss,6))+stat('验证损失',fmt(last.valid.loss,6))+
    stat('验证准确率',pctText(last.valid.acc))+'</div>'+
    actionRow(group('plot',['交叉熵','准确率'],U.plot||0,'训练曲线')+btn('jump-train',ic('play',15)+'动手训练','','primary jump'))+
    plot(points,U.plot?['a','b']:['tr','va'],['训练','验证'],!!U.plot)+
    (tiny?note('仅使用 4 条训练样本。验证损失在第 10 步为 '+fmt(overfit[1].valid.loss)+'，到第 180 步升至 '+fmt(last.valid.loss)+'。使用独立参数副本，批量 4，固定学习率 0.006。','warn')+details('tinyExamples','查看仅供该反例训练的四条样本',Echo.meta.tiny.map(ids=>formula(M.decode(ids.slice(0,5))+'   答案 '+M.decode(ids.slice(5))+' + END')).join('')):
    note('批量 16，40 步预热后余弦衰减。主训练含定期全量评估和检查点写入，用时 '+trainSeconds+' 秒。第 600、1,200 步保存了权重、Adam 矩、步数和采样状态。'))+
    details('history','查看曲线原始数值',table('historylog','实测记录',['步','训练损失','验证损失','训练准确率','验证准确率',...(tiny?[]:['累计秒'])],data.map(d=>[d.step,d.train.loss,d.valid.loss,cellPct(d.train.acc),cellPct(d.valid.acc),...(tiny?[]:[d.seconds])]),true)))+
    '<section id="live" class="panel">'+trainLive()+'</section>'+
    panel(table('baselines','同一评估口径 · 全集',['数据','模型','条数','损失','逐位置','不含结束符','整条全对'],rows,true)+
    note('每条有 5 个监督位置，评估时给定正确前文。bigram 以当前符号查下一项计数，加 1 平滑。留出集还从提示独立生成核验了 600 条。')+
    details('split','数据怎么分？如何续训？',table('splits','按相等关系分组',['集合','模板','四符号数','加入两个方向后'],Object.entries(info.split).flatMap(([,g],i)=>Object.entries(g).map(([k,n])=>[['训练','验证','留出'][i],k,n,n*2])),true)+
    '<p>例如春海春月的模式为 ABAC。先冻结模板所属集合，再按种子 '+info.data+' 抽取四符号，加入两个方向。初始化种子 '+info.seed+'，取批种子 '+info.batchSeed+'。留出只做最终报告。</p>'+
    '<p>从离线包根目录运行。输出目录需为新目录。</p>'+formula('node train.js replay model/step-600.json 1200')+
    '<p>训练脚本、完整曲线和两份检查点在包内 train.js 与 model/。此处预设切换的是历史分支，浏览器训练另有自己的样本选择。</p>'));
}


function sampleView(c){
  const a=S.settings,d=X.distribution(c.t.next,a.temp,a.k,a.p,a.greedy);
  const freq=X.frequency(d,a.seed,a.samples),count=d.out.filter(x=>x>0).length;
  U.sample={count,mass:sum(d.out),error:freq.error};
  return panel(head('同一行分数，逐级筛选',checkbox('greedy','贪心解码'))+
    '<div class="sliders">'+slider('temp','温度 T',0,8,.1)+slider('k','Top-k',1,16)+slider('p','Top-p',.01,1,.01)+'</div>'+
    actionRow(field('seed','种子',a.seed,'type="number" min="0" max="4294967295" data-param="seed"')+
    select('samples','抽样次数',[100,1000,5000,10000].map(x=>[x,x]))+btn('seed','换种子','','soft'))+
    '<div class="stats">'+stat('原始概率和',fmt(sum(d.base)))+stat('温度后概率和',fmt(sum(d.hot)))+stat('Top-k 保留质量',pctText(d.mass))+
    stat('Top-p 截至',d.bound+' 项','归一化后总和 '+fmt(sum(d.out)))+'</div>'+
    (a.greedy||a.temp===0?note('贪心或零温度直接选择最大项。并列时选较小 ID。','warn'):note('先把 top-k 内的质量归一化，再计算累计概率。跨过 top-p 阈值的那一项也会保留。'))+
    '<h3>同一分布独立抽样 · 前 16 次</h3><div class="samples">'+freq.samples.map(i=>'<span>'+esc(glyph(i))+'</span>').join('')+'</div>'+
    '<p class="hint">不把抽样接回输入。前 16 次使用同一伪随机流。频率相对理论概率的最大绝对误差为 '+fmt(freq.error,6)+'。</p>')+
    panel(table('sample','从 logits 到频率',['名次','token','logit','原始','调温后','k 后','累计','p 后','抽中次数','频率'],d.rank.map((id,j)=>[j+1,cell(id,esc(glyph(id))+(j===d.bound-1?' '+chip('边界','teal'):''),M.vocab[id]),c.t.next[id],cellPct(d.base[id],3),cellPct(d.hot[id],3),cellPct(d.top[id],3),j<a.k?cellPct(d.cum[id],3):'—',cellPct(d.out[id],3),freq.hist[id],cellPct(freq.hist[id]/a.samples,2)]))+
    '<p class="hint">top-k 后总和 '+fmt(sum(d.top),6)+'，top-p 保留质量 '+fmt(d.keep,6)+'。温度接近零会使较小项下溢到零。</p>');
}
function cacheView(c){
  const a=S.settings,r=U.kv,pending=U.pending;
  function timings(){
    const rows=r.rows,more=rows.slice(1),mean=key=>more.length?fmt(sum(more.map(x=>x[key]))/more.length,5)+' ms':'无后续步';
    return panel(head('两路解码',chip(r.same?'序列一致':'序列不同',r.same?'teal':'amber'),r.via+' · 每步比较 16 个原始 logits，计时重复 '+r.repeats+' 轮，均值含分配与复制。')+
    '<div class="stats">'+stat('完整 · 首步',fmt(rows[0].ms,5)+' ms','后续均值 '+mean('ms'))+stat('缓存 · 首步',fmt(rows[0].kvMs,5)+' ms','后续均值 '+mean('kvMs'))+
    stat('最大绝对误差',fmt(r.max,10))+stat('末步 KV',rows.at(-1).bytes+' B',esc(r.reason))+'</div>'+
    table('kv','逐步对照',['步','n','完整输出','缓存输出','最大差','完整 ms','缓存 ms','缓存 B'],rows.map((v,i)=>[i+1,v.n,glyph(v.full),glyph(v.cached),v.diff,v.ms,v.kvMs,v.bytes]))+
    note('完整生成 '+esc(M.decode(rows.map(row=>row.full)))+'，缓存生成 '+esc(M.decode(rows.map(row=>row.cached)))+'。0 ms 可能低于浏览器计时精度。短序列未必加速。')+
    details('kvNumbers','两路每步的实际 logits',rows.map((v,i)=>heat([...v.a,...v.b],2,16,['完整','缓存'],'第 '+(i+1)+' 步')).join('')));
  }
  return panel(head('同前缀，双路径',chip('Float64'))+actionRow(select('steps','最多生成',numbers(9))+
    (pending?btn('kv-reset',ic('stop')+'取消','','outline'):btn('kv',ic('play')+'开始实测','','primary'))+
    btn('kv-reset',ic('reset')+'重置缓存','','outline'))+
    '<div class="kv-spec"><div><b>无缓存</b><span>反复计算整个前缀</span></div>'+ic('switch',22)+'<div><b>增量 KV</b><span>首步预填，随后只处理新增行</span></div></div>'+
    formula('每层 K 和 V 各为 [n, 2, 8]。初始 n = '+c.ids.length+'，有效载荷 = 2 层 × 2 × '+c.ids.length+' × 16 × 8 B = '+c.ids.length*512+' B。')+
    '<p class="hint">每次从空缓存开始。换前缀或模型会清除测量。最大上下文 9 位，遇到结束符或上限即停止。字节数对实际 TypedArray.byteLength 求和，不包含对象头与临时数组。</p>')+
    (pending?panel('<p role="status" class="busy">正在交替测量两条解码路径…</p>'):r?timings():note(U.kvError?esc(U.kvError):'缓存为空。点击「开始实测」查看首步和后续逐 token 时间。',U.kvError?'bad':''));
}
function ragView(){
  const a=S.settings,r=Pipeline.lookup(U.question,{size:a.size,k:a.top,syn:a.syn,rerank:a.rerank});U.rag=r;
  return panel(head('雾岛知识库',presets(),'7 篇虚构资料 · 20 条原句 · 字面检索与标签抽取')+
    '<form id="rag" class="line-form"><input aria-label="检索问题" autocomplete="off" required maxlength="240" id="question" value="'+esc(U.queryDraft??U.question)+'"><button class="primary">'+ic('search')+'检索</button></form>'+
    actionRow(select('size','每块句数',numbers(3))+select('top','Top-k',numbers(8))+checkbox('syn','展开同义词')+checkbox('rerank','重排')+btn('miss','试试无答案','','link'))+
    (U.message?note(esc(U.message),'bad'):'')+
    '<div class="stats">'+stat('建立分块',r.pool.length)+stat('查询特征',r.terms.length)+stat('进入重排',r.candidates.length)+stat('放入上下文',r.chosen.length)+'</div>'+
    '<p class="hint">替换记录 '+esc(r.expanded.join('、')||'无')+'。识别对象 '+esc(r.foundSites.join('、')||'无')+'，属性 '+esc(r.foundTopics.join('、')||'无')+'。</p>')+
    panel(head('抽取结果',chip('原句引用','teal'))+
    (r.conflict?note('所选片段存在不同版本的说法。保留两条证据，并标明各自版本。','warn'):'')+
    (r.answer.length?r.answer.map(x=>'<div class="citation">'+chip(x.status,x.status==='现行'?'teal':'amber')+'<p>'+esc(x.text)+'</p>'+btn('cite',esc(x.ref+' · '+x.title),x.ref,'link')+'</div>').join(''):
    note('资料不足，无法作答。'+esc(r.why)+'。','warn'))+
    '<p class="hint">这里只提取明确匹配的资料原句，没有调用语言模型。未检出冲突也可能是 k 过小。</p>'+
    details('context','拼接后的上下文 · '+r.context.length+' 个 UTF-16 单元','<pre>'+esc(r.context||'（空）')+'</pre>')+
    details('index','展开查询词与索引',table('terms','查询特征',['词项','查询频次','包含块数','IDF'],r.terms.map(x=>[x.t,x.qtf,x.df,x.idf]))+
    '<p>别名词典 · '+esc(Object.entries(Pipeline.aliases).map(([a,b])=>a+'→'+b).join('、'))+'</p>'))+
    panel(table('retrieval','召回与重排',['块号','标题','版本','初排','余弦','加分','末分','入选顺序'],r.pool.map(x=>[cell(x.key,btn('chunk',x.key,x.key,'link')),x.title,x.status,x.rank,x.score,a.rerank?x.adjust:0,x.final,r.chosen.includes(x)?r.chosen.indexOf(x)+1:'—']))+
    details('knowledge','查看 7 篇资料全文与句标签',table('kb','全部原句',['出处','资料','属性','原句'],Pipeline.entries.map(x=>[x.ref,x.title,x.topic,x.text]),true)));
}
const ToolNames=['ferry','calc','course'];
const ToolExamples=['{"station":"北码头","after":"08:20"}','{"a":18,"op":"*","b":4}','{"q":"缓存课在哪上？"}'];
function toolView(){
  const a=S.settings,r=U.agent,name=ToolNames[a.tool];
  return panel(head('白名单工具循环',presets(),'模拟策略 · 虚构班次、计算器与课程检索 · 无网络和外部动作')+
    actionRow(select('tool','首个工具',['ferry · 时刻表','calc · 四则运算','course · 课程查询'])+select('limit','步数上限',numbers(4))+slider('budget','逻辑预算 / ms',0,100))+
    '<form id="agent"><label class="field"><span>结构化参数 · JSON</span><textarea spellcheck="false" id="args" rows="3" maxlength="512">'+esc(U.args)+'</textarea></label>'+
    '<div class="hint">'+esc(['精确字段 station、after。可选北码头或南码头，时间用 24 小时制 HH:MM。','精确字段 a、op、b。支持 +、-、*、/。数的绝对值不超过 10⁶。','精确字段 q。可查询缓存课、分词课、注意力课的教室或时长。'][a.tool])+'</div>'+
    actionRow(checkbox('retry','非法小时自动补零一次')+'<button class="primary">'+ic('play')+'检查请求</button>'+btn('tool-example','填入合法样例','','link')+btn('tool-bad','试试失败','','link'))+'</form>'+
    note('固定策略在班次成功后再调用计算器换算小时。逻辑耗时 ferry 12、calc 2、course 18 ms，参数被拒也占一步。输入只按 JSON 数据处理。'))+
    panel(head('执行记录',chip(r?esc(r.status):'未开始',r?.status==='完成'?'teal':'amber'))+
    (!r?'<p class="hint">先检查请求，再做本地确认。没有确认时不调用工具。</p>':
    (r.status==='待确认'?note('将按上面的参数在本地运行白名单纯函数。'+actionRow(btn('approve','确认执行（模拟）','','primary')+btn('deny','取消','','outline')),'warn'):'')+
    '<ol class="events">'+r.events.map(e=>'<li><span>'+e.elapsed+' ms</span><b>'+esc(e.phase)+'</b><code>'+esc(e.detail)+'</code></li>').join('')+'</ol>'+
    (r.value?note((r.status==='完成'?'结果':'已完成部分')+' · <b>'+esc(r.value)+'</b><br>依据 '+esc(r.refs.join(' · ')),r.status==='完成'?'ok':'warn'):'')+
    (r.status!=='待确认'?btn('agent-reset','清空并重试','','outline'):'')));
}
const viewFns=[codecView,embeddingView,attentionView,modelView,gradView,trainView,sampleView,cacheView,ragView,toolView];
function principle(){
  const p=Course[S.page],mods={Net,Codec,Learn,Exp,Pipeline};
  return panel(head('原理',chip(p.en,'teal'))+'<p>'+esc(p.why)+'</p><h3>公式与维度</h3>'+formula(p.formula)+
    '<h3>可以手算的例子</h3><p>'+esc(p.example)+'</p>'+note('<b>常见误区</b>　'+esc(p.pitfall),'warn'),'reading')+
    panel(head('代码定位',chip(esc(p.code[0])))+'<p class="hint">下方直接读取当前正在运行的函数定义。可横向查看完整代码。</p>'+
    p.code.slice(1).map(k=>{const [m,fn]=k.split('.');return details('src-'+fn,esc(k),' <pre class="source" tabindex="0">'+esc(mods[m][fn].toString())+'</pre>');}).join('')+
    actionRow(btn('tab',ic('play')+'回到实验',0,'primary')+btn('tab','挑战与测验 '+ic('arrow'),2,'outline')));
}
function challengePanel(inQuiz=false){
  const p=Course[S.page];
  return panel(head(ic('flag',18)+' 动手挑战',chip(S.done[S.page]?'已通过':'待验证',S.done[S.page]?'teal':''))+'<p>'+esc(p.challenge)+'</p>'+
    actionRow((inQuiz?btn('challenge','进入实验','','primary'):'')+btn('judge',ic('check')+'检查结果','',inQuiz?'outline':'primary')+
    (!inQuiz?btn('challenge-end','收起','','link'):''))+(U.judgement?note(esc(U.judgement),U.pass?'ok':'warn'):''),'challenge');
}
function questionBox(j){
  const page=Math.floor(j/3),quiz=Course[page].quiz[j%3],ans=S.answers[j],right=quiz[2];
  return '<section class="question"><h3><span>'+pad(j%3+1)+'</span> '+esc(quiz[0])+'</h3>'+
    '<div class="options">'+quiz[1].map((s,i)=>btn('answer','<span>'+String.fromCharCode(65+i)+'</span>'+esc(s),j+'|'+i,
    (ans===i?(i===right?'correct':'wrong'):''),'aria-pressed="'+(ans===i)+'"')).join('')+'</div>'+
    (ans>=0?note('<b>'+(right===ans?'正确':'再想想')+'</b>　'+esc(quiz[3]),right===ans?'ok':'warn'):'')+'</section>';
}
function quizView(){
  return challengePanel(true)+panel(head('知识测验',chip('可反复作答'))+[0,1,2].map(i=>questionBox(S.page*3+i)).join('')+
    actionRow(btn('records','查看错题与进度','','outline')+btn('go','下一工作台 '+ic('arrow'),(S.page+1)%10,'primary')));
}

