'use strict';
// Shared subject boundary: native and browser use this exact implementation.
const db=require('../research/multiproject/subject-runtime.cjs');
const {validatedPhysical,assessProject,markingPalette,markingRoles,markingAllowed,automaticMarking}=require('../research/multiproject/physical-rating-witness.cjs');
const {clone,dict,shape,own,fail}=require('../research/multiproject/hybrid-witness.cjs');
const layout=require('./studio5-layout.cjs');
const {facades}=require('../research/multiproject/integrated-witness.cjs');
const {inventorySummary}=require('../research/multiproject/inventory-witness.cjs');
const {planDefinitions}=require('../research/multiproject/definition-closure.cjs');
const {evaluatePath}=require('../research/multiproject/physical-sizing-witness.cjs');
const {coordinate}=require('../research/multiproject/sizing-witness.cjs');
const {phaseBoundary,evaluateFaultCases,evaluateProtectionCases,evaluateJointAlternatives}=require('../research/multiproject/group-protection-witness.cjs');
const {magnitudeEvidence,prepareReceipts}=require('../research/multiproject/characteristic-evidence.cjs');
const network=require('./studio5-network.cjs');
const {addressKey,addressSegments,pairKey,pairSegments,occurrenceTypes,memberKeys}=require('../research/multiproject/identity.cjs');
const pointer=id=>'/projects'+addressKey([id]);
// One complete admission per subject snapshot; callers may reuse its derived facts.
function admittedPhysical(project){
 const physical=validatedPhysical(project);
 if(own(project,'layout')&&own(project.layout,'network')){
  const {geometry,inventory,markingChoices}=physical;
  network.validateNetworkLayout(project,geometry,inventory,markingChoices,project.layout.network)
 }
 if(own(project,'layout'))layout.layoutState(project);
 return physical
}
function admitProject(project){admittedPhysical(project);return true}
function inventoryView(project){const {inventory,markingChoices}=admittedPhysical(project);return {inventory,markingChoices,summary:inventorySummary(inventory)}}
// Read-only scenario selection, without running a calculation.
function calculationInputs(p){
 const scenarios=Object.keys(p.scenarios).sort().map(key=>({key,profile:p.scenarios[key].profile,mode:p.profiles[p.scenarios[key].profile]?.currentKind??null}));
 const occurrences=[],terminals=[];
 for(const [key,type] of occurrenceTypes(p)){
  const t=p.moduleTypes[type],path=JSON.parse(key);
  for(const k of Object.keys(t.terminals).sort())terminals.push(addressKey([...path,k]));
  if(!t.behavior)continue;
  let entry=p.initial[path[0]];
  for(const k of path.slice(1))entry=entry.parts[k];
  const parameters=Object.fromEntries(dict(t.behavior.parameters).map(([k,v])=>[k,{unit:v.unit,value:own(entry.parameters??{},k)?entry.parameters[k]:v.value}]));
  const states=Object.fromEntries(dict(entry.state.x).map(([k,v])=>[k,{unit:t.quantities[k].unit,value:v}]));
  occurrences.push({address:addressKey(path),modes:Object.keys(t.behavior.modes).sort(),initial:entry.state.q,parameters,states})
 }
 return {scenarios,occurrences,terminals}
}
// Override actual scenario fields and declared initial-state fields, not a second model.
function calculationCandidate(project,scenario,values,overrides){
 db.assertJson(values);db.assertJson(overrides);
 if(!own(project.scenarios,scenario))fail('SCENARIO');
 const original=project.scenarios[scenario],mode=project.profiles[original.profile]?.currentKind;
 if(!['DC','AC1','AC3'].includes(mode))fail('ELECTRICAL_PROFILE');
 const injection=mode==='DC'?'injectionsMa':'injectionsA';
 shape(values,['topologyComplete','injectionsComplete',injection,'voltages']);
 const p=clone(project);
 p.scenarios[scenario]={...p.scenarios[scenario],...clone(values)};
 const occurrences=occurrenceTypes(p);
 for(const [address,row] of dict(overrides)){
  shape(row,[],['parameters','x']);
  const path=addressSegments(address),type=occurrences.get(JSON.stringify(path));
  if(!type||!p.moduleTypes[type].behavior)fail('PARAMETER_OWNER');
  let entry=p.initial[path[0]];
  for(const k of path.slice(1))entry=entry.parts[k];
  if(own(row,'parameters')){
   dict(row.parameters);
   entry.parameters=Object.fromEntries([...dict(entry.parameters??{}),...dict(clone(row.parameters))]);
   if(!Object.keys(entry.parameters).length)delete entry.parameters
  }
  if(own(row,'x')){
   dict(row.x);
   entry.state.x=Object.fromEntries([...dict(entry.state.x),...dict(clone(row.x))])
  }
 }
 admitProject(p);return p
}
async function changeCalculationInputs(api,view,id,scenario,values,overrides){
 if(!own(view.projects,id))fail('PROJECT_REFERENCE');
 return replaceProject(api,view,id,calculationCandidate(view.projects[id],scenario,values,overrides))
}
// No transaction and no automatically trusted document characteristics.
function modeAssignments(choices){db.assertJson(choices);return new Map(dict(choices).map(([a,v])=>[JSON.stringify(addressSegments(a)),memberKeys(v,'MODE_CHOICES')]))}
function calculateScenario(p,scenario,choices={},input=null,admittedRows=new Map()){
 if(input!==null)p=calculationCandidate(p,scenario,input.values,input.overrides);
 const assignment=modeAssignments(choices);
 const worlds=[];
 const report=assessProject(p,scenario,assignment,admittedRows,({ctx})=>{
  const n=ctx.physical.base.base.network.worlds[ctx.index];
  worlds.push({electrical:ctx.world,relations:n.relations,separation:n.separation,portConnectivity:n.portConnectivity})
 });
 return {...report,worlds:report.worlds.map((ratings,i)=>({...worlds[i],ratings}))}
}
function calculatePath(p,scenario,choices,input,request,model,admittedRows=new Map()){
 if(input!==null)p=calculationCandidate(p,scenario,input.values,input.overrides);
 return evaluatePath(p,scenario,request,model,modeAssignments(choices),admittedRows)
}
function protectionBoundaries(p){
 const rows=[];
 for(const [key,type] of occurrenceTypes(p))for(const [boundary,v] of dict(p.moduleTypes[type].powerBoundaries??{})){
  if(!Array.isArray(v.phaseOrder)||v.phaseOrder.length!==3||Object.keys(v.terminals).length!==4)continue;
  const ref={node:JSON.parse(key),boundary};
  rows.push([addressKey([...ref.node,boundary]),{ref,roles:phaseBoundary(p,ref)}])
 }
 return Object.fromEntries(rows)
}
function calculateProtection(p,scenario,choices,input,request,model,protection=null,alternatives=null,admittedRows=new Map()){
 if(input!==null)p=calculationCandidate(p,scenario,input.values,input.overrides);
 const assignment=modeAssignments(choices);
 if(alternatives!==null){
  shape(alternatives,['normal','candidates']);
  if(protection===null)fail('GUARANTEE_PROFILE');
  return evaluateJointAlternatives(p,scenario,request,model,protection,alternatives.normal,alternatives.candidates,assignment,admittedRows)
 }
 return protection===null?evaluateFaultCases(p,scenario,request,model,assignment,admittedRows):evaluateProtectionCases(p,scenario,request,model,protection,assignment,admittedRows)
}
function calculateCoordination(p,scenario,choices,input,subject,device,factor,admittedRows=new Map()){
 if(input!==null)p=calculationCandidate(p,scenario,input.values,input.overrides);
 db.assertJson(device);shape(device,['nominalA','conventionalTripA','breakingCapacityA','faultCurrentA','faultKind']);
 if(!['exact','upperBound','lowerBound'].includes(device.faultKind)||device.faultCurrentA!==null&&(!Number.isFinite(device.faultCurrentA)||device.faultCurrentA<0))fail('FAULT_EVIDENCE');
 const report=assessProject(p,scenario,modeAssignments(choices),admittedRows),key=JSON.stringify(addressSegments(subject));
 const faultMax={...magnitudeEvidence(report.mode,[device.faultCurrentA,0]),kind:device.faultKind};
 return {mode:report.mode,worlds:report.worlds.map(w=>{
  const c=w.checks[key];if(!c||!c.quantities.current)fail('COORDINATION_SUBJECT');
  const result=coordinate(p,c.definition,report.profile,c.environment,c.quantities.current.evidence,{nominalA:device.nominalA,conventionalTripA:device.conventionalTripA,breakingCapacityA:device.breakingCapacityA,faultMax},factor,admittedRows);
  return {modes:w.modes,compatibility:w.compatibility,subject:c.address,result}
 }),completeProtectionAssessment:false}
}
// Read-only local projection. All physical facts and diagnostics come from S4.
function physicalView(project){
 const {geometry:g,inventory,markingChoices}=validatedPhysical(project);
 const key=JSON.stringify,ordered=o=>Object.keys(o).sort().map(k=>o[k]);
 const mounts=project.physical.placements,mountKey=n=>addressKey(n.address.slice(1));
 const unplaced=ordered(g.nodes).filter(n=>!own(mounts,mountKey(n))).map(n=>({address:n.address,sizeUm:n.sizeUm}));
 const boards=Object.keys(project.physical.places).sort().filter(id=>project.physical.places[id].kind==='board').map(id=>{
  const frame=g.places[id],direct=x=>key(x.parent)===key(frame.address);
  const nodes=ordered(g.nodes).filter(direct).map(x=>({...x,type:inventory.nodes[key(x.address.slice(1))].type,...(x.rail?{startUm:mounts[mountKey(x)].startUm}:{})})),rails=ordered(g.rails).filter(direct);
  const addresses=new Set(nodes.map(x=>key(x.address)));
  const collisions=Object.keys(g.collisions).sort().flatMap(k=>{
   const pair=JSON.parse(k);
   return pair.every(a=>addresses.has(key(a)))?[{pair,verdict:g.collisions[k]}]:[]
  });
  const terminals=nodes.flatMap(n=>{
   const path=n.address.slice(1),type=inventory.nodes[JSON.stringify(path)].type;
   return Object.keys(project.moduleTypes[type].terminals).sort().map(key=>{
    const point=project.moduleTypes[type].terminals[key].pointUm;
    const local=translateToPlace(g,n,id,Array.isArray(point)?point.map(BigInt):null);
    return {address:[...path,key],pointUm:local?.map(String)??null}
   })
  });
  return {id,frame,nodes,rails,terminals,collisions,...wireBoardView(project,g,id)}
 });
 return {boards,unplaced,owners:internalOwnerViews(project,g),commonPlaces:commonPlaceViews(project,g),markingChoices,inventory}
}
// Independent read-only projections do not route the electrical drawing.
// Complete layout admission remains in admittedPhysical/transaction validation.
function globalPhysicalNetwork(project,scale){
 const {geometry,inventory,markingChoices}=validatedPhysical(project);
 return network.aggregate(project,geometry,inventory,markingChoices,scale)
}
function detailedPhysicalNetwork(project,scale,positions=new Map(),buses=new Map()){
 const {geometry,inventory,markingChoices}=validatedPhysical(project);
 return network.detailed(project,geometry,inventory,markingChoices,scale,positions,buses)
}
function arrangePhysicalNetwork(project,scale){
 const {geometry,inventory,markingChoices}=validatedPhysical(project);
 return network.arrange(project,geometry,inventory,markingChoices,scale)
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
  if(!Object.keys(p.layout.positions).length&&!Object.keys(p.layout.routes).length&&!Object.keys(p.layout.colors??{}).length&&!own(p.layout,'cardWidth'))delete p.layout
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
// A marking is per actual physical subject (including free cores).
function markingCandidate(project,address,value){
 const {markingChoices:subjects}=admittedPhysical(project);
 db.assertJson(address);db.assertJson(value);
 const k=addressKey(address);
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
 const {geometry:g}=admittedPhysical(p);
 if(typeof board!=='string'||!own(p.physical.places,board)||p.physical.places[board].kind!=='board')fail('ROUTE_BOARD');
 if(typeof id!=='string'||!own(p.conductors,id))fail('ROUTE_WIRE');
 const w=p.conductors[id],routes=p.physical.conductorRoutes??{};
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
 const {geometry:g}=admittedPhysical(p);
 if(typeof board!=='string'||!own(p.physical.places,board)||p.physical.places[board].kind!=='board')fail('ROUTE_BOARD');
 if(typeof id!=='string'||!own(p.cables,id))fail('ROUTE_CABLE');
 const routes=p.physical.cableRoutes;
 if(own(routes,id)&&routes[id].frame!==board)fail('ROUTE_OTHER_FRAME');
 return {g,routes}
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
 const d=admittedPhysical(p).geometry.routes[address];
 if(d.bounds!=='PASS'||d.endpoints!==expectedEnd)fail('ROUTE_DIAGNOSTIC '+d.bounds+'/'+d.endpoints);
 requireWireClear(g,board,points);return p
}
function wireRouteCandidate(project,board,id,points){return externalRouteCandidate(project,board,id,points,'wire')}
function cableRouteCandidate(project,board,id,points){return externalRouteCandidate(project,board,id,points,'cable')}
function boardWirePath(g,board,addresses,waypoints=[]){
 const origin=g.places[board].worldUm;
 if(origin===null)fail('ROUTE_COORDINATES_UNKNOWN');
 const ends=addresses.map(a=>{
  const t=g.terminals[JSON.stringify(a)];
  if(!t||t.pointUm===null||t.building!==g.places[board].building)fail('ROUTE_COORDINATES_UNKNOWN');
  return t.pointUm.map((v,i)=>{
   const n=BigInt(v)-BigInt(origin[i]);
   if(n<0n||n%1000n!==0n||n/1000n>BigInt(Number.MAX_SAFE_INTEGER))fail('ROUTE_MM_EXACT');
   return Number(n/1000n)
  })
 });
 return routeVia(g,board,ends,waypoints)
}
function autoWireRoute(project,board,id){
 const {g,w}=wireContext(project,board,id),candidate=boardWirePath(g,board,w.ends);
 wireRouteCandidate(project,board,id,candidate);
 return candidate
}
function newWireContext(project,board,ends){
 const {geometry:g}=admittedPhysical(project);
 if(typeof board!=='string'||!own(project.physical.places,board)||project.physical.places[board].kind!=='board')fail('ROUTE_BOARD');
 db.assertJson(ends);
 if(!Array.isArray(ends)||ends.length!==2||ends.some(a=>!Array.isArray(a)||a.length<2||a.some(k=>typeof k!=='string'||!k.length))||JSON.stringify(ends[0])===JSON.stringify(ends[1]))fail('WIRE_ENDS');
 if(!ends.every(a=>own(g.terminals,JSON.stringify(a))&&terminalInBoard(g,a,board)))fail('ROUTE_TERMINAL_BOARD');
 return g
}
function newWirePath(project,board,ends,waypoints=[]){return boardWirePath(newWireContext(project,board,ends),board,ends,waypoints)}
function createRoutedWireCandidate(project,board,key,type,ends,lengthM,points){
 const g=newWireContext(project,board,ends);
 if(typeof key!=='string'||!key.length||own(project.conductors,key))fail('WIRE_ID');
 if(typeof type!=='string'||!own(project.conductorTypes,type))fail('WIRE_TYPE');
 if(lengthM!==null&&(!Number.isFinite(lengthM)||lengthM<0))fail('WIRE_LENGTH');
 db.assertJson(points);routePolyline(points);requireWireClear(g,board,points);
 const p=clone(project);
 p.conductors=Object.fromEntries([...dict(p.conductors),[key,{type,ends:clone(ends),lengthM}]]);
 p.physical.conductorRoutes=Object.fromEntries([...dict(p.physical.conductorRoutes??{}),[key,{frame:board,pointsMm:clone(points)}]]);
 const d=admittedPhysical(p).geometry.routes[JSON.stringify(['external',key])];
 if(d.bounds!=='PASS'||d.endpoints!=='PASS')fail('ROUTE_DIAGNOSTIC '+d.bounds+'/'+d.endpoints);
 return p
}
async function createRoutedWire(api,view,id,board,key,type,ends,lengthM,points){
 if(typeof id!=='string'||!own(view.projects,id))fail('PROJECT_REFERENCE');
 return replaceProject(api,view,id,createRoutedWireCandidate(view.projects[id],board,key,type,ends,lengthM,points))
}
function autoBoardPath(g,board,ends){
 const points=[ends[0].slice()],q=ends[0].slice();
 for(let i=0;i<3;i++)if(q[i]!==ends[1][i]){q[i]=ends[1][i];points.push(q.slice())}
 if(points.length<2)fail('ROUTE_NO_PATH');
 const obstacles=wireObstacles(g,board);
 const frame=Array.isArray(board)?g.nodes[JSON.stringify(board)]:g.places[board];
 return obstacleVerdict(points,obstacles)==='FAIL'?searchWirePath(ends,frame.sizeUm,obstacles):points
}
// Ordered waypoints constrain the same orthogonal router.
function routeVia(g,frame,ends,waypoints){
 db.assertJson(waypoints);
 const carrier=Array.isArray(frame)?g.nodes[JSON.stringify(frame)]:g.places[frame];
 if(!Array.isArray(waypoints)||waypoints.length>64||waypoints.some(p=>!Array.isArray(p)||p.length!==3||p.some((x,i)=>!Number.isSafeInteger(x)||x<0||carrier.sizeUm===null||BigInt(x)*1000n>BigInt(carrier.sizeUm[i]))))fail('ROUTE_WAYPOINT');
 const anchors=[ends[0],...waypoints,ends[1]],points=[anchors[0].slice()];
 for(let i=1;i<anchors.length;i++){
  if(anchors[i].every((x,j)=>x===anchors[i-1][j]))continue;
  points.push(...autoBoardPath(g,frame,[anchors[i-1],anchors[i]]).slice(1))
 }
 routePolyline(points);requireWireClear(g,frame,points);return points
}
function shellPath(g,frame,ends){
 db.assertJson(ends);
 if(!Array.isArray(ends)||ends.length!==2||ends.some(p=>!Array.isArray(p)||p.length!==3||p.some(x=>!Number.isSafeInteger(x)||x<0)))fail('ROUTE_POINTS');
 return autoBoardPath(g,frame,ends)
}
function autoCableRoute(project,board,id,ends){
 const {g}=cableContext(project,board,id);
 const points=shellPath(g,board,ends);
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
  return {id,kind:p.physical.places[id].kind,frame,places,nodes:commonApparatus(g,id).map(local),rails:[],collisions:[],terminalAddresses:Object.keys(g.terminals).map(JSON.parse).filter(a=>terminalInPlace(g,a,id)),...wireBoardView(p,g,id,true)}
 })
}
function commonContext(p,place,id,kind){
 const {geometry:g}=admittedPhysical(p);
 if(typeof place!=='string'||!own(p.physical.places,place)||!['room','building'].includes(p.physical.places[place].kind))fail('ROUTE_PLACE');
 if(!['wire','cable'].includes(kind))fail('ROUTE_TARGET');
 const cable=kind==='cable',group=cable?p.cables:p.conductors;
 if(typeof id!=='string'||!own(group,id))fail(cable?'ROUTE_CABLE':'ROUTE_WIRE');
 const routes=cable?p.physical.cableRoutes:p.physical.conductorRoutes??{},w=group[id];
 if(own(routes,id)&&routes[id].frame!==place)fail('ROUTE_OTHER_FRAME');
 if(!cable&&!w.ends.every(a=>terminalInPlace(g,a,place)))fail('ROUTE_TERMINAL_PLACE');
 return {g,routes,w}
}
function commonRouteCandidate(project,place,id,kind,points){return externalRouteCandidate(project,place,id,points,kind,true)}
function cableEditorContext(p,frame){
 const {geometry:g}=admittedPhysical(p);
 if(Array.isArray(frame)){
  const type=occurrenceTypes(p).get(JSON.stringify(frame));
  if(!type)fail('ROUTE_OWNER');
  return {g,type,group:p.moduleTypes[type].internalCables??{}}
 }
 if(typeof frame!=='string'||!own(p.physical.places,frame)||!['room','building'].includes(p.physical.places[frame].kind))fail('ROUTE_PLACE');
 return {g,type:null,group:p.cables}
}
function newCablePath(p,frame,ends){return shellPath(cableEditorContext(p,frame).g,frame,ends)}
function cableEditCandidate(project,frame,mode,key,type,lengthM,assignments,points,ownerType=null){
 const {g,type:owner,group}=cableEditorContext(project,frame),inside=owner!==null;
 if(owner!==ownerType)fail('CABLE_OWNER_TYPE');
 if(!['create','edit'].includes(mode)||typeof key!=='string'||!key.length||own(group,key)!==(mode==='edit'))fail('CABLE_ID');
 if(typeof type!=='string'||!own(project.cableTypes,type)||mode==='edit'&&group[key].type!==type)fail('CABLE_TYPE');
 if(lengthM!==null&&(!Number.isFinite(lengthM)||lengthM<0))fail('CABLE_LENGTH');
 db.assertJson(assignments);
 const normalized=Object.fromEntries(dict(assignments).map(([core,v])=>{
  if(!own(project.cableTypes[type].cores,core)||!v||Object.keys(v).length!==1||!Array.isArray(v.ends)||v.ends.length!==2||v.ends.every(a=>a===null))fail('CORE_ASSIGNMENT');
  for(const a of v.ends)if(a!==null&&(!Array.isArray(a)||!own(g.terminals,JSON.stringify(a))||!(inside?a.length>frame.length+1&&frame.every((k,i)=>a[i]===k):terminalInPlace(g,a,frame))))fail(inside?'ROUTE_TERMINAL_OWNER':'ROUTE_TERMINAL_PLACE');
  return [core,{ends:v.ends.map(a=>a===null?null:inside?a.slice(frame.length):a.slice())}]
 }));
 const p=clone(project),value={type,lengthM,assignments:normalized},target=inside?['internalCable',...frame,key]:['cable',key],routeKey=inside?addressKey(target):key;
 const oldRoute=inside?project.physical.internalRoutes?.[routeKey]:project.physical.cableRoutes[key];
 if(!inside&&oldRoute&&oldRoute.frame!==frame)fail('ROUTE_OTHER_FRAME');
 if(inside){
  const def=p.moduleTypes[owner];
  def.internalCables=Object.fromEntries([...dict(def.internalCables??{}),[key,value]]);
 }else p.cables=Object.fromEntries([...dict(p.cables),[key,value]]);
 // Editing assignments does not require or silently invent a shell route.
 if(points!==null){
  db.assertJson(points);routePolyline(points);requireWireClear(g,frame,points);
  if(inside)(p.physical.internalRoutes??={})[routeKey]={pointsMm:clone(points)};
  else p.physical.cableRoutes=Object.fromEntries([...dict(p.physical.cableRoutes),[key,{frame,pointsMm:clone(points)}]])
 }else if(mode==='create')fail('ROUTE_POINTS');
 const after=admittedPhysical(p).geometry;
 if(points!==null){
  const d=after.routes[JSON.stringify(target)];
  if(d.bounds!=='PASS'||d.endpoints!=='NOT_APPLICABLE')fail('ROUTE_DIAGNOSTIC '+d.bounds+'/'+d.endpoints)
 }
 return p
}
async function changeCable(db,view,id,frame,mode,key,type,lengthM,assignments,points,ownerType=null){
 if(!own(view.projects,id))fail('PROJECT_REFERENCE');
 return replaceProject(db,view,id,cableEditCandidate(view.projects[id],frame,mode,key,type,lengthM,assignments,points,ownerType))
}
function commonWireCoordinates(project,g,place,addresses){
 return addresses.map(a=>{
   const path=a.slice(0,-1),t=occurrenceType(project,path),point=t.terminals[a.at(-1)]?.pointUm;
   if(!Array.isArray(point))fail('ROUTE_COORDINATES_UNKNOWN');
   const local=translateToPlace(g,g.nodes[JSON.stringify(path)],place,point.map(BigInt));
   if(local===null)fail('ROUTE_COORDINATES_UNKNOWN');
   return local.map(n=>{
    if(n<0n||n%1000n!==0n||n/1000n>BigInt(Number.MAX_SAFE_INTEGER))fail('ROUTE_MM_EXACT');
    return Number(n/1000n)
   })
 })
}
function autoCommonRoute(project,place,id,kind,shellEnds){
 const {g,w}=commonContext(project,place,id,kind);
 const points=kind==='wire'?routeVia(g,place,commonWireCoordinates(project,g,place,w.ends),[]):shellPath(g,place,shellEnds);
 commonRouteCandidate(project,place,id,kind,points);return points
}
function changeCommonRoute(api,view,id,place,wire,kind,points){return changeExternalRoute(api,view,id,place,wire,points,kind,true)}
// Internal routes are keyed by the unique physical occurrence address.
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
function internalOwnerViews(p,g){
 const routesByAddress=p.physical.internalRoutes??{},out=[],types=occurrenceTypes(p),counts=new Map();
 for(const type of types.values())counts.set(type,(counts.get(type)??0)+1);
 for(const k of Object.keys(g.nodes).sort()){
  const owner=JSON.parse(k),t=occurrenceType(p,owner),frame=g.nodes[k],routes=[],wireChoices=[],cableChoices=[];
  for(const [kind,group,choices] of [['internal',t.wires??{},wireChoices],['internalCable',t.internalCables??{},cableChoices]]){
   for(const id of Object.keys(group).sort()){
    const target=[kind,...owner,id],stored=routesByAddress[addressKey(target)];
    choices.push({id,target,ends:kind==='internal'?group[id].ends.map(a=>[...owner,...a]):null,pointsMm:stored?clone(stored.pointsMm):null});
    if(stored)routes.push({id,kind:kind==='internalCable'?'cable':'wire',pointsMm:clone(stored.pointsMm),...g.routes[JSON.stringify(target)],obstacles:wireObstacleVerdict(g,owner,stored.pointsMm)})
   }
  }
  if(wireChoices.length||cableChoices.length||Object.keys(t.parts??{}).length){
   const nodes=Object.values(g.nodes).filter(n=>JSON.stringify(n.parent)===JSON.stringify(frame.address)),type=types.get(k),terminals=[];
   for(const n of nodes){
    const path=n.address.slice(1);
    if(path.length!==owner.length+1||!owner.every((v,i)=>v===path[i]))continue;
    for(const [key,d] of dict(p.moduleTypes[types.get(JSON.stringify(path))].terminals)){
     const address=[...path,key],pointUm=Array.isArray(d.pointUm)&&n.originUm!==null?localInternalTerminal(p,g,owner,address).map(String):null;
     terminals.push({address,pointUm})
    }
   }
   out.push({id:k,owner,type,typeOccurrenceCount:counts.get(type),frame,rails:[],nodes,terminals,terminalAddresses:Object.keys(g.terminals).map(JSON.parse).filter(a=>a.length>owner.length+1&&owner.every((k,i)=>a[i]===k)),collisions:[],routes,wireChoices,cableChoices})
  }
 }
 return out
}
function internalContext(p,owner,id,kind){
 const {geometry:g}=admittedPhysical(p);
 const t=occurrenceType(p,owner);
 if(!['internal','internalCable'].includes(kind))fail('ROUTE_TARGET');
 const group=kind==='internal'?t.wires??{}:t.internalCables??{};
 if(typeof id!=='string'||!own(group,id))fail('ROUTE_TARGET');
 const target=[kind,...owner,id],address=JSON.stringify(target),routes=p.physical.internalRoutes??{},k=addressKey(target),stored=routes[k];
 const ends=kind==='internal'?group[id].ends.map(a=>[...owner,...a]):null;
 return {g,address,k,stored,ends}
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
 const {g,address,k,stored,ends}=internalContext(project,owner,id,kind);
 db.assertJson(points);routePolyline(points);
 if(ends)for(const a of ends)localInternalTerminal(project,g,owner,a);
 const p=clone(project);
 const same=stored&&JSON.stringify(stored.pointsMm)===JSON.stringify(points);
 if(!same)(p.physical.internalRoutes??={})[k]={pointsMm:clone(points)};
 const d=(same?g:admittedPhysical(p).geometry).routes[address],expected=kind==='internal'?'PASS':'NOT_APPLICABLE';
 if(d.bounds!=='PASS'||d.endpoints!==expected)fail('ROUTE_DIAGNOSTIC '+d.bounds+'/'+d.endpoints);
 requireWireClear(g,owner,points);return p
}
function internalWireCoordinates(p,g,owner,ends){
 return ends.map(a=>localInternalTerminal(p,g,owner,a).map(n=>{
  if(n<0n||n%1000n!==0n||n/1000n>BigInt(Number.MAX_SAFE_INTEGER))fail('ROUTE_MM_EXACT');
  return Number(n/1000n)
 }))
}
function newInternalWireContext(project,owner,ends){
 const {geometry:g}=admittedPhysical(project),type=occurrenceTypes(project).get(JSON.stringify(owner));
 if(!type)fail('ROUTE_OWNER');
 db.assertJson(ends);
 if(!Array.isArray(ends)||ends.length!==2||ends.some(a=>!Array.isArray(a)||a.length!==owner.length+2||!owner.every((k,i)=>a[i]===k)||!own(g.terminals,JSON.stringify(a)))||JSON.stringify(ends[0])===JSON.stringify(ends[1]))fail('WIRE_ENDS');
 return {g,type,coordinates:internalWireCoordinates(project,g,owner,ends)}
}
function newInternalWirePath(project,owner,ends,waypoints=[]){
 const {g,coordinates}=newInternalWireContext(project,owner,ends);return routeVia(g,owner,coordinates,waypoints)
}
function createInternalWireCandidate(project,owner,type,key,conductorType,ends,lengthM,points){
 const context=newInternalWireContext(project,owner,ends),g=context.g;
 if(type!==context.type)fail('WIRE_OWNER_TYPE');
 const t=project.moduleTypes[type];
 if(typeof key!=='string'||!key.length||own(t.wires??{},key))fail('WIRE_ID');
 if(typeof conductorType!=='string'||!own(project.conductorTypes,conductorType))fail('WIRE_TYPE');
 if(lengthM!==null&&(!Number.isFinite(lengthM)||lengthM<0))fail('WIRE_LENGTH');
 db.assertJson(points);routePolyline(points);requireWireClear(g,owner,points);
 const p=clone(project),target=addressKey(['internal',...owner,key]),def=p.moduleTypes[type];
 def.wires=Object.fromEntries([...dict(def.wires??{}),[key,{type:conductorType,ends:ends.map(a=>a.slice(owner.length))}]]);
 (p.physical.internalRoutes??={})[target]={pointsMm:clone(points)};
 if(lengthM!==null)(p.physical.internalLengths??={})[target]={lengthM};
 const d=admittedPhysical(p).geometry.routes[JSON.stringify(['internal',...owner,key])];
 if(d.bounds!=='PASS'||d.endpoints!=='PASS')fail('ROUTE_DIAGNOSTIC '+d.bounds+'/'+d.endpoints);
 return p
}
async function createInternalWire(api,view,id,owner,type,key,conductorType,ends,lengthM,points){
 if(!own(view.projects,id))fail('PROJECT_REFERENCE');
 return replaceProject(api,view,id,createInternalWireCandidate(view.projects[id],owner,type,key,conductorType,ends,lengthM,points))
}
function autoInternalRoute(project,owner,id,kind,shellEnds){
 const {g,ends}=internalContext(project,owner,id,kind);
 const points=ends?autoBoardPath(g,owner,internalWireCoordinates(project,g,owner,ends)):shellPath(g,owner,shellEnds);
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
// Preserve every valid unchanged route. Reconcile only an invalidated terminal
// anchor or a newly obstructed stored path, using the existing routing kernel.
function placementRoutes(p,before,after,inventory){
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),changed=[];
 function containingFrame(ends,preferred){
  if(ends.every(a=>terminalInPlace(after,a,preferred)))return preferred;
  let f=after.nodes[JSON.stringify(ends[0]?.slice(0,-1))];
  while(f){
   if(f.address[0]==='place'&&ends.every(a=>terminalInPlace(after,a,f.address[1])))return f.address[1];
   f=frameByAddress(after,f.parent)
  }
  fail('PLACEMENT_ROUTE_NO_COMMON_FRAME')
 }
 function moved(ends){return ends?.some(a=>a!==null&&!same(before.terminals[JSON.stringify(a)],after.terminals[JSON.stringify(a)]))}
 function reconcile(address,stored,frame,ends,save){
  const k=JSON.stringify(address),prior=before.routes[k],next=after.routes[k];
  const oldObstacle=wireObstacleVerdict(before,frame,stored.pointsMm),obstacle=wireObstacleVerdict(after,frame,stored.pointsMm);
  const external=address[0]==='external',contained=!external||ends.every(a=>terminalInPlace(after,a,frame));
  const anchorLost=ends&&((prior.endpoints==='PASS'&&next.endpoints!=='PASS')||(moved(ends)&&(next.endpoints!=='PASS'||!contained)));
  const blocked=obstacle==='FAIL'&&oldObstacle!=='FAIL';
  if(!anchorLost&&!blocked){
   if(oldObstacle==='PASS'&&obstacle==='UNKNOWN')fail('PLACEMENT_ROUTE_OBSTACLES_UNKNOWN '+k);
   return
  }
  let carrier=frame,points;
  if(ends){
   if(ends.some(a=>a===null))fail('PLACEMENT_ROUTE_ENDPOINT '+k);
   if(external){
    carrier=containingFrame(ends,frame);
    points=p.physical.places[carrier].kind==='board'?boardWirePath(after,carrier,ends):routeVia(after,carrier,commonWireCoordinates(p,after,carrier,ends),[])
   }else points=routeVia(after,frame,internalWireCoordinates(p,after,frame,ends),[])
  }else{
   // Shell coordinates have no declared terminal anchors: preserve both ends.
   points=routeVia(after,frame,[stored.pointsMm[0],stored.pointsMm.at(-1)],[])
  }
  if(oldObstacle==='PASS'&&wireObstacleVerdict(after,carrier,points)!=='PASS')fail('PLACEMENT_ROUTE_OBSTACLES_UNKNOWN '+k);
  save(carrier,points);changed.push({address,carrier,expected:ends?'PASS':'NOT_APPLICABLE'})
 }
 for(const [id,stored] of dict(p.physical.conductorRoutes??{}))reconcile(['external',id],stored,stored.frame,p.conductors[id].ends,(frame,pointsMm)=>{p.physical.conductorRoutes[id]={frame,pointsMm}});
 for(const [id,stored] of dict(p.physical.cableRoutes))reconcile(['cable',id],stored,stored.frame,null,(frame,pointsMm)=>{p.physical.cableRoutes[id]={frame,pointsMm}});
 for(const [id,stored] of dict(p.physical.internalRoutes??{})){
  const a=addressSegments(id),ends=a[0]==='internal'?inventory.wires[JSON.stringify(a)].ends:null;
  reconcile(a,stored,a.slice(1,-1),ends,(_frame,pointsMm)=>{p.physical.internalRoutes[id]={pointsMm}})
 }
 return changed
}
// Placement identity is the occurrence address; removing a mount never deletes a node.
function placementCandidate(project,mode,sourceBoard,placementKey,target){
 const {geometry:before,inventory}=admittedPhysical(project);
 if(!['create','edit','remove'].includes(mode))fail('PLACEMENT_COMMAND');
 const node=addressSegments(placementKey);
 const p=clone(project),ph=p.physical,bag=ph.placements,exists=own(bag,placementKey);
 const isBoard=k=>typeof k==='string'&&own(ph.places,k)&&ph.places[k].kind==='board';
 const boardOf=m=>own(m,'rail')?ph.rails[m.rail].place:m.place;
 if(mode==='create'){
  if(exists)fail('PLACEMENT_KEY_OCCUPIED');

 }else{
  if(!exists)fail('PLACEMENT_REFERENCE');
  if(!isBoard(sourceBoard)||boardOf(bag[placementKey])!==sourceBoard)fail('PLACEMENT_BOARD');
 }
 const address=['node',...node],nodeKey=JSON.stringify(address);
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
   value={rail:target.rail,startUm:target.startUm}
  }else{
   if(fields.length!==2||!own(target,'place')||!own(target,'originUm'))fail('PLACEMENT_SHAPE');
   if(!isBoard(target.place))fail('BOARD_REFERENCE');
   if(!Array.isArray(target.originUm)||target.originUm.length!==3||target.originUm.some(n=>!Number.isSafeInteger(n)||n<0))fail('PLACEMENT_VECTOR');
   value={place:target.place,originUm:clone(target.originUm)}
  }
  if(exists&&Object.keys(bag[placementKey]).length===Object.keys(value).length&&Object.keys(value).every(k=>own(bag[placementKey],k)&&JSON.stringify(bag[placementKey][k])===JSON.stringify(value[k])))return p;
  bag[placementKey]=value
 }
 const {geometry:after}=admittedPhysical(p);
 if(mode!=='remove'){
  const moved=after.nodes[JSON.stringify(node)];
  if(moved.bounds!=='PASS')fail('PLACEMENT_BOUNDS '+moved.bounds);
  for(const [k,v] of Object.entries(after.collisions)){
   const pair=JSON.parse(k);
   if(v==='FAIL'&&pair.every(a=>a[0]==='node')&&pair.some(a=>JSON.stringify(a)===nodeKey))fail('PLACEMENT_COLLISION')
  }
 }
 const changed=placementRoutes(p,before,after,inventory),final=changed.length?admittedPhysical(p).geometry:after;
 for(const {address,carrier,expected} of changed){
  const d=final.routes[JSON.stringify(address)];
  if(d.bounds!=='PASS'||d.endpoints!==expected)fail('PLACEMENT_ROUTE_DIAGNOSTIC '+JSON.stringify(address)+' '+d.bounds+'/'+d.endpoints);
  const stored=address[0]==='external'?p.physical.conductorRoutes[address[1]]:address[0]==='cable'?p.physical.cableRoutes[address[1]]:p.physical.internalRoutes[addressKey(address)];
  requireWireClear(final,carrier,stored.pointsMm)
 }
 const prior=spatialFailures(before);
 for(const k of spatialFailures(final))if(!prior.has(k))fail('PLACEMENT_GEOMETRY '+k);
 return p
}
async function changePlacement(api,view,id,mode,sourceBoard,placementKey,target){
 const old=selectedProject(view,id),next=placementCandidate(old,mode,sourceBoard,placementKey,target);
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
 const {geometry:before}=admittedPhysical(project);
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
 const {geometry:after}=admittedPhysical(p);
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
// The common catalogue is a closed collection of the same definitions, not
// a second model or a source of implicit project references.
function admitShared(settings,library){
 db.assertJson(settings);db.assertJson(library);
 function preferences(o){for(const [,v] of dict(o))if(v!==null&&typeof v==='object')preferences(v)}
 preferences(settings);
 const definitions=emptyProject('');
 for(const [k,v] of dict(library)){
  if(!['moduleTypes','conductorTypes','cableTypes','profiles','sources'].includes(k))fail('LIBRARY_GROUP');
  definitions[k]=v
 }
 admitProject(definitions);return true
}
async function readView(api){
 const head=await api.getHead(),projects=await api.read('/projects');
 admitCollection(projects);
 const library=await api.read('/library'),settings=await api.read('/settings');admitShared(settings,library);
 if(await api.getHead()!==head)fail('STALE_PROJECT_VIEW');
 return {head,projects:clone(projects),library:clone(library),settings:clone(settings)}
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
// The only dependency locations are fields of the current row-rated /5 format.
const libraryKinds=['sources','profiles','conductorTypes','cableTypes','moduleTypes'];
// Catalogue owns templates; included project definitions are independent copies.
// Edit an existing leaf of the single strict JSON draft. No implicit field creation.
function editDefinitionField(raw,path,value,operation='edit'){
 const draft=db.parseJson(raw);db.assertJson(value);
 if(!Array.isArray(path)||!path.length||!['edit','add','remove'].includes(operation))fail('LIBRARY_FIELD');
 let obj=draft;
 const put=(o,k,v)=>Object.defineProperty(o,k,{value:v,writable:true,enumerable:true,configurable:true});
 for(const k of path.slice(0,-1)){
  if(obj===null||typeof obj!=='object')fail('LIBRARY_FIELD');
  if(!own(obj,k)){
   if(operation!=='add'||Array.isArray(obj)||typeof k!=='string'||!k.length)fail('LIBRARY_FIELD');
   put(obj,k,{})
  }
  obj=obj[k]
 }
 const last=path.at(-1);
 if(obj===null||typeof obj!=='object')fail('LIBRARY_FIELD');
 if(operation==='add'){
  if(Array.isArray(obj)||typeof last!=='string'||!last.length||own(obj,last))fail('LIBRARY_FIELD');
  put(obj,last,value)
 }else{
  if(!own(obj,last))fail('LIBRARY_FIELD');
  if(operation==='remove'){if(Array.isArray(obj))fail('LIBRARY_FIELD');delete obj[last]}
  else put(obj,last,value)
 }
 db.assertJson(draft);return JSON.stringify(draft,null,2)
}
function planLibraryEdit(view,kind,key,mode,raw){
 if(!libraryKinds.includes(kind)||typeof key!=='string'||!key.length||!['create','edit','remove'].includes(mode))fail('LIBRARY_EDIT');
 const old=clone(view.library),next=clone(old),group=next[kind]??{},exists=own(group,key);
 if(mode==='create'?exists:!exists)fail('LIBRARY_KEY');
 const pairs=dict(group).filter(([k])=>k!==key);
 if(mode!=='remove'){
  if(typeof raw!=='string')fail('LIBRARY_TEXT');
  pairs.push([key,db.parseJson(raw)])
 }
 if(pairs.length)next[kind]=Object.fromEntries(pairs);else delete next[kind];
 admitShared({},next);
 return [{op:'test',path:'/library',value:old},{op:'replace',path:'/library',value:next}]
}
async function editLibrary(api,view,kind,key,mode,raw){
 return submit(api,view.head,planLibraryEdit(view,kind,key,mode,raw))
}
function libraryReferences(kind,v){
 const out=[],add=(kind,o,field)=>out.push({kind,o,field}),rows=o=>{
  for(const [,r] of dict(o.limits??{})){add('profiles',r,'profile');if(r.source!==null)add('sources',r,'source')}
 };
 if(kind==='conductorTypes'||kind==='cableTypes')rows(v);
 if(kind==='cableTypes')for(const [,c] of dict(v.cores))add('conductorTypes',c,'type');
 if(kind==='moduleTypes'){
  for(const [,p] of dict(v.parts??{}))add('moduleTypes',p,'type');
  for(const [,w] of dict(v.wires??{}))add('conductorTypes',w,'type');
  for(const [,c] of dict(v.internalCables??{}))add('cableTypes',c,'type');
  for(const g of ['terminals','fixed','bindings','insulation'])for(const [,r] of dict(v[g]??{}))rows(r);
  for(const [,r] of dict(v.behavior?.contacts??{}))rows(r);
  for(const [,t] of dict(v.terminals))if(t.attachment?.source!=null)add('sources',t.attachment,'source');
  for(const [,g] of dict(v.contactGroups??{}))if(g.source!==null)add('sources',g,'source')
 }
 return out
}
function libraryInstanceCandidate(project,library,kind,root,key,initial=null,lengthM=null){
 if(!['moduleTypes','cableTypes'].includes(kind))fail('LIBRARY_KIND');
 const group=kind==='moduleTypes'?'nodes':'cables';
 if(typeof key!=='string'||!key.length||own(project[group],key))fail('INSTANCE_OCCUPIED');
 db.assertJson(library);db.assertJson(initial);
 if(kind==='cableTypes'&&initial!==null||kind==='moduleTypes'&&lengthM!==null)fail('LIBRARY_INSTANCE_FIELDS');
 const plan=planDefinitions(project,library,kind,root,{kinds:libraryKinds,blank:()=>emptyProject(''),validate:admitProject,refs:libraryReferences}),p=clone(project);
 for(const k of libraryKinds)p[k]=Object.fromEntries([...dict(p[k]),...dict(plan.added[k])]);
 p[group]=Object.fromEntries([...dict(p[group]),[key,kind==='moduleTypes'?{type:plan.root}:{type:plan.root,lengthM,assignments:{}}]]);
 if(initial!==null)p.initial=Object.fromEntries([...dict(p.initial),[key,clone(initial)]]);
 admitProject(p);return p
}
function planLibraryInstance(view,id,kind,root,key,initial=null,lengthM=null){
 if(typeof id!=='string'||!own(view.projects,id))fail('PROJECT_REFERENCE');
 const next=libraryInstanceCandidate(view.projects[id],view.library,kind,root,key,initial,lengthM);
 return [{op:'test',path:'/library',value:clone(view.library)},...planReplacement(view,id,next)]
}
async function includeLibraryInstance(api,view,id,kind,root,key,initial=null,lengthM=null){
 return submit(api,view.head,planLibraryInstance(view,id,kind,root,key,initial,lengthM))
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
module.exports={...layout,facades,addressKey,prepareReceipts,calculateProtection,protectionBoundaries,calculatePath,calculateCoordination,editDefinitionField,addressSegments,pairKey,pairSegments,cableEditCandidate,changeCable,calculationCandidate,changeCalculationInputs,newCablePath,newInternalWirePath,createInternalWireCandidate,createInternalWire,planLibraryEdit,editLibrary,calculationInputs,calculateScenario,inventoryView,libraryInstanceCandidate,planLibraryInstance,includeLibraryInstance,newWirePath,createRoutedWireCandidate,createRoutedWire,globalPhysicalNetwork,detailedPhysicalNetwork,arrangePhysicalNetwork,networkLayoutCandidate,changeNetworkLayout,networkScopeValue:network.networkScopeValue,boardWiring:network.boardWiring,conductorSubjects:network.conductorSubjects,markingCandidate,changeMarking,markingPalette,markingRoles,markingAllowed,automaticMarking,physicalView,wireRouteCandidate,autoWireRoute,changeWireRoute,cableRouteCandidate,autoCableRoute,changeCableRoute,internalRouteCandidate,autoInternalRoute,changeInternalRoute,commonRouteCandidate,autoCommonRoute,changeCommonRoute,wireObstacleVerdict,searchWirePath,wireSegments,slideWireSegment,placementCandidate,changePlacement,structureCandidate,changeStructure,saveLayout,addNode,removeNode,removeConnection,addConnection,admitProject,admitCollection,admitShared,parseProject,readView,planReplacement,replaceProject,replaceText,emptyProject,planAddition,planCopy,planRemoval,createProject,copyProject,removeProject,encodeProject,exportProject,decodeImport,planImport,importProject};
// NATIVE_RESEARCH_ONLY
// Native witnesses retain their narrow commands; the editor uses physicalView and changePlacement.
function physicalBoards(project){return physicalView(project).boards}
// Restricted command for native rail-placement witnesses.
function railMoveCandidate(project,boardId,placementKey,targetRail,startUm){
 if(typeof placementKey!=='string'||!own(project.physical.placements,placementKey))fail('PLACEMENT_REFERENCE');
 if(!own(project.physical.placements[placementKey],'rail'))fail('PLACEMENT_BOARD');
 return placementCandidate(project,'edit',boardId,placementKey,{rail:targetRail,startUm})
}
async function moveRailPlacement(api,view,id,boardId,placementKey,targetRail,startUm){
 const old=selectedProject(view,id),next=railMoveCandidate(old,boardId,placementKey,targetRail,startUm);
 if(JSON.stringify(old)===JSON.stringify(next)){
  if(await api.getHead()!==view.head)fail('STALE_PROJECT_VIEW');
  return {head:view.head}
 }
 return replaceProject(api,view,id,next)
}
function physicalMarkings(project){return validatedPhysical(project).markingChoices}
Object.assign(module.exports,{physicalBoards,railMoveCandidate,moveRailPlacement,physicalMarkings});
