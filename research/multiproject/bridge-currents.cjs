'use strict';
// Exact bridge cut theorem over an additive group; no numerical or graph duplication.
function bridgeCurrents(adj,complete,injection,{zero,add,neg,isZero,id}){
 const currents=new Map(),components=[],visited=new Set();
 for(const a of [...adj.keys()].sort()){
  if(visited.has(a))continue;
  const vertices=[a];visited.add(a);
  for(const u of vertices)for(const edge of adj.get(u)){
   const v=edge.a===u?edge.b:edge.a;if(!visited.has(v)){visited.add(v);vertices.push(v)}
  }
  const known=complete&&vertices.every(v=>injection(v)!==null);
  const sum=known?vertices.reduce((n,v)=>add(n,injection(v)),zero):null;
  const verdict=sum===null?'UNKNOWN':isZero(sum)?'PASS':'FAIL';
  components.push({vertices:vertices.sort(),sum,verdict});
  if(verdict!=='PASS')continue;
  const disc=new Map(),low=new Map();let seq=0;
  function walk(u,parent){
   disc.set(u,++seq);low.set(u,seq);let subtotal=injection(u);
   for(const edge of adj.get(u)){
    if(edge===parent)continue;const v=edge.a===u?edge.b:edge.a;
    if(disc.has(v)){low.set(u,Math.min(low.get(u),disc.get(v)));continue}
    const x=walk(v,edge);subtotal=add(subtotal,x);low.set(u,Math.min(low.get(u),low.get(v)));
    if(low.get(v)>disc.get(u))currents.set(id(edge),edge.a===v?x:neg(x))
   }return subtotal
  }
  walk(a,null)
 }
 return {currents,components}
}
module.exports={bridgeCurrents};
