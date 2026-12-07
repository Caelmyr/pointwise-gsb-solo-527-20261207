import {leftNames,rightNames,fees} from './stock.mjs';
import {act,reopen,pack} from './archive.mjs';
import {cost} from './matching.mjs';
import {auditProfile,witnessText} from './blocks.mjs';
import {receipt} from './evidence.mjs';
const $=id=>document.getElementById(id);
const params=new URLSearchParams(location.search);
const mode=params.get('handoff')==='desk'?'desk':'board';
const HANDOFF_KEY=mode==='desk'?'pairing-desk-phone-desk':'pairing-desk-phone-board';
const CURRENT_KEY='pairing-desk-phone-current';
const RETURN_KEY='pairing-desk-phone-return';
let state=null;
function msg(text){$('phone-msg').textContent=text||'';}
function download(data,name){const blob=new Blob([data],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);}
function save(){localStorage.setItem(CURRENT_KEY,JSON.stringify(pack(state)));}
function loadDoc(doc){state=reopen(doc);save();$('phone-empty').hidden=true;msg('');render();}
function tryAutoLoad(){
  const raw=localStorage.getItem(HANDOFF_KEY)||localStorage.getItem(CURRENT_KEY);
  if(!raw)return;
  try{loadDoc(JSON.parse(raw));$('phone-mode').textContent=mode==='desk'?'Desk handoff loaded · 接台右牌续读':'Board handoff loaded · 工件续配';}
  catch(error){msg('交接档复开失败：'+error.message);}
}
function run(action,ok){try{state=act(state,action);save();msg(ok??'');render();}catch(error){msg(error.message);}}
function chainText(item){
  if(item.ranking===null)return 'Covered · 整张未读（不以源表代读）';
  if(item.levels){const names=item.side==='Left'?rightNames:leftNames;
    return item.levels.map(level=>level.map(k=>names[k]).join(' = ')+(level.length>1?'（共用等级）':'')).join(' › ');}
  const names=item.side==='Left'?rightNames:leftNames;
  return item.ranking.map(i=>names[i]).join(' › ');
}
function renderBoard(){
  const view=$('board-view');$('desk-view').hidden=true;view.hidden=false;
  if(!state){view.innerHTML='';return;}
  const complete=state.pairs.length===5;
  const audit=complete?auditProfile(state.pairs,state.profile,state.metric):null;
  const upcoming=state.plan?.moves[state.pairs.length-state.plan.start];
  const opts=(arr,used)=>arr.map((n,i)=>`<option value="${i}" ${used(i)?'disabled':''}>${n}</option>`).join('');
  const usedL=i=>state.pairs.some(p=>p[0]===i),usedR=j=>state.pairs.some(p=>p[1]===j);
  view.innerHTML=`
    <h2>工件续配 · ${state.id}</h2>
    <div class="phone-summary">profile <b>${state.profile}</b> · metric <b>${state.metric}</b><br>
    已锁 <b>${state.pairs.length}/5</b> · 实花 <b>${cost(state.pairs)}</b> 币${state.seal?' · 已封板 '+state.seal.source:''}</div>
    <ul class="phone-pairs">${state.pairs.map(([i,j])=>`<li><span>${leftNames[i]} ↔ ${rightNames[j]}</span><span>fee ${fees[i][j]}</span></li>`).join('')||'<li>尚无实锁</li>'}</ul>
    ${state.seal?'':`<div class="phone-controls">
      <label>左牌<select id="p-left">${opts(leftNames,usedL)}</select></label>
      <label>右牌<select id="p-right">${opts(rightNames,usedR)}</select></label>
      <button id="p-lock" type="button">锁这对</button>
    </div>
    <div class="phone-actions">
      <button id="p-next" type="button" ${upcoming?'':'disabled'}>${upcoming?`锁计划下一对 ${leftNames[upcoming[0]]}–${rightNames[upcoming[1]]}`:'无待锁计划对'}</button>
    </div>`}
    ${complete?`<div class="phone-banner ${audit.blockCount?'reject':'accept'}">${state.metric} 标准：弱 ${audit.weakCount} · 强 ${audit.strongCount} · 当前计 ${audit.blockCount} 个阻挡</div>
      <div class="phone-reasons">${audit.comparisons.filter(c=>c.weak||c.strong).map(c=>`<div class="phone-reason ${c.strong&&!c.weak?'strong':''}"><b>${leftNames[c.left]}↔${rightNames[c.right]}</b> ${c.weak?'[弱]':'[强]'}<br>${witnessText(c,leftNames,rightNames)}</div>`).join('')||'<div class="phone-note">全部 20 个未配比较均 Clear（无弱/强阻挡）。</div>'}</div>
      <details><summary>全部 20 个四方名次比较</summary><div class="phone-reasons">${audit.comparisons.map(c=>`<div class="phone-reason">${witnessText(c,leftNames,rightNames)} ${c.weak?'[弱]':c.strong?'[强]':''}</div>`).join('')}</div></details>`
      :'<p class="phone-note">锁满五对后这里给出全部弱/强与并列理由。试排与读取可行表都不会计真锁。</p>'}
    <div class="phone-actions">
      <button id="p-save" type="button">保存工件 JSON</button>
      <button id="p-proof" type="button">保存凭证 JSON</button>
      <button id="p-return" type="button">回传主页台票</button>
    </div>`;
  const lockBtn=$('p-lock');if(lockBtn){
    const lsel=$('p-left'),rsel=$('p-right');
    if(lsel){const first=[...lsel.options].find(o=>!o.disabled);if(first)lsel.value=first.value;}
    if(rsel){const first=[...rsel.options].find(o=>!o.disabled);if(first)rsel.value=first.value;}
    lockBtn.onclick=()=>run({type:'lock',left:Number($('p-left').value),right:Number($('p-right').value)},'已实锁该对。');
  }
  const nextBtn=$('p-next');if(nextBtn)nextBtn.onclick=()=>{const p=state.plan?.moves[state.pairs.length-state.plan.start];if(p)run({type:'lock',left:p[0],right:p[1]},`已实锁 ${leftNames[p[0]]}–${rightNames[p[1]]}。`);};
  $('p-save').onclick=()=>download(JSON.stringify(pack(state),null,2)+'\n',`${state.id}-phone-board.json`);
  $('p-proof').onclick=()=>download(JSON.stringify({source:state.id,profile:state.profile,pairs:state.pairs,audit:auditProfile(state.pairs,state.profile,state.metric)},null,2)+'\n',`${state.id}-phone-proof.json`);
  $('p-return').onclick=()=>{localStorage.setItem(RETURN_KEY,JSON.stringify(pack(state)));msg('已回传：回到主页点 “Import phone ticket · 取回手机台票”。');};
}
function renderDesk(){
  const view=$('desk-view');$('board-view').hidden=true;view.hidden=false;
  if(!state||!state.receiver){view.innerHTML='<p class="phone-empty">该交接档不含接台记录。</p>';return;}
  const r=state.receiver,p=r.proof,done=r.records.length===10;
  const cls=p.verdict==='Accepted'?'accept':p.verdict==='Rejected'?'reject':'pending';
  view.innerHTML=`
    <h2>${r.name} desk · 独立手机右牌实读</h2>
    <div class="phone-summary">台序号 <b>${r.serial}</b> · 同源封源 <b>${r.source}</b><br>标准 <b>${r.criterion}</b>（Equal=weak 双方严格偏爱；Strict=strong 双方不差且至少一方变好）· 已读 ${r.records.length}/10</div>
    <div class="phone-banner ${cls}">判定：${p.verdict} · ${p.blocks.length} 个${r.criterion}阻挡 · 弱 ${p.weakCount} / 强 ${p.strongCount} · 缺证比较 ${p.unknown.length}</div>
    <ol class="phone-cards">${r.records.map((item,i)=>`<li><b>${i+1}. ${item.side==='Left'?leftNames[item.index]:rightNames[item.index]}</b> · ${chainText(item)}</li>`).join('')}</ol>
    <div class="phone-actions">
      <button id="d-read" type="button" ${done?'disabled':''}>${done?'十张实牌已读完':r.records.length<5?`读下一张左牌（${r.records.length+1}/5）`:`实读下一张右牌（${r.records.length-4}/5）`}</button>
      <button id="d-readall" type="button" ${done?'disabled':''}>按读序读完剩余牌</button>
    </div>
    <div class="phone-reasons">${p.blocks.map(c=>`<div class="phone-reason ${c.strong&&!c.weak?'strong':''}"><b>${leftNames[c.left]}↔${rightNames[c.right]}</b> [${r.criterion}]${c.weak?' · 同时为弱阻挡':''}<br>${witnessText(c,leftNames,rightNames)}</div>`).join('')||(done?'<div class="phone-note">完整十牌下该标准无阻挡 → Accepted。</div>':'<div class="phone-note">证据未齐：已有明确反对会立即 Rejected；无真反对而有缺证则 Pending 待补。</div>')}</div>
    <div class="phone-actions">
      <button id="d-ticket" type="button">保存台票 JSON</button>
      <button id="d-pack" type="button">保存完整工件 JSON</button>
      <button id="d-return" type="button">回传主页</button>
    </div>`;
  $('d-read').onclick=()=>run({type:'read'},'已实读下一张注册牌。');
  $('d-readall').onclick=()=>{try{while(state.receiver.records.length<10)state=act(state,{type:'read'});save();msg('已按读序读完剩余全部实牌（每张均来自该台注册牌）。');render();}catch(e){msg(e.message);}};
  $('d-ticket').onclick=()=>download(JSON.stringify(receipt(state),null,2)+'\n',`${r.name}-station-ticket.json`);
  $('d-pack').onclick=()=>download(JSON.stringify(pack(state),null,2)+'\n',`${state.id}-${r.name}-desk.json`);
  $('d-return').onclick=()=>{localStorage.setItem(RETURN_KEY,JSON.stringify(pack(state)));msg('台票已回传浏览器存储；主页点 “Import phone ticket” 复开查看前次真实台票。');};
}
function render(){
  if(!state){$('board-view').hidden=true;$('desk-view').hidden=true;return;}
  if(mode==='desk'&&state.receiver)renderDesk();else renderBoard();
}
$('phone-open').onchange=async e=>{const file=e.target.files[0];if(!file)return;try{if(file.size>1e6)throw new Error('File too large.');loadDoc(JSON.parse(await file.text()));$('phone-mode').textContent='Opened saved JSON · 已打开保存档';}catch(err){msg(err.message);}finally{e.target.value='';}};
$('phone-reload').onclick=tryAutoLoad;
$('phone-mode').textContent=mode==='desk'?'Desk mode · 左牌已在主页读完，本页实读右牌':'Board mode · 独立手机续配';
tryAutoLoad();
render();
