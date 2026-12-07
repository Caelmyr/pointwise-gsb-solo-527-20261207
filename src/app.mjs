import {leftNames,rightNames} from './stock.mjs';
import {cost,result} from './matching.mjs';
import {orders,diagnose} from './orders.mjs';
import {act,mount,pack,reopen} from './archive.mjs';
import {csv,drawOld,drawPairs,receipt} from './evidence.mjs';
import {auditProfile,witnessText} from './blocks.mjs';
import {profiles,tieProfile,gradeTable,describeLevels,tieRegistration} from './profiles.mjs';
const id=name=>document.getElementById(name);
let state=mount();let options=null;let auditView='all';
try{const saved=sessionStorage.getItem('pairing-desk-board');if(saved)state=reopen(JSON.parse(saved));}catch(error){id('message').textContent=error.message;}
function persist(){sessionStorage.setItem('pairing-desk-board',JSON.stringify(pack(state)));}
function command(action){try{state=act(state,action);if(['adopt','lock','seal','set-profile'].includes(action.type))options=null;persist();id('message').textContent='';render();}catch(error){id('message').textContent=error.message;}}
function restore(board){state=board;options=null;persist();id('message').textContent='';render();}
function download(data,type,name){const blob=new Blob([data],{type});const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download=`${state.id}-${name}`;link.click();setTimeout(()=>URL.revokeObjectURL(url),3000);}
function saveJson(value,name){download(JSON.stringify(value,null,2)+'\n','application/json',`${name}.json`);}
function saveCanvas(name){const link=document.createElement('a');link.href=id(name).toDataURL();link.download=`${state.id}-${name}.png`;link.click();}
function newOption(select,value,label){const item=document.createElement('option');item.value=value;item.textContent=label;select.append(item);}
for(let i=0;i<5;i++){newOption(id('left'),i,leftNames[i]);newOption(id('right'),i,rightNames[i]);}

/* ---------- preference cards (profile-aware, tie groups never flattened) ---------- */
function renderCards(){
  const grid=id('preference-cards');grid.replaceChildren();
  const profile=profiles[state.profile]??profiles.strict;
  for(const [sideKey,names] of [['left',leftNames],['right',rightNames]]){
    const side=sideKey==='left'?'Left':'Right';
    const levelsOf=profile[sideKey];
    const registered=(profile.tieRegistration?.groups??[]).filter(g=>g.side===side);
    for(let i=0;i<5;i++){
      const isTieCard=levelsOf[i].some(level=>level.length>1);
      const card=document.createElement('div');card.className='preference '+sideKey+(isTieCard?' tied':'');
      const title=document.createElement('strong');title.textContent=names[i]+(registered.some(g=>g.card===i)?' · 真实并列':'');
      const ranking=document.createElement('span');ranking.className='ranking-chain';ranking.textContent=describeLevels(profile,side,i);
      card.append(title,ranking);grid.append(card);
    }
  }
}
function renderTieTruth(){
  const body=id('tie-truth-body');if(!body)return;body.replaceChildren();
  if(state.profile!=='tie'){const p=document.createElement('p');p.textContent='当前为原严格榜：左五张与右 R1–R4 均保持原严格序；R0 的原严格序为 D › A › C › B › E。切换到 Tie profile 即登记真实并列 R0：C 与 B 共用第 3 等级。';body.append(p);return;}
  const reg=tieRegistration;
  const intro=document.createElement('p');intro.textContent=reg.title+'。'+reg.note;body.append(intro);
  for(const g of reg.groups){
    const box=document.createElement('div');box.className='tie-group';
    const line=document.createElement('div');line.textContent=`${g.side==='Right'?'右牌 R'+g.card:'左牌'} 的登记并列组：`;
    const grade=document.createElement('span');grade.className='tie-grade';grade.textContent='第 '+g.grade+' 级';
    const members=document.createElement('strong');members.textContent=g.names.join(' ＝ ');
    const chain=document.createElement('div');chain.className='tie-chain';chain.textContent='R0 等级链：'+describeLevels(tieProfile,'Right',0);
    box.append(line,grade,members,chain);body.append(box);
  }
  const table=document.createElement('div');table.className='tie-chain';
  table.textContent='R0 对五位左牌的真实等级：D=1，A=2，C=3，B=3（共用），E=5。比较只认等级数字，组内成员顺序与牌号均不参与判定。';
  body.append(table);
}

/* ---------- reference boards built by real one-by-one locks + seal ---------- */
const REFERENCES={
  stable:{id:'PD-527A5271',arrangement:[1,3,0,4,2],label:'1,3,0,4,2'},
  contrast:{id:'PD-527B5272',arrangement:[3,0,1,4,2],label:'3,0,1,4,2'},
};
function buildReference(which){
  const ref=REFERENCES[which];if(!ref)return;
  let s=mount(ref.id);
  ref.arrangement.forEach((j,i)=>{s=act(s,{type:'lock',left:i,right:j});});
  s=act(s,{type:'seal'});
  restore(s);
  id('message').textContent=`Reference board ${ref.label} built with five actual locks and sealed as ${ref.id}; old rank histogram is the unchanged original columns.`;
}

const describe=item=>`${leftNames[item.left]} ↔ ${rightNames[item.right]}: left ${item.leftOrder?.current??'?'}→${item.leftOrder?.proposed??'?'}${item.leftOrder?.tied?'＝tie':''}; right ${item.rightOrder?.current??'?'}→${item.rightOrder?.proposed??'?'}${item.rightOrder?.tied?'＝tie':''}`;
const next=()=>state.plan?.moves[state.pairs.length-state.plan.start];

function renderAuditTable(report){
  const wrap=id('audit-table');wrap.replaceChildren();
  const rows=report?report.comparisons:[];
  const shown=auditView==='block'?rows.filter(r=>r.weak||r.strong||r.leftTied||r.rightTied):rows;
  if(!report){const p=document.createElement('p');p.textContent='锁满真实五对后，这里逐项列出全部 20 个实际未配跨侧两件的四方名次与弱/强/并列判定。';wrap.append(p);return;}
  for(const item of shown){
    const row=document.createElement('div');row.className='audit-row'+(item.weak?' is-block':item.strong?' is-strong':'');
    const name=document.createElement('span');name.className='pair-name';name.textContent=`${leftNames[item.left]} ↔ ${rightNames[item.right]}`;
    const ranks=document.createElement('span');ranks.className='ranks';ranks.textContent=witnessText(item,leftNames,rightNames);
    const badges=document.createElement('span');badges.className='badges';
    const badge=document.createElement('span');
    if(item.weak){badge.className='badge weak';badge.textContent='弱阻挡';}
    else if(item.strong){badge.className='badge strong';badge.textContent='强阻挡';}
    else{badge.className='badge clear';badge.textContent='Clear';}
    badges.append(badge);
    if(item.leftTied||item.rightTied){const t=document.createElement('span');t.className='badge tie';t.textContent='并列';badges.append(t);}
    row.append(name,ranks,badges);wrap.append(row);
  }
  if(auditView==='block'&&!shown.length){const p=document.createElement('p');p.textContent='当前档没有任何弱/强阻挡或并列相关比较。';wrap.append(p);}
}

function render(){
  const complete=state.pairs.length===5;
  const profile=profiles[state.profile]??profiles.strict;
  id('serial').textContent=`${state.id} · ${profile.label}`;
  id('current').textContent=`${state.pairs.length}/5 locked · spent ${cost(state.pairs)}${state.seal?' · sealed':''} · metric ${state.metric}`;
  id('lock').disabled=Boolean(state.seal)||state.pairs.length===5;
  id('seal').disabled=Boolean(state.seal)||state.pairs.length!==5;
  id('lock-ar1').disabled=Boolean(state.seal)||state.pairs.length===5||state.pairs.some(p=>p[0]===0||p[1]===1);
  for(const item of id('left').options)item.disabled=state.pairs.some(pair=>pair[0]===Number(item.value));
  for(const item of id('right').options)item.disabled=state.pairs.some(pair=>pair[1]===Number(item.value));
  if(id('left').selectedOptions[0]?.disabled)id('left').value=[...id('left').options].find(item=>!item.disabled)?.value??'';
  if(id('right').selectedOptions[0]?.disabled)id('right').value=[...id('right').options].find(item=>!item.disabled)?.value??'';
  renderCards();renderTieTruth();
  for(const btn of document.querySelectorAll('.profile-btn')){btn.classList.toggle('active',btn.dataset.profile===state.profile);btn.disabled=Boolean(state.seal);}
  id('profile-badge').textContent=state.profile==='tie'?'已登记真实分组：R0 {C,B} 共用第3级；重开按动作日志复算':state.registration?'':'原严格榜（无并列）';
  const grades=state.profile==='tie'?gradeTable(tieProfile):null;
  const audit=complete?auditProfile(state.pairs,state.profile,state.metric):null;
  drawOld(id('old'),state.pairs,grades);drawPairs(id('pairs'),state.pairs,audit);
  if(complete){
    id('blocks').textContent=`弱阻挡 ${audit.weakCount} · 强阻挡 ${audit.strongCount} · 当前验收指标 ${state.metric}（计 ${audit.blockCount}）`+
      (audit.blocks.length?'：'+audit.blocks.map(describe).join(' | '):' · 该标准下无阻挡');
  }else{
    id('blocks').textContent=`${state.pairs.length}/5 已锁；锁满后核验全部 20 个未配跨侧比较（原表四方名次，不拼旧柱）。`;
  }
  id('proof').disabled=!complete;
  renderAuditTable(audit);
  const upcoming=next();id('next-pair').disabled=!upcoming||Boolean(state.seal);
  id('next-pair').textContent=upcoming?`Lock ${leftNames[upcoming[0]]}–${rightNames[upcoming[1]]}`:'Lock next planned pair';
  id('plan-status').textContent=options?`${options.eligible} eligible · ${options.frontier.length} on frontier · metric ${options.metric} · profile ${options.profile}${options.eligible?'':` · current spend ${options.spent}`}`:state.plan?`Locked plan: ${state.plan.fee} coins · ${state.plan.blockCount} ${state.metric} blocks · start ${state.plan.start}`:'Set limits and enumerate the remaining real arrangements.';
  id('orders').replaceChildren();
  for(const entry of options?.frontier??[]){
    const row=document.createElement('div');row.className='option';
    const text=document.createElement('span');
    text.textContent=`${entry.fee} coins · ${options.metric} blocks ${entry.blockCount}（弱${entry.weakCount}/强${entry.strongCount}）· ${entry.arrangement.map((j,i)=>leftNames[i]+rightNames[j]).join(' ')}`;
    const button=document.createElement('button');button.textContent='Adopt · 采纳此工单';
    button.onclick=()=>adoptEntry(entry);row.append(text,button);id('orders').append(row);
  }
  for(const button of id('stations').querySelectorAll('button'))button.disabled=!state.seal;
  const r=state.receiver;
  id('station').textContent=r?`${r.name} desk · ${r.serial} · source ${r.source}${r.criterion?` · criterion ${r.criterion}`:''} · ${r.proof.verdict}`:'Dock a sealed board to a receiving desk.';
  const readDisabled=!r||r.records.length===10||(r.kind==='tie-desk'&&r.records.length>=5);
  id('read').disabled=readDisabled;
  id('read').textContent=r?.kind==='tie-desk'&&r.records.length>=5?'Left five read · save handoff, then read right cards on the new phone page':'Read next preference card · 读下一张实牌';
  id('desk-handoff').disabled=!(r?.kind==='tie-desk'&&r.records.length>=5&&r.records.length<10);
  id('cards-read').replaceChildren();
  for(const [pos,item] of (r?.records??[]).entries()){
    const row=document.createElement('li');
    const order=document.createElement('span');order.className='read-pos';order.textContent=`${pos+1}. `;
    let body;
    if(item.ranking===null){body=document.createElement('span');body.textContent=`${item.side==='Left'?leftNames[item.index]:rightNames[item.index]} · Covered（整张未读，不以源表代读）`;}
    else if(item.levels){body=document.createElement('span');body.textContent=`${item.side==='Left'?leftNames[item.index]:rightNames[item.index]} · ${item.levels.map(level=>level.map(k=>(item.side==='Left'?rightNames:leftNames)[k]).join(' = ')+(level.length>1?'（并列）':'')).join(' › ')}`;}
    else{const names=item.side==='Left'?rightNames:leftNames;body=document.createElement('span');body.textContent=`${(item.side==='Left'?leftNames:rightNames)[item.index]} · ${item.ranking.map(i=>names[i]).join(' › ')}`;}
    row.append(order,body);id('cards-read').append(row);
  }
  if(r){
    const p=r.proof;
    if(r.kind==='tie-desk'){
      id('receiver-blocks').textContent=`${p.blocks.length} ${p.criterion} blocks proven · weak ${p.weakCount} / strong ${p.strongCount} · ${p.unknown.length} unproved comparisons`+(p.blocks.length?' · '+p.blocks.map(describe).join(' | '):'');
    }else{
      id('receiver-blocks').textContent=`${p.blocks.length} confirmed blocks · ${p.unknown.length} unproved comparisons${p.blocks.length?' · '+p.blocks.map(describe).join(' | '):''}`;
    }
  }else id('receiver-blocks').textContent='';
  id('history').replaceChildren();
  for(const t of state.history){
    const row=document.createElement('li');const details=document.createElement('details');const title=document.createElement('summary');
    title.textContent=`${t.name} · ${t.serial} · ${t.source} · ${t.proof.verdict}${t.criterion?` (${t.criterion})`:''}`;
    const content=document.createElement('p');
    content.textContent=t.proof.blocks.length?t.proof.blocks.map(describe).join(' | '):`${t.proof.unknown?.length??0} comparisons remain unproved`;
    details.append(title,content);row.append(details);id('history').append(row);
  }
}

function adoptEntry(entry){
  try{
    let s=state;
    if(s.metric!==options.metric)s=act(s,{type:'set-metric',metric:options.metric});
    s=act(s,{type:'adopt',moves:entry.moves,maxFee:options.maxFee,maxBlocks:options.maxBlocks});
    state=s;options=null;persist();id('message').textContent=`Adopted ${entry.fee}-coin ${state.metric} plan; use “Lock next planned pair” for each real lock (trial enumeration never locks).`;render();
  }catch(error){id('message').textContent=error.message;}
}

/* ---------- handoff to the independent phone page ---------- */
function sendToPhone(key,url,label){
  try{
    const doc=pack(state);
    localStorage.setItem(key,JSON.stringify(doc));
    const win=window.open(url,'pairing-phone-'+key);
    if(!win)id('message').textContent='Popup blocked: allow popups or open '+url+' directly (the save is also in this browser storage).';
    else id('message').textContent=label+' — saved handoff is ready in the new phone page.';
  }catch(error){id('message').textContent=error.message;}
}

/* ---------- event wiring ---------- */
id('new').onclick=()=>restore(mount());
id('save').onclick=()=>saveJson(pack(state),'board');
id('open').onchange=async event=>{const file=event.target.files[0];if(!file)return;try{if(file.size>1e6)throw new Error('Workpiece is too large.');restore(reopen(JSON.parse(await file.text())));}catch(error){id('message').textContent=error.message;}finally{event.target.value='';}};
id('lock').onclick=()=>command({type:'lock',left:Number(id('left').value),right:Number(id('right').value)});
id('lock-ar1').onclick=()=>command({type:'lock',left:0,right:1});
id('seal').onclick=()=>command({type:'seal'});
id('ref-stable').onclick=()=>buildReference('stable');
id('ref-contrast').onclick=()=>buildReference('contrast');
document.querySelectorAll('.profile-btn').forEach(btn=>btn.onclick=()=>command({type:'set-profile',profile:btn.dataset.profile}));
id('audit-filter').onclick=event=>{const btn=event.target.closest('button[data-audit]');if(!btn)return;auditView=btn.dataset.audit;document.querySelectorAll('.audit-btn').forEach(b=>b.classList.toggle('active',b===btn));render();};
id('order-form').onsubmit=event=>{
  event.preventDefault();
  try{
    const maxFee=id('fee').valueAsNumber,maxBlocks=id('block-cap').valueAsNumber,metric=id('metric').value;
    const result_=orders(state,maxFee,maxBlocks,metric);
    options={...result_,maxFee,maxBlocks,metric};
    const diag=diagnose(state,maxFee,maxBlocks,metric);
    const hard=id('hardline');hard.textContent=hardLineText(diag);hard.className=diag.feasible===0?'hardline':'hardline ok';
    id('message').textContent=options.eligible?'':`No continuation meets fee ≤ ${maxFee} and ${metric} blocks ≤ ${maxBlocks}.`;
    render();
  }catch(error){id('message').textContent=error.message;}
};
function hardLineText(d){
  const metricCn=d.metric==='weak'?'弱阻挡':'强阻挡';
  const lines=[`真实锁位诊断：本档已锁 ${d.prefix.map(([i,j])=>leftNames[i]+rightNames[j]).join('、')||'（空）'}，已花 ${d.spent}；同一真实锁位余下 ${d.domain} 个完整安排。`];
  lines.push(`在费 ≤ ${d.capFee} 内，${metricCn} 最少为 ${d.minMetricWithinFee??'—'}；全域 ${metricCn} 最少 ${d.minMetricInDomain}。满足费≤${d.capFee} 且 ${metricCn}≤${d.capBlocks} 的可续方案：${d.feasible} 个。`);
  if(d.feasible===0){
    const b=d.best;
    const blockNames=(b.blocks??[]).map(x=>`${leftNames[x.left]}↔${rightNames[x.right]}`).join('、')||'无已证';
    lines.push(`真实硬线：不存在可续方案，原档（${d.prefix.map(([i,j])=>leftNames[i]+rightNames[j]).join('、')}）保持不变，不采纳任何工单、不改首对。`);
    lines.push(`最接近的真实续排 ${b.arrangement.map((j,i)=>leftNames[i]+rightNames[j]).join(' ')}（费 ${b.fee}，弱 ${b.weak}/强 ${b.strong}）仍有不可避免的 ${metricCn}：${blockNames}。`);
    const gs=d.globalStable.filter(g=>g[d.metric]===0);
    if(gs.length){lines.push(`注意：全表虽存在 ${metricCn}=0 的全局稳档 ${gs.map(g=>g.arrangement.map((j,i)=>leftNames[i]+rightNames[j]).join(' ')).join('；')}（费 ${gs.map(g=>g.fee).join('/')}），但其首对不是真实首锁，不能为全局稳而改签 A 的首对。`);}
  }
  return lines.join('\n');
}
id('next-pair').onclick=()=>{const pair=next();if(pair)command({type:'lock',left:pair[0],right:pair[1]});};
id('stations').onclick=event=>{if(event.target.dataset.station)command({type:'dock',name:event.target.dataset.station});};
id('read').onclick=()=>command({type:'read'});
id('desk-handoff').onclick=()=>sendToPhone('pairing-desk-phone-desk','phone.html?handoff=desk','Equal/Strict 左五张已实读并保存交接');
id('phone-board').onclick=()=>sendToPhone('pairing-desk-phone-board','phone.html?handoff=board','当前工件已保存并送到独立手机页');
id('phone-return').onclick=()=>{try{const raw=localStorage.getItem('pairing-desk-phone-return');if(!raw)throw new Error('手机页尚未回传台票（在手机页点“回传主页”）。');restore(reopen(JSON.parse(raw)));id('message').textContent='已取回手机页完成的真实台票并通过复算。';}catch(error){id('message').textContent=error.message;}};
id('old-png').onclick=()=>saveCanvas('old');id('pairs-png').onclick=()=>saveCanvas('pairs');id('csv').onclick=()=>download(csv(state,state.profile),'text/csv','pairs.csv');id('proof').onclick=()=>saveJson({source:state.id,profile:state.profile,pairs:state.pairs,strictResult:result(state.pairs),audit:auditProfile(state.pairs,state.profile,state.metric)},'pair-proof');id('receipt').onclick=()=>saveJson(receipt(state),'station-ticket');
render();
