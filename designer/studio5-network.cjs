'use strict';
// A quotient of physical incidence, not an electrical contraction.
// Every inventory conductor appears exactly once, including free cores.
const key=JSON.stringify,cmp=(a,b)=>a<b?-1:a>b?1:0,ordered=m=>[...m.values()].sort((a,b)=>cmp(key(a.address),key(b.address)));
function aggregate(p,g,inventory,markingChoices,scale){
 if(!['board','building'].includes(scale))throw Error('NETWORK_SCALE');
 const groups=new Map(),bundles=new Map(),internal=[],incomplete=[],free=[];
 const markings=new Map(markingChoices.map(x=>[key(x.address),x.marking]));
 function group(address,kind){
  const k=key(address);
  if(!groups.has(k))groups.set(k,{address,kind,members:[],internal:[],incomplete:[],bundles:[]});
  return groups.get(k)
 }
 function frame(a){return a?.[0]==='place'?g.places[a[1]]:a?.[0]==='node'?g.nodes[key(a.slice(1))]:null}
 function groupOf(path){
  const start=g.nodes[key(path)];
  if(!start)throw Error('NETWORK_NODE');
  let f=start,nearest=null,board=null,building=null;
  while(f){
   if(f.address[0]==='place'){
    const kind=p.physical.places[f.address[1]].kind;
    nearest??=f;if(kind==='board')board??=f;if(kind==='building')building=f
   }
   f=frame(f.parent)
  }
  const place=(scale==='building'?building:board)??nearest;
  return place?group(place.address,p.physical.places[place.address[1]].kind):group(start.address,'unplaced')
 }
 for(const id of Object.keys(p.physical.places).sort()){
  const kind=p.physical.places[id].kind;
  if(kind===scale)group(['place',id],kind)
 }
 for(const n of Object.values(inventory.nodes).sort((a,b)=>cmp(key(a.address),key(b.address))))groupOf(n.address).members.push(n.address);
 const subjects=[...Object.values(inventory.wires),...Object.values(inventory.cables).flatMap(c=>Object.values(c.cores))].sort((a,b)=>cmp(key(a.address),key(b.address)));
 for(const s of subjects){
  const ends=s.ends??[null,null],gs=ends.map(a=>a===null?null:groupOf(a.slice(0,-1)));
  const row={address:s.address,type:s.type,ends:s.ends,groups:gs.map(x=>x?.address??null),assignment:s.assignment??(ends.some(x=>x===null)?'INCOMPLETE':'ASSIGNED'),marking:markings.get(key(s.address))??null};
  if(s.ends===null){free.push(row);continue}
  if(gs.some(x=>x===null)){
   incomplete.push(row);for(const x of new Set(gs.filter(Boolean)))x.incomplete.push(row.address);continue
  }
  if(gs[0]===gs[1]){internal.push(row);gs[0].internal.push(row.address);continue}
  const pair=gs.map(x=>x.address).sort((a,b)=>cmp(key(a),key(b))),id=key(pair);
  if(!bundles.has(id))bundles.set(id,{address:pair,groups:pair,members:[]});
  bundles.get(id).members.push(row)
 }
 const bs=ordered(bundles),ns=ordered(groups);
 for(const b of bs)for(const a of b.groups)groups.get(key(a)).bundles.push(b.address);
 // Place every group in one column, with a separate port for each incident
 // bundle. Unique outside lanes never penetrate any other group's rectangle.
 let y=12;
 const nodes=ns.map(n=>{
  const height=Math.max(54,34+14*n.bundles.length);
  const x={...n,x:12,y,width:244,height};y+=height+16;return x
 });
 const lookup=new Map(nodes.map(n=>[key(n.address),n]));
 const edges=bs.map((b,i)=>{
  const [a,c]=b.groups.map(v=>lookup.get(key(v))),port=n=>n.y+30+14*n.bundles.findIndex(v=>key(v)===key(b.address)),lane=280+16*i;
  return {...b,points:[[256,port(a)],[lane,port(a)],[lane,port(c)],[256,port(c)]]}
 });
 return {scale,nodes,edges,internal,incomplete,free,total:subjects.length,width:Math.max(300,300+16*edges.length),height:Math.max(80,y),electricalContraction:false}
}
module.exports={aggregate};
