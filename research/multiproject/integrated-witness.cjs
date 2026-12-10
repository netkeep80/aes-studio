'use strict';
const {memberKeys,addressKey,addressSegments,pairKey,pairSegments,occurrenceTypes}=require('./identity.cjs');
// Integrated bounded passive DC witness, not a simulator, production validator or installation check.
const key=JSON.stringify, own=(o,k)=>o!==null&&typeof o==='object'&&Object.hasOwn(o,k), fail=x=>{throw Error(x)};
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const fields=(x,req,opt=[])=>{if(!obj(x)||req.some(k=>!own(x,k))||Object.keys(x).some(k=>!req.includes(k)&&!opt.includes(k)))fail('SHAPE');return x};
const dict=x=>{if(!obj(x)||Object.keys(x).some(k=>!k.length))fail('DICT');return Object.entries(x)};
const get=(o,k)=>{if(typeof k!=='string'||!own(o,k))fail('REFERENCE '+String(k));return o[k]};
const text=x=>{if(typeof x!=='string')fail('STRING')};
const num=x=>{if(!Number.isFinite(x))fail('NUMBER');return x}, positive=x=>{if(num(x)<=0)fail('POSITIVE');return x};
const int=x=>{if(!Number.isSafeInteger(x))fail('INTEGER');return x}, nonnegative=x=>{if(num(x)<0)fail('NONNEGATIVE');return x};
const pair=x=>{if(!Array.isArray(x)||x.length!==2)fail('PAIR');return x};
const bag=x=>x===undefined?{}:x, ep=(a,b)=>{if(key(a)===key(b))fail('SELF_EDGE');return [a,b]};
function rowGraphProfile(m,internal){
 return {rootFields:['cableTypes','sources'],scenarioFields:['cableVoltages','conditions','conductorVoltages',...(internal?['internalCableVoltages']:[])],
  limit:()=>{},rating:()=>null,terminalRated:()=>true,cores:c=>{fields(c,['type','lengthM','assignments']);return get(m.cableTypes,c.type).cores}}
}
const facades=Object.freeze(['breaker','changeover','timer','contactor','rcd','terminal','relay','fuse','distribution']);
function admitGraph(m,runtime={},profile=rowGraphProfile(m,runtime.internalCables!==undefined)){
 const {behavior,mounting,attachments,geometry,electrical,documentRatings}=runtime,internal=runtime.internalCables!==undefined;
 const {limit,rating,terminalRated,cores}=profile;
 fields(m,['format','name','profiles','moduleTypes','conductorTypes','nodes','connections','separate','cables','conductors','physical','scenarios',...profile.rootFields,...(behavior?['initial']:[])],documentRatings?['layout']:[]);
 text(m.name);
 const types=m.moduleTypes, adj=new Map(), edges=new Map(), insulation=new Map(), terminalLimits=new Map(), incompleteWires=new Map();
 for(const [,p] of dict(m.profiles)){const ac=electrical&&['AC1','AC3'].includes(p.currentKind);fields(p,['currentKind','description','source',...(ac?['frequencyHz']:[])]);if(!ac&&p.currentKind!=='DC'||p.source!=='synthetic')fail('PROFILE');text(p.description);if(ac)positive(p.frequencyHz)}
 for(const [,c] of dict(m.conductorTypes)){fields(c,['material','sectionMm2','limits']);text(c.material);positive(c.sectionMm2);limit(c.limits,'maxCurrentA')}
 const ordered=[],done=new Set(),active=new Set();
 function visit(id){if(active.has(id))fail('TYPE_CYCLE');if(done.has(id))return;active.add(id);const t=fields(get(types,id),['ports','terminals'],['parts','fixed','bindings','wires','insulation','quantities','widthUm',...(behavior?['behavior']:[]),...(mounting?['mountAccess','innerMountAccess']:[]),...(internal?['internalCables']:[]),...(attachments?['contactGroups']:[]),...(geometry?['sizeUm']:[]),...(electrical?['powerBoundaries']:[]),...(documentRatings?['facade']:[])]);
  for(const [,p] of dict(bag(t.parts))){fields(p,['type']);visit(p.type)}active.delete(id);done.add(id);ordered.push(id)}
 for(const [id] of dict(types))visit(id);
 for(const id of ordered){
  const t=get(types,id),terminal=k=>get(t.terminals,k),child=x=>{const [p,k]=pair(x);get(get(types,get(t.parts,p).type).terminals,k)};
  for(const [,v] of dict(t.terminals)){fields(v,[],['limits',...(attachments?['attachment']:[]),...(geometry?['pointUm']:[])]);if(own(v,'limits'))limit(v.limits,'maxCurrentA')}
  for(const [,p] of dict(t.ports))for(const k of memberKeys(p,'PORT_SET'))terminal(k);
  if(own(t,'widthUm'))positive(int(t.widthUm));
  if(own(t,'facade')&&!facades.includes(t.facade))fail('FACADE');
  for(const [,r] of dict(bag(t.fixed))){fields(r,['ends','limits']);const [a,b]=pair(r.ends);terminal(a);terminal(b);ep(a,b);limit(r.limits,'maxCurrentA')}
  for(const [a,r] of dict(bag(t.bindings))){terminal(a);fields(r,['target','limits']);child(r.target);limit(r.limits,'maxCurrentA')}
  for(const [,r] of dict(bag(t.wires))){fields(r,['ends','type']);const [a,b]=pair(r.ends);child(a);child(b);ep(a,b);get(m.conductorTypes,r.type)}
  for(const [,r] of dict(bag(t.insulation))){fields(r,['ends','limits']);const [a,b]=pair(r.ends);terminal(a);terminal(b);ep(a,b);limit(r.limits,'maxWorkingVoltageV')}
  for(const [,q] of dict(bag(t.quantities))){
   fields(q,['domain','unit'],['across','through','positive','role',...(electrical?['acCoordinate']:[])]);if(q.domain!=='real')fail('DOMAIN');
   if(q.role==='state'){fields(q,['domain','unit','role']);if(!['degC','s','1','K','V','A','W','1/s','J/K'].includes(q.unit))fail('UNIT')}
   else if(q.unit==='V'){fields(q,['domain','unit','across'],electrical?['acCoordinate']:[]);const [a,b]=pair(q.across);terminal(a);terminal(b);ep(a,b)}
   else if(q.unit==='A'){fields(q,['domain','unit','through','positive'],electrical?['acCoordinate']:[]);terminal(q.through);if(!['into','out'].includes(q.positive))fail('SIGN')}
   else if(q.unit==='degC'){fields(q,['domain','unit','role']);fail('ROLE')}
   else fail('UNIT');
  }
 }
 let complete=true;
 for(const [,v] of dict(m.nodes)){fields(v,['type'],['label']);if(own(v,'label'))text(v.label)}
 const scopes=runtime.occurrences??occurrenceTypes(m);
 for(const [address,id] of scopes){
  const path=JSON.parse(address),t=get(types,id);
  for(const [k,v] of dict(t.terminals)){if(adj.size>=512)fail('PROFILE_LIMIT');const p=key([...path,k]);adj.set(p,[]);if(terminalRated(v))terminalLimits.set(p,rating(v.limits))}
 }
 function scope(p){if(!Array.isArray(p)||!p.length||!scopes.has(key(p)))fail('SCOPE '+key(p));return get(types,scopes.get(key(p)))}
 function terminal(p){if(!Array.isArray(p)||p.length<2)fail('ADDRESS');get(scope(p.slice(0,-1)).terminals,p.at(-1));return key(p)}
 function port(p){if(!Array.isArray(p)||p.length<2)fail('ADDRESS');const t=get(scope(p.slice(0,-1)).ports,p.at(-1));return Object.keys(t).sort().map(k=>terminal([...p.slice(0,-1),k]))}
 function add(id,a,b,limits,wire=false){a=terminal(a);b=terminal(b);ep(a,b);const k=key(id);if(edges.has(k))fail('EDGE_ID');if(edges.size>=2048)fail('PROFILE_LIMIT');const e={id,a,b,limits,wire};edges.set(k,e);adj.get(a).push(e);adj.get(b).push(e)}
 for(const [s,id] of scopes){const p=JSON.parse(s),t=get(types,id);
  for(const [id,r] of dict(bag(t.fixed)))add(['fixed',...p,id],...r.ends.map(x=>[...p,x]),rating(r.limits));
  for(const [a,r] of dict(bag(t.bindings)))add(['binding',...p,a],[...p,a],[...p,...r.target],rating(r.limits));
  for(const [id,r] of dict(bag(t.wires)))add(['internal',...p,id],...r.ends.map(x=>[...p,...x]),rating(get(m.conductorTypes,r.type).limits),true);
  for(const [id,r] of dict(bag(t.insulation))){const [a,b]=r.ends.map(x=>terminal([...p,x]));insulation.set(key(['insulation',...p,id]),{a,b,limits:rating(r.limits)})}
 }
 // Contacts retain their real occurrence addresses, never fixed-relation aliases.
 for(const [k,c] of runtime.contacts??[]){
  const address=JSON.parse(k),[a,b]=pair(c.ends);
  if(address[0]!=='contact'||address.length<3||!['OPEN','CLOSED','UNKNOWN'].includes(c.status))fail('CONTACT');
  terminal(a);terminal(b);ep(a,b);
  if(c.status==='CLOSED')add(address,a,b,null);
 }
 function wire(address,ends,type){
  const limits=rating(get(m.conductorTypes,type).limits),[a,b]=pair(ends);if(a!==null)terminal(a);if(b!==null)terminal(b);
  if(a===null||b===null){complete=false;incompleteWires.set(key(address),limits)}else add(address,a,b,limits,true)
 }
 for(const [id,c] of dict(m.cables)){
  const definition=cores(c);if(c.lengthM!==null)nonnegative(c.lengthM);
  for(const [k,v] of dict(c.assignments)){fields(v,['ends']);wire(['core',id,k],v.ends,get(definition,k).type)}
 }
 for(const [id,c] of runtime.internalCables??[]){
  const address=JSON.parse(id),ct=get(m.cableTypes,c.type);
  if(address[0]!=='internalCable'||address.length<3)fail('CABLE_ADDRESS');
  for(const [k,v] of dict(c.cores))if(v.ends!==null)wire(['internalCore',...address.slice(1),k],v.ends,get(ct.cores,k).type)
 }
 for(const [id,w] of dict(m.conductors)){fields(w,['ends','type'],['lengthM']);if(own(w,'lengthM')&&w.lengthM!==null)nonnegative(w.lengthM);wire(['external',id],w.ends,w.type)}
 const ph=fields(m.physical,['places','rails','placements','cableRoutes'],['conductorRoutes',...(mounting?['observations']:[]),...(internal?['internalLengths','internalObservations']:[]),...(geometry?['internalRoutes']:[]),...(documentRatings?['markings']:[])]),parents={building:null,room:'building',board:'room'},rails=new Map(),lengths=Object.create(null),conductorLengths=Object.create(null);
 for(const [,p] of dict(ph.places)){fields(p,['kind'],['parent',...(geometry?['sizeUm','originUm']:[])]);const parent=get(parents,p.kind);if(parent===null){if(own(p,'parent'))fail('PLACE_PARENT')}else if(get(ph.places,p.parent).kind!==parent)fail('PLACE_PARENT')}
 for(const [id,r] of dict(ph.rails)){fields(r,['place','lengthUm'],geometry?['originUm']:[]);if(get(ph.places,r.place).kind!=='board')fail('RAIL_PLACE');positive(int(r.lengthUm));rails.set(id,[])}
 for(const [id,p] of dict(ph.placements)){fields(p,[],['place','rail','startUm',...(geometry?['originUm']:[])]);const t=scope(addressSegments(id));
  if(own(p,'rail')){if(own(p,'place'))fail('MOUNT');const r=get(ph.rails,p.rail),start=nonnegative(int(p.startUm)),end=int(start+positive(int(t.widthUm)));if(end>r.lengthUm)fail('RAIL_BOUNDS');rails.get(p.rail).push([start,end])}
  else {if(own(p,'startUm'))fail('MOUNT');if(!geometry||own(p,'place'))get(ph.places,p.place)}
 }
 for(const a of rails.values()){a.sort((x,y)=>x[0]-y[0]);for(let i=1;i<a.length;i++)if(a[i][0]<a[i-1][1])fail('RAIL_COLLISION')}
 function routeLength(r){fields(r,['frame','pointsMm']);if(get(ph.places,r.frame).kind!=='building'&&!geometry)fail('FRAME');const p=r.pointsMm;if(!Array.isArray(p)||p.length<2)fail('ROUTE');let mm=0;
  p.forEach((v,i)=>{if(!Array.isArray(v)||v.length!==3)fail('COORD');v.forEach(int);if(i)mm+=Math.hypot(...v.map((x,j)=>x-p[i-1][j]))});return num(mm)/1000}
 for(const [id,r] of dict(ph.cableRoutes)){get(m.cables,id);lengths[id]=routeLength(r)}
 for(const [id,r] of dict(bag(ph.conductorRoutes))){get(m.conductors,id);conductorLengths[id]=routeLength(r)}
 function intent(v){fields(v,['ends']);const [a,b]=pair(v.ends);ep(a,b);return [port(a),port(b)]}
 const intents=Object.fromEntries(dict(m.connections).map(([k,v])=>[k,intent(v)])), separate=Object.fromEntries(dict(m.separate).map(([k,v])=>[k,intent(v)]));
 const modes=new Map();
 for(const [id,s] of dict(m.scenarios)){
  const ac=electrical&&s.profile!==null&&['AC1','AC3'].includes(get(m.profiles,s.profile).currentKind);
  fields(s,['profile','topologyComplete','injectionsComplete',ac?'injectionsA':'injectionsMa','voltages'],profile.scenarioFields);
  if(s.profile!==null)get(m.profiles,s.profile);if(typeof s.topologyComplete!=='boolean'||typeof s.injectionsComplete!=='boolean')fail('BOOLEAN');
  const inj=new Map(),vs=ac?{}:s.voltages;
  if(!ac){
   for(const [id,v] of dict(s.injectionsMa))inj.set(terminal(addressSegments(id)),v===null?null:int(v));
   for(const [id,v] of dict(s.voltages)){pairSegments(id).forEach(terminal);if(v!==null)num(v)}
  } // AC observations are admitted once by the electrical evidence evaluator.
  modes.set(id,{s,inj,vs,ac})
 }
 return {runtime,types,adj,edges,insulation,terminalLimits,incompleteWires,complete,scopes,port,lengths,conductorLengths,intents,separate,modes}
}
module.exports={admitGraph,facades};
const {bridgeCurrents}=require('./bridge-currents.cjs');
// Exact comparison of integer mA with the actual admitted binary64 ampere limit.
const absMa=n=>n<0n?-n:n;
function withinCurrent(ma,max){
 const v=new DataView(new ArrayBuffer(8));v.setFloat64(0,max);
 const bits=v.getBigUint64(0),exp=Number((bits>>52n)&2047n),fraction=bits&((1n<<52n)-1n);
 const mantissa=exp===0?fraction:(1n<<52n)|fraction,shift=exp===0?-1074:exp-1075;
 const rhs=mantissa*1000n,n=absMa(BigInt(ma));
 return shift>=0?n<=(rhs<<BigInt(shift)):(n<<BigInt(-shift))<=rhs
}
// One admitted topology and scenario set, evaluated without reconstructing the graph.
function analyzeGraph({runtime,types,adj,edges,insulation,terminalLimits,incompleteWires,complete,scopes,port,lengths,conductorLengths,intents,separate,modes},checkLimit=value=>({value:value??null,max:null,verdict:'UNKNOWN'})){
 return function analyze(mode,onEvidence=null){
 if([...runtime.contacts?.values()??[]].some(c=>c.status==='UNKNOWN'))fail('CONTACT_MODE');
 const selected=mode===null?{s:{profile:null,topologyComplete:false,injectionsComplete:false},inj:new Map(),vs:{},ac:false}:modes.get(mode);if(!selected)fail('SCENARIO');const {s,inj,vs,ac}=selected,closed=complete&&s.topologyComplete,injectionsComplete=!ac&&s.injectionsComplete;
 let steps=0;
 function paths(a,b){let found=false;const all=new Set(),seen=new Set([a]),walk=[];
  function dfs(u){if(++steps>100000)fail('PROFILE_LIMIT');if(u===b){found=true;walk.forEach(e=>all.add(key(e.id)));return}for(const e of adj.get(u)){const v=e.a===u?e.b:e.a;if(seen.has(v))continue;seen.add(v);walk.push(e);dfs(v);walk.pop();seen.delete(v)}}
  dfs(a);return {found,all:[...all].sort()}
 }
 // In the set profile every distinct pair in the union is required. Cache pair results.
 const cache=new Map();
 function knownPair(a,b){const k=key([a,b].sort());if(!cache.has(k))cache.set(k,paths(a,b));return cache.get(k)}
 function setPaths(groups){if(groups.some(g=>!g.length))return {found:false,all:[],unmapped:true};
  const u=[...new Set(groups.flat())].sort(),all=new Set();let found=true;
  for(let i=0;i<u.length;i++)for(let j=i+1;j<u.length;j++){const p=knownPair(u[i],u[j]);found=found&&p.found;for(const e of p.all)all.add(e)}
  return {found,all:[...all].sort()}
 }
 function separateSets(a,b){if(!a.length||!b.length)return 'UNKNOWN';for(const x of a)for(const y of b)if(knownPair(x,y).found)return 'FAIL';return closed?'PASS':'UNKNOWN'}
 const relations=Object.fromEntries(Object.entries(intents).map(([id,e])=>{const p=setPaths(e);return [id,{verdict:p.found?'PASS':p.unmapped?'UNKNOWN':closed?'FAIL':'UNKNOWN',relations:p.all.map(JSON.parse),wires:p.all.filter(k=>edges.get(k).wire).map(JSON.parse)}]}));
 const separation=Object.fromEntries(Object.entries(separate).map(([id,e])=>[id,separateSets(...e)]));
 const portConnectivity=Object.create(null);
 for(const [s,type] of scopes)for(const [id] of dict(get(types,type).ports)){const address=[...JSON.parse(s),id],p=setPaths([port(address)]);portConnectivity[key(address)]={verdict:p.found?'PASS':p.unmapped?'UNKNOWN':closed?'FAIL':'UNKNOWN',relations:p.all.map(JSON.parse),wires:p.all.filter(k=>edges.get(k).wire).map(JSON.parse)}}
 const reverse=Object.fromEntries([...edges].filter(([,e])=>e.wire).map(([id])=>[id,Object.keys(relations).filter(k=>relations[k].wires.some(w=>key(w)===id)).sort()]).concat([...incompleteWires.keys()].map(id=>[id,[]])));
 const {currents,components}=bridgeCurrents(adj,closed&&injectionsComplete,v=>inj.get(v)===null?null:BigInt(inj.get(v)??0),{
  zero:0n,add:(a,b)=>a+b,neg:a=>-a,isZero:a=>a===0n,id:e=>key(e.id)
 });
 const balances=components.map(x=>x.verdict);

 function check(value,limits,quantity,ma=null){return checkLimit(value,limits,quantity,s.profile,ma)}
 // Optional detached signed boundary evidence; old reports retain their exact shape.
 if(onEvidence)onEvidence({complete:closed,vertices:[...adj.keys()].sort().map(JSON.parse),edges:[...edges.values()].map(e=>({address:e.id,ends:[JSON.parse(e.a),JSON.parse(e.b)],ma:currents.has(key(e.id))?String(currents.get(key(e.id))):null}))});
 // Exact derived mA strings, not persisted project facts; ampere display is approximate.
 const currentMa=Object.fromEntries([...edges.keys(),...incompleteWires.keys()].map(k=>[k,currents.has(k)?String(absMa(currents.get(k))):null]));
 const amp=ma=>ma===null?null:Number(BigInt(ma))/1000;
 const current=Object.fromEntries([...edges].map(([k,e])=>[k,check(amp(currentMa[k]),e.limits,'current',currentMa[k])]).concat([...incompleteWires].map(([k,l])=>[k,check(null,l,'current')])));
 const terminalCurrentMa=Object.create(null);
 const terminalCurrent=Object.fromEntries([...terminalLimits].map(([k,l])=>{const es=adj.get(k);let ma=null;if(closed&&injectionsComplete&&!(inj.has(k)&&inj.get(k)===null)&&es.length&&es.every(e=>currents.has(key(e.id)))){const incoming=es.map(e=>(e.b===k?1n:-1n)*currents.get(key(e.id)));incoming.push(BigInt(inj.get(k)??0));if(incoming.reduce((a,b)=>a+b,0n)===0n)ma=String(incoming.reduce((a,b)=>a+(b>0n?b:0n),0n))}terminalCurrentMa[k]=ma;return [k,check(amp(ma),l,'current',ma)]}));
 const voltage=Object.fromEntries([...insulation].map(([k,r])=>{const a=JSON.parse(r.a),b=JSON.parse(r.b),v=vs[pairKey(a,b)];return [k,check(v==null?null:v===0||addressKey(a)<addressKey(b)?v:-v,r.limits,'workingVoltage')]}));
 const verdicts=[...Object.values(current),...Object.values(terminalCurrent),...Object.values(voltage)].map(x=>x.verdict);
 const checked=verdicts.includes('FAIL')?'FAIL':closed&&injectionsComplete&&balances.every(v=>v==='PASS')&&verdicts.length&&verdicts.every(v=>v==='PASS')?'PASS':'UNKNOWN';
 // This verdict covers only declared limits, not the complete electrical installation.
 const coverage={scope:'declared-limits-only',unratedTerminals:[...adj.keys()].filter(k=>!terminalLimits.has(k)).sort().map(JSON.parse),unknownCurrent:Object.keys(current).filter(k=>current[k].verdict==='UNKNOWN').sort().map(JSON.parse),unknownTerminalCurrent:Object.keys(terminalCurrent).filter(k=>terminalCurrent[k].verdict==='UNKNOWN').sort().map(JSON.parse),unknownVoltage:Object.keys(voltage).filter(k=>voltage[k].verdict==='UNKNOWN').sort().map(JSON.parse),completeElectricalAssessment:false};
 return {relations,separation,reverse,current,terminalCurrent,currentMa,terminalCurrentMa,voltage,checked,coverage,balances:balances.sort(),lengths,conductorLengths,portConnectivity};
 }
}
Object.assign(module.exports,{analyzeGraph,withinCurrent});
// NATIVE_RESEARCH_ONLY
function researchGraphCheck(value,limits,quantity,profile,ma=null){
 const field=quantity==='current'?'maxCurrentA':'maxWorkingVoltageV',max=limits&&limits.profile===profile?limits[field]:null;
 return {value:value??null,max:max??null,verdict:value==null||max==null?'UNKNOWN':(ma===null?Math.abs(value)<=max:withinCurrent(ma,max))?'PASS':'FAIL'}
}
function researchGraphProfile(m,runtime){
 const typed=runtime.typedCables===true,rows=runtime.ratingRows===true;
 const current=rowGraphProfile(m,runtime.internalCables!==undefined);
 return {...current,rootFields:[...(typed?['cableTypes']:[]),...(rows?['sources']:[])],
  scenarioFields:rows?current.scenarioFields:typed?['cableConditions','cableVoltages']:[],
  limit:(v,field)=>{if(rows||v===null)return;fields(v,['profile',field]);get(m.profiles,v.profile);if(v[field]!==null)nonnegative(v[field])},
  rating:v=>rows?null:v,terminalRated:v=>rows||own(v,'limits'),
  cores:typed?current.cores:c=>{fields(c,['cores','lengthM','assignments']);const es=dict(c.cores);if(!es.length)fail('EMPTY_CORES');for(const [,r] of es){fields(r,['type']);get(m.conductorTypes,r.type)}return c.cores}}
}
function prepare(m,runtime={}){return analyzeGraph(admitGraph(m,runtime,researchGraphProfile(m,runtime)),researchGraphCheck)}
Object.assign(module.exports,{prepare,researchGraphProfile,researchGraphCheck});
function inspect(m,mode='M1',onEvidence=null,runtime={}){if(m.format!=='AES/research-b2c-1')fail('FORMAT');const analyze=prepare(m,runtime);return mode===null?true:analyze(mode,onEvidence)}
Object.assign(module.exports,{inspect});
if(require.main===module)(async()=>{
 const assert=require('node:assert/strict'),db=require('./subject-runtime.cjs'),F=require('./integrated-project.json');
 const clone=x=>JSON.parse(key(x));
const mutate=fn=>{const m=clone(F);fn(m);return m}, e=(...p)=>key(p), bad=(fn,rx)=>assert.throws(fn,rx);
let n=0;function test(id,fn){fn();n++;console.log(id+' PASS')}

 test('C1-01',()=>{const r=inspect(F);assert.equal(r.relations.E1.verdict,'PASS');assert.deepEqual(r.relations.E1.wires,[['core','C0','p'],['core','C1','p']]);assert.equal(r.separation.PN,'PASS');assert.deepEqual(r.reverse[e('core','C0','p')],['E1','E2'])});
 test('C1-02',()=>{const r=inspect(F);for(const k of ['M','N']){assert.deepEqual(r.current[e('fixed','P',k,'F0')],{value:32,max:25,verdict:'FAIL'});for(const f of ['F1','F2'])assert.deepEqual(r.current[e('fixed','P',k,f)],{value:16,max:16,verdict:'PASS'})}assert.equal(r.current[e('core','C0','p')].value,32);assert.equal(r.checked,'FAIL')});
 test('C1-03',()=>{const r=inspect(mutate(m=>m.connections.Duplicate=clone(m.connections.E1)));assert.deepEqual(r.current,inspect(F).current);const q=inspect(mutate(m=>{m.moduleTypes.Cross.ports.unmapped={};m.moduleTypes.Cross.ports.alias={a:true}}));assert.deepEqual(q.current,inspect(F).current);assert.deepEqual(q.relations,inspect(F).relations);assert.equal(q.portConnectivity[e('P','M','unmapped')].verdict,'UNKNOWN')});
 test('C1-04',()=>{bad(()=>inspect(mutate(m=>m.scenarios.M1.injectionsMa['/S/BAT+']={terminal:['S','BAT+'],value:16000})),/INTEGER/);bad(()=>inspect(mutate(m=>m.scenarios.M1.injectionsMa['S'] = 1)),/IDENTITY_ADDRESS/);const r=inspect(mutate(m=>{m.scenarios.M1.injectionsMa['/S/BAT+']=16000;m.scenarios.M1.injectionsMa['/S/BAT-']=-16000;m.scenarios.M1.injectionsMa['/H2/p']=0;m.scenarios.M1.injectionsMa['/H2/n']=0}));assert.deepEqual(r.current[e('fixed','P','M','F0')],{value:16,max:25,verdict:'PASS'});assert.equal(r.checked,'PASS')});
 test('C1-05',()=>{const r=inspect(mutate(m=>{m.scenarios.M1.voltages[pairKey(['P','M','a'],['P','M','PE'])]=65;m.moduleTypes.Cross.fixed.F0.limits=null}));assert.deepEqual(r.voltage[e('insulation','P','M','D1')],{value:-65,max:60,verdict:'FAIL'});assert.equal(r.current[e('fixed','P','M','F0')].verdict,'UNKNOWN');assert.equal(r.checked,'FAIL')});
 test('C1-06',()=>{const r=inspect(mutate(m=>m.scenarios.M1.profile=null));assert.equal(r.checked,'UNKNOWN');assert.equal(r.current[e('fixed','P','M','F0')].value,32)});
 test('C1-07',()=>{const r=inspect(mutate(m=>m.scenarios.M1.injectionsMa['/H2/p']=null));assert.equal(r.current[e('fixed','P','M','F0')].verdict,'UNKNOWN');assert.equal(r.relations.E1.verdict,'PASS')});
 test('C1-08',()=>{const r=inspect(mutate(m=>m.scenarios.M1.injectionsMa['/S/BAT+']=31000));assert.ok(r.balances.includes('FAIL'));assert.equal(r.current[e('fixed','P','M','F0')].value,null)});
 test('C1-09',()=>{const r=inspect(mutate(m=>m.conductors.Parallel={type:'Cu4',ends:[['S','BAT+'],['P','pIn']]}));assert.equal(r.relations.E1.verdict,'PASS');assert.equal(r.current[e('fixed','P','M','F0')].verdict,'FAIL');assert.equal(r.current[e('core','C0','p')].verdict,'UNKNOWN');assert.equal(r.current[e('external','Parallel')].verdict,'UNKNOWN');assert.ok(r.relations.E1.wires.some(x=>key(x)===e('external','Parallel')))});
 test('C1-10',()=>{const r=inspect(mutate(m=>m.cables.C2.assignments.p.ends[1]=null));assert.equal(r.relations.E2.verdict,'UNKNOWN');assert.equal(r.current[e('core','C0','p')].verdict,'UNKNOWN');assert.deepEqual(r.current[e('core','C2','p')],{value:null,max:40,verdict:'UNKNOWN'});assert.deepEqual(r.reverse[e('core','C2','p')],[]);assert.equal(r.separation.PN,'UNKNOWN')});
 test('C1-11',()=>{bad(()=>inspect(mutate(m=>m.conductors.WN0={core:['C0','p'],ends:m.cables.C0.assignments.p.ends})),/SHAPE/);bad(()=>inspect(mutate(m=>m.cables.C0.assignments.absent=clone(m.cables.C0.assignments.n))),/REFERENCE absent/);bad(()=>inspect(mutate(m=>m.cables.C0.assignments.n.type='Cu4')),/SHAPE/)});
 test('C1-12',()=>{bad(()=>inspect(mutate(m=>m.moduleTypes.Cross.parts={X:{type:'Cabinet'}})),/TYPE_CYCLE/);bad(()=>inspect(mutate(m=>m.moduleTypes.Cabinet.bindings.pIn.target=['M','missing'])),/REFERENCE missing/);bad(()=>inspect(mutate(m=>m.connections.E1.ends[0]=['P','absent','p'])),/SCOPE/)});
 test('C1-13',()=>{const r=inspect(F),a=mutate(m=>m.physical.cableRoutes.C0.pointsMm=[[0,0,0],[1000,0,0]]);assert.equal(r.lengths.C0,7);assert.equal(inspect(a).lengths.C0,1);assert.equal(a.cables.C0.lengthM,12);assert.deepEqual(inspect(a).current,r.current);assert.deepEqual(inspect(a).relations,r.relations)});
 test('C1-14',()=>{bad(()=>inspect(mutate(m=>m.physical.placements['/P/N'].startUm=34999)),/RAIL_COLLISION/);bad(()=>inspect(mutate(m=>m.physical.placements['/P/N'].startUm=100000)),/RAIL_BOUNDS/);bad(()=>inspect(mutate(m=>m.physical.placements['/P/missing']=m.physical.placements['/P/N'])),/SCOPE/)});
 test('C1-15',()=>{bad(()=>inspect(mutate(m=>m.moduleTypes.SolarController.quantities.Uin.across[0]='missing')),/REFERENCE missing/);bad(()=>inspect(mutate(m=>m.moduleTypes.SolarController.quantities.Iin.unit='V')),/SHAPE/);bad(()=>inspect(mutate(m=>m.moduleTypes.SolarController.quantities.T.domain='boolean')),/DOMAIN/)});
 test('C1-16',()=>{bad(()=>inspect(mutate(m=>m.format='AES/research-s2c')),/FORMAT/);bad(()=>inspect(mutate(m=>m.cables.C0.extra=1)),/SHAPE/);bad(()=>inspect(mutate(m=>m.conductorTypes.Cu4.sectionMm2=0)),/POSITIVE/)});
 test('C1-17',()=>{bad(()=>db.parseJson('{"A":1,"A":2}'),/duplicate|repeat/i);bad(()=>db.parseJson('{"A":1,"\\u0041":2}'),/duplicate|repeat/i);assert.deepEqual(db.parseJson('{"A":1,"B":2}'),{A:1,B:2})});
 test('C1-18',()=>{const r=inspect(mutate(m=>{m.nodes=Object.fromEntries(Object.entries(m.nodes).reverse());m.moduleTypes=Object.fromEntries(Object.entries(m.moduleTypes).reverse());m.conductors=Object.fromEntries(Object.entries(m.conductors).reverse())}));assert.deepEqual(r,inspect(F))});
 test('C1-19',()=>{bad(()=>inspect(mutate(m=>{for(let i=0;i<513;i++)m.nodes['Extra'+i]={type:'Load'}})),/PROFILE_LIMIT/)});
 const make=async root=>{const s=db.newStore(),g=await db.genesis(s,root,{publish:true});db.commit(s,g.stage);return [s,g.head]},stamp='2026-01-01T00:00:00.000Z';
 const [source,h]=await make({entry:null,settings:{},library:{},projects:{P1:F}}), old=mutate(m=>{m.name='Иной проект';m.moduleTypes.Cross.fixed.F0.limits.maxCurrentA=40});
 const [dest,g]=await make({entry:null,settings:{},library:{Cross:old.moduleTypes.Cross},projects:{P1:old}});
 const before=db.snapshot(dest),rev=db.revision(dest);
 function admit(raw){const v=db.parseJson(raw);fields(v,['projects']);const entries=dict(v.projects);if(entries.length!==1)fail('ONE_PROJECT');const [id,p]=entries[0];inspect(p,null);return [id,p]}
 const raw=key({projects:{P1:db.readState(source,h,'/projects/P1')}});
 test('C1-20',()=>{assert.equal(admit(raw)[0],'P1');bad(()=>admit(key({projects:{P1:F,P2:F}})),/ONE_PROJECT/);bad(()=>admit(key({projects:{P1:mutate(m=>m.nodes.P.type='absent')}})),/REFERENCE absent/);assert.deepEqual(db.snapshot(dest),before);assert.equal(db.revision(dest),rev)});
 const [,p]=admit(raw),ops=[{op:'test',path:'/projects',value:{P1:old}},{op:'add',path:'/projects/P2',value:p}];
 const cancelled=await db.preparePatch(dest,g,ops,{timestamp:stamp});db.cancel(cancelled.stage);
 test('C1-21',()=>{assert.deepEqual(db.snapshot(dest),before);assert.equal(db.revision(dest),rev)});
 const stage=await db.preparePatch(dest,g,ops,{timestamp:stamp}),head=db.commit(dest,stage.stage),reopened=db.adoptStore(db.snapshot(dest));assert.equal((await db.openDatabase(reopened,head)).status,'complete');
 test('C1-22',()=>{assert.deepEqual(db.readState(reopened,head,'/projects/P2'),F);assert.deepEqual(inspect(db.readState(reopened,head,'/projects/P2')),inspect(F));assert.deepEqual(db.readState(reopened,head,'/projects/P1'),old);assert.deepEqual(db.readState(reopened,head,'/library'),{Cross:old.moduleTypes.Cross});assert.deepEqual(db.readState(source,h,'/projects/P1'),F)});
 const after=db.snapshot(dest),newRev=db.revision(dest);await assert.rejects(db.preparePatch(dest,head,ops,{timestamp:stamp}));
 test('C1-23',()=>{assert.deepEqual(db.snapshot(dest),after);assert.equal(db.revision(dest),newRev)});
 test('C1-24',()=>{const r=inspect(mutate(m=>m.moduleTypes.Cross.terminals.a.limits.maxCurrentA=30));assert.deepEqual(r.terminalCurrent[e('P','M','a')],{value:32,max:30,verdict:'FAIL'});assert.deepEqual(r.terminalCurrent[e('P','N','b')],{value:16,max:16,verdict:'PASS'})});
 test('C1-25',()=>{const r=inspect(mutate(m=>{m.moduleTypes.Cross.terminals.a.limits=null;m.conductors.Parallel={type:'Cu4',ends:[['P','M','a'],['P','M','j']]}}));assert.equal(r.terminalCurrent[e('P','M','a')].verdict,'UNKNOWN');assert.equal(r.current[e('fixed','P','M','F0')].verdict,'UNKNOWN');assert.equal(r.current[e('fixed','P','M','F1')].value,16)});
 test('C1-26',()=>{const r=inspect(mutate(m=>{m.scenarios.M1.injectionsMa['/S/BAT+']=16000;m.scenarios.M1.injectionsMa['/S/BAT-']=-16000;m.scenarios.M1.injectionsMa['/H2/p']=0;m.scenarios.M1.injectionsMa['/H2/n']=0;delete m.scenarios.M1.voltages[pairKey(['P','M','a'],['P','M','PE'])]}));assert.equal(r.voltage[e('insulation','P','M','D1')].verdict,'UNKNOWN');assert.equal(r.checked,'UNKNOWN')});
 test('C1-27 prepared graph isolation',()=>{
  const p=mutate(m=>{m.scenarios.M2=clone(m.scenarios.M1);m.scenarios.M2.injectionsMa['/S/BAT+']=16000;m.scenarios.M2.injectionsMa['/S/BAT-']=-16000;m.scenarios.M2.injectionsMa['/H2/p']=0;m.scenarios.M2.injectionsMa['/H2/n']=0});
  const before=key(p),analyze=prepare(p),a=analyze('M1'),b=analyze('M2');
  assert.deepEqual(a,inspect(p,'M1'));assert.deepEqual(b,inspect(p,'M2'));assert.deepEqual(analyze('M1'),a);assert.equal(key(p),before);assert.equal(b.current[e('core','C0','p')].value,16)
 });
 assert.equal(n,27);console.log('B2c.1 27/27 PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
