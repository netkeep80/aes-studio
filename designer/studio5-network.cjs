'use strict';
// A quotient of physical incidence, not an electrical contraction.
// Every inventory conductor appears exactly once, including free cores.
const key=JSON.stringify,cmp=(a,b)=>a<b?-1:a>b?1:0,ordered=m=>[...m.values()].sort((a,b)=>cmp(key(a.address),key(b.address)));
function incidence(p,g,inventory,markingChoices,scale){
 if(!['board','building'].includes(scale))throw Error('NETWORK_SCALE');
 const groups=new Map(),bundles=new Map(),internal=[],incomplete=[],free=[],rows=[];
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
  rows.push(row);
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
 return {nodes:ns,edges:bs,internal,incomplete,free,rows,total:rows.length}
}
function aggregate(p,g,inventory,markingChoices,scale){
 const {nodes:ns,edges:bs,internal,incomplete,free,total}=incidence(p,g,inventory,markingChoices,scale);
 // Compact placement uses the same packer as the electrical workspace.
 const width=244,cards=ns.map(n=>({...n,width,height:Math.max(66,40+14*n.bundles.length)}));
 const positions=arrangeCards(cards,width,36);
 const nodes=cards.map(n=>{const [x,y]=positions.get(addressKey(n.address));return {...n,x,y}});
 const lookup=new Map(nodes.map(n=>[key(n.address),n])),boxes=nodes.map(n=>({x:n.x,y:n.y,w:n.width,h:n.height}));
 let right=Math.max(300,...nodes.map(n=>n.x+n.width+24)),bottom=Math.max(80,...nodes.map(n=>n.y+n.height+24));
 const edges=bs.map((b,i)=>{
  const [a,c]=b.groups.map(v=>lookup.get(key(v))),port=(n,other)=>({x:n.x+(other.x<n.x?0:n.width),y:n.y+40+14*n.bundles.findIndex(v=>key(v)===key(b.address)),dx:other.x<n.x?-1:1,dy:0});
  const route=ortho.orthogonalRoute(port(a,c),port(c,a),boxes,null,i);
  if(!ortho.clearPath(route,boxes))throw Error('NETWORK_NO_ROUTE '+key(b.address));
  for(const q of route){right=Math.max(right,q.x+24);bottom=Math.max(bottom,q.y+24)}
  return {...b,points:route.map(q=>[q.x,q.y])}
 });
 return {scale,nodes,edges,internal,incomplete,free,total,width:right,height:bottom,electricalContraction:false}
}
// The same physical incidence is expanded into actual occurrence cards
// and actual terminal addresses. Coordinates below are only screen units.
const ortho=require('./ortho.js');
const {arrangeCards}=require('./studio5-layout.cjs');
const detailCardWidth=180;
const {dict,shape}=require('../research/multiproject/hybrid-witness.cjs');
const {addressKey,memberKeys}=require('../research/multiproject/identity.cjs');
function detailSubjects(p,g,inventory,markingChoices,scale){
 const coarse=incidence(p,g,inventory,markingChoices,scale);
 const subjects=coarse.rows;
 const allTerminals=Object.keys(g.terminals).sort().map(k=>JSON.parse(k));
 if(coarse.nodes.reduce((sum,n)=>sum+n.members.length,0)>128||subjects.length>512||allTerminals.length>2048)throw Error('NETWORK_RESOURCE_LIMIT');
 const byNode=new Map();
 for(const a of allTerminals){
  const k=key(a.slice(0,-1));
  if(!byNode.has(k))byNode.set(k,[]);
  byNode.get(k).push(a)
 }
 const cards=coarse.nodes.flatMap(group=>group.members.map(address=>{
  const k=key(address),terminals=byNode.get(k)??[];
  return {address,type:inventory.nodes[k].type,group:group.address,groupKind:group.kind,width:detailCardWidth,height:terminals.length<=12?64:38+terminals.length*18,terminals}
 }));
 return {cards,subjects,terminalCount:allTerminals.length}
}
function arrange(p,g,inventory,markingChoices,scale){
 return arrangeCards(detailSubjects(p,g,inventory,markingChoices,scale).cards,detailCardWidth,36)
}
function detailed(p,g,inventory,markingChoices,scale,positions=new Map(),buses=new Map()){
 const {cards:specs,subjects,terminalCount}=detailSubjects(p,g,inventory,markingChoices,scale);
 if(!(positions instanceof Map))throw Error('NETWORK_POSITIONS');
 const cards=[],ports=new Map(),used=new Set();
 let y=36,xDefault=12,right=12+detailCardWidth,bottom=80,previousGroup=null;
 for(const spec of specs){
   const {address:a,width,height,group}=spec,positionKey=addressKey(a),groupKey=key(group);
   if(previousGroup!==null&&previousGroup!==groupKey){xDefault+=detailCardWidth+96;y=36}
   previousGroup=groupKey;
   const pos=positions.get(positionKey)??[xDefault,y];
   if(!Array.isArray(pos)||pos.length!==2||!pos.every(v=>Number.isSafeInteger(v)&&v>=12&&v<=49000)||pos[0]+width>50000||pos[1]+height>50000)throw Error('NETWORK_POSITION');
   const [x,v]=pos;used.add(positionKey);
   // Screen-side convention only: use declared terminal Y order where available,
   // split into two compact rows. Dense apparatus retain the same exact terminals
   // along a taller side. No inference of input/output or conductive continuity.
   const def=p.moduleTypes[spec.type],compact=spec.terminals.length<=12;
   const ys=address=>def.terminals[address.at(-1)]?.pointUm?.[1]??Infinity;
   const ordered=compact?[...spec.terminals].sort((a,b)=>{const u=ys(a),v=ys(b);return u===v?cmp(key(a),key(b)):u<v?-1:1}):spec.terminals;
   const top=Math.ceil(ordered.length/2);
   const terminals=ordered.map((address,i)=>{
    const first=i<top,index=first?i:i-top,count=first?top:ordered.length-top;
    const t={address,x:compact?x+Math.round(width*(index+1)/(count+1)):x+width,y:compact?v+(first?0:height):v+38+18*i,dx:compact?0:1,dy:compact?(first?-1:1):0,pointKnown:g.terminals[key(address)].pointUm!==null};
    ports.set(key(address),t);return t
   });
   cards.push({...spec,x,y:v,terminals});
   right=Math.max(right,x+width);bottom=Math.max(bottom,v+height);y+=height+40
 }
 for(const k of positions.keys())if(!used.has(k))throw Error('NETWORK_NODE_REFERENCE');
 if(ports.size!==terminalCount)throw Error('NETWORK_TERMINAL_REFERENCE');
 const boxes=cards.map(c=>({x:c.x,y:c.y,w:c.width,h:c.height}));
 for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++)if(ortho.overlapCard(boxes[i],boxes[j],12))throw Error('NETWORK_OVERLAP');
 let far=right,low=bottom;
 const toPoint=t=>({x:t.x,y:t.y}),lead=t=>({...toPoint(t),dx:t.dx,dy:t.dy}),clear=(path,obstacles=boxes)=>path.length>=2&&path.every(q=>Number.isSafeInteger(q.x)&&Number.isSafeInteger(q.y)&&q.x>=0&&q.y>=0&&q.x<=51000&&q.y<=51000)&&ortho.clearPath(path,obstacles);
 const groups=visualBuses(subjects,buses),tracks=new Map();
 // The bus corridor is outside all occurrence rectangles. Each conductor
 // traverses its own parallel track; the corridor is not a graph vertex.
 let busY=bottom+32;
 for(const b of groups){
  const x=right+24,height=20+12*b.members.length;
  b.corridor={x,y:busY,width:120,height};
  for(const [i,w] of b.members.entries())tracks.set(key(w.address),{a:{x,y:busY+14+12*i},b:{x:x+120,y:busY+14+12*i}});
  busY+=height+36;far=Math.max(far,x+120);low=Math.max(low,busY-36)
 }
 const blocked=boxes.concat(groups.map(b=>({x:b.corridor.x,y:b.corridor.y,w:b.corridor.width,h:b.corridor.height})));
 const conductors=subjects.map((s,i)=>{
  const ends=(s.ends??[null,null]).map(a=>a===null?null:ports.get(key(a)));
  if(ends.some(x=>x===undefined))throw Error('NETWORK_TERMINAL_REFERENCE');
  const [a,b]=ends;
  let points=null,stub=false;
  if(a&&b){
   const u=toPoint(a),v=toPoint(b),lane=right+24+12*i;
   let path;
   const track=tracks.get(key(s.address));
   if(track){
    const left=ortho.orthogonalRoute(lead(a),{...track.a,dx:-1,dy:0},blocked,null,i),rightPath=ortho.orthogonalRoute({...track.b,dx:1,dy:0},lead(b),blocked,null,i);
    if(!clear(left,blocked)||!clear(rightPath,blocked))throw Error('NETWORK_NO_ROUTE '+key(s.address));
    path=[...left, ...rightPath];
   }else if(a===b){
    // A real repeated endpoint, not an invented second terminal.
    const t={x:u.x+8*a.dx,y:u.y+8*a.dy},z={x:u.x+5*a.dy,y:u.y+5*a.dx};
    path=[u,t,{x:t.x+5*a.dy,y:t.y+5*a.dx},z,u]
   }else{
    const preferred=ortho.cleanPath([u,{x:lane,y:u.y},{x:lane,y:v.y},v]);
    path=a.dx===1&&b.dx===1&&clear(preferred,blocked)?preferred:ortho.orthogonalRoute(lead(a),lead(b),blocked,null,i)
   }
   if(!clear(path,track?boxes:blocked))throw Error('NETWORK_NO_ROUTE '+key(s.address));
   points=path.map(q=>[q.x,q.y])
  }else if(a||b){
   const t=a??b,u=toPoint(t),v={x:u.x+8*t.dx,y:u.y+8*t.dy},path=a?[u,v]:[v,u];
   if(!clear(path,blocked))throw Error('NETWORK_NO_ROUTE '+key(s.address));
   points=path.map(q=>[q.x,q.y]);stub=true
  }
  for(const q of points??[]){far=Math.max(far,q[0]);low=Math.max(low,q[1])}
  return {...s,points,stub}
 });
 return {scale,cards,terminals:[...ports.values()].sort((a,b)=>cmp(key(a.address),key(b.address))),conductors,buses:groups,total:subjects.length,width:Math.max(520,far+30,right+120),height:Math.max(100,low+16),electricalContraction:false}
}
// A bus is a presentation-only grouping of distinct complete physical subjects.
// It never has a terminal, electrical edge, current, or shared conducting segment.
function visualBuses(conductors,buses){
 if(!(buses instanceof Map)||buses.size>256)throw Error('NETWORK_BUSES');
 const byKey=new Map(conductors.map(w=>[addressKey(w.address),w])),used=new Set();
 return [...buses.keys()].sort().map(id=>{
  if(typeof id!=='string'||!id.trim()||id.length>128)throw Error('NETWORK_BUS_ID');
  const members=memberKeys(buses.get(id),'NETWORK_BUS_REFERENCE');
  if(members.length<2||members.length>512)throw Error('NETWORK_BUS_SIZE');
  const rows=members.map(k=>{
   const w=byKey.get(k);
   if(!w||!Array.isArray(w.ends)||w.ends.length!==2||w.ends.some(a=>a===null))throw Error('NETWORK_BUS_REFERENCE');
   if(used.has(k))throw Error('NETWORK_BUS_DUPLICATE');
   used.add(k);return w
  });
  return {id,members:rows.map(w=>({address:w.address,ends:w.ends,marking:w.marking})),electricalContraction:false}
 })
}
function validateNetworkLayout(p,g,inventory,markingChoices,value){
 const entries=dict(value);
 if(!entries.length)throw Error('NETWORK_LAYOUT_EMPTY');
 for(const [scale,scope] of entries){
  if(!['board','building'].includes(scale))throw Error('NETWORK_SCALE');
  shape(scope,['positions','buses']);
  const positions=new Map(dict(scope.positions)),buses=new Map(dict(scope.buses));
  if(!positions.size&&!buses.size)throw Error('NETWORK_LAYOUT_EMPTY');
  detailed(p,g,inventory,markingChoices,scale,positions,buses)
 }
 return true
}
function networkScopeValue(positions,buses){
 if(!positions.size&&!buses.size)return null;
 return {positions:Object.fromEntries([...positions].sort(([a],[b])=>cmp(a,b)).map(([k,v])=>[k,v.slice()])),
 buses:Object.fromEntries([...buses].sort(([a],[b])=>cmp(a,b)).map(([k,v])=>[k,Object.fromEntries(dict(v).sort(([a],[b])=>cmp(a,b)))]))}
}
module.exports={aggregate,detailed,arrange,visualBuses,validateNetworkLayout,networkScopeValue};
