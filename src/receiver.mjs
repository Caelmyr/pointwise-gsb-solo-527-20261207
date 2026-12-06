import {card,sides,stations} from './stock.mjs';
import {audit} from './matching.mjs';
export function readCard(name,position){
  if(!Object.hasOwn(stations,name)||!Number.isInteger(position)||position<0||position>=10)throw new Error('No registered physical card at this station.');
  return card(name,sides[Math.floor(position/5)],position%5);
}
export function inspect(seal,records){
  const left=Array(5).fill(null),right=Array(5).fill(null);
  for(const sample of records){(sample.side==='Left'?left:right)[sample.index]=sample.ranking;}
  const proof=audit(seal.pairs,left,right);
  const missing=records.length<10||records.some(item=>item.ranking===null);
  const verdict=proof.blocks.length?'Rejected':missing?'Pending':'Accepted';
  return {...proof,verdict,missing};
}
