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
function physicalBoards(project){
 const engineering=engineeringProject(project),g=validatedGeometry(engineering);
 if(own(project,'layout'))layout.layoutState(project);
 const key=JSON.stringify,ordered=o=>Object.keys(o).sort().map(k=>o[k]);
 const mounts=new Map(dict(engineering.physical.placements).filter(([,p])=>own(p,'rail')).map(([id,p])=>[key(['node',...p.node]),{placementKey:id,startUm:p.startUm}]));
 return Object.keys(engineering.physical.places).sort().filter(id=>engineering.physical.places[id].kind==='board').map(id=>{
  const frame=g.places[id],direct=x=>key(x.parent)===key(frame.address);
  const nodes=ordered(g.nodes).filter(direct).map(x=>({...x,...mounts.get(key(x.address))})),rails=ordered(g.rails).filter(direct);
  const addresses=new Set(nodes.map(x=>key(x.address)));
  const collisions=Object.keys(g.collisions).sort().flatMap(k=>{
   const pair=JSON.parse(k);
   return pair.every(a=>addresses.has(key(a)))?[{pair,verdict:g.collisions[k]}]:[]
  });
  return {id,frame,nodes,rails,collisions}
 })
}
// Only an existing rail mounting is moved. Electrical identity and every other
// fact remain unchanged; the existing S4 model performs the actual checks.
function railMoveCandidate(project,boardId,placementKey,targetRail,startUm){
 admitProject(project);
 const p=clone(project),ph=p.physical;
 if(typeof boardId!=='string'||!own(ph.places,boardId)||ph.places[boardId].kind!=='board')fail('BOARD_REFERENCE');
 if(typeof placementKey!=='string'||!own(ph.placements,placementKey))fail('PLACEMENT_REFERENCE');
 const m=ph.placements[placementKey];
 if(!own(m,'rail')||ph.rails[m.rail].place!==boardId)fail('PLACEMENT_BOARD');
 if(typeof targetRail!=='string'||!own(ph.rails,targetRail))fail('RAIL_REFERENCE');
 if(!Number.isSafeInteger(startUm)||startUm<0)fail('RAIL_START');
 if(m.rail===targetRail&&m.startUm===startUm)return p;
 m.rail=targetRail;m.startUm=startUm;
 const board=physicalBoards(p).find(b=>b.id===ph.rails[targetRail].place),key=JSON.stringify(['node',...m.node]);
 const moved=board.nodes.find(n=>JSON.stringify(n.address)===key);
 if(moved.bounds!=='PASS')fail('PLACEMENT_BOUNDS '+moved.bounds);
 if(board.collisions.some(c=>c.verdict==='FAIL'&&c.pair.some(a=>JSON.stringify(a)===key)))fail('PLACEMENT_COLLISION');
 return p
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
module.exports={...layout,engineeringProject,physicalBoards,railMoveCandidate,moveRailPlacement,structureCandidate,changeStructure,saveLayout,addNode,removeNode,removeConnection,addConnection,admitProject,admitCollection,parseProject,readView,planReplacement,replaceProject,replaceText,emptyProject,planAddition,planCopy,planRemoval,createProject,copyProject,removeProject,encodeProject,exportProject,decodeImport,planImport,importProject};
