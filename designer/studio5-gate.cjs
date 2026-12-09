'use strict';
// Shared subject boundary: native and browser use this exact implementation.
const db=require('../research/multiproject/subject-runtime.cjs');
const {validateProject,validatedGeometry,validatedPhysical,markingPalette,markingRoles,markingAllowed,automaticMarking}=require('../research/multiproject/physical-rating-witness.cjs');
const {clone,dict,own,fail}=require('../research/multiproject/hybrid-witness.cjs');
const layout=require('./studio5-layout.cjs');
const network=require('./studio5-network.cjs');
const {addressKey}=require('../research/multiproject/identity.cjs');
const pointer=id=>'/projects'+addressKey([id]);
function engineeringProject(project){
 db.assertJson(project);
 const engineering=clone(project);
 delete engineering.layout;
 return engineering
}
function admitProject(project){
 const engineering=engineeringProject(project);
 if(own(project,'layout')&&own(project.layout,'network')){
  const {geometry,inventory,markingChoices}=validatedPhysical(engineering);
  network.validateNetworkLayout(engineering,geometry,inventory,markingChoices,project.layout.network)
 }else validateProject(engineering);
 if(own(project,'layout'))layout.layoutState(project);
 return true
}
// Read-only local projection. All physical facts and diagnostics come from S4.
function physicalView(project){
 const engineering=engineeringProject(project),{geometry:g,markingChoices}=validatedPhysical(engineering);
 if(own(project,'layout'))layout.layoutState(project);
 const key=JSON.stringify,ordered=o=>Object.keys(o).sort().map(k=>o[k]);
 const mounts=new Map(dict(engineering.physical.placements).map(([id,p])=>[key(['node',...p.node]),{placementKey:id,...(own(p,'rail')?{startUm:p.startUm}:{})}]));
 const unplaced=ordered(g.nodes).filter(n=>!mounts.has(key(n.address))).map(n=>({address:n.address,sizeUm:n.sizeUm}));
 const boards=Object.keys(engineering.physical.places).sort().filter(id=>engineering.physical.places[id].kind==='board').map(id=>{
  const frame=g.places[id],direct=x=>key(x.parent)===key(frame.address);
  const nodes=ordered(g.nodes).filter(direct).map(x=>({...x,...mounts.get(key(x.address))})),rails=ordered(g.rails).filter(direct);
  const addresses=new Set(nodes.map(x=>key(x.address)));
  const collisions=Object.keys(g.collisions).sort().flatMap(k=>{
   const pair=JSON.parse(k);
   return pair.every(a=>addresses.has(key(a)))?[{pair,verdict:g.collisions[k]}]:[]
  });
  return {id,frame,nodes,rails,collisions,...wireBoardView(engineering,g,id)}
 });
 return {boards,unplaced,owners:internalOwnerViews(engineering,g),commonPlaces:commonPlaceViews(engineering,g),markingChoices}
}
function physicalBoards(project){return physicalView(project).boards}
function globalPhysicalNetwork(project,scale){
 const engineering=engineeringProject(project),{geometry,inventory,markingChoices}=validatedPhysical(engineering);
 if(own(project,'layout'))layout.layoutState(project);
 return network.aggregate(engineering,geometry,inventory,markingChoices,scale)
}
function detailedPhysicalNetwork(project,scale,positions=new Map(),buses=new Map()){
 const engineering=engineeringProject(project),{geometry,inventory,markingChoices}=validatedPhysical(engineering);
 if(own(project,'layout'))layout.layoutState(project);
 return network.detailed(engineering,geometry,inventory,markingChoices,scale,positions,buses)
}
function networkLayoutCandidate(project,scale,value){
 admitProject(project);
 if(!['board','building'].includes(scale))fail('NETWORK_SCALE');
 db.assertJson(value);
 const p=clone(project),bag=Object.fromEntries(dict(p.layout?.network??{}).filter(([k])=>k!==scale));
 if(value!==null)bag[scale]=clone(value);
 if(Object.keys(bag).length){
  p.layout??={positions:{},routes:{}};p.layout.network=bag
 }else if(p.layout){
  delete p.layout.network;
  if(!Object.keys(p.layout.positions).length&&!Object.keys(p.layout.routes).length&&!Object.keys(p.layout.colors??{}).length)delete p.layout
 }
 admitProject(p);return p
}
async function changeNetworkLayout(api,view,id,scale,value){
 const p=selectedProject(view,id),next=networkLayoutCandidate(p,scale,value);
 if(layout.layoutSignature(p.layout)===layout.layoutSignature(next.layout)){
  if(await api.getHead()!==view.head)fail('STALE_PROJECT_VIEW');
  return {head:view.head}
 }
 return replaceProject(api,view,id,next)
}
function physicalMarkings(project){return validatedPhysical(engineeringProject(project)).markingChoices}
// A marking is per actual physical subject (including free cores).
function markingCandidate(project,address,value){
 admitProject(project);
 db.assertJson(address);db.assertJson(value);
 const k=addressKey(address),subjects=physicalMarkings(project);
 if(!subjects.some(x=>addressKey(x.address)===k))fail('MARKING_TARGET');
 const p=clone(project),bag=p.physical.markings??{};
 if(value===null){
  if(!own(bag,k))return p;
  const next=Object.fromEntries(dict(bag).filter(([id])=>id!==k));
  if(Object.keys(next).length)p.physical.markings=next;else delete p.physical.markings
 }else{
  if(!markingAllowed(value.role,value.color))fail('MARKING_COLOR_ROLE');
  const next=Object.fromEntries([...dict(bag).filter(([id])=>id!==k),[k,clone(value)]]);
  if(own(bag,k)&&bag[k].role===value.role&&bag[k].color===value.color&&Object.keys(value).length===2)return p;
  p.physical.markings=next
 }
 admitProject(p);return p
}
async function changeMarking(api,view,id,address,value){
 const old=selectedProject(view,id),next=markingCandidate(old,address,value);
 if(JSON.stringify(old)===JSON.stringify(next)){
  if(await api.getHead()!==view.head)fail('STALE_PROJECT_VIEW');
  return {head:view.head}
 }
 return replaceProject(api,view,id,next)
}
// A terminal belongs to a board by physical ancestry, not by electrical path prefix.
// S4 supplies all frame coordinates and endpoint diagnostics.
function terminalInBoard(g,address,board){
 if(!Array.isArray(address)||address.length<2)return false;
 let f=g.nodes[JSON.stringify(address.slice(0,-1))];
 while(f?.parent){
  const [kind,...path]=f.parent;
  if(kind==='place')return path[0]===board;
  if(kind!=='node')return false;
  f=g.nodes[JSON.stringify(path)]
 }
 return false
}
function wireBoardView(p,g,board,common=false){
 const stored=p.physical.conductorRoutes??{},routes=[],wireChoices=[];
 for(const id of Object.keys(p.conductors).sort()){
  const w=p.conductors[id],route=own(stored,id)?stored[id]:null;
  if(own(w,'core'))continue;
  if(route?.frame===board)routes.push({id,pointsMm:clone(route.pointsMm),...g.routes[JSON.stringify(['external',id])],obstacles:wireObstacleVerdict(g,board,route.pointsMm)});
  if((!route||route.frame===board)&&w.ends.every(a=>common?terminalInPlace(g,a,board):terminalInBoard(g,a,board)))
   wireChoices.push({id,ends:clone(w.ends),pointsMm:route?clone(route.pointsMm):null})
 }
 const cableChoices=[],storedCables=p.physical.cableRoutes;
 for(const id of Object.keys(p.cables).sort()){
  const route=own(storedCables,id)?storedCables[id]:null;
  if(route?.frame===board)routes.push({id,kind:'cable',pointsMm:clone(route.pointsMm),...g.routes[JSON.stringify(['cable',id])],obstacles:wireObstacleVerdict(g,board,route.pointsMm)});
  if(!route||route.frame===board)cableChoices.push({id,pointsMm:route?clone(route.pointsMm):null})
 }
 return {routes,wireChoices,cableChoices}
}
function wireContext(p,board,id){
 admitProject(p);
 if(typeof board!=='string'||!own(p.physical.places,board)||p.physical.places[board].kind!=='board')fail('ROUTE_BOARD');
 if(typeof id!=='string'||!own(p.conductors,id)||own(p.conductors[id],'core'))fail('ROUTE_WIRE');
 const g=validatedGeometry(engineeringProject(p)),w=p.conductors[id],routes=p.physical.conductorRoutes??{};
 if(own(routes,id)&&routes[id].frame!==board)fail('ROUTE_OTHER_FRAME');
 if(!w.ends.every(a=>terminalInBoard(g,a,board)))fail('ROUTE_TERMINAL_BOARD');
 return {g,w,routes}
}
function routePolyline(points){
 if(!Array.isArray(points)||points.length<2||points.some(v=>!Array.isArray(v)||v.length!==3||v.some(x=>!Number.isSafeInteger(x)||x<0)))fail('ROUTE_POINTS');
 for(let i=1;i<points.length;i++)if(points[i].filter((x,j)=>x!==points[i-1][j]).length!==1)fail('ROUTE_ORTHOGONAL')
}
// Exact open-volume intersection. Touching a face is permitted in this
// zero-clearance research profile, including at a terminal of the apparatus.
function wireObstacles(g,board){
 if(!Array.isArray(board)&&g.places?.[board]&&g.places[board].parent?.[0]!=='node'){
  // For a room/building, include the apparatus envelopes in descendant
  // places. Boards and rooms themselves are coordinate carriers, not solids.
  const place=g.places[board];
  const common=place.parent===null||place.parent[0]==='place'&&g.places[place.parent[1]]?.parent===null;
  if(common)return commonObstacles(g,board)
 }
 const frame=Array.isArray(board)?['node',...board]:['place',board];
 const boxes=[];let unknown=0;
 for(const n of Object.values(g.nodes)){
  if(JSON.stringify(n.parent)!==JSON.stringify(frame)){
   if(Array.isArray(board)&&n.parent===null&&n.address.length===frame.length+1&&frame.every((v,i)=>v===n.address[i]))unknown++;
   continue
  }
  if(n.originUm===null||n.sizeUm===null){unknown++;continue}
  const lo=n.originUm.map(BigInt),hi=n.sizeUm.map((x,i)=>lo[i]+BigInt(x));
  boxes.push({lo,hi})
 }
 return {boxes,unknown}
}
const mmUm=p=>p.map(x=>BigInt(x)*1000n);
function segmentBlocked(a,b,boxes){
 const axis=a.findIndex((x,i)=>x!==b[i]);
 if(axis<0)return boxes.some(({lo,hi})=>a.every((v,i)=>lo[i]<v&&v<hi[i]));
 const min=a[axis]<b[axis]?a[axis]:b[axis],max=a[axis]>b[axis]?a[axis]:b[axis];
 return boxes.some(({lo,hi})=>a.every((v,i)=>i===axis?min<hi[i]&&max>lo[i]:lo[i]<v&&v<hi[i]))
}
function obstacleVerdict(points,obstacles){
 let uncertain=obstacles.unknown>0;
 for(let i=1;i<points.length;i++){
  const a=mmUm(points[i-1]),b=mmUm(points[i]);
  if(a.filter((x,j)=>x!==b[j]).length>1){uncertain=true;continue}
  if(segmentBlocked(a,b,obstacles.boxes))return 'FAIL'
 }
 return uncertain?'UNKNOWN':'PASS'
}
function wireObstacleVerdict(g,board,points){return obstacleVerdict(points,wireObstacles(g,board))}
function requireWireClear(g,board,points){if(wireObstacleVerdict(g,board,points)==='FAIL')fail('ROUTE_OBSTACLE')}
// Search a bounded Cartesian graph, not the full millimetre lattice. Each
// edge is checked in exact micrometres; weights and sums are BigInt.
function searchWirePath(ends,sizeUm,obstacles,limit=30000){
 if(sizeUm===null)fail('ROUTE_COORDINATES_UNKNOWN');
 const size=sizeUm.map(BigInt),floor=x=>x>=0n?x/1000n:(x-999n)/1000n;
 const axes=size.map((s,i)=>{
  const max=floor(s),v=new Set([0n,max,...ends.map(p=>BigInt(p[i]))]);
  for(const {lo,hi} of obstacles.boxes)for(const x of [lo[i],hi[i]]){v.add(floor(x));v.add(-floor(-x))}
  return [...v].filter(x=>x>=0n&&x<=max).sort((a,b)=>a<b?-1:a>b?1:0).map(Number)
 });
 if(ends.some(p=>p.some((x,i)=>!axes[i].includes(x))))fail('ROUTE_NO_PATH');
 const dims=axes.map(a=>a.length),count=dims.reduce((a,b)=>a*b,1);
 if(count>limit||count*Math.max(1,obstacles.boxes.length)>2000000)fail('ROUTE_SEARCH_LIMIT');
 const index=q=>(q[0]*dims[1]+q[1])*dims[2]+q[2],indices=id=>[Math.floor(id/(dims[1]*dims[2])),Math.floor(id/dims[2])%dims[1],id%dims[2]];
 const point=q=>q.map((v,i)=>axes[i][v]),from=index(ends[0].map((v,i)=>axes[i].indexOf(v))),to=index(ends[1].map((v,i)=>axes[i].indexOf(v)));
 if(from===to||ends.some(p=>segmentBlocked(mmUm(p),mmUm(p),obstacles.boxes)))fail('ROUTE_NO_PATH');
 const dist=new Map([[from,0n]]),prev=new Map(),heap=[];
 const less=(a,b)=>a.d<b.d||a.d===b.d&&a.id<b.id;
 function push(v){let i=heap.length;heap.push(v);while(i){const p=(i-1)>>1;if(!less(v,heap[p]))break;heap[i]=heap[p];i=p}heap[i]=v}
 function pop(){const v=heap[0],last=heap.pop();if(heap.length){let i=0;while(i*2+1<heap.length){let j=i*2+1;if(j+1<heap.length&&less(heap[j+1],heap[j]))j++;if(!less(heap[j],last))break;heap[i]=heap[j];i=j}heap[i]=last}return v}
 push({id:from,d:0n});
 while(heap.length){
  const cur=pop();if(cur.d!==dist.get(cur.id))continue;if(cur.id===to)break;
  const q=indices(cur.id),a=point(q);
  for(let axis=0;axis<3;axis++)for(const step of [-1,1]){
   const k=q[axis]+step;if(k<0||k>=dims[axis])continue;
   const next=q.slice();next[axis]=k;const id=index(next),b=point(next);
   if(segmentBlocked(mmUm(a),mmUm(b),obstacles.boxes))continue;
   const d=cur.d+BigInt(Math.abs(b[axis]-a[axis]));
   if(!dist.has(id)||d<dist.get(id)){dist.set(id,d);prev.set(id,cur.id);push({id,d})}
  }
 }
 if(!dist.has(to))fail('ROUTE_NO_PATH');
 const path=[];for(let i=to;;i=prev.get(i)){path.push(point(indices(i)));if(i===from)break}path.reverse();
 const out=[];
 for(const p of path){
  if(out.length>=2){const a=out.at(-2),b=out.at(-1),axis=a.findIndex((x,i)=>x!==b[i]);
   if(axis>=0&&p.every((x,i)=>i===axis||x===b[i])&&(b[axis]-a[axis])*(p[axis]-b[axis])>0){out[out.length-1]=p;continue}}
  out.push(p)
 }
 return out
}
function wireSegments(points){
 routePolyline(points);
 const segments=[];
 for(let i=1;i<points.length-2;i++){
  const a=points[i],b=points[i+1],axis=a.findIndex((v,j)=>v!==b[j]);
  if(axis>1)continue;
  const shift=1-axis;
  if(points[i-1].every((v,j)=>j===shift||v===a[j])&&points[i+2].every((v,j)=>j===shift||v===b[j]))
   segments.push({index:i,axis,shift})
 }
 return segments
}
function slideWireSegment(points,index,delta){
 const s=wireSegments(points).find(x=>x.index===index);
 if(!s||!Number.isSafeInteger(delta))fail('ROUTE_SEGMENT');
 const result=clone(points);
 for(const i of [index,index+1]){
  const n=BigInt(result[i][s.shift])+BigInt(delta);
  if(n<0n||n>BigInt(Number.MAX_SAFE_INTEGER))fail('ROUTE_SEGMENT');
  result[i][s.shift]=Number(n)
 }
 routePolyline(result);return result
}
function cableContext(p,board,id){
 admitProject(p);
 if(typeof board!=='string'||!own(p.physical.places,board)||p.physical.places[board].kind!=='board')fail('ROUTE_BOARD');
 if(typeof id!=='string'||!own(p.cables,id))fail('ROUTE_CABLE');
 const routes=p.physical.cableRoutes;
 if(own(routes,id)&&routes[id].frame!==board)fail('ROUTE_OTHER_FRAME');
 return {g:validatedGeometry(engineeringProject(p)),routes}
}
function externalRouteCandidate(project,board,id,points,kind,common=false){
 const cable=kind==='cable';
 const {g,routes}=common?commonContext(project,board,id,kind):cable?cableContext(project,board,id):wireContext(project,board,id);
 const group=cable?'cableRoutes':'conductorRoutes',address=JSON.stringify([cable?'cable':'external',id]),expectedEnd=cable?'NOT_APPLICABLE':'PASS';
 db.assertJson(points);routePolyline(points);
 const p=clone(project),value={frame:board,pointsMm:clone(points)};
 if(own(routes,id)&&JSON.stringify(routes[id].pointsMm)===JSON.stringify(points)){
  const verdict=g.routes[address];
  if(verdict.bounds!=='PASS'||verdict.endpoints!==expectedEnd)fail('ROUTE_DIAGNOSTIC '+verdict.bounds+'/'+verdict.endpoints);
  requireWireClear(g,board,points);return p
 }
 p.physical[group]=Object.fromEntries(own(routes,id)?dict(routes).map(([k,v])=>[k,k===id?value:clone(v)]):[...dict(routes).map(([k,v])=>[k,clone(v)]),[id,value]]);
 admitProject(p);
 const d=validatedGeometry(engineeringProject(p)).routes[address];
 if(d.bounds!=='PASS'||d.endpoints!==expectedEnd)fail('ROUTE_DIAGNOSTIC '+d.bounds+'/'+d.endpoints);
 requireWireClear(g,board,points);return p
}
function wireRouteCandidate(project,board,id,points){return externalRouteCandidate(project,board,id,points,'wire')}
function cableRouteCandidate(project,board,id,points){return externalRouteCandidate(project,board,id,points,'cable')}
function autoWireRoute(project,board,id){
 const {g,w}=wireContext(project,board,id),origin=g.places[board].worldUm;
 if(origin===null)fail('ROUTE_COORDINATES_UNKNOWN');
 const ends=w.ends.map(a=>{
  const t=g.terminals[JSON.stringify(a)];
  if(!t||t.pointUm===null||t.building!==g.places[board].building)fail('ROUTE_COORDINATES_UNKNOWN');
  return t.pointUm.map((v,i)=>{
   const n=BigInt(v)-BigInt(origin[i]);
   if(n<0n||n%1000n!==0n||n/1000n>BigInt(Number.MAX_SAFE_INTEGER))fail('ROUTE_MM_EXACT');
   return Number(n/1000n)
  })
 });
 const candidate=autoBoardPath(g,board,ends);
 wireRouteCandidate(project,board,id,candidate);
 return candidate
}
function autoBoardPath(g,board,ends){
 const points=[ends[0].slice()],q=ends[0].slice();
 for(let i=0;i<3;i++)if(q[i]!==ends[1][i]){q[i]=ends[1][i];points.push(q.slice())}
 if(points.length<2)fail('ROUTE_NO_PATH');
 const obstacles=wireObstacles(g,board);
 const frame=Array.isArray(board)?g.nodes[JSON.stringify(board)]:g.places[board];
 return obstacleVerdict(points,obstacles)==='FAIL'?searchWirePath(ends,frame.sizeUm,obstacles):points
}
function autoCableRoute(project,board,id,ends){
 const {g}=cableContext(project,board,id);
 db.assertJson(ends);
 if(!Array.isArray(ends)||ends.length!==2||ends.some(p=>!Array.isArray(p)||p.length!==3||p.some(x=>!Number.isSafeInteger(x)||x<0)))fail('ROUTE_POINTS');
 const points=autoBoardPath(g,board,ends);
 cableRouteCandidate(project,board,id,points);
 return points
}
async function changeExternalRoute(api,view,id,board,wire,points,kind,common=false){
 const old=selectedProject(view,id),next=externalRouteCandidate(old,board,wire,points,kind,common);
 if(JSON.stringify(old)===JSON.stringify(next)){
  if(await api.getHead()!==view.head)fail('STALE_PROJECT_VIEW');
  return {head:view.head}
 }
 return replaceProject(api,view,id,next)
}
function changeWireRoute(api,view,id,board,wire,points){return changeExternalRoute(api,view,id,board,wire,points,'wire')}
function changeCableRoute(api,view,id,board,cable,points){return changeExternalRoute(api,view,id,board,cable,points,'cable')}
// Common-place routes retain the exact existing external object and frame.
// Parent chains are physical, not inferred from logical occurrence names.
function frameByAddress(g,a){
 if(!Array.isArray(a))return null;
 return a[0]==='place'?g.places[a[1]]:a[0]==='node'?g.nodes[JSON.stringify(a.slice(1))]:null
}
function belongsToPlace(g,f,place){
 while(f){
  if(f.address[0]==='place'&&f.address[1]===place)return true;
  f=frameByAddress(g,f.parent)
 }
 return false
}
function terminalInPlace(g,address,place){
 return Array.isArray(address)&&address.length>=2&&belongsToPlace(g,g.nodes[JSON.stringify(address.slice(0,-1))],place)
}
// Use the local origin of every descendant frame, stopping before the
// selected place origin. Rail-mounted node origins already include rail offset.
function translateToPlace(g,f,place,point){
 let v=point;
 while(f){
  if(f.address[0]==='place'&&f.address[1]===place)return v;
  if(v!==null)v=f.originUm===null?null:v.map((x,i)=>x+BigInt(f.originUm[i]));
  f=frameByAddress(g,f.parent)
 }
 fail('ROUTE_TERMINAL_PLACE')
}
function commonApparatus(g,place){
 return Object.values(g.nodes).filter(n=>n.parent?.[0]==='place'&&belongsToPlace(g,n,place))
}
function commonObstacles(g,place){
 const boxes=[];let unknown=0;
 for(const n of commonApparatus(g,place)){
  const lo=translateToPlace(g,n,place,[0n,0n,0n]);
  if(lo===null||n.sizeUm===null){unknown++;continue}
  boxes.push({lo,hi:n.sizeUm.map((x,i)=>lo[i]+BigInt(x))})
 }
 return {boxes,unknown}
}
function commonPlaceViews(p,g){
 return Object.keys(p.physical.places).sort().filter(id=>['room','building'].includes(p.physical.places[id].kind)).map(id=>{
  const frame=g.places[id],local=f=>({...f,originUm:translateToPlace(g,f,id,[0n,0n,0n])?.map(String)??null});
  const places=Object.values(g.places).filter(f=>f.address[1]!==id&&belongsToPlace(g,f,id)).map(local);
  return {id,kind:p.physical.places[id].kind,frame,places,nodes:commonApparatus(g,id).map(local),rails:[],collisions:[],...wireBoardView(p,g,id,true)}
 })
}
function commonContext(p,place,id,kind){
 admitProject(p);
 if(typeof place!=='string'||!own(p.physical.places,place)||!['room','building'].includes(p.physical.places[place].kind))fail('ROUTE_PLACE');
 if(!['wire','cable'].includes(kind))fail('ROUTE_TARGET');
 const cable=kind==='cable',group=cable?p.cables:p.conductors;
 if(typeof id!=='string'||!own(group,id)||!cable&&own(group[id],'core'))fail(cable?'ROUTE_CABLE':'ROUTE_WIRE');
 const g=validatedGeometry(engineeringProject(p)),routes=cable?p.physical.cableRoutes:p.physical.conductorRoutes??{},w=group[id];
 if(own(routes,id)&&routes[id].frame!==place)fail('ROUTE_OTHER_FRAME');
 if(!cable&&!w.ends.every(a=>terminalInPlace(g,a,place)))fail('ROUTE_TERMINAL_PLACE');
 return {g,routes,w}
}
function commonRouteCandidate(project,place,id,kind,points){return externalRouteCandidate(project,place,id,points,kind,true)}
function autoCommonRoute(project,place,id,kind,shellEnds){
 const {g,w}=commonContext(project,place,id,kind);
 let ends;
 if(kind==='wire'){
  ends=w.ends.map(a=>{
   const path=a.slice(0,-1),t=occurrenceType(project,path),point=t.terminals[a.at(-1)]?.pointUm;
   if(!Array.isArray(point))fail('ROUTE_COORDINATES_UNKNOWN');
   const local=translateToPlace(g,g.nodes[JSON.stringify(path)],place,point.map(BigInt));
   if(local===null)fail('ROUTE_COORDINATES_UNKNOWN');
   return local.map(n=>{
    if(n<0n||n%1000n!==0n||n/1000n>BigInt(Number.MAX_SAFE_INTEGER))fail('ROUTE_MM_EXACT');
    return Number(n/1000n)
   })
  })
 }else{
  db.assertJson(shellEnds);
  if(!Array.isArray(shellEnds)||shellEnds.length!==2||shellEnds.some(p=>!Array.isArray(p)||p.length!==3||p.some(x=>!Number.isSafeInteger(x)||x<0)))fail('ROUTE_POINTS');
  ends=shellEnds
 }
 const points=autoBoardPath(g,place,ends);
 commonRouteCandidate(project,place,id,kind,points);return points
}
function changeCommonRoute(api,view,id,place,wire,kind,points){return changeExternalRoute(api,view,id,place,wire,points,kind,true)}
// Internal routes are per occurrence, not per module type. The route-record
// key and its target address have independent roles in the accepted S4 model.
function occurrenceType(p,path){
 if(!Array.isArray(path)||!path.length||path.some(k=>typeof k!=='string'||!k.length))fail('ROUTE_OWNER');
 let n=own(p.nodes,path[0])?p.nodes[path[0]]:null;
 for(let i=0;i<path.length;i++){
  if(!n||!own(p.moduleTypes,n.type))fail('ROUTE_OWNER');
  const t=p.moduleTypes[n.type];
  if(i===path.length-1)return t;
  n=own(t.parts??{},path[i+1])?t.parts[path[i+1]]:null
 }
}
function internalRouteIndex(p){
 return new Map(dict(p.physical.internalRoutes??{}).map(([id,r])=>[JSON.stringify(r.target),{key:id,record:r}]))
}
function internalOwnerViews(p,g){
 const indexed=internalRouteIndex(p),out=[];
 for(const k of Object.keys(g.nodes).sort()){
  const owner=JSON.parse(k),t=occurrenceType(p,owner),frame=g.nodes[k],routes=[],wireChoices=[],cableChoices=[];
  for(const [kind,group,choices] of [['internal',t.wires??{},wireChoices],['internalCable',t.internalCables??{},cableChoices]]){
   for(const id of Object.keys(group).sort()){
    const target=[kind,...owner,id],stored=indexed.get(JSON.stringify(target));
    choices.push({id,target,ends:kind==='internal'?group[id].ends.map(a=>[...owner,...a]):null,pointsMm:stored?clone(stored.record.pointsMm):null});
    if(stored)routes.push({id,kind:kind==='internalCable'?'cable':'wire',routeKey:stored.key,pointsMm:clone(stored.record.pointsMm),...g.routes[JSON.stringify(target)],obstacles:wireObstacleVerdict(g,owner,stored.record.pointsMm)})
   }
  }
  if(wireChoices.length||cableChoices.length)out.push({id:k,owner,frame,rails:[],nodes:Object.values(g.nodes).filter(n=>JSON.stringify(n.parent)===JSON.stringify(frame.address)),collisions:[],routes,wireChoices,cableChoices})
 }
 return out
}
function internalContext(p,owner,id,kind){
 admitProject(p);
 const t=occurrenceType(p,owner);
 if(!['internal','internalCable'].includes(kind))fail('ROUTE_TARGET');
 const group=kind==='internal'?t.wires??{}:t.internalCables??{};
 if(typeof id!=='string'||!own(group,id))fail('ROUTE_TARGET');
 const g=validatedGeometry(engineeringProject(p)),target=[kind,...owner,id],address=JSON.stringify(target),routes=p.physical.internalRoutes??{},stored=internalRouteIndex(p).get(address);
 const ends=kind==='internal'?group[id].ends.map(a=>[...owner,...a]):null;
 return {g,target,address,routes,stored,ends}
}
// Use local parent translations; do not require world coordinates of owner.
function localInternalTerminal(p,g,owner,address){
 const path=address.slice(0,-1),t=occurrenceType(p,path),point=t.terminals[address.at(-1)]?.pointUm;
 if(!Array.isArray(point))fail('ROUTE_COORDINATES_UNKNOWN');
 let v=point.map(BigInt),f=g.nodes[JSON.stringify(path)],goal=JSON.stringify(['node',...owner]);
 while(f&&JSON.stringify(f.address)!==goal){
  if(!f.parent||f.parent[0]!=='node')fail('ROUTE_TERMINAL_OWNER');
  if(f.originUm===null)fail('ROUTE_COORDINATES_UNKNOWN');
  v=v.map((x,i)=>x+BigInt(f.originUm[i]));f=g.nodes[JSON.stringify(f.parent.slice(1))]
 }
 if(!f)fail('ROUTE_TERMINAL_OWNER');
 return v
}
function internalRouteCandidate(project,owner,id,kind,points){
 const {g,target,address,routes,stored,ends}=internalContext(project,owner,id,kind);
 db.assertJson(points);routePolyline(points);
 if(ends)for(const a of ends)localInternalTerminal(project,g,owner,a);
 const p=clone(project);
 const baseKey=addressKey(target);
 let k=stored?.key??baseKey;
 if(!stored){let suffix=0;while(own(routes,k))k=baseKey+'#'+(++suffix)}
 const value={target,pointsMm:clone(points)},same=stored&&JSON.stringify(stored.record.pointsMm)===JSON.stringify(points);
 if(!same)p.physical.internalRoutes=Object.fromEntries(stored?dict(routes).map(([id,v])=>[id,id===k?value:clone(v)]):[...dict(routes).map(([id,v])=>[id,clone(v)]),[k,value]]);
 admitProject(p);
 const d=(same?g:validatedGeometry(engineeringProject(p))).routes[address],expected=kind==='internal'?'PASS':'NOT_APPLICABLE';
 if(d.bounds!=='PASS'||d.endpoints!==expected)fail('ROUTE_DIAGNOSTIC '+d.bounds+'/'+d.endpoints);
 requireWireClear(g,owner,points);return p
}
function autoInternalRoute(project,owner,id,kind,shellEnds){
 const {g,ends}=internalContext(project,owner,id,kind);
 let coordinates;
 if(ends)coordinates=ends.map(a=>localInternalTerminal(project,g,owner,a).map(n=>{
  if(n<0n||n%1000n!==0n||n/1000n>BigInt(Number.MAX_SAFE_INTEGER))fail('ROUTE_MM_EXACT');
  return Number(n/1000n)
 }));
 else{
  db.assertJson(shellEnds);
  if(!Array.isArray(shellEnds)||shellEnds.length!==2||shellEnds.some(p=>!Array.isArray(p)||p.length!==3||p.some(x=>!Number.isSafeInteger(x)||x<0)))fail('ROUTE_POINTS');
  coordinates=shellEnds
 }
 const points=autoBoardPath(g,owner,coordinates);
 internalRouteCandidate(project,owner,id,kind,points);return points
}
async function changeInternalRoute(api,view,id,owner,wire,kind,points){
 const old=selectedProject(view,id),next=internalRouteCandidate(old,owner,wire,kind,points);
 if(JSON.stringify(old)===JSON.stringify(next)){
  if(await api.getHead()!==view.head)fail('STALE_PROJECT_VIEW');
  return {head:view.head}
 }
 return replaceProject(api,view,id,next)
}
// One editing boundary for all direct board placements. The occurrence and
// placement key are independent identities; removing a mount never deletes a node.
function placementCandidate(project,mode,sourceBoard,placementKey,node,target){
 admitProject(project);
 if(!['create','edit','remove'].includes(mode))fail('PLACEMENT_COMMAND');
 if(typeof placementKey!=='string'||!placementKey.length)fail('PLACEMENT_KEY');
 const p=clone(project),ph=p.physical,bag=ph.placements,exists=own(bag,placementKey);
 const isBoard=k=>typeof k==='string'&&own(ph.places,k)&&ph.places[k].kind==='board';
 const boardOf=m=>own(m,'rail')?ph.rails[m.rail].place:m.place;
 if(mode==='create'){
  if(exists)fail('PLACEMENT_KEY_OCCUPIED');
  if(!Array.isArray(node)||!node.length||node.some(k=>typeof k!=='string'||!k.length))fail('PLACEMENT_NODE');
  if(dict(bag).some(([,m])=>JSON.stringify(m.node)===JSON.stringify(node)))fail('DUPLICATE_PLACEMENT')
 }else{
  if(!exists)fail('PLACEMENT_REFERENCE');
  if(!isBoard(sourceBoard)||boardOf(bag[placementKey])!==sourceBoard)fail('PLACEMENT_BOARD');
  node=bag[placementKey].node
 }
 const address=['node',...node],nodeKey=JSON.stringify(address);
 const before=validatedGeometry(engineeringProject(project));
 if(!own(before.nodes,JSON.stringify(node)))fail('PLACEMENT_NODE');
 if(mode==='remove'){
  delete bag[placementKey]
 }else{
  db.assertJson(target);
  const fields=dict(target);
  let value;
  if(own(target,'rail')){
   if(fields.length!==2||!own(target,'startUm'))fail('PLACEMENT_SHAPE');
   if(typeof target.rail!=='string'||!own(ph.rails,target.rail))fail('RAIL_REFERENCE');
   if(!Number.isSafeInteger(target.startUm)||target.startUm<0)fail('RAIL_START');
   value={node:clone(node),rail:target.rail,startUm:target.startUm}
  }else{
   if(fields.length!==2||!own(target,'place')||!own(target,'originUm'))fail('PLACEMENT_SHAPE');
   if(!isBoard(target.place))fail('BOARD_REFERENCE');
   if(!Array.isArray(target.originUm)||target.originUm.length!==3||target.originUm.some(n=>!Number.isSafeInteger(n)||n<0))fail('PLACEMENT_VECTOR');
   value={node:clone(node),place:target.place,originUm:clone(target.originUm)}
  }
  if(exists&&Object.keys(bag[placementKey]).length===Object.keys(value).length&&Object.keys(value).every(k=>own(bag[placementKey],k)&&JSON.stringify(bag[placementKey][k])===JSON.stringify(value[k])))return p;
  ph.placements=Object.fromEntries(exists?dict(bag).map(([k,v])=>[k,k===placementKey?value:v]):[...dict(bag),[placementKey,value]])
 }
 admitProject(p);
 const after=validatedGeometry(engineeringProject(p));
 if(mode!=='remove'){
  const moved=after.nodes[JSON.stringify(node)];
  if(moved.bounds!=='PASS')fail('PLACEMENT_BOUNDS '+moved.bounds);
  for(const [k,v] of Object.entries(after.collisions)){
   const pair=JSON.parse(k);
   if(v==='FAIL'&&pair.every(a=>a[0]==='node')&&pair.some(a=>JSON.stringify(a)===nodeKey))fail('PLACEMENT_COLLISION')
  }
 }
 const prior=spatialFailures(before);
 for(const k of spatialFailures(after))if(!prior.has(k))fail('PLACEMENT_GEOMETRY '+k);
 return p
}
async function changePlacement(api,view,id,mode,sourceBoard,placementKey,node,target){
 const old=selectedProject(view,id),next=placementCandidate(old,mode,sourceBoard,placementKey,node,target);
 if(JSON.stringify(old)===JSON.stringify(next)){
  if(await api.getHead()!==view.head)fail('STALE_PROJECT_VIEW');
  return {head:view.head}
 }
 return replaceProject(api,view,id,next)
}
// Retain the existing rail command as a restricted entry to the same boundary.
function railMoveCandidate(project,boardId,placementKey,targetRail,startUm){
 if(typeof placementKey!=='string'||!own(project.physical.placements,placementKey))fail('PLACEMENT_REFERENCE');
 if(!own(project.physical.placements[placementKey],'rail'))fail('PLACEMENT_BOARD');
 return placementCandidate(project,'edit',boardId,placementKey,null,{rail:targetRail,startUm})
}
async function moveRailPlacement(api,view,id,boardId,placementKey,targetRail,startUm){
 const old=selectedProject(view,id),next=railMoveCandidate(old,boardId,placementKey,targetRail,startUm);
 if(JSON.stringify(old)===JSON.stringify(next)){
  if(await api.getHead()!==view.head)fail('STALE_PROJECT_VIEW');
  return {head:view.head}
 }
 return replaceProject(api,view,id,next)
}
// Edit the existing S4 carrier, never a parallel CAD document.
// Known new geometric violations are refused; unrelated old FAILs stay visible.
function spatialFailures(g){
 const failures=new Set();
 for(const group of ['places','rails','nodes','routes'])for(const x of Object.values(g[group]))
  if(x.bounds==='FAIL')failures.add(JSON.stringify(['bounds',x.address]));
 for(const [k,v] of Object.entries(g.collisions)){
  const pair=JSON.parse(k);
  if(v==='FAIL'&&pair.every(a=>a[0]!=='rail'))failures.add(JSON.stringify(['collision',pair]))
 }
 return failures
}
function structureCandidate(project,group,mode,key,value){
 admitProject(project);
 if(!['places','rails'].includes(group)||!['create','edit'].includes(mode))fail('STRUCTURE_COMMAND');
 if(typeof key!=='string'||!key.length)fail('STRUCTURE_KEY');
 const p=clone(project),ph=p.physical,bag=ph[group],exists=own(bag,key);
 if(mode==='create'&&exists)fail('STRUCTURE_KEY_OCCUPIED');
 if(mode==='edit'&&!exists)fail('STRUCTURE_REFERENCE');
 db.assertJson(value);
 const vector=(v,positive)=>Array.isArray(v)&&v.length===3&&v.every(n=>Number.isSafeInteger(n)&&(positive?n>0:n>=0));
 if(group==='places'){
  const kind=value?.kind;
  if(!['building','room','board'].includes(kind))fail('PLACE_KIND');
  const required=kind==='building'?['kind','sizeUm']:['kind','parent','originUm','sizeUm'];
  if(dict(value).length!==required.length||required.some(k=>!own(value,k)))fail('STRUCTURE_SHAPE');
  if(!vector(value.sizeUm,true)||kind!=='building'&&!vector(value.originUm,false))fail('STRUCTURE_VECTOR');
  if(exists&&(bag[key].kind!==kind||bag[key].parent!==value.parent))fail('STRUCTURE_IDENTITY')
 }else{
  if(dict(value).length!==3||!['place','lengthUm','originUm'].every(k=>own(value,k)))fail('STRUCTURE_SHAPE');
  if(!Number.isSafeInteger(value.lengthUm)||value.lengthUm<=0||!vector(value.originUm,false))fail('STRUCTURE_VECTOR');
  if(exists&&bag[key].place!==value.place)fail('STRUCTURE_IDENTITY')
 }
 if(exists&&Object.keys(bag[key]).length===Object.keys(value).length&&Object.keys(value).every(k=>own(bag[key],k)&&JSON.stringify(bag[key][k])===JSON.stringify(value[k])))return p;
 ph[group]=Object.fromEntries(exists?dict(bag).map(([k,v])=>[k,k===key?clone(value):v]):[...dict(bag),[key,clone(value)]]);
 admitProject(p);
 const before=validatedGeometry(engineeringProject(project)),after=validatedGeometry(engineeringProject(p));
 const prior=spatialFailures(before),next=spatialFailures(after);
 const frame=after[group][key];
 if(frame.bounds==='FAIL')fail('STRUCTURE_BOUNDS');
 for(const k of next)if(!prior.has(k))fail('STRUCTURE_GEOMETRY '+k);
 return p
}
async function changeStructure(api,view,id,group,mode,key,value){
 const old=selectedProject(view,id),next=structureCandidate(old,group,mode,key,value);
 if(JSON.stringify(old)===JSON.stringify(next)){
  if(await api.getHead()!==view.head)fail('STALE_PROJECT_VIEW');
  return {head:view.head}
 }
 return replaceProject(api,view,id,next)
}
async function saveLayout(api,view,id,value){
 const p=selectedProject(view,id);
 db.assertJson(value);
 if(value===null)delete p.layout;else p.layout=clone(value);
 const ops=planReplacement(view,id,p),head=view.head;
 if(await api.getHead()!==head)fail('STALE_PROJECT_VIEW');
 if(layout.layoutSignature(view.projects[id].layout)===layout.layoutSignature(p.layout))return {head};
 return api.patch(ops)
}
function admitCollection(projects){
 db.assertJson(projects);
 for(const [id,p] of dict(projects)){
  try{admitProject(p)}catch(e){throw Error('PROJECT '+JSON.stringify(id)+': '+e.message,{cause:e})}
 }
 return true
}
function parseProject(raw){
 if(typeof raw!=='string')fail('PROJECT_TEXT');
 const envelope=db.parseJson(raw);
 if(dict(envelope).length!==1||!own(envelope,'projects'))fail('PROJECT_ENVELOPE');
 const entries=dict(envelope.projects);if(entries.length!==1)fail('PROJECT_ENVELOPE');
 admitCollection(envelope.projects);
 const [id,project]=entries[0];return {id,project}
}
async function readView(api){
 const head=await api.getHead(),projects=await api.read('/projects');
 admitCollection(projects);
 if(await api.getHead()!==head)fail('STALE_PROJECT_VIEW');
 return {head,projects:clone(projects)}
}
function planReplacement(view,id,candidate){
 db.assertJson(view.projects);dict(view.projects);
 if(typeof id!=='string'||!own(view.projects,id))fail('PROJECT_REFERENCE '+String(id));
 // Snapshot before an asynchronous request; validate the very same detached
 // value which will be offered to the trusted platform transaction.
 db.assertJson(candidate);const next=clone(candidate),old=clone(view.projects[id]);
 admitProject(next);
 return [{op:'test',path:pointer(id),value:old},{op:'replace',path:pointer(id),value:next}]
}
async function replaceProject(api,view,id,candidate){
 const head=view.head,ops=planReplacement(view,id,candidate);
 if(await api.getHead()!==head)fail('STALE_PROJECT_VIEW');
 return api.patch(ops)
}
async function replaceText(api,view,id,raw){
 if(typeof raw!=='string')fail('PROJECT_TEXT');
 return replaceProject(api,view,id,db.parseJson(raw))
}
// All definitions in this carrier are project-local. No shared-library mutation.
function emptyProject(name){
 if(typeof name!=='string')fail('PROJECT_NAME');
 return {format:'AES/research-s5-c1b',name,profiles:{},moduleTypes:{},conductorTypes:{},nodes:{},connections:{},separate:{},cables:{},conductors:{},physical:{places:{},rails:{},placements:{},cableRoutes:{}},scenarios:{},cableTypes:{},sources:{},initial:{}}
}
function planAddition(view,id,candidate){
 admitCollection(view.projects);
 if(typeof id!=='string'||!id.length)fail('PROJECT_ID');
 if(own(view.projects,id))fail('PROJECT_ID_OCCUPIED '+JSON.stringify(id));
 db.assertJson(candidate);const next=clone(candidate);admitProject(next);
 // RFC6902 add replaces an occupied member. Test the collection in the
 // same atomic transaction to protect absence against interleaving writes.
 return [{op:'test',path:'/projects',value:clone(view.projects)},{op:'add',path:pointer(id),value:next}]
}
function planCopy(view,source,id){
 if(typeof source!=='string'||!own(view.projects,source))fail('PROJECT_REFERENCE '+String(source));
 return planAddition(view,id,view.projects[source])
}
function planRemoval(view,id){
 admitCollection(view.projects);
 if(typeof id!=='string'||!own(view.projects,id))fail('PROJECT_REFERENCE '+String(id));
 return [{op:'test',path:pointer(id),value:clone(view.projects[id])},{op:'remove',path:pointer(id)}]
}
async function submit(api,head,ops){
 if(await api.getHead()!==head)fail('STALE_PROJECT_VIEW');
 return api.patch(ops)
}
async function createProject(api,view,id,name){return submit(api,view.head,planAddition(view,id,emptyProject(name)))}
async function copyProject(api,view,source,id){return submit(api,view.head,planCopy(view,source,id))}
async function removeProject(api,view,id){return submit(api,view.head,planRemoval(view,id))}
// The accepted exchange envelope contains exactly one complete local document.
// The external project key may change; internal addresses and definitions do not.
function encodeProject(id,project){
 if(typeof id!=='string'||!id.length)fail('PROJECT_ID');
 admitCollection(Object.fromEntries([[id,project]]));
 return JSON.stringify({projects:Object.fromEntries([[id,project]])},null,2)
}
async function exportProject(api,view,id){
 const head=view.head;
 if(typeof id!=='string'||!own(view.projects,id))fail('PROJECT_REFERENCE '+String(id));
 if(await api.getHead()!==head)fail('STALE_PROJECT_VIEW');
 const project=await api.read(pointer(id)),raw=encodeProject(id,project);
 if(await api.getHead()!==head)fail('STALE_PROJECT_VIEW');
 return raw
}
function decodeImport(bytes){
 if(!(bytes instanceof Uint8Array))fail('PROJECT_BYTES');
 try{return new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes)}
 catch{fail('INVALID_UTF8')}
}
function planImport(view,raw,target){
 const {id,project}=parseProject(raw);
 return planAddition(view,target===undefined?id:target,project)
}
async function importProject(api,view,raw,target){return submit(api,view.head,planImport(view,raw,target))}
// An electrical intention is independent of its physical implementation.
async function addConnection(api,view,projectId,connectionId,ends){
 if(typeof projectId!=='string'||!own(view.projects,projectId))fail('PROJECT_REFERENCE');
 if(typeof connectionId!=='string'||!connectionId.length)fail('CONNECTION_ID');
 const project=clone(view.projects[projectId]);
 if(own(project.connections,connectionId))fail('CONNECTION_ID_OCCUPIED '+JSON.stringify(connectionId));
 db.assertJson(ends);
 const value={ends:clone(ends)};
 project.connections=Object.fromEntries([...dict(project.connections),[connectionId,value]]);
 return replaceProject(api,view,projectId,project)
}
// Only exact dictionary members are edited. The common gate checks all
// remaining references; no implicit cascade or invented initial state.
function selectedProject(view,id){
 if(typeof id!=='string'||!own(view.projects,id))fail('PROJECT_REFERENCE');
 return clone(view.projects[id])
}
async function addNode(api,view,projectId,nodeId,type){
 const p=selectedProject(view,projectId);
 if(typeof nodeId!=='string'||!nodeId.length)fail('NODE_ID');
 if(own(p.nodes,nodeId))fail('NODE_ID_OCCUPIED '+JSON.stringify(nodeId));
 if(typeof type!=='string'||!own(p.moduleTypes,type))fail('MODULE_TYPE_REFERENCE '+JSON.stringify(type));
 p.nodes=Object.fromEntries([...dict(p.nodes),[nodeId,{type}]]);
 return replaceProject(api,view,projectId,p)
}
async function removeNode(api,view,projectId,nodeId){
 const p=selectedProject(view,projectId);
 if(typeof nodeId!=='string'||!own(p.nodes,nodeId))fail('NODE_REFERENCE '+JSON.stringify(nodeId));
 delete p.nodes[nodeId];
 return replaceProject(api,view,projectId,p)
}
async function removeConnection(api,view,projectId,connectionId){
 const p=selectedProject(view,projectId);
 if(typeof connectionId!=='string'||!own(p.connections,connectionId))fail('CONNECTION_REFERENCE '+JSON.stringify(connectionId));
 delete p.connections[connectionId];
 return replaceProject(api,view,projectId,p)
}
module.exports={...layout,addressKey,globalPhysicalNetwork,detailedPhysicalNetwork,networkLayoutCandidate,changeNetworkLayout,networkScopeValue:network.networkScopeValue,engineeringProject,physicalMarkings,markingCandidate,changeMarking,markingPalette,markingRoles,markingAllowed,automaticMarking,physicalBoards,physicalView,wireRouteCandidate,autoWireRoute,changeWireRoute,cableRouteCandidate,autoCableRoute,changeCableRoute,internalRouteCandidate,autoInternalRoute,changeInternalRoute,commonRouteCandidate,autoCommonRoute,changeCommonRoute,wireObstacleVerdict,searchWirePath,wireSegments,slideWireSegment,placementCandidate,changePlacement,railMoveCandidate,moveRailPlacement,structureCandidate,changeStructure,saveLayout,addNode,removeNode,removeConnection,addConnection,admitProject,admitCollection,parseProject,readView,planReplacement,replaceProject,replaceText,emptyProject,planAddition,planCopy,planRemoval,createProject,copyProject,removeProject,encodeProject,exportProject,decodeImport,planImport,importProject};
