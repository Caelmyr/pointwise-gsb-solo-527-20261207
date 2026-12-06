import {result,validate,cost} from './matching.mjs';

export function completions(prefix){
  validate(prefix);const options=[];
  const open=Array.from({length:5},(_,i)=>i).filter(i=>!prefix.some(pair=>pair[0]===i));
  const free=Array.from({length:5},(_,i)=>i).filter(i=>!prefix.some(pair=>pair[1]===i));
  function visit(pairs,available,at){
    if(at===open.length){options.push({moves:pairs.slice(prefix.length),...result(pairs)});return;}
    for(const j of available)visit([...pairs,[open[at],j]],available.filter(i=>i!==j),at+1);
  }
  visit(prefix,free,0);return options;
}
export function orders(state,maxFee,maxBlocks){
  if(state.seal||!Number.isInteger(maxFee)||maxFee<0||!Number.isInteger(maxBlocks)||maxBlocks<0||maxBlocks>20)throw new Error('Use an unfinished order and nonnegative integer limits.');
  const all=completions(state.pairs);
  const eligible=all.filter(item=>item.fee<=maxFee&&item.blockCount<=maxBlocks);
  const frontier=eligible.filter(item=>!eligible.some(other=>other.fee<=item.fee&&other.blockCount<=item.blockCount&&(other.fee<item.fee||other.blockCount<item.blockCount)));
  frontier.sort((x,y)=>x.fee-y.fee||x.blockCount-y.blockCount);
  return {eligible:eligible.length,frontier,minimumFee:Math.min(...all.map(i=>i.fee)),minimumBlocks:Math.min(...all.map(i=>i.blockCount)),spent:cost(state.pairs)};
}
