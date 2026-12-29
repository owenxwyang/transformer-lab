'use strict';
// 工作台共享的输入与查询视图
const M=Net,X=Exp,L=Learn;
const gradKeys=['1Q','0K','0V','0g1','1g2','1U','1W','E','Y','g'];
const gradRates=[.0001,.001,.01,.05,.1];
const trainRates=[.0005,.001,.004,.006,.02];
const modelNames=['已训练 · 1,200 步','随机初始化','我的训练'];
const formatID=(id,i)=>(i+1)+' · '+glyph(id);
const cellPct=(v,d=2)=>cell(v,pctText(v,d),v);
const valueName=k=>k.replace(/^([01])/,(_,s)=>'L'+(+s+1)+' · ');
const promptChars=ids=>ids.map((id,i)=>id===0?showChar(Array.from(U.text)[i])||'UNK':glyph(id));
function presets(){
  return '<div class="presets"><span>预设</span>'+Course[S.page].presets.map((s,i)=>{
    const active=i===S.presets[S.page]&&!U.custom;
    return btn('preset',s,i,'preset '+(active?'active':''),'aria-pressed="'+active+'"');
  }).join('')+iconBtn('reset','reset','恢复本工作台默认设置')+'</div>';
}
function predictor(c){
  const {ids,t,task,pred}=c,count=ids.length,unknown=ids.filter(id=>id===0).length;
  const info=unknown?'有 '+unknown+' 个表外码点映射为 UNK，未学过这样的输入。':
    !task?'训练格式为四个字符 + → 或 ←，再接 0–4 个答案。':
    !task.correct?'答案前缀偏离标准序列，当前预测属于分布外测试。':'按'+(ids[4]===14?'原顺序':'倒序')+'复写前四个符号'+(task.target===1?'，当前应结束。':'。');
  return panel('<div class="input-side"><div class="head"><label for="prompt" class="inputlabel">输入序列</label>'+presets()+'</div>'+
    '<form id="predict" class="line-form"><div class="textwrap"><input id="prompt" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="80" value="'+esc(U.draft??U.text)+'" aria-describedby="inputhint"><span id="tokenCount">'+Array.from(U.draft??U.text).length+' / 9</span></div>'+
    '<button class="primary" type="submit">'+ic('play',15)+'预测</button></form>'+
    '<div id="inputhint" class="hint">'+esc(info)+' '+btn('alphabet','查看词表','','link')+'</div></div>'+
    '<div class="predict-arrow" aria-hidden="true">'+ic('arrow',25)+'</div>'+
    '<div class="prediction" aria-live="polite" aria-atomic="true"><div class="token-large">'+esc(glyph(pred))+'</div><div class="prediction-text"><span>下一 token</span><strong>'+pctText(t.probs[pred])+'</strong>'+btn('probs','全部概率 '+ic('down',13),'','link')+'</div>'+
    (count<M.T&&pred!==1&&pred!==0?btn('append',ic('plus',16)+'接上','','soft'):chip(pred===1?'已结束':pred===0?'未知':'已满'))+'</div>'+
    (U.message?'<div class="inline-error" role="alert">'+esc(U.message)+'</div>':''),'predictor');
}
function probabilities(c){
  const rank=Array.from(c.t.probs.keys()).sort((i,j)=>c.t.probs[j]-c.t.probs[i]);
  return note('当前模型 · '+modelNames[S.model]+'。最后位置的完整 softmax 分布，按概率从大到小排列。')+
    table('allprobs','候选与分数',['ID','符号','logit','概率'],rank.map(i=>[i,M.vocab[i],c.t.next[i],cellPct(c.t.probs[i],5)]));
}
function directionDiagram(c){
  const {ids,i}=c,n=ids.length,names=promptChars(ids),a=S.settings;
  const layer=c.t.layers[a.layer];
  function port(x,j,query){
    return btn(query?'pick':'mask','<small>'+(j+1)+'</small><span>'+esc(x)+'</span>',j,'port '+(query?(i===j?'source':''):(j>i?'future':j===U.mask&&i>0?'keyOn':'')),
      'aria-label="'+(query?'查询位置 ':'屏蔽键 ')+(j+1)+' '+esc(x)+'" aria-pressed="'+(query?i===j:j===U.mask&&i>0)+'" '+(!query&&(j>i||i===0)?'disabled':''));
  }
  const x=j=>(j+.5)*100/n;
  const lanes=a.both?[0,1]:[a.head];
  const edges=lanes.map(h=>{
    const off=lanes.length===2?(h===0?-1.4:1.4):0;
    return Array.from({length:i+1},(_,j)=>{
      const p=layer.p[(h*n+i)*n+j],th=1.35+Math.sqrt(p)*(a.both?11:18);
      return {p,svg:'<path d="M'+(x(i)+off)+' 0 C'+(x(i)+off)+' 51 '+(x(j)+off)+' 49 '+(x(j)+off)+' 100" vector-effect="non-scaling-stroke" stroke="'+(h===0?'#0a998d':'#795bdb')+'" stroke-width="'+th+'" stroke-opacity="'+(.33+.57*Math.sqrt(p))+'" fill="none"><title>头 '+(h+1)+'，键 '+(j+1)+'，权重 '+pct(p,4)+'</title></path>'};
    });
  }).flat().sort((a,b)=>a.p-b.p).map(x=>x.svg).join('');
  return '<div class="overflow flow-window" tabindex="0" role="region" aria-label="注意力连线，可横向滚动"><div class="flow" style="--n:'+n+';min-width:'+Math.max(235,n*58+22)+'px">'+
    '<div class="flow-caps"><span>查询 <b>Q</b></span><span>点选上排切换位置</span></div><div class="ports">'+names.map((x,j)=>port(x,j,true)).join('')+'</div>'+
    '<div class="wires"><svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="从第 '+(i+1)+' 个查询到各个可见键，线越粗权重越大">'+edges+'</svg></div>'+
    '<div class="ports">'+names.map((x,j)=>port(x,j,false)).join('')+'</div>'+
    lanes.map(h=>'<div class="port-weights h'+h+'">'+ids.map((_,j)=>'<b>'+(j>i?'遮罩':pctText(layer.p[(h*n+i)*n+j],1))+'</b>').join('')+'</div>').join('')+
    '<div class="flow-caps end"><span>键与值 <b>K · V</b></span><span>点选下排做屏蔽对照</span></div></div></div>';
}
function attnMatrix(c){
  const {ids,t,i}=c,a=S.settings,n=ids.length,lab=ids.map(formatID);
  return (a.both?[0,1]:[a.head]).map(h=>{
    const p=t.layers[a.layer].p;
    return '<div class="overflow" role="region" tabindex="0" aria-label="注意力矩阵"><table class="matrix focus-map"><caption>头 '+(h+1)+' · 行是 Q，列是 K。点行标切换查询</caption><thead><tr><th>Q ╲ K</th>'+lab.map(s=>'<th scope="col">'+esc(s)+'</th>').join('')+'</tr></thead><tbody>'+
    lab.map((q,r)=>'<tr class="'+(r===i?'activeRow':'')+'"><th scope="row">'+btn('pick',esc(q),r,'link')+'</th>'+lab.map((k,j)=>{
      const v=p[(h*n+r)*n+j];return '<td style="background:rgba('+(h?'121,91,219':'9,152,140')+','+(.035+.47*Math.sqrt(v))+')" title="'+v+'">'+(j>r?'0 · 遮':fmt(v,4))+'</td>';
    }).join('')+'</tr>').join('')+'</tbody></table></div>';
  }).join('');
}
function maskPanel(c){
  const {ids,t,i,w}=c,a=S.settings,n=ids.length;
  const title=head('屏蔽对照',chip('单变量','teal'));
  if(i===0){U.delta=null;return title+note('第 1 位只有自身可见。保留唯一的键，避免整行被屏蔽。选择第 2 位或之后的位置再试。')+btn('pick','选最后一位',n-1,'primary',n<2?'disabled':'');}
  U.mask=clamp(U.mask,0,i);
  const alt=M.forward(w,ids,{layer:a.layer,head:a.head,blockKey:U.mask});
  const orig=M.softmax(X.row(t.logits,i,M.V)),post=M.softmax(X.row(alt.logits,i,M.V)),id=M.argmax(orig),next=M.argmax(post);
  const delta=(post[id]-orig[id])*100;
  U.delta={base:orig[id],post:post[id],delta};
  return title+'<p class="sub">在第 '+(a.layer+1)+' 层 · 头 '+(a.head+1)+' 屏蔽一个可见键</p>'+
    tiles(promptChars(ids).slice(0,i+1),U.mask,'mask','要屏蔽的键')+
    '<div class="mask-label">第 '+(i+1)+' 位的下一项 <b>P('+esc(glyph(id))+')</b></div>'+
    bar('原始',orig[id],pctText(orig[id],2))+bar('屏蔽后',post[id],pctText(post[id],2),'changed')+
    '<div class="delta"><div><b>'+signed(delta,2)+'</b><span> 个百分点</span></div><span>新首选 <b>'+esc(glyph(next))+'</b></span></div>'+
    '<p class="hint">屏蔽对该头可见此键的行生效，首行保留自身。'+btn('compare-heads','比较四个头 '+ic('arrow',13),'','link')+'</p>';
}
function acrossHeads(c){
  if(c.i===0)return '';
  const p=M.softmax(X.row(c.t.logits,c.i,M.V)),id=M.argmax(p),j=U.mask;
  const rows=Array.from({length:4},(_,r)=>{
    const layer=Math.floor(r/2),head=r%2,part=X.inspect(c.t,layer,head,c.i)[j];
    const projected=M.zeros(M.D);
    for(let f=0;f<M.D;f++)for(let k=0;k<M.A;k++)projected[f]+=part.part[k]*c.w[layer+'O'][(head*M.A+k)*M.D+f];
    const altered=M.forward(c.w,c.ids,{layer,head,blockKey:j});
    const next=M.softmax(X.row(altered.logits,c.i,M.V))[id];
    const name='层 '+(layer+1)+' · 头 '+(head+1);
    return [cell(r,btn('focus-head',name,r,'link'),name),cellPct(part.p,4),part.length,Math.sqrt(X.dot(projected,projected)),cellPct(next,4),(next-p[id])*100];
  });
  return panel(details('headsCompare','跨层对照 · 同一个键在四个头里的贡献',
    table('cross','第 '+(c.i+1)+' 位读取键 '+(j+1)+' · 原始 P('+glyph(id)+') = '+pctText(p[id],3),['切换到','权重 p','‖pV‖','投影后范数','屏蔽后概率','变化（百分点）'],rows)+
    note('投影后范数仅计算这个键通过该头对应的 Wᴼ 行块后对注意力分支的局部贡献。末两列则分别从未干预模型出发，每次只屏蔽一个头内的这个键并重跑网络。')));
}
function attentionView(c){
  const {t,i,ids}=c,a=S.settings,n=ids.length,h=a.head,l=a.layer;
  const data=X.inspect(t,l,h,i),top=M.argmax(data.map(x=>x.p)),part=data.slice(0,i+1),row=t.layers[l],which=clamp(U.key??top,0,i);
  const f=part[which],hi=Math.max(...part.map(x=>x.score)),norm=sum(part.map(x=>Math.exp(x.score-hi)));
  const controls=actionRow(group('layer',['层 1','层 2'],l,'选择层')+group('head',['头 1','头 2','双头'],a.both?2:h,'选择注意力头')+chip('dₖ = 8'));
  const g=panel(head('注意力流向',group('flow',['连线','矩阵'],a.flow,'展示方式'))+controls+
    (a.flow===0?directionDiagram(c):attnMatrix(c))+
    '<div class="legend flow-legend"><span><i style="background:'+(h===0||a.both?'#09877d':'#795bdb')+'"></i>头 '+(a.both?'1':h+1)+'</span>'+(a.both?'<span><i style="background:#795bdb"></i>头 2</span>':'')+
    '<span>'+(a.flow===0?'线宽按 √权重缩放，保留细线':'底色深浅随权重变化')+'</span><span class="push">最强键 <b>'+esc(formatID(ids[top],top))+' · '+pctText(data[top].p)+'</b></span></div>','diagram');
  const calc=table('qkv','逐键贡献 · 第 '+(i+1)+' 行',['键位置','q·k','÷ √8 后','减最大值再 exp','权重 p','p × V₁','‖pV‖₂'],data.map((d,j)=>[
    cell(j,btn('key',esc(formatID(d.id,j)),j,'link '+(j===which?'em':'') ,j>i?'disabled':''),formatID(d.id,j)),
    d.raw,d.score,Math.exp(d.score-hi),cellPct(d.p,4),d.part[0],d.length]));
  const concat=X.row(row.cat,i,M.D);
  const scalar=panel(head('手算一行',chip('层 '+(l+1)+' · 头 '+(h+1)),'点表格第一列查看该键的全部分量。未来键在缩放后遮罩。')+calc+
    '<div class="two"><div><h3>① 点积与缩放 · 键 '+(which+1)+'</h3>'+
    formula('Q = '+vec(f.Q,4)+'\nK = '+vec(f.K,4)+'\nQ·K = '+fmt(f.raw,6)+'\ns = '+fmt(f.raw,6)+' / √8 = '+fmt(f.score,6))+
    '</div><div><h3>② 稳定 softmax 与取值</h3>'+formula('m = '+fmt(hi,6)+'，Σ exp(s−m) = '+fmt(norm,6)+'\np = exp('+fmt(f.score-hi,5)+') / '+fmt(norm,6)+' = '+fmt(f.p,6)+'\nV = '+vec(f.V,4)+'\npV = '+vec(f.part,5))+'</div></div>'+
    '<h3>③ 求和与双头拼接</h3>'+formula('第 1 维 = '+part.map(x=>fmt(x.part[0],5)).join(' + ')+' = '+fmt(concat[h*M.A],6)+'\n头 1 = '+vec(concat.slice(0,8),4)+'\n头 2 = '+vec(concat.slice(8),4)+'\n[头 1 | 头 2] × Wᴼ = '+vec(X.row(row.att,i,M.D),4))+
    details('qkvFull','打开本头所有 Q / K / V 矩阵', ['q','k','v'].map(k=>heat(data.flatMap((_,j)=>Array.from(X.row(row[k],j,M.D).slice(h*8,h*8+8))),n,8,ids.map(formatID),k.toUpperCase(),i)).join('')));
  return '<div class="attention-grid">'+g+panel(maskPanel(c),'mask')+'</div>'+
    panel('<div class="head"><div><h2>未来词能影响过去吗？</h2><p class="sub">固定第 1 到第 '+(i+1)+' 位，替换其后的所有词，逐项比对两次前向。</p></div>'+
    (i===n-1?btn('pick','选一个有后文的位置',Math.max(0,n-3),'outline',n<2?'disabled':''):btn('future',ic('switch')+'替换未来词','','outline'))+'</div>'+
    (U.future?note('改后序列 <b>'+esc(M.decode(U.future.changed))+'</b>。前 '+(i+1)+' 行 logits 最大变化 <b>'+fmt(U.future.early,8)+'</b>，后续行 <b>'+fmt(U.future.late,8)+'</b>。','ok'):
    n<2?note('添加至少一个 token，才能做未来替换。'):'')+
    '<p class="hint">注意力系数描述值向量怎样混合。高权重本身无法证明这个词决定了预测。</p>','compact')+acrossHeads(c)+scalar;
}
