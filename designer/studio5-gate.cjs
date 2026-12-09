'use strict';
// Shared subject boundary: native and browser use this exact implementation.
const db=require('../research/multiproject/subject-runtime.cjs');
const {validateProject,validatedGeometry}=require('../research/multiproject/physical-rating-witness.cjs');
const {clone,dict,own,fail}=require('../research/multiproject/hybrid-witness.cjs');
const layout=require('./studio5-layout.cjs');
const pointer=id=>'/projects/'+id.replace(/~/g,'~0').replace(/\//g,'~1');
function engineeringProject(project){
 db.assertJson(project);
 const engineering=clone(project);
 delete engineering.layout;
 return engineering
}
function admitProject(project){
 const engineering=engineeringProject(project);
 validateProject(engineering);
 if(own(project,'layout'))layout.layoutState(project);
 return true
}
// Read-only local projection. All physical facts and diagnostics come from S4.
function physicalView(project){
 const engineering=engineeringProject(project),g=validatedGeometry(engineering);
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
 return {boards,unplaced}
}
function physicalBoards(project){return physicalView(project).boards}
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
function wireBoardView(p,g,board){
 const stored=p.physical.conductorRoutes??{},routes=[],wireChoices=[];
 for(const id of Object.keys(p.conductors).sort()){
  const w=p.conductors[id],route=own(stored,id)?stored[id]:null;
  if(own(w,'core'))continue;
  if(route?.frame===board)routes.push({id,pointsMm:clone(route.pointsMm),...g.routes[JSON.stringify(['external',id])]});
  if((!route||route.frame===board)&&w.ends.every(a=>terminalInBoard(g,a,board)))
   wireChoices.push({id,ends:clone(w.ends),pointsMm:route?clone(route.pointsMm):null})
 }
 return {routes,wireChoices}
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
function wireRouteCandidate(project,board,id,points){
 const {routes}=wireContext(project,board,id);
 db.assertJson(points);routePolyline(points);
 const p=clone(project),value={frame:board,pointsMm:clone(points)};
 if(own(routes,id)&&JSON.stringify(routes[id].pointsMm)===JSON.stringify(points)){
  const verdict=validatedGeometry(engineeringProject(project)).routes[JSON.stringify(['external',id])];
  if(verdict.bounds!=='PASS'||verdict.endpoints!=='PASS')fail('ROUTE_DIAGNOSTIC '+verdict.bounds+'/'+verdict.endpoints);
  return p
 }
 p.physical.conductorRoutes=Object.fromEntries(own(routes,id)?dict(routes).map(([k,v])=>[k,k===id?value:clone(v)]):[...dict(routes).map(([k,v])=>[k,clone(v)]),[id,value]]);
 admitProject(p);
 const d=validatedGeometry(engineeringProject(p)).routes[JSON.stringify(['external',id])];
 if(d.bounds!=='PASS'||d.endpoints!=='PASS')fail('ROUTE_DIAGNOSTIC '+d.bounds+'/'+d.endpoints);
 return p
}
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
 const points=[ends[0].slice()],q=ends[0].slice();
 for(let i=0;i<3;i++)if(q[i]!==ends[1][i]){q[i]=ends[1][i];points.push(q.slice())}
 wireRouteCandidate(project,board,id,points);
 return points
}
async function changeWireRoute(api,view,id,board,wire,points){
 const old=selectedProject(view,id),next=wireRouteCandidate(old,board,wire,points);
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
module.exports={...layout,engineeringProject,physicalBoards,physicalView,wireRouteCandidate,autoWireRoute,changeWireRoute,placementCandidate,changePlacement,railMoveCandidate,moveRailPlacement,structureCandidate,changeStructure,saveLayout,addNode,removeNode,removeConnection,addConnection,admitProject,admitCollection,parseProject,readView,planReplacement,replaceProject,replaceText,emptyProject,planAddition,planCopy,planRemoval,createProject,copyProject,removeProject,encodeProject,exportProject,decodeImport,planImport,importProject};
