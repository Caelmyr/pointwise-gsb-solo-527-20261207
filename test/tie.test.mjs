import {test} from 'node:test';
import assert from 'node:assert/strict';
import {left,right,fees,stations} from '../src/stock.mjs';
import {groupRanks,result,cost} from '../src/matching.mjs';
import {act,mount,pack,reopen,checksum} from '../src/archive.mjs';
import {orders,diagnose,enumerateProfile} from '../src/orders.mjs';
import {auditProfile,auditGrades} from '../src/blocks.mjs';
import {strictProfile,tieProfile,gradeTable,tieRegistration,profiles} from '../src/profiles.mjs';
import {desks,readStationCard,inspectDesk,gradesFromRecords} from '../src/desks.mjs';
import {drawOld} from '../src/evidence.mjs';

const LN=['A','B','C','D','E'],RN=['R0','R1','R2','R3','R4'];
const pair=values=>values.map((j,i)=>[i,j]);
const cmd=(s,type,fields={})=>act(s,{type,...fields});
const empty=()=>mount('PD-1234ABCD');
const buildRef=which=>{
  const arr=which==='stable'?[1,3,0,4,2]:[3,0,1,4,2];
  const id=which==='stable'?'PD-527A5271':'PD-527B5272';
  let s=mount(id);arr.forEach((j,i)=>{s=cmd(s,'lock',{left:i,right:j});});s=cmd(s,'seal');return s;
};
const tieAr1=()=>{let s=empty();s=cmd(s,'set-profile',{profile:'tie'});s=cmd(s,'lock',{left:0,right:1});return s;};
const readAll=(name,n=10)=>Array.from({length:n},(_,i)=>readStationCard(name,i));

/* ---------------- profile registration ---------------- */
test('tie profile: left five and right R1-R4 keep the exact strict tables',()=>{
  assert.deepEqual(strictProfile.left.map(levels=>levels.map(level=>level[0])),left);
  assert.deepEqual(strictProfile.right.map(levels=>levels.map(level=>level[0])),right);
  for(let i=0;i<5;i++)assert.deepEqual(tieProfile.left[i].map(l=>l[0]),left[i]);
  for(const i of [1,2,3,4])assert.deepEqual(tieProfile.right[i].map(l=>l[0]),right[i]);
  assert.equal(tieProfile.id,'tie');
  assert.deepEqual(tieRegistration.groups[0],{side:'Right',card:0,grade:3,members:[2,1],names:['C','B']});
});
test('tie profile: R0 merges C and B into one shared grade-3 level, order-independent',()=>{
  assert.deepEqual(tieProfile.right[0].map(l=>[...l]),[[3],[0],[2,1],[4]]);
  const g=gradeTable(tieProfile).right[0];
  assert.deepEqual(g,[2,3,3,1,5]); // A=2 B=3 C=3 D=1 E=5
  assert.equal(g[1],g[2]); // B and C truly share
  const gt=gradeTable(tieProfile);
  assert.deepEqual(gt.left[0],gradeTable(strictProfile).left[0]);
  // the registration is a real shared group, not a secretly flattened strict order
  assert.equal(tieProfile.right[0].filter(l=>l.length>1).length,1);
  // grade computation is invariant to the order members are stored in
  const reordered=gradeTable({...tieProfile,right:tieProfile.right.map((l,idx)=>idx===0?[[3],[0],[1,2],[4]]:l)});
  assert.deepEqual(reordered.right[0],g);
});
test('tie cards read through the desk reader carry levels and grades, no flat fake order',()=>{
  const card0=readStationCard('Equal',5); // position 5 = Right card index 0 (R0)
  assert.equal(card0.side,'Right');assert.equal(card0.index,0);assert.equal(card0.status,'Read');
  assert.deepEqual(card0.grades,[2,3,3,1,5]);
  assert.deepEqual(card0.levels,[[3],[0],[2,1],[4]]);
  assert.equal(readStationCard('Equal',0).side,'Left');
  assert.equal(readStationCard('Strict',9).index,4);
  assert.throws(()=>readStationCard('Nope',0),/registered physical card/);
});

/* ---------------- the two original reference boards ---------------- */
test('reference: both real boards seal independently with equal old histograms',()=>{
  const stable=buildRef('stable'),contrast=buildRef('contrast');
  assert.equal(stable.seal.source,'PD-527A5271');assert.equal(contrast.seal.source,'PD-527B5272');
  assert.deepEqual(groupRanks(pair([1,3,0,4,2])),groupRanks(pair([3,0,1,4,2])));
  const calls=[];const ctx=new Proxy({},{get:(_,k)=>(...a)=>calls.push([k,...a]),set:()=>true});
  drawOld({width:480,height:185,getContext:()=>ctx},stable.pairs);
  const calls2=[];const ctx2=new Proxy({},{get:(_,k)=>(...a)=>calls2.push([k,...a]),set:()=>true});
  drawOld({width:480,height:185,getContext:()=>ctx2},contrast.pairs);
  assert.deepEqual(calls,calls2);
});
test('reference strict truth: stable has no block; contrast has exactly C-R0 with four ranks',()=>{
  const st=result(pair([1,3,0,4,2]));assert.equal(st.blockCount,0);
  const ct=result(pair([3,0,1,4,2]));assert.deepEqual(ct.blocks.map(x=>[x.left,x.right]),[[2,0]]);
  const b=ct.blocks[0];
  assert.deepEqual(b.partners,[1,1]);
  assert.deepEqual(b.leftOrder,{current:3,proposed:1});   // C with R1 is rank3; R0 is rank1
  assert.deepEqual(b.rightOrder,{current:4,proposed:3});  // R0 with B is strict rank4; C is rank3
  assert.equal(ct.comparisons.length,20);
});
test('tie truth on the fixed next-source stable board: zero weak, exactly one strong B-R0 tie',()=>{
  const a=auditProfile(pair([1,3,0,4,2]),'tie','weak');
  assert.deepEqual(a.weakBlocks.map(x=>[x.left,x.right]),[]);
  assert.deepEqual(a.strongBlocks.map(x=>[x.left,x.right]),[[1,0]]);
  const b=a.strongBlocks[0];
  assert.deepEqual(b.leftOrder,{current:2,proposed:1,tied:false,strict:true}); // B: R3#2 -> R0#1
  assert.deepEqual(b.rightOrder,{current:3,proposed:3,tied:true,strict:false}); // R0: C#3 = B#3
  assert.equal(b.weak,false);assert.equal(b.strong,true);
  // every one of the 20 actual unpaired cross comparisons keeps four rank slots
  assert.equal(a.comparisons.length,20);
  assert.ok(a.comparisons.every(c=>c.leftOrder&&c.rightOrder&&Number.isInteger(c.leftOrder.current)));
});
test('tie truth on contrast: the old strict C-R0 block survives only as strong via the tie',()=>{
  const a=auditProfile(pair([3,0,1,4,2]),'tie','weak');
  assert.deepEqual(a.weakBlocks.map(x=>[x.left,x.right]),[]);
  assert.deepEqual(a.strongBlocks.map(x=>[x.left,x.right]),[[2,0]]);
  const c=a.strongBlocks[0];
  assert.deepEqual(c.leftOrder,{current:3,proposed:1,tied:false,strict:true}); // C: R1#3 -> R0#1
  assert.deepEqual(c.rightOrder,{current:3,proposed:3,tied:true,strict:false}); // R0: B#3 = C#3
});
test('strict and tie engines agree when no tie touches the comparison',()=>{
  const pp=pair([1,3,0,4,2]);
  const strict=auditProfile(pp,'strict');
  const tie=auditProfile(pp,'tie');
  assert.equal(strict.blockCount,0);
  assert.deepEqual(tie.weakBlocks.map(x=>[x.left,x.right]),strict.blocks.map(x=>[x.left,x.right]));
});

/* ---------------- tie workpiece: fixed real first slot A-R1 ---------------- */
test('tie workpiece starts with the real A->R1 lock costing exactly 2',()=>{
  const s=tieAr1();
  assert.deepEqual(s.pairs,[[0,1]]);assert.equal(fees[0][1],2);
  assert.equal(s.profile,'tie');assert.ok(s.registration);
  assert.deepEqual(enumerateProfile(s.pairs,'tie').length,24);
  assert.ok(enumerateProfile(s.pairs,'tie').every(r=>r.arrangement[0]===1));
});
test('weak standard default caps: three non-dominated trade-off plans with exact counts',()=>{
  const r=orders(tieAr1(),15,5,'weak');
  assert.equal(r.eligible,5);assert.equal(r.total,24);
  assert.deepEqual(r.frontier.map(x=>[x.fee,x.weakCount]),[[11,5],[13,3],[15,0]]);
  assert.deepEqual(r.frontier.map(x=>x.arrangement),[[1,3,4,2,0],[1,3,0,2,4],[1,3,0,4,2]]);
  assert.deepEqual(r.frontier.map(x=>[x.fee,x.blockCount]),[[11,5],[13,3],[15,0]]);
});
test('strong standard default caps: same real slot gives a different selectable frontier',()=>{
  const r=orders(tieAr1(),15,5,'strong');
  assert.equal(r.eligible,5);
  assert.deepEqual(r.frontier.map(x=>[x.fee,x.strongCount]),[[11,5],[13,4],[15,1]]);
  assert.deepEqual(r.frontier.map(x=>x.arrangement),[[1,3,4,2,0],[1,3,0,2,4],[1,3,0,4,2]]);
  const high=r.frontier[2];
  assert.deepEqual(high.report.strongBlocks.map(x=>[x.left,x.right]),[[1,0]]);
});
test('hard line weak fee15 block0 has exactly the stable continuation',()=>{
  const r=orders(tieAr1(),15,0,'weak');
  assert.equal(r.eligible,1);
  assert.deepEqual(r.frontier.map(x=>[x.fee,x.weakCount]),[[15,0]]);
  assert.deepEqual(r.frontier[0].arrangement,[1,3,0,4,2]);
  const d=diagnose(tieAr1(),15,0,'weak');
  assert.equal(d.feasible,1);assert.equal(d.minMetricInDomain,0);
});
test('hard line strong fee25 block0 does not exist from the real A-R1 slot',()=>{
  const s=tieAr1();
  const r=orders(s,25,0,'strong');
  assert.equal(r.eligible,0);assert.deepEqual(r.frontier,[]);
  const d=diagnose(s,25,0,'strong');
  assert.equal(d.domain,24);assert.equal(d.feasible,0);
  assert.equal(d.minMetricInDomain,1);
  assert.deepEqual(d.best.arrangement,[1,3,0,4,2]);
  assert.deepEqual(d.best.blocks.map(x=>[x.left,x.right]),[[1,0]]);
  // the global strong-stable board exists, but its first pair is A-R0, not the real A-R1
  assert.deepEqual(d.globalStable.filter(g=>g.strong===0).map(g=>g.arrangement),[[0,3,1,4,2]]);
  assert.equal(d.globalStable.filter(g=>g.strong===0)[0].fee,18);
  // querying never locks or mutates the real slot
  assert.deepEqual(s.pairs,[[0,1]]);
  assert.throws(()=>cmd(s,'adopt',{moves:[],maxFee:25,maxBlocks:0}),/non-dominated/);
});
test('a global strong-stable arrangement cannot be signed by changing the first pair',()=>{
  const all=enumerateProfile([],'tie');
  const stableStrong=all.filter(r=>r.strongCount===0);
  assert.equal(stableStrong.length,1);
  assert.notEqual(stableStrong[0].arrangement[0],1); // A is paired with R0, not the locked R1
  const s=tieAr1();
  assert.throws(()=>cmd(s,'lock',{left:0,right:0}),/next pair|only one|Use the actual/); // A already locked
  assert.deepEqual(s.pairs,[[0,1]]);
});

/* ---------------- actual adoption + real extra locks (two trade-off cases) ---------------- */
test('low-fee case: adopt fee11 weak plan and really lock its first new pair B-R3',()=>{
  let s=tieAr1();
  const plan=orders(s,15,5,'weak').frontier[0];
  s=cmd(s,'adopt',{moves:plan.moves,maxFee:15,maxBlocks:5});
  assert.equal(s.plan.fee,11);assert.deepEqual(s.plan.moves[0],[1,3]);
  s=cmd(s,'lock',{left:1,right:3}); // the actual first newly added pair
  assert.deepEqual(s.pairs,[[0,1],[1,3]]);assert.equal(cost(s.pairs),4);
  assert.deepEqual(s.plan.moves[s.pairs.length-s.plan.start],[2,4]);
  // save/reopen preserves the real registered profile and the locked slot
  const rebuilt=reopen(pack(s));
  assert.deepEqual(rebuilt,s);assert.equal(rebuilt.profile,'tie');assert.ok(rebuilt.registration.groups);
});
test('higher-fee case: adopt fee15 weak-zero plan, lock B-R3, hand off and finish on the phone engine',()=>{
  let s=tieAr1();
  const plan=orders(s,15,5,'weak').frontier[2];
  assert.deepEqual(plan.arrangement,[1,3,0,4,2]);
  s=cmd(s,'adopt',{moves:plan.moves,maxFee:15,maxBlocks:5});
  s=cmd(s,'lock',{left:1,right:3}); // first new pair actually configured
  assert.deepEqual(s.pairs,[[0,1],[1,3]]);assert.equal(cost(s.pairs),4);
  const handoff=pack(s); // what the independent phone page opens
  let phone=reopen(handoff);
  for(const [i,j] of [[2,0],[3,4],[4,2]])phone=cmd(phone,'lock',{left:i,right:j});
  assert.deepEqual(phone.pairs,[[0,1],[1,3],[2,0],[3,4],[4,2]]);
  phone=cmd(phone,'seal');
  const a=auditProfile(phone.pairs,'tie','weak');
  assert.equal(a.weakCount,0);assert.equal(a.strongCount,1);
  assert.equal(phone.seal.profile,'tie');
  assert.deepEqual(reopen(pack(phone)),phone);
});
test('strong standard adoption is replay-safe after switching metric',()=>{
  let s=tieAr1();
  s=cmd(s,'set-metric',{metric:'strong'});
  const plan=orders(s,15,5,'strong').frontier[2];
  s=cmd(s,'adopt',{moves:plan.moves,maxFee:15,maxBlocks:5});
  assert.equal(s.metric,'strong');assert.equal(s.plan.blockCount,1);
  const rebuilt=reopen(pack(s));
  assert.equal(rebuilt.metric,'strong');assert.equal(rebuilt.plan.blockCount,1);
  assert.deepEqual(rebuilt.actions.map(a=>a.type),['set-profile','lock','set-metric','adopt']);
});
test('switching profile after a seal is refused; switching back keeps strict boards usable',()=>{
  const sealed=buildRef('stable');
  assert.throws(()=>cmd(sealed,'set-profile',{profile:'tie'}),/sealed/);
  let s=empty();s=cmd(s,'set-profile',{profile:'tie'});
  assert.equal(s.profile,'tie');
  s=cmd(s,'set-profile',{profile:'strict'});
  assert.equal(s.profile,'strict');assert.equal(s.registration,null);assert.deepEqual(s.pairs,[]);
  // strict enumeration numbers are exactly the original ones
  const p=cmd(empty(),'lock',{left:0,right:1});
  assert.deepEqual(orders(p,15,5).frontier.map(x=>[x.fee,x.blockCount]),[[11,5],[13,3],[15,0]]);
});

/* ---------------- Equal / Strict receiving desks ---------------- */
test('desk registry: Equal weak and Strict strong are independent tie desks with own serials',()=>{
  assert.equal(desks.Equal.serial,'PD-EQ01');assert.equal(desks.Equal.criterion,'weak');assert.equal(desks.Equal.profileId,'tie');
  assert.equal(desks.Strict.serial,'PD-ST01');assert.equal(desks.Strict.criterion,'strong');
  assert.notEqual(desks.Equal.serial,desks.Strict.serial);
  assert.equal(new Set(Object.values(stations).map(x=>x.serial)).size,3); // original three untouched
  assert.deepEqual(readAll('Equal').slice(0,5).map(c=>c.side),['Left','Left','Left','Left','Left']);
  assert.deepEqual(readAll('Equal').slice(5).map(c=>c.side),['Right','Right','Right','Right','Right']);
});
test('Equal desk on the fixed sealed stable source: five left reads stay pending, right reads yield Accepted',()=>{
  const src=buildRef('stable').seal;
  let s=buildRef('stable');
  s=cmd(s,'dock',{name:'Equal'});
  assert.equal(s.receiver.kind,'tie-desk');assert.equal(s.receiver.criterion,'weak');
  for(let i=0;i<5;i++)s=cmd(s,'read');
  assert.equal(s.receiver.records.length,5);
  assert.equal(s.receiver.proof.verdict,'Pending');
  assert.equal(s.receiver.proof.blocks.length,0);
  assert.ok(s.receiver.proof.unknown.length>0);
  // save after the five left reads, reopen on a fresh page, then really read the right cards
  let phone=reopen(pack(s));
  assert.equal(phone.receiver.records.length,5);
  for(let i=0;i<5;i++)phone=cmd(phone,'read');
  assert.equal(phone.receiver.records.length,10);
  assert.equal(phone.receiver.proof.verdict,'Accepted');
  assert.equal(phone.receiver.proof.weakCount,0);
  assert.equal(phone.receiver.proof.strongCount,1); // the tie-induced B-R0 exists but weak standard accepts
  assert.equal(phone.history.length,1);
  assert.equal(phone.history[0].proof.verdict,'Accepted');
  assert.deepEqual(src.pairs,pair([1,3,0,4,2])); // sealed source untouched
});
test('Strict desk on the same source: full tie reads reject on the B-R0 strong tie block',()=>{
  let s=buildRef('stable');
  s=cmd(s,'dock',{name:'Strict'});
  for(let i=0;i<10;i++)s=cmd(s,'read');
  assert.equal(s.receiver.proof.verdict,'Rejected');
  assert.equal(s.receiver.proof.criterion,'strong');
  assert.deepEqual(s.receiver.proof.blocks.map(x=>[x.left,x.right]),[[1,0]]);
  const b=s.receiver.proof.blocks[0];
  assert.equal(b.rightOrder.tied,true);
  assert.equal(s.history[0].proof.verdict,'Rejected');
});
test('the same five pairs accept under Equal and reject under Strict',()=>{
  const run=name=>{let s=buildRef('stable');s=cmd(s,'dock',{name});for(let i=0;i<10;i++)s=cmd(s,'read');return s.receiver.proof.verdict;};
  assert.equal(run('Equal'),'Accepted');
  assert.equal(run('Strict'),'Rejected');
});
test('desk inspector from partial records never substitutes the source table',()=>{
  const seal=buildRef('stable').seal;
  const fiveLeft=readAll('Equal',5);
  const p=inspectDesk(seal,fiveLeft,'weak');
  assert.equal(p.verdict,'Pending');
  const grades=gradesFromRecords(fiveLeft);
  assert.ok(grades.right.every(r=>r===null));
  // Cover station's hidden R0 remains a null row under the legacy path too
  const cover=readAll('Cover',10);
  const coverR0=cover[5];
  assert.equal(coverR0.ranking,null);assert.equal(coverR0.status,'Covered');
  const cp=inspectDesk(seal,cover,'weak'); // tie inspector over cover records: R0 row null
  assert.equal(cp.verdict,'Pending');assert.ok(cp.unknown.length>0);
});
test('old Clear/Flip/Cover stations and tickets still work after the extension',()=>{
  let s=buildRef('stable');s=cmd(s,'dock',{name:'Clear'});
  for(let i=0;i<10;i++)s=cmd(s,'read');
  assert.equal(s.receiver.proof.verdict,'Accepted');
  let f=buildRef('stable');f=cmd(f,'dock',{name:'Flip'});
  for(let i=0;i<10;i++)f=cmd(f,'read');
  assert.equal(f.receiver.proof.verdict,'Rejected');
  assert.deepEqual(f.receiver.proof.blocks.map(x=>[x.left,x.right]),[[1,0]]);
  let c=buildRef('stable');c=cmd(c,'dock',{name:'Cover'});
  for(let i=0;i<10;i++)c=cmd(c,'read');
  assert.equal(c.receiver.proof.verdict,'Pending');
});

/* ---------------- integrity: forged rankings / standards / registrations ---------------- */
test('forged tie metric or registration with recomputed checksum is rejected by replay',()=>{
  let s=tieAr1();s=cmd(s,'set-metric',{metric:'strong'});
  const doc=pack(s);
  doc.state.metric='weak';
  doc.checksum=checksum(JSON.stringify(doc.state));
  assert.throws(()=>reopen(doc),/physical replay/);
  const doc2=pack(s);
  doc2.state.registration.groups[0].grade=9;
  doc2.checksum=checksum(JSON.stringify(doc2.state));
  assert.throws(()=>reopen(doc2),/physical replay/);
  const doc3=pack(s);
  doc3.state.profile='strict';
  doc3.checksum=checksum(JSON.stringify(doc3.state));
  assert.throws(()=>reopen(doc3),/physical replay/);
});
test('tampered tie card grades with recomputed checksum cannot forge a desk ticket',()=>{
  let s=buildRef('stable');s=cmd(s,'dock',{name:'Strict'});
  for(let i=0;i<10;i++)s=cmd(s,'read');
  assert.equal(s.receiver.proof.verdict,'Rejected');
  const doc=pack(s);
  doc.state.receiver.records[5].grades=[1,1,1,1,1]; // forge R0 tie away
  doc.checksum=checksum(JSON.stringify(doc.state));
  assert.throws(()=>reopen(doc),/physical replay/);
});
test('checksum mismatch alone is rejected',()=>{
  const doc=pack(tieAr1());doc.checksum='deadbeef';
  assert.throws(()=>reopen(doc),/Invalid Pairing Desk record/);
});
test('saved Equal left-handoff plus phone completion is byte-stable on reopen',()=>{
  let main=buildRef('stable');main=cmd(main,'dock',{name:'Equal'});
  for(let i=0;i<5;i++)main=cmd(main,'read');
  const handoff=JSON.parse(JSON.stringify(pack(main)));
  let phone=reopen(handoff);
  for(let i=0;i<5;i++)phone=cmd(phone,'read');
  const finalDoc=pack(phone);
  assert.deepEqual(reopen(finalDoc),phone);
  const ticket=JSON.parse(JSON.stringify({source:phone.id,seal:phone.seal,active:phone.receiver,tickets:phone.history}));
  assert.equal(ticket.tickets[0].proof.verdict,'Accepted');
});
