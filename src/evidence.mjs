import {fees,left,right,leftNames,rightNames} from './stock.mjs';
import {groupRanks,result} from './matching.mjs';
import {gradeTable,tieProfile} from './profiles.mjs';
function setup(canvas,title){
  const ctx=canvas.getContext('2d');ctx.fillStyle='#fbf9f0';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.font='14px monospace';ctx.fillStyle='#263544';ctx.fillText(title,15,23);return ctx;
}
function bars(ctx,hist){
  for(let side=0;side<2;side++)for(let i=1;i<=5;i++){
    const value=(side===0?hist.left:hist.right).filter(n=>n===i).length;
    const x=36+(i-1)*82+side*29;ctx.fillStyle=side===0?'#398375':'#d69045';ctx.fillRect(x,138-value*23,23,value*23);ctx.fillStyle='#263544';ctx.fillText(String(value),x+7,133-value*23);
    if(side===0)ctx.fillText(String(i),x+20,159);
  }
}
export function groupGradeRanks(pairs,grades){
  const leftRanks=[],rightRanks=[];
  for(const [i,j] of pairs){leftRanks.push(grades.left[i][j]);rightRanks.push(grades.right[j][i]);}
  return {left:leftRanks.sort((a,b)=>a-b),right:rightRanks.sort((a,b)=>a-b)};
}
export function drawOld(canvas,pairs,grades=null){
  const ctx=setup(canvas,'Rank distribution · Left / Right');
  const hist=grades?groupGradeRanks(pairs,grades):groupRanks(pairs);
  bars(ctx,hist);
}
export function drawPairs(canvas,pairs,report=null){
  const ctx=setup(canvas,'Actual locked pairs and bilateral witnesses');const slotHeight=38;
  ctx.lineWidth=3;
  for(const [l,r] of pairs){ctx.strokeStyle='#397f74';ctx.beginPath();ctx.moveTo(78,45+slotHeight*l);ctx.lineTo(canvas.width-78,45+slotHeight*r);ctx.stroke();}
  if(pairs.length===5){
    const blocks=report?.blocks??result(pairs).blocks;
    for(const block of blocks){ctx.setLineDash([4,4]);ctx.strokeStyle='#bf543d';ctx.beginPath();ctx.moveTo(78,45+slotHeight*block.left);ctx.lineTo(canvas.width-78,45+slotHeight*block.right);ctx.stroke();ctx.setLineDash([]);}
  }
  leftNames.forEach((name,i)=>{ctx.fillStyle='#263544';ctx.fillText(name,34,49+slotHeight*i);ctx.fillText(rightNames[i],canvas.width-62,49+slotHeight*i);});
}
export function csv(state,profileId='strict'){
  if(profileId==='tie')return tieCsv(state);
  return ['left,right,cost,left_rank,right_rank',...state.pairs.map(([i,j])=>`${leftNames[i]},${rightNames[j]},${fees[i][j]},${left[i].indexOf(j)+1},${right[j].indexOf(i)+1}`)].join('\n')+'\n';
}
export function tieCsv(state){
  const grades=gradeTable(tieProfile);
  return ['left,right,cost,left_grade,right_grade,profile',...state.pairs.map(([i,j])=>`${leftNames[i]},${rightNames[j]},${fees[i][j]},${grades.left[i][j]},${grades.right[j][i]},tie-r0-cb-grade3`)].join('\n')+'\n';
}
export const receipt=state=>({source:state.id,seal:state.seal,active:state.receiver,tickets:state.history});
