import {fees,left,right,validIndex} from './stock.mjs';

export function validate(pairs){
  if(!Array.isArray(pairs)||pairs.length>5||pairs.some(pair=>!Array.isArray(pair)||pair.length!==2||!pair.every(validIndex))||new Set(pairs.map(p=>p[0])).size!==pairs.length||new Set(pairs.map(p=>p[1])).size!==pairs.length)throw new Error('Each named card can be locked in only one pair.');
}
export function arrangement(pairs){
  validate(pairs);
  return Array.from({length:5},(_,i)=>pairs.find(pair=>pair[0]===i)?.[1]??null);
}
export function cost(pairs){validate(pairs);return pairs.reduce((sum,[i,j])=>sum+fees[i][j],0);}
export function groupRanks(pairs,l=left,r=right){
  validate(pairs);
  const leftRanks=[],rightRanks=[];
  for(const [i,j] of pairs){leftRanks.push(l[i].indexOf(j)+1);rightRanks.push(r[j].indexOf(i)+1);}
  return {left:leftRanks.sort((a,b)=>a-b),right:rightRanks.sort((a,b)=>a-b)};
}
export function audit(pairs,leftCards=left,rightCards=right){
  validate(pairs);
  if(pairs.length!==5)throw new Error('Read the whole actual arrangement before checking bilateral blocks.');
  const chosen=arrangement(pairs);
  const blocks=[];const unknown=[];const comparisons=[];
  for(let i=0;i<5;i++)for(let j=0;j<5;j++){
    if(chosen[i]===j)continue;
    const other=chosen.indexOf(j),l=leftCards[i],r=rightCards[j];
    const leftOrder=l?{current:l.indexOf(chosen[i])+1,proposed:l.indexOf(j)+1}:null;
    const rightOrder=r?{current:r.indexOf(other)+1,proposed:r.indexOf(i)+1}:null;
    const leftWants=leftOrder?leftOrder.proposed<leftOrder.current:null;
    const rightWants=rightOrder?rightOrder.proposed<rightOrder.current:null;
    const status=leftWants===false||rightWants===false?'Clear':leftWants&&rightWants?'Blocking':'Unknown';
    const item={left:i,right:j,partners:[chosen[i],other],leftOrder,rightOrder,status};
    comparisons.push(item);
    if(status==='Blocking')blocks.push(item);
    if(status==='Unknown')unknown.push(item);
  }
  return {blocks,unknown,comparisons};
}
export function result(pairs){
  const {blocks,comparisons}=audit(pairs);
  return {arrangement:arrangement(pairs),fee:cost(pairs),histogram:groupRanks(pairs),blocks,comparisons,blockCount:blocks.length};
}
