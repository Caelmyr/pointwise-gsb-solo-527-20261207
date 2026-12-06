export const leftNames=Object.freeze(['A','B','C','D','E']);
export const rightNames=Object.freeze(['R0','R1','R2','R3','R4']);
export const sides=Object.freeze(['Left','Right']);
export const left=Object.freeze([[4,3,1,0,2],[0,3,1,2,4],[0,3,1,4,2],[4,1,2,0,3],[4,2,1,3,0]]);
export const right=Object.freeze([[3,0,2,1,4],[2,1,3,0,4],[3,0,1,2,4],[1,3,0,2,4],[3,2,0,4,1]]);
export const fees=Object.freeze([[1,2,2,5,1],[3,1,3,2,5],[1,5,5,5,3],[2,3,3,4,5],[1,4,5,5,5]]);
export const stations=Object.freeze({
  Clear:{serial:'PD-C41',removed:null,swap:false},
  Flip:{serial:'PD-F62',removed:null,swap:true},
  Cover:{serial:'PD-H91',removed:0,swap:false},
});
export function card(station,side,index){
  if(!Object.hasOwn(stations,station)||!sides.includes(side)||!Number.isInteger(index)||index<0||index>4)throw new Error('Choose an actual registered preference card.');
  const config=stations[station];
  if(side==='Right'&&config.removed===index)return {side,index,ranking:null,status:'Covered'};
  const ranking=[...(side==='Left'?left:right)[index]];
  if(side==='Right'&&config.swap&&index===0)[ranking[2],ranking[3]]=[ranking[3],ranking[2]];
  return {side,index,ranking,status:'Read'};
}
export const validIndex=i=>Number.isInteger(i)&&i>=0&&i<5;
