import { stations, validIndex } from './stock.mjs';
import { result, validate } from './matching.mjs';
import { orders } from './orders.mjs';
import { desks, isDesk, readStationCard, inspectStation } from './desks.mjs';
import { tieRegistration } from './profiles.mjs';
const encode = JSON.stringify;
export function checksum(text){let hash=2166136261;for(const c of text)hash=Math.imul(hash^c.charCodeAt(0),16777619);return (hash>>>0).toString(16).padStart(8,'0');}
export function mount(id=`PD-${crypto.randomUUID().slice(0,8).toUpperCase()}`){
  if(!/^PD-[0-9A-F]{8}$/.test(id))throw new Error('Invalid actual workpiece serial.');
  return {id,pairs:[],plan:null,seal:null,receiver:null,history:[],actions:[],profile:'strict',metric:'weak',registration:null};
}
const commands={lock:['left','right'],adopt:['moves','maxFee','maxBlocks'],seal:[],dock:['name'],read:[],'set-profile':['profile'],'set-metric':['metric']};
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
      s.seal={source:s.id,pairs:s.pairs,result:result(s.pairs),profile:s.profile};
      break;
    }
    case 'dock':{
      if(!s.seal||!(Object.hasOwn(stations,action.name)||Object.hasOwn(desks,action.name)))throw new Error('Dock a complete actual sealed pair set.');
      if(isDesk(action.name)){
        const desk=desks[action.name];
        s.receiver={name:action.name,serial:desk.serial,kind:'tie-desk',criterion:desk.criterion,profileId:desk.profileId,source:s.seal.source,records:[],proof:inspectStation(action.name,s.seal,[])};
      }else{
        s.receiver={name:action.name,serial:stations[action.name].serial,kind:'stock',source:s.seal.source,records:[],proof:inspectStation(action.name,s.seal,[])};
      }
      break;
    }
    case 'read':{
      const r=s.receiver;
      if(!r||r.records.length===10)throw new Error('All available physical station cards have already been attempted.');
      r.records.push(readStationCard(r.name,r.records.length));
      r.proof=inspectStation(r.name,s.seal,r.records);
      if(r.records.length===10)s.history.push(r);
      break;
    }
    case 'set-profile':{
      if(action.profile!=='strict'&&action.profile!=='tie')throw new Error('Unknown preference profile.');
      if(s.seal)throw new Error('A sealed source keeps its registered profile; start a new workpiece to switch profiles.');
      s.profile=action.profile;
      s.registration=action.profile==='tie'?structuredClone(tieRegistration):null;
      s.plan=null; // the previous工单 was enumerated under the old definitions
      break;
    }
    case 'set-metric':{
      if(action.metric!=='weak'&&action.metric!=='strong')throw new Error('Acceptance metric must be weak or strong.');
      s.metric=action.metric;
      break;
    }
  }
  s.actions.push(structuredClone(action));return s;
}
export const pack=state=>({version:'pairing-desk-1',state,checksum:checksum(encode(state))});
export function reopen(document){
  const {version,state,checksum:seal}=document??{};
  if(version!=='pairing-desk-1'||!state||!Array.isArray(state.actions)||state.actions.length>200||seal!==checksum(encode(state)))throw new Error('Invalid Pairing Desk record.');
  let rebuilt=mount(state.id);for(const command of state.actions)rebuilt=act(rebuilt,command);
  if(encode(rebuilt)!==encode(state))throw new Error('Saved pairs or station cards disagree with the physical replay.');return rebuilt;
}
