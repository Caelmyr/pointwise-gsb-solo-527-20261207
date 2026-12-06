import {test} from 'node:test';import assert from 'node:assert/strict';
import {left,right,fees,stations,card} from '../src/stock.mjs';import {arrangement,audit,cost,groupRanks,result,validate} from '../src/matching.mjs';import {orders,completions} from '../src/orders.mjs';import {readCard,inspect} from '../src/receiver.mjs';import {act,mount,pack,reopen,checksum} from '../src/archive.mjs';import {csv,drawOld,receipt} from '../src/evidence.mjs';
const stable=[1,3,0,4,2],contrast=[3,0,1,4,2],fast=[1,3,4,2,0];const pair=values=>values.map((j,i)=>[i,j]);const cmd=(s,type,fields={})=>act(s,{type,...fields});const empty=()=>mount('PD-1234ABCD');const prefix=()=>cmd(empty(),'lock',{left:0,right:1});const build=values=>values.reduce((s,j,i)=>cmd(s,'lock',{left:i,right:j}),empty());const sealed=()=>cmd(build(stable),'seal');

test('stock: original two sides hold five strict permutations each',()=>{for(const side of [left,right])assert.equal(side.every(row=>row.slice().sort().join(',')==='0,1,2,3,4'),true);});
test('stock: real first pair consumes its own cost',()=>assert.equal(fees[0][1],2));
test('stock: station cards have independent serials',()=>assert.equal(new Set(Object.values(stations).map(x=>x.serial)).size,3));
test('stock: covered local right card is truly absent',()=>assert.deepEqual(card('Cover','Right',0),{side:'Right',index:0,ranking:null,status:'Covered'}));
test('stock: flipped local card holds an actual independent ranking',()=>{assert.deepEqual(card('Clear','Right',0).ranking,[3,0,2,1,4]);assert.deepEqual(card('Flip','Right',0).ranking,[3,0,1,2,4]);});

test('matching: both sides must prefer the unused pair',()=>{const report=audit(pair(contrast));assert.deepEqual(report.blocks.map(x=>[x.left,x.right]),[[2,0]]);assert.equal(report.blocks[0].leftOrder.proposed<report.blocks[0].leftOrder.current,true);assert.equal(report.blocks[0].rightOrder.proposed<report.blocks[0].rightOrder.current,true);});
test('matching: direct old histograms equal while actual blocks differ',()=>{assert.deepEqual(groupRanks(pair(stable)),groupRanks(pair(contrast)));assert.equal(result(pair(stable)).blockCount,0);assert.equal(result(pair(contrast)).blockCount,1);});
test('matching: each named card can only have one partner',()=>{assert.throws(()=>validate([[0,1],[0,2]]),/only one/);assert.throws(()=>validate([[0,1],[2,1]]),/only one/);});
test('matching: a partial must not claim complete stability',()=>assert.throws(()=>audit([[0,1]]),/whole actual/));
test('matching: all twenty nonmatched comparisons are retained',()=>{const report=audit(pair(stable));assert.equal(report.comparisons.length,20);assert.ok(report.comparisons.every(x=>x.status==='Clear'));});

test('orders: immutable prefix yields exactly 24 complete assignments',()=>{const rows=completions(prefix().pairs);assert.equal(rows.length,24);assert.ok(rows.every(x=>x.arrangement[0]===1));});
test('orders: fee and joint blocking have three different efficient plans',()=>{const route=orders(prefix(),15,5);assert.equal(route.eligible,5);assert.deepEqual(route.frontier.map(x=>[x.fee,x.blockCount]),[[11,5],[13,3],[15,0]]);});
test('orders: hard caps preserve the paid actual prefix',()=>{const state=prefix();assert.equal(orders(state,13,3).eligible,1);assert.equal(orders(state,14,1).eligible,0);assert.deepEqual(state.pairs,[[0,1]]);assert.equal(cost(state.pairs),2);});
test('orders: no dominated continuation can be adopted',()=>{const state=prefix();const dominated=completions(state.pairs).find(x=>x.fee===15&&x.blockCount===3);assert.throws(()=>cmd(state,'adopt',{moves:dominated.moves,maxFee:15,maxBlocks:5}),/non-dominated/);});
test('orders: one more real lock reduces the future domain',()=>{const state=cmd(prefix(),'lock',{left:1,right:3});assert.equal(completions(state.pairs).length,6);});

test('receiver: independent station traversal reads actual left then right cards',()=>{const first=readCard('Clear',0),last=readCard('Clear',9);assert.equal(first.side,'Left');assert.equal(last.side,'Right');assert.equal(last.index,4);});
test('receiver: flip exposes a real new bilateral block',()=>{const s=sealed().seal;const read=station=>Array.from({length:10},(_,i)=>readCard(station,i));assert.equal(inspect(s,read('Clear')).verdict,'Accepted');const changed=inspect(s,read('Flip'));assert.equal(changed.verdict,'Rejected');assert.deepEqual(changed.blocks.map(x=>[x.left,x.right]),[[1,0]]);});
test('receiver: incomplete independent evidence stays pending',()=>{const s=sealed().seal;const read=Array.from({length:5},(_,i)=>readCard('Clear',i));assert.equal(inspect(s,read).verdict,'Pending');assert.ok(inspect(s,read).unknown.length>0);});
test('receiver: true covered card leaves pending without a fabricated ranking',()=>{const s=sealed().seal;const read=Array.from({length:10},(_,i)=>readCard('Cover',i));assert.equal(inspect(s,read).verdict,'Pending');assert.equal(read[5].ranking,null);});
test('receiver: proven block remains rejected despite other unread cards',()=>{const s=sealed().seal;const read=Array.from({length:6},(_,i)=>readCard('Flip',i));assert.equal(inspect(s,read).verdict,'Rejected');});

test('archive: source pair remains locked on reopening after actual pay',()=>assert.deepEqual(reopen(pack(prefix())),prefix()));
test('archive: partial continued plan opens at the same next pair',()=>{let s=prefix();const item=orders(s,15,5).frontier[2];s=cmd(s,'adopt',{moves:item.moves,maxFee:15,maxBlocks:5});s=cmd(s,'lock',{left:1,right:3});const rebuilt=reopen(pack(s));assert.deepEqual(rebuilt,s);const n=rebuilt.plan.moves[1];assert.deepEqual(n,[2,0]);});
test('archive: cannot lock another partner after adoption',()=>{let s=prefix();const item=orders(s,15,5).frontier[0];s=cmd(s,'adopt',{moves:item.moves,maxFee:15,maxBlocks:5});assert.throws(()=>cmd(s,'lock',{left:1,right:2}),/next pair/);});
test('archive: recomputing checksum cannot forge a physical station ranking',()=>{const s=cmd(cmd(sealed(),'dock',{name:'Flip'}),'read');const doc=pack(s);doc.state.receiver.records[0].ranking=[0,1,2,3,4];doc.checksum=checksum(JSON.stringify(doc.state));assert.throws(()=>reopen(doc),/physical replay/);});
test('archive: cannot seal an incomplete set',()=>assert.throws(()=>cmd(prefix(),'seal'),/five real/));

function drawing(values){const calls=[];const ctx=new Proxy({}, {get:(_,k)=>(...args)=>calls.push([k,...args]),set:(_,k,v)=>{calls.push([k,v]);return true;}});drawOld({width:480,height:185,getContext:()=>ctx},pair(values));return calls;}
test('evidence: old plot uses actual rank margins only',()=>{assert.deepEqual(drawing(stable),drawing(contrast));assert.notDeepEqual(pair(stable),pair(contrast));});
test('evidence: each actual pair CSV shows real cost and both ranks',()=>{const rows=csv(prefix()).split('\n');assert.equal(rows[1],'A,R1,2,3,4');});
test('evidence: complete seal and receipt names preserve one source',()=>{let s=sealed();s=cmd(s,'dock',{name:'Clear'});s=cmd(s,'read');const r=receipt(s);assert.equal(r.source,r.seal.source);assert.equal(r.active.source,r.source);});
test('evidence: receiver history preserves both true independent tickets',()=>{let s=sealed();for(const name of ['Clear','Flip']){s=cmd(s,'dock',{name});for(let i=0;i<10;i++)s=cmd(s,'read');}assert.deepEqual(receipt(s).tickets.map(t=>t.proof.verdict),['Accepted','Rejected']);});
test('evidence: a truth comparison records ranks and original partners',()=>{const block=result(pair(contrast)).blocks[0];assert.deepEqual(block.partners,[1,1]);assert.deepEqual(block.leftOrder,{current:3,proposed:1});assert.deepEqual(block.rightOrder,{current:4,proposed:3});});
