import {fees,left,right,leftNames,rightNames} from './stock.mjs';
import {cost,groupRanks,result} from './matching.mjs';
import {orders} from './orders.mjs';
import {act,mount,pack,reopen} from './archive.mjs';
import {csv,drawOld,drawPairs,receipt} from './evidence.mjs';
const id=name=>document.getElementById(name);let state=mount();let options=null;
try{const saved=sessionStorage.getItem('pairing-desk-board');if(saved)state=reopen(JSON.parse(saved));}catch(error){id('message').textContent=error.message;}
function persist(){sessionStorage.setItem('pairing-desk-board',JSON.stringify(pack(state)));}
function command(action){try{state=act(state,action);if(['adopt','lock','seal'].includes(action.type))options=null;persist();id('message').textContent='';render();}catch(error){id('message').textContent=error.message;}}
function restore(board){state=board;options=null;persist();id('message').textContent='';render();}
function download(data,type,name){const blob=new Blob([data],{type});const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download=`${state.id}-${name}`;link.click();setTimeout(()=>URL.revokeObjectURL(url),3000);}
function saveJson(value,name){download(JSON.stringify(value,null,2)+'\n','application/json',`${name}.json`);}
function saveCanvas(name){const link=document.createElement('a');link.href=id(name).toDataURL();link.download=`${state.id}-${name}.png`;link.click();}
function newOption(select,value,label){const item=document.createElement('option');item.value=value;item.textContent=label;select.append(item);}
for(let i=0;i<5;i++){
  newOption(id('left'),i,leftNames[i]);newOption(id('right'),i,rightNames[i]);
  for(const [side,names,other,preference] of [['left',leftNames,rightNames,left],['right',rightNames,leftNames,right]]){
    const card=document.createElement('div');card.className='preference '+side;
    const title=document.createElement('strong');title.textContent=names[i];
    const ranking=document.createElement('span');ranking.textContent=preference[i].map(j=>other[j]).join(' › ');card.append(title,ranking);id('preference-cards').append(card);
  }
}
function describe(block){return `${leftNames[block.left]} ↔ ${rightNames[block.right]}: left ${block.leftOrder?.current??'?'}→${block.leftOrder?.proposed??'?'}; right ${block.rightOrder?.current??'?'}→${block.rightOrder?.proposed??'?'}`;}
const next=()=>state.plan?.moves[state.pairs.length-state.plan.start];
function render(){
  const current=state.pairs.length===5?result(state.pairs):null;
  id('serial').textContent=state.id;
  id('current').textContent=`${state.pairs.length}/5 locked · spent ${cost(state.pairs)}${state.seal?' · sealed':''}`;
  id('lock').disabled=Boolean(state.seal)||state.pairs.length===5;id('seal').disabled=Boolean(state.seal)||state.pairs.length!==5;
  for(const item of id('left').options)item.disabled=state.pairs.some(pair=>pair[0]===Number(item.value));
  for(const item of id('right').options)item.disabled=state.pairs.some(pair=>pair[1]===Number(item.value));
  if(id('left').selectedOptions[0]?.disabled)id('left').value=[...id('left').options].find(item=>!item.disabled)?.value??'';
  if(id('right').selectedOptions[0]?.disabled)id('right').value=[...id('right').options].find(item=>!item.disabled)?.value??'';
  drawOld(id('old'),state.pairs);drawPairs(id('pairs'),state.pairs);
  id('blocks').textContent=current?`${current.blockCount} bilateral blocks${current.blocks.length?' · '+current.blocks.map(describe).join(' | '):' · stable'}`:'Complete the actual five pairs to test stability.';
  id('proof').disabled=!current;
  const upcoming=next();id('next-pair').disabled=!upcoming||Boolean(state.seal);
  id('next-pair').textContent=upcoming?`Lock ${leftNames[upcoming[0]]}–${rightNames[upcoming[1]]}`:'Lock next planned pair';
  id('plan-status').textContent=options?`${options.eligible} eligible · ${options.frontier.length} on frontier${options.eligible?'':` · current spend ${options.spent}`}`:state.plan?`Locked plan: ${state.plan.fee} coins · ${state.plan.blockCount} blocks`:'';
  id('orders').replaceChildren();
  for(const entry of options?.frontier??[]){
    const row=document.createElement('div');row.className='option';
    const text=document.createElement('span');text.textContent=`${entry.fee} coins · ${entry.blockCount} blocks · ${entry.arrangement.map((j,i)=>leftNames[i]+rightNames[j]).join(' ')}`;
    const button=document.createElement('button');button.dataset.fee=entry.fee;button.textContent='Adopt';button.onclick=()=>command({type:'adopt',moves:entry.moves,maxFee:options.maxFee,maxBlocks:options.maxBlocks});row.append(text,button);id('orders').append(row);
  }
  for(const button of id('stations').querySelectorAll('button'))button.disabled=!state.seal;
  const r=state.receiver;id('station').textContent=r?`${r.name} · ${r.serial} · ${r.source} · ${r.proof.verdict}`:'Dock a sealed board.';id('read').disabled=!r||r.records.length===10;
  id('cards-read').replaceChildren();
  for(const item of r?.records??[]){const row=document.createElement('li');const names=item.side==='Left'?leftNames:rightNames;const other=item.side==='Left'?rightNames:leftNames;row.textContent=`${names[item.index]} · ${item.ranking?item.ranking.map(i=>other[i]).join(' › '):'Covered'}`;id('cards-read').append(row);}
  id('receiver-blocks').textContent=r?`${r.proof.blocks.length} confirmed blocks · ${r.proof.unknown.length} unproved comparisons${r.proof.blocks.length?' · '+r.proof.blocks.map(describe).join(' | '):''}`:'';
  id('history').replaceChildren();for(const t of state.history){const row=document.createElement('li');const details=document.createElement('details');const title=document.createElement('summary');title.textContent=`${t.name} · ${t.source} · ${t.proof.verdict}`;const content=document.createElement('p');content.textContent=t.proof.blocks.length?t.proof.blocks.map(describe).join(' | '):`${t.proof.unknown.length} comparisons remain unproved`;details.append(title,content);row.append(details);id('history').append(row);}
}
id('new').onclick=()=>restore(mount());id('save').onclick=()=>saveJson(pack(state),'board');
id('open').onchange=async(event)=>{const file=event.target.files[0];if(!file)return;try{if(file.size>1e6)throw new Error('Workpiece is too large.');restore(reopen(JSON.parse(await file.text())));}catch(error){id('message').textContent=error.message;}finally{event.target.value='';}};
id('lock').onclick=()=>command({type:'lock',left:Number(id('left').value),right:Number(id('right').value)});id('seal').onclick=()=>command({type:'seal'});
id('order-form').onsubmit=event=>{event.preventDefault();try{const maxFee=id('fee').valueAsNumber,maxBlocks=id('block-cap').valueAsNumber;options={...orders(state,maxFee,maxBlocks),maxFee,maxBlocks};id('message').textContent=options.eligible?'':'No continuation meets both actual limits.';render();}catch(error){id('message').textContent=error.message;}};
id('next-pair').onclick=()=>{const pair=next();if(pair)command({type:'lock',left:pair[0],right:pair[1]});};
id('stations').onclick=event=>{if(event.target.dataset.station)command({type:'dock',name:event.target.dataset.station});};id('read').onclick=()=>command({type:'read'});
id('old-png').onclick=()=>saveCanvas('old');id('pairs-png').onclick=()=>saveCanvas('pairs');id('csv').onclick=()=>download(csv(state),'text/csv','pairs.csv');id('proof').onclick=()=>saveJson({source:state.id,pairs:state.pairs,result:result(state.pairs)},'pair-proof');id('receipt').onclick=()=>saveJson(receipt(state),'station-ticket');render();
