'use strict';
/* 教学 BPE 操作 Unicode 码点，保留原始字面量回退；与网络的固定字符表分开。 */
const Codec=(()=>{
  const special=['<未知>','<结束>'],encoder=new TextEncoder();
  const bytes=s=>encoder.encode(s).length;
  function split(s,protect){
    const items=[];let i=0;
    while(i<s.length){
      const tag=protect&&special.find(x=>s.startsWith(x,i));
      const text=tag||String.fromCodePoint(s.codePointAt(i));
      items.push({text,protected:!!tag});i+=text.length;
    }
    return items;
  }
  function join(parts,a,b){
    const result=[];
    for(let i=0;i<parts.length;i++){
      const item=parts[i],next=parts[i+1];
      if(!item.protected&&!next?.protected&&item.text===a&&next?.text===b){result.push({text:a+b,protected:false});i++;}
      else result.push(item);
    }
    return result;
  }
  function train(corpus,limit,protect=true){
    if(!corpus||Array.from(corpus).length>2048||!Number.isInteger(limit)||limit<0||limit>80)throw Error('语料需为 1–2048 个码点，合并上限为 0–80');
    let parts=split(corpus,protect);
    const vocab=Array.from(new Set([...(protect?special:[]),...parts.map(x=>x.text)])),merges=[];
    const original=parts.length,base=vocab.length;
    for(let t=0;t<limit;t++){
      const counts=new Map();let best;
      for(let i=1;i<parts.length;i++){
        const x=parts[i-1],y=parts[i];if(x.protected||y.protected)continue;
        const key=JSON.stringify([x.text,y.text]);
        if(!counts.has(key))counts.set(key,{a:x.text,b:y.text,n:0});
        counts.get(key).n++;
      }
      for(const row of counts.values())if(!best||row.n>best.n)best=row;
      if(!best||best.n<2)break;
      const {a,b}=best;
      parts=join(parts,a,b);
      if(!vocab.includes(a+b))vocab.push(a+b);
      merges.push({...best,id:vocab.indexOf(a+b),length:parts.length});
    }
    return {protect,vocab,base,merges,original,size:parts.length};
  }
  function encode(s,table){
    let parts=split(s,table.protect);
    for(const {a,b} of table.merges)parts=join(parts,a,b);
    let cp=0,offset=0;
    return parts.map(({text,protected:tag})=>{
      const item={id:table.vocab.indexOf(text),text,tag,cp,offset,width:bytes(text),chars:Array.from(text).length};
      cp+=item.chars;offset+=item.width;return item;
    });
  }
  function decode(items,table){
    return items.map(({id,text})=>{if(id===-1)return text;if(!Number.isInteger(id)||table.vocab[id]===undefined)throw Error('词表 ID 越界');return table.vocab[id];}).join('');
  }
  return {split,bytes,train,encode,decode};
})();
if(typeof module!=='undefined')module.exports=Codec;
