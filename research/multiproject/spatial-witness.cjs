'use strict';
// Finite axis-aligned geometry. BigInt micrometres are transient, not persisted.
const {report:reportC}=require('./connection-limits-witness.cjs');
const {addressSegments}=require('./identity.cjs');
const {clone,dict,get,shape,own,fail}=require('./hybrid-witness.cjs');
const key=JSON.stringify,bag=x=>x===undefined?{}:x,entries=x=>dict(bag(x)),prefix=(a,b)=>a.length<=b.length&&a.every((k,i)=>k===b[i]);
const zero=[0n,0n,0n],plus=(a,b)=>a===null||b===null?null:a.map((x,i)=>x+b[i]),abs=x=>x<0n?-x:x,serial=a=>a===null?null:a.map(String);
const sort=xs=>[...xs].sort(),conj=xs=>xs.includes('FAIL')?'FAIL':xs.length&&xs.every(x=>x==='PASS')?'PASS':'UNKNOWN';
function vec(x,positive=false,scale=1n){
 if(x===undefined||x===null)return null;
 if(!Array.isArray(x)||x.length!==3||x.some(n=>!Number.isSafeInteger(n)||positive&&n<=0))fail('GEOMETRY_VECTOR');
 return x.map(n=>BigInt(n)*scale)
}
function bounds(origin,size,parentSize){
 if(origin!==null&&origin.some(x=>x<0n))return 'FAIL';
 if(origin===null||parentSize===null)return 'UNKNOWN';
 if(origin.some((x,i)=>x>parentSize[i]))return 'FAIL';
 if(size===null)return 'UNKNOWN';
 return plus(origin,size).every((x,i)=>x<=parentSize[i])?'PASS':'FAIL'
}
function overlap(a,b){
 if(a.origin!==null&&a.size!==null&&b.origin!==null&&b.size!==null)
  return a.origin.every((x,i)=>x<b.origin[i]+b.size[i]&&b.origin[i]<x+a.size[i])?'FAIL':'PASS';
 // A known separating axis is sufficient, even if the other extent is unknown.
 if(a.origin!==null&&b.origin!==null&&a.origin.some((x,i)=>a.size!==null&&x+a.size[i]<=b.origin[i]||b.size!==null&&b.origin[i]+b.size[i]<=x))return 'PASS';
 return 'UNKNOWN'
}
function geometry(p,scenario,choices=new Map(),onEvidence=null){
 if(p.format!=='AES/research-s4-d')fail('FORMAT');
 const q=clone(p);q.format='AES/research-s4-c';const ph=p.physical,qp=q.physical;
 delete qp.internalRoutes;
 for(const [id,t] of dict(p.moduleTypes)){
  const s=vec(t.sizeUm,true);delete q.moduleTypes[id].sizeUm;
  if(s!==null&&own(t,'widthUm')&&s[0]!==BigInt(t.widthUm))fail('WIDTH_CONFLICT');
  for(const [k,v] of dict(t.terminals)){
   const a=vec(v.pointUm);delete q.moduleTypes[id].terminals[k].pointUm;
   if(a!==null&&bounds(a,zero,s)==='FAIL')fail('TERMINAL_BOUNDS')
  }
 }
 const places=new Map(),rails=new Map(),occ=new Map(),placements=new Map(),frames=new Map();
 function place(id){
  if(places.has(id))return places.get(id);
  const x=get(ph.places,id);shape(x,['kind'],['parent','originUm','sizeUm']);
  const size=vec(x.sizeUm,true);let origin,world,building,parent;
  if(x.kind==='building'){if(own(x,'originUm'))fail('ROOT_ORIGIN');origin=zero;world=zero;building=id;parent=null;if(own(x,'parent'))fail('PLACE_PARENT')}
  else {
   const expected=x.kind==='room'?'building':x.kind==='board'?'room':null;
   if(expected===null||get(ph.places,x.parent).kind!==expected)fail('PLACE_PARENT');
   const f=place(x.parent);origin=vec(x.originUm);world=plus(f.world,origin);building=f.building;parent=f.address;
  }
  const f={address:['place',id],origin,size,world,building,parent,bounds:parent===null?'NOT_APPLICABLE':bounds(origin,size,place(x.parent).size)};
  places.set(id,f);frames.set(key(f.address),f);return f
 }
 for(const [id,x] of dict(ph.places)){place(id);delete qp.places[id].originUm;delete qp.places[id].sizeUm}
 for(const [id,x] of dict(ph.rails)){
  shape(x,['place','lengthUm'],['originUm']);const f=place(x.place);if(get(ph.places,x.place).kind!=='board'||!Number.isSafeInteger(x.lengthUm)||x.lengthUm<=0)fail('RAIL');
  const origin=vec(x.originUm),size=[BigInt(x.lengthUm),0n,0n];
  rails.set(id,{address:['rail',id],origin,size,world:plus(f.world,origin),building:f.building,parent:f.address,bounds:bounds(origin,size,f.size)});
  delete qp.rails[id].originUm
 }
 function walk(path,id,ancestors=new Set()){
  if(ancestors.has(id))fail('TYPE_CYCLE');if(occ.size>=512)fail('PROFILE_LIMIT');
  const t=get(p.moduleTypes,id);occ.set(key(path),{path,t});const next=new Set([...ancestors,id]);
  for(const [k,v] of entries(t.parts))walk([...path,k],v.type,next)
 }
 for(const [k,v] of dict(p.nodes))walk([k],v.type);
 for(const [id,x] of dict(ph.placements)){
  shape(x,['node'],['place','rail','startUm','originUm']);const k=key(x.node),o=occ.get(k);if(!o)fail('SCOPE');if(placements.has(k))fail('DUPLICATE_PLACEMENT');placements.set(k,x);
  if(own(x,'rail')){
   if(own(x,'originUm')||own(x,'place'))fail('MOUNT');get(ph.rails,x.rail);
   if(!Number.isSafeInteger(x.startUm)||x.startUm<0)fail('RAIL_START')
  }else if(own(x,'place')){
   if(own(x,'startUm'))fail('MOUNT');place(x.place);vec(x.originUm)
  }else{
   if(o.path.length<2||own(x,'startUm'))fail('MOUNT');vec(x.originUm);delete qp.placements[id]
  }
  if(own(qp.placements,id))delete qp.placements[id].originUm
 }
 const nodes=new Map();
 function node(path){
  const k=key(path);if(nodes.has(k))return nodes.get(k);
  const o=occ.get(k);if(!o)fail('SCOPE');const size=vec(o.t.sizeUm,true),x=placements.get(k);
  let parent=null,origin=null,building=null,world=null,within='UNKNOWN',rail=null;
  if(x){
   let f;
   if(own(x,'rail')){
    rail=rails.get(x.rail);f=place(get(ph.rails,x.rail).place);origin=plus(rail.origin,[BigInt(x.startUm),0n,0n]);
   }else if(own(x,'place')){f=place(x.place);origin=vec(x.originUm)}
   else {f=node(path.slice(0,-1));origin=vec(x.originUm)}
   parent=f.address;world=plus(f.world,origin);building=f.building;within=bounds(origin,size,f.size);
   if(rail)within=conj([within,rail.bounds]);
  }
  const f={address:['node',...path],origin,size,world,building,parent,bounds:within,rail:rail?.address??null};
  nodes.set(k,f);frames.set(key(f.address),f);return f
 }
 for(const o of occ.values())node(o.path);
 // Local physical parent frames are authoritative; no ancestor/descendant collision.
 const collisions={};
 const boxes=[...frames.values()].filter(f=>f.parent!==null).sort((a,b)=>key(a.address).localeCompare(key(b.address)));
 for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++){
  const a=boxes[i],b=boxes[j];if(key(a.parent)!==key(b.parent))continue;
  if(a.address[0]==='node'&&b.address[0]==='node'&&(prefix(a.address,b.address)||prefix(b.address,a.address)))continue;
  collisions[key([a.address,b.address])]=overlap(a,b)
 }
 const terminals={},localTerminals=new Map();
 for(const o of occ.values())for(const [k,v] of dict(o.t.terminals)){
  const f=node(o.path),local=vec(v.pointUm),world=plus(f.world,local);
  const id=key([...o.path,k]);terminals[id]={building:f.building,pointUm:serial(world)};localTerminals.set(id,{frame:f,point:local})
 }
 for(const group of ['cableRoutes','conductorRoutes'])for(const [id,x] of entries(ph[group]))qp[group][id].frame=place(x.frame).building;
 const base=reportC(q,scenario,choices,onEvidence);
 // Accumulate only known translations up to each common frame, not beyond it.
 function localChain(f,v){
  const chain=new Map();while(f!==null&&v!==null){
   chain.set(key(f.address),v);
   if(f.rail){
    const mount=placements.get(key(f.address.slice(1)));
    v=plus(v,[BigInt(mount.startUm),0n,0n]);f=rails.get(f.rail[1]);
   }else{v=plus(v,f.origin);f=f.parent===null?null:frames.get(key(f.parent))}

  }return chain
 }
 function match(t,f,v){
  if(t===null)return 'UNKNOWN';
  if(t.frame.building!==null&&f.building!==null&&t.frame.building!==f.building)return 'FAIL';
  const a=localChain(t.frame,t.point),b=localChain(f,v);
  for(const [k,x] of a)if(b.has(k))return x.every((n,i)=>n===b.get(k)[i])?'PASS':'FAIL';
  return 'UNKNOWN'
 }
 const routes={},used=new Set();
 function route(address,f,points,declared,ends=null){
  const k=key(address);if(used.has(k))fail('DUPLICATE_ROUTE');used.add(k);
  if(!Array.isArray(points)||points.length<2)fail('ROUTE');
  const pts=points.map(x=>{const a=vec(x,false,1000n);if(a===null)fail('ROUTE_POINT');return a});
  let exact=0n,approx=0,orthogonal=true;
  for(let i=1;i<pts.length;i++){
   const d=pts[i].map((x,j)=>abs(x-pts[i-1][j]));if(d.filter(x=>x!==0n).length>1)orthogonal=false;
   exact+=d.reduce((a,b)=>a+b,0n);approx+=Math.hypot(...d.map(Number))
  }
  const within=conj(pts.map(x=>bounds(x,zero,f.size)));
  let endpoints='NOT_APPLICABLE';
  if(ends!==null){
   const term=ends.map(a=>a===null?null:localTerminals.get(key(a)));
   const outer=[pts[0],pts.at(-1)];
   const v1=conj([match(term[0],f,outer[0]),match(term[1],f,outer[1])]),v2=conj([match(term[0],f,outer[1]),match(term[1],f,outer[0])]);
   endpoints=v1==='PASS'||v2==='PASS'?'PASS':v1==='FAIL'&&v2==='FAIL'?'FAIL':'UNKNOWN'
  }
  routes[k]={address,frame:f.address,geometricLengthUm:orthogonal?String(exact):null,geometricLengthM:orthogonal?Number(exact)/1e6:approx/1e6,declaredLengthM:declared??null,bounds:within,endpoints};
 }
 for(const [id,x] of dict(ph.cableRoutes)){
  shape(x,['frame','pointsMm']);const f=place(x.frame),c=get(p.cables,id);route(['cable',id],f,x.pointsMm,c.lengthM);qp.cableRoutes[id].frame=f.building
 }
 for(const [id,x] of entries(ph.conductorRoutes)){
  shape(x,['frame','pointsMm']);const f=place(x.frame),w=get(p.conductors,id);if(own(w,'core'))fail('CORE_ROUTE');route(['external',id],f,x.pointsMm,w.lengthM,w.ends);qp.conductorRoutes[id].frame=f.building
 }
 for(const [id,x] of entries(ph.internalRoutes)){
  shape(x,['pointsMm']);const a=addressSegments(id);
  if(!Array.isArray(a)||a.length<3||!['internal','internalCable'].includes(a[0]))fail('ROUTE_TARGET');
  const owner=a.slice(1,-1),o=occ.get(key(owner));if(!o)fail('ROUTE_TARGET');
  const c=get(bag(a[0]==='internal'?o.t.wires:o.t.internalCables),a.at(-1));
  const physical=get(a[0]==='internal'?base.base.internalWires:base.base.internalCables,key(a));
  route(a,node(owner),x.pointsMm,physical.lengthM,a[0]==='internal'?physical.ends:null)
 }
 const output=f=>({address:f.address,parent:f.parent,building:f.building,originUm:serial(f.origin),worldUm:serial(f.world),sizeUm:serial(f.size),bounds:f.bounds,...(own(f,'rail')?{rail:f.rail}:{})});
 return {base,geometry:{places:Object.fromEntries([...places].map(([k,f])=>[k,output(f)])),rails:Object.fromEntries([...rails].map(([k,f])=>[k,output(f)])),nodes:Object.fromEntries([...nodes].map(([k,f])=>[k,output(f)])),terminals,collisions,routes,completeSpatialAssessment:false}}
}
module.exports={geometry,bounds,overlap};
