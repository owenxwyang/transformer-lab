'use strict';
const $=id=>document.getElementById(id);
const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const sum=a=>a.reduce((x,y)=>x+y,0);
const fmt=(x,d=4)=>!Number.isFinite(x)?(x===-Infinity?'−∞':'—'):x===0?'0':Math.abs(x)<10**-d?x.toExponential(2):String(+x.toFixed(d));
const pct=(x,d=2)=>(x>0&&x*100<10**-d?'<'+(10**-d).toFixed(d):(x*100).toFixed(d))+'%';
const pctText=(x,d=2)=>esc(pct(x,d));
const signed=(x,d=3)=>(x>0?'+':'')+fmt(x,d);
const vec=(a,d=3)=>'['+Array.from(a,x=>fmt(x,d)).join(', ')+']';
const pad=i=>String(i).padStart(2,'0');
const glyph=i=>Net.vocab[i]===undefined?'—':i===0?'UNK':i===1?'END':Net.vocab[i];
const showChar=t=>t===' '?'␣':t==='\n'?'↵':t==='\t'?'⇥':t==='\r'?'␍':t;
const Icons={
  token:'M3 5h7v14H3zM14 5h7v14h-7zM6 9h1m10 6h1',
  embed:'M4 4h5v5H4zM15 4h5v5h-5zM4 15h5v5H4zM15 15h5v5h-5z',
  attn:'M3 6a2 2 0 1 0 4 0a2 2 0 1 0-4 0M17 6a2 2 0 1 0 4 0a2 2 0 1 0-4 0M3 18a2 2 0 1 0 4 0a2 2 0 1 0-4 0M17 18a2 2 0 1 0 4 0a2 2 0 1 0-4 0M6.6 7.3l10.8 9.4M6.6 16.7l10.8-9.4M5 8v8m14-8v8',
  layers:'M3 7l9-4 9 4-9 4zM3 12l9 4 9-4M3 17l9 4 9-4',
  back:'M9 5L3 11l6 6M3 11h12a5 5 0 0 1 0 10M15 3h6v6',
  train:'M3 3v18h18M6 15l4-5 4 3 7-8M17 5h4v4',
  sample:'M6 3h12l3 5-9 13L3 8zM3 8h18M9 8l3 13 3-13',
  cache:'M4 6c0-4 16-4 16 0s-16 4-16 0v12c0 4 16 4 16 0V6M4 12c0 4 16 4 16 0',
  search:'M17 10a7 7 0 1 0-14 0a7 7 0 1 0 14 0M15 15l6 6',
  tool:'M14 6a5 5 0 0 0-6 6l-5 5 4 4 5-5a6 6 0 0 0 7-8l-4 4-3-3 4-4z',
  book:'M12 6Q6 3 2 5v14q5-2 10 1 5-3 10-1V5q-4-2-10 1v14',
  log:'M4 9a9 9 0 1 1 .8 8M4 4v5h5m3-2v6l3 2',
  help:'M12 22a10 10 0 1 0 0-20a10 10 0 1 0 0 20M9 9a3 3 0 1 1 4.5 2.6c-1 .6-1.5 1.1-1.5 2.4M12 17h.01',
  arrow:'M4 12h16m-6-6 6 6-6 6',reset:'M4 9a8.5 8.5 0 1 1 1 8M4 4v5h5',
  plus:'M5 12h14M12 5v14',minus:'M5 12h14',down:'M6 9l6 6 6-6',menu:'M3 5h18M3 12h18M3 19h18',
  play:'M6 4l13 8-13 8z',stop:'M6 5v14M18 5v14',close:'M6 6l12 12M6 18L18 6',check:'M4 12l5 5L20 6',
  save:'M6 3h12v18l-6-4-6 4z',download:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
  upload:'M12 16V4m-5 5 5-5 5 5M4 16v5h16v-5',switch:'M4 8h15l-4-4M20 16H5l4 4',
  focus:'M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6M8 12a4 4 0 1 0 8 0a4 4 0 1 0-8 0',
  chart:'M4 19V9m8 10V4m8 15v-7',bolt:'M14 2L4 14h7l-1 8 10-12h-7z',
  cpu:'M5 5h14v14H5zM9 9h6v6H9zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3',
  flag:'M5 21V4c4-4 9 4 15 0v10c-6 4-11-4-15 0',
  path:'M5 3v12c0 3 2 5 5 5h8M5 11h9m0 0-3-3m3 3-3 3M18 17l3 3-3 3',
  code:'M7 7l-5 5 5 5m10-10 5 5-5 5M14 4l-4 16',clock:'M12 3a9 9 0 1 1 0 18a9 9 0 1 1 0-18M12 7v5l4 2',
  eye:'M2 12Q12-2 22 12Q12 26 2 12M9 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
  trash:'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  sort:'M8 20V4L4 8m12-4v16l4-4'
};
function ic(k,size=17){return '<svg width="'+size+'" height="'+size+'" viewBox="0 0 24 24" role="presentation" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="'+Icons[k]+'"/></svg>';}
function btn(action,label,v='',cls='',attrs=''){
  return '<button type="button" class="'+cls+'" data-do="'+action+'" data-val="'+esc(v)+'" '+attrs+'>'+label+'</button>';
}
function iconBtn(action,icon,title,v='',cls=''){return btn(action,ic(icon),v,'iconbtn '+cls,'title="'+esc(title)+'" aria-label="'+esc(title)+'"');}
function group(action,opts,cur,title,cls=''){
  return '<div class="seg '+cls+'" role="group" aria-label="'+esc(title)+'">'+opts.map((label,i)=>btn(action,label,i,i===cur?'chosen':'','aria-pressed="'+(i===cur)+'"')).join('')+'</div>';
}
function select(k,title,list,cur=S.settings[k],attrs=''){
  return '<label class="select"><span>'+esc(title)+'</span><select id="cfg-'+k+'" data-param="'+k+'" '+attrs+'>'+list.map((x,i)=>{
    const [v,t]=Array.isArray(x)?x:[i,x];return '<option value="'+v+'" '+(v===cur?'selected':'')+'>'+esc(t)+'</option>';
  }).join('')+'</select></label>';
}
const numbers=(n,base=1)=>Array.from({length:n},(_,i)=>[i+base,String(i+base)]);
const checkbox=(k,title)=>'<label class="toggle"><input type="checkbox" data-param="'+k+'" id="cfg-'+k+'" '+(S.settings[k]?'checked':'')+'><span>'+esc(title)+'</span></label>';
function slider(k,title,min,max,step=1){
  return '<label class="range"><span>'+esc(title)+'<output for="cfg-'+k+'">'+S.settings[k]+'</output></span><input id="cfg-'+k+'" type="range" min="'+min+'" max="'+max+'" step="'+step+'" value="'+S.settings[k]+'" data-param="'+k+'"></label>';
}
const field=(id,title,val,attrs='')=>'<label class="field"><span>'+esc(title)+'</span><input id="'+id+'" value="'+esc(val)+'" '+attrs+'></label>';
const chip=(s,type='')=>'<span class="chip '+type+'">'+s+'</span>';
const head=(title,right='',sub='')=>'<div class="head"><div><h2>'+title+'</h2>'+(sub?'<p class="sub">'+sub+'</p>':'')+'</div>'+right+'</div>';
const note=(html,type='')=>'<div class="note '+type+'">'+html+'</div>';
const panel=(html,cls='')=>'<section class="panel '+cls+'">'+html+'</section>';
const details=(id,title,body,open=false)=>'<details id="'+id+'" '+(open?'open':'')+'><summary>'+title+'</summary><div class="inside">'+body+'</div></details>';
const stat=(title,v,sub='')=>'<div class="stat"><span>'+title+'</span><strong>'+v+'</strong>'+(sub?'<small>'+sub+'</small>':'')+'</div>';
const bar=(text,x,value='',cls='')=>'<div class="bar-line '+cls+'"><div><span>'+text+'</span><b>'+ (value||pctText(x))+'</b></div><div class="track"><i style="width:'+clamp(100*x,0,100)+'%"></i></div></div>';
const formula=s=>'<div class="formula">'+esc(s)+'</div>';
const actionRow=s=>'<div class="row">'+s+'</div>';
function tiles(a,active,action,title,disabled=()=>false){
  return '<div class="tiles" role="group" aria-label="'+esc(title)+'">'+a.map((x,i)=>btn(action,'<small>'+(i+1)+'</small>'+esc(x),i,'tile '+(active===i?'on':''),'aria-pressed="'+(active===i)+'" aria-label="'+esc(title)+' '+(i+1)+' '+esc(x)+'" '+(disabled(i)?'disabled':''))).join('')+'</div>';
}
function heat(a,rows,cols,names=[],title='激活矩阵',active=-1){
  const bound=Math.max(1e-12,...Array.from(a,x=>Number.isFinite(x)?Math.abs(x):0));
  return '<div class="overflow" tabindex="0" role="region" aria-label="'+esc(title)+'"><table class="matrix"><caption>'+esc(title)+' · '+rows+' × '+cols+' · 蓝绿为正，橙色为负，深浅按本矩阵最大绝对值缩放</caption><thead><tr><th scope="col">位置</th>'+Array.from({length:cols},(_,i)=>'<th scope="col">'+(i+1)+'</th>').join('')+'</tr></thead><tbody>'+Array.from({length:rows},(_,i)=>'<tr class="'+(i===active?'activeRow':'')+'"><th scope="row">'+esc(names[i]??(i+1))+'</th>'+Array.from({length:cols},(_,j)=>{
    const v=a[i*cols+j],c=v>=0?'17,160,145':'234,130,74';
    return '<td style="background:rgba('+c+','+(Number.isFinite(v)?.035+.31*Math.abs(v)/bound:.02)+')" title="'+esc(v)+'">'+fmt(v,4)+'</td>';
  }).join('')+'</tr>').join('')+'</tbody></table></div>';
}
const tables=new Map(),tableState=new Map();
function cell(value,html,raw=value){return {value,html,raw};}
const cellVal=x=>x&&typeof x==='object'?x.value:x;
const cellRaw=x=>x&&typeof x==='object'?x.raw:x;
const cellHTML=x=>x&&typeof x==='object'?x.html:esc(typeof x==='number'?fmt(x,6):x);
function tableRows(id){
  const {data}=tables.get(id),{key,dir,filter}=tableState.get(id);
  const rows=data.filter(r=>r.some(x=>String(cellRaw(x)).toLowerCase().includes(filter.toLowerCase())));
  if(key>=0)rows.sort((a,b)=>{
    const x=cellVal(a[key]),y=cellVal(b[key]);
    return dir*(typeof x==='number'&&typeof y==='number'?x-y:String(x).localeCompare(String(y),'zh-CN'));
  });
  return rows;
}
function tableInner(id){
  const {cols,title}=tables.get(id),{key,dir}=tableState.get(id),r=tableRows(id);
  const th=cols.map((c,i)=>'<th scope="col" aria-sort="'+(key!==i?'none':dir===1?'ascending':'descending')+'">'+btn('sort',esc(c)+(i===key?(dir===1?' ↑':' ↓'):ic('sort',12)),id+'|'+i)+'</th>').join('');
  return '<table aria-label="'+esc(title)+'"><thead><tr>'+th+'</tr></thead><tbody>'+r.map(row=>'<tr>'+row.map((x,i)=>(i===0?'<th scope="row">':'<td>')+cellHTML(x)+(i===0?'</th>':'</td>')).join('')+'</tr>').join('')+
    (r.length?'':'<tr><td colspan="'+cols.length+'">无匹配行，请清空筛选或调整条件。</td></tr>')+'</tbody></table>';
}
function table(id,title,cols,data,canCSV=false){
  tables.set(id,{cols,data,title});
  if(!tableState.has(id)||tableState.get(id).key>=cols.length)tableState.set(id,{key:-1,dir:1,filter:''});
  return '<div class="data"><div class="table-head"><h3>'+title+'</h3><label class="filter">'+ic('search',14)+'<input type="search" id="find-'+id+'" placeholder="筛选行" aria-label="筛选'+esc(title)+'" data-filter="'+id+'" value="'+esc(tableState.get(id).filter)+'"></label>'+
    (canCSV?btn('csv',ic('download',14)+'CSV',id,'small'):'')+'</div><div tabindex="0" role="region" aria-label="'+esc(title)+'" class="overflow" id="grid-'+id+'">'+tableInner(id)+'</div></div>';
}
function plot(points,keys,labels,asPercent=false){
  if(!points.length)return note('尚无训练记录。开始训练后会显示首个测量点。');
  const width=640,height=215,x0=57,y0=15,bottom=184;
  const maxX=Math.max(1,points.at(-1).step),maxY=asPercent?1:Math.max(.01,...points.flatMap(p=>keys.map(key=>p[key])))*1.05;
  const x=v=>x0+(width-18-x0)*v/maxX,y=v=>bottom-(bottom-y0)*v/maxY;
  const ink=['#087f76','#6950cb','#e68341'];
  let svg='<svg viewBox="0 0 '+width+' '+height+'" role="img" aria-label="'+esc(labels.join('、'))+' 随训练步数的变化，具体数值见下方记录">';
  for(let i=0;i<=4;i++){
    const v=i*maxY/4,step=Math.round(i*maxX/4);
    svg+='<path d="M'+x0+' '+y(v)+'H'+(width-18)+'" stroke="#dfe6e9" stroke-dasharray="4 5"/><text x="45" y="'+(y(v)+4)+'" text-anchor="end">'+(asPercent?pct(v,0):fmt(v,2))+'</text><text x="'+x(step)+'" y="205" text-anchor="middle">'+step+'</text>';
  }
  keys.forEach((k,i)=>{
    const p=points.map(a=>x(a.step)+','+y(a[k])).join(' ');
    svg+='<polyline fill="none" stroke="'+ink[i]+'" stroke-width="2.6" stroke-linejoin="round" points="'+p+'"/>'+points.map(a=>'<circle cx="'+x(a.step)+'" cy="'+y(a[k])+'" r="3.1" stroke="white" fill="'+ink[i]+'"><title>'+a.step+' 步 · '+labels[i]+' '+fmt(a[k],6)+'</title></circle>').join('');
  });
  return '<div class="chart"><div class="legend">'+labels.map((s,i)=>'<span><i style="background:'+ink[i]+'"></i>'+s+'</span>').join('')+'<span>横轴为更新步数</span></div>'+svg+'</svg></div>';
}
