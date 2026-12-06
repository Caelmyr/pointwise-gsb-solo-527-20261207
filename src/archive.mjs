import {fees,stations,validIndex} from './stock.mjs';
import {result,validate} from './matching.mjs';
import {orders} from './orders.mjs';
import {inspect,readCard} from './receiver.mjs';
const encode=JSON.stringify;
export function checksum(text){let hash=2166136261;for(const c of text)hash=Math.imul(hash^c.charCodeAt(0),16777619);return (hash>>>0).toString(16).padStart(8,'0');}
export function mount(id=`PD-${crypto.randomUUID().slice(0,8).toUpperCase()}`){
  if(!/^PD-[0-9A-F]{8}$/.test(id))throw new Error('Invalid actual workpiece serial.');
  return {id,pairs:[],plan:null,seal:null,receiver:null,history:[],actions:[]};
}
const commands={lock:['left','right'],adopt:['moves','maxFee','maxBlocks'],seal:[],dock:['name'],read:[]};
export function act(old,action){
  const type=action?.type;
  if(!Object.hasOwn(commands,type)||Object.keys(action).length!==commands[type].length+1||!commands[type].every(k=>Object.hasOwn(action,k)))throw new Error('Unknown pairing command.');
  const s=structuredClone(old);
  switch(type){
    case 'lock':{
      const pair=[action.left,action.right];
      if(s.seal||!pair.every(validIndex)||s.plan&&encode(s.plan.moves[s.pairs.length-s.plan.start])!==encode(pair))throw new Error('Use the actual next pair in the locked order.');
      const next=[...s.pairs,pair];validate(next);s.pairs=next;
      break;
    }
    case 'adopt':{
      const entry=orders(s,action.maxFee,action.maxBlocks).frontier.find(item=>encode(item.moves)===encode(action.moves));
      if(!entry)throw new Error('No non-dominated assignment meets those limits.');
      s.plan={...entry,start:s.pairs.length,maxFee:action.maxFee,maxBlocks:action.maxBlocks};
      break;
    }
    case 'seal':{
      if(s.seal||s.pairs.length!==5)throw new Error('Complete all five real pairs before sealing.');
      s.seal={source:s.id,pairs:s.pairs,result:result(s.pairs)};
      break;
    }
    case 'dock':{
      if(!s.seal||!Object.hasOwn(stations,action.name))throw new Error('Dock a complete actual sealed pair set.');
      s.receiver={name:action.name,serial:stations[action.name].serial,source:s.seal.source,records:[],proof:inspect(s.seal,[])};
      break;
    }
    case 'read':{
      const r=s.receiver;
      if(!r||r.records.length===10)throw new Error('All available physical station cards have already been attempted.');
      r.records.push(readCard(r.name,r.records.length));r.proof=inspect(s.seal,r.records);
      if(r.records.length===10)s.history.push(r);
      break;
    }
  }
  s.actions.push(structuredClone(action));return s;
}
export const pack=state=>({version:'pairing-desk-1',state,checksum:checksum(encode(state))});
export function reopen(document){
  const {version,state,checksum:seal}=document??{};
  if(version!=='pairing-desk-1'||!state||!Array.isArray(state.actions)||state.actions.length>140||seal!==checksum(encode(state)))throw new Error('Invalid Pairing Desk record.');
  let rebuilt=mount(state.id);for(const command of state.actions)rebuilt=act(rebuilt,command);
  if(encode(rebuilt)!==encode(state))throw new Error('Saved pairs or station cards disagree with the physical replay.');return rebuilt;
}
