'use strict';
// Integrated bounded passive DC witness, not a simulator, production validator or installation check.
const assert=require('node:assert/strict'), db=require(require('node:path').resolve(process.argv[2],'src/core-node.cjs'));
const F=require('./integrated-project.json'), key=JSON.stringify, clone=x=>JSON.parse(key(x)), own=(o,k)=>o!==null&&typeof o==='object'&&Object.hasOwn(o,k), fail=x=>{throw Error(x)};
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const fields=(x,req,opt=[])=>{if(!obj(x)||req.some(k=>!own(x,k))||Object.keys(x).some(k=>!req.includes(k)&&!opt.includes(k)))fail('SHAPE');return x};
const dict=x=>{if(!obj(x)||Object.keys(x).some(k=>!k.length))fail('DICT');return Object.entries(x)};
const get=(o,k)=>{if(typeof k!=='string'||!own(o,k))fail('REFERENCE '+String(k));return o[k]};
const text=x=>{if(typeof x!=='string')fail('STRING')};
const num=x=>{if(!Number.isFinite(x))fail('NUMBER');return x}, positive=x=>{if(num(x)<=0)fail('POSITIVE');return x};
const int=x=>{if(!Number.isSafeInteger(x))fail('INTEGER');return x}, nonnegative=x=>{if(num(x)<0)fail('NONNEGATIVE');return x};
const pair=x=>{if(!Array.isArray(x)||x.length!==2)fail('PAIR');return x};
const bag=x=>x===undefined?{}:x, ep=(a,b)=>{if(key(a)===key(b))fail('SELF_EDGE');return [a,b]};
// Exact comparison of integer mA with the actual admitted binary64 ampere limit.
const absMa=n=>n<0n?-n:n;
function withinCurrent(ma,max){
 const v=new DataView(new ArrayBuffer(8));v.setFloat64(0,max);
 const bits=v.getBigUint64(0),exp=Number((bits>>52n)&2047n),fraction=bits&((1n<<52n)-1n);
 const mantissa=exp===0?fraction:(1n<<52n)|fraction,shift=exp===0?-1074:exp-1075;
 const rhs=mantissa*1000n,n=absMa(BigInt(ma));
 return shift>=0?n<=(rhs<<BigInt(shift)):(n<<BigInt(-shift))<=rhs
}
function inspect(m,mode='M1',portSets=false,onEvidence=null){
 fields(m,['format','name','profiles','moduleTypes','conductorTypes','nodes','connections','separate','cables','conductors','physical','scenarios']);
 if(m.format!=='AES/research-b2c-1')fail('FORMAT');text(m.name);
 const types=m.moduleTypes, scopes=new Map(), adj=new Map(), edges=new Map(), insulation=new Map(), terminalLimits=new Map(), incompleteWires=new Map(), used=new Set();
 const limit=(v,field)=>{if(v===null)return;fields(v,['profile',field]);get(m.profiles,v.profile);if(v[field]!==null)nonnegative(v[field])};
 for(const [,p] of dict(m.profiles)){fields(p,['currentKind','description','source']);if(p.currentKind!=='DC'||p.source!=='synthetic')fail('PROFILE');text(p.description)}
 for(const [,c] of dict(m.conductorTypes)){fields(c,['material','sectionMm2','limits']);text(c.material);positive(c.sectionMm2);limit(c.limits,'maxCurrentA')}
 const ordered=[],done=new Set(),active=new Set();
 function visit(id){if(active.has(id))fail('TYPE_CYCLE');if(done.has(id))return;active.add(id);const t=fields(get(types,id),['ports','terminals'],['parts','fixed','bindings','wires','insulation','quantities','widthUm']);
  for(const [,p] of dict(bag(t.parts))){fields(p,['type']);visit(p.type)}active.delete(id);done.add(id);ordered.push(id)}
 for(const [id] of dict(types))visit(id);
 for(const id of ordered){
  const t=get(types,id),seen=new Set(),terminal=k=>get(t.terminals,k),child=x=>{const [p,k]=pair(x);get(get(types,get(t.parts,p).type).terminals,k)};
  for(const [,v] of dict(t.terminals)){fields(v,[],['limits']);if(own(v,'limits'))limit(v.limits,'maxCurrentA')}
  for(const [,p] of dict(t.ports)){if(portSets){if(!Array.isArray(p)||new Set(p).size!==p.length)fail('PORT_SET');for(const k of p)terminal(k)}else{if(p===null)continue;terminal(p);if(seen.has(p))fail('PORT_MAPPING');seen.add(p)}}
  if(own(t,'widthUm'))positive(int(t.widthUm));
  for(const [,r] of dict(bag(t.fixed))){fields(r,['ends','limits']);const [a,b]=pair(r.ends);terminal(a);terminal(b);ep(a,b);limit(r.limits,'maxCurrentA')}
  for(const [a,r] of dict(bag(t.bindings))){terminal(a);fields(r,['target','limits']);child(r.target);limit(r.limits,'maxCurrentA')}
  for(const [,r] of dict(bag(t.wires))){fields(r,['ends','type']);const [a,b]=pair(r.ends);child(a);child(b);ep(a,b);get(m.conductorTypes,r.type)}
  for(const [,r] of dict(bag(t.insulation))){fields(r,['ends','limits']);const [a,b]=pair(r.ends);terminal(a);terminal(b);ep(a,b);limit(r.limits,'maxWorkingVoltageV')}
  for(const [,q] of dict(bag(t.quantities))){
   fields(q,['domain','unit'],['across','through','positive','role']);if(q.domain!=='real')fail('DOMAIN');
   if(q.role==='state'){fields(q,['domain','unit','role']);if(!['degC','s','1','K','V','A','W','1/s','J/K'].includes(q.unit))fail('UNIT')}
   else if(q.unit==='V'){fields(q,['domain','unit','across']);const [a,b]=pair(q.across);terminal(a);terminal(b);ep(a,b)}
   else if(q.unit==='A'){fields(q,['domain','unit','through','positive']);terminal(q.through);if(!['into','out'].includes(q.positive))fail('SIGN')}
   else if(q.unit==='degC'){fields(q,['domain','unit','role']);fail('ROLE')}
   else fail('UNIT');
  }
 }
 let complete=true;
 function expand(path,id){if(scopes.size>=512)fail('PROFILE_LIMIT');const t=get(types,id);scopes.set(key(path),t);for(const [k,v] of dict(t.terminals)){if(adj.size>=512)fail('PROFILE_LIMIT');const p=key([...path,k]);adj.set(p,[]);if(own(v,'limits'))terminalLimits.set(p,v.limits)}
  // Preserve scalar/null historical regression semantics only.
   if(!portSets&&Object.values(t.ports).includes(null))complete=false;
  for(const [p,v] of dict(bag(t.parts)))expand([...path,p],v.type)}
 for(const [n,v] of dict(m.nodes)){fields(v,['type'],['label']);if(own(v,'label'))text(v.label);expand([n],v.type)}
 function scope(p){if(!Array.isArray(p)||!p.length||!scopes.has(key(p)))fail('SCOPE '+key(p));return scopes.get(key(p))}
 function terminal(p){if(!Array.isArray(p)||p.length<2)fail('ADDRESS');get(scope(p.slice(0,-1)).terminals,p.at(-1));return key(p)}
 function port(p){if(!Array.isArray(p)||p.length<2)fail('ADDRESS');const t=get(scope(p.slice(0,-1)).ports,p.at(-1));return portSets?t.map(k=>terminal([...p.slice(0,-1),k])):t===null?null:terminal([...p.slice(0,-1),t])}
 function add(id,a,b,limits,wire=false){a=terminal(a);b=terminal(b);ep(a,b);const k=key(id);if(edges.has(k))fail('EDGE_ID');if(edges.size>=2048)fail('PROFILE_LIMIT');const e={id,a,b,limits,wire};edges.set(k,e);adj.get(a).push(e);adj.get(b).push(e)}
 for(const [s,t] of scopes){const p=JSON.parse(s);
  for(const [id,r] of dict(bag(t.fixed)))add(['fixed',...p,id],...r.ends.map(x=>[...p,x]),r.limits);
  for(const [a,r] of dict(bag(t.bindings)))add(['binding',...p,a],[...p,a],[...p,...r.target],r.limits);
  for(const [id,r] of dict(bag(t.wires)))add(['internal',...p,id],...r.ends.map(x=>[...p,...x]),get(m.conductorTypes,r.type).limits,true);
  for(const [id,r] of dict(bag(t.insulation))){const [a,b]=r.ends.map(x=>terminal([...p,x]));insulation.set(key(['insulation',...p,id]),{a,b,limits:r.limits})}
 }
 for(const [,c] of dict(m.cables)){fields(c,['cores','lengthM']);if(c.lengthM!==null)nonnegative(c.lengthM);if(!dict(c.cores).length)fail('EMPTY_CORES');for(const [,r] of dict(c.cores)){fields(r,['type']);get(m.conductorTypes,r.type)}}
 for(const [id,w] of dict(m.conductors)){fields(w,['ends'],['type','core','lengthM']);if(own(w,'type')===own(w,'core'))fail('CONDUCTOR_TYPE');if(own(w,'core')&&own(w,'lengthM'))fail('CORE_LENGTH');if(own(w,'lengthM')&&w.lengthM!==null)nonnegative(w.lengthM);
  let t;if(own(w,'core')){const [c,k]=pair(w.core);t=get(get(m.cables,c).cores,k).type;const ref=key(w.core);if(used.has(ref))fail('CORE_COLLISION');used.add(ref)}else t=w.type;
  const limits=get(m.conductorTypes,t).limits,[a,b]=pair(w.ends);if(a!==null)terminal(a);if(b!==null)terminal(b);if(a===null||b===null){complete=false;incompleteWires.set(key(['external',id]),limits)}else add(['external',id],a,b,limits,true);
 }
 const ph=fields(m.physical,['places','rails','placements','cableRoutes'],['conductorRoutes']),parents={building:null,room:'building',board:'room'},mounted=new Set(),rails=new Map(),lengths=Object.create(null),conductorLengths=Object.create(null);
 for(const [,p] of dict(ph.places)){fields(p,['kind'],['parent']);const parent=get(parents,p.kind);if(parent===null){if(own(p,'parent'))fail('PLACE_PARENT')}else if(get(ph.places,p.parent).kind!==parent)fail('PLACE_PARENT')}
 for(const [id,r] of dict(ph.rails)){fields(r,['place','lengthUm']);if(get(ph.places,r.place).kind!=='board')fail('RAIL_PLACE');positive(int(r.lengthUm));rails.set(id,[])}
 for(const [,p] of dict(ph.placements)){fields(p,['node'],['place','rail','startUm']);const t=scope(p.node),k=key(p.node);if(mounted.has(k))fail('DUPLICATE_PLACEMENT');mounted.add(k);
  if(own(p,'rail')){if(own(p,'place'))fail('MOUNT');const r=get(ph.rails,p.rail),start=nonnegative(int(p.startUm)),end=int(start+positive(int(t.widthUm)));if(end>r.lengthUm)fail('RAIL_BOUNDS');rails.get(p.rail).push([start,end])}
  else {if(own(p,'startUm'))fail('MOUNT');get(ph.places,p.place)}
 }
 for(const a of rails.values()){a.sort((x,y)=>x[0]-y[0]);for(let i=1;i<a.length;i++)if(a[i][0]<a[i-1][1])fail('RAIL_COLLISION')}
 function routeLength(r){fields(r,['frame','pointsMm']);if(get(ph.places,r.frame).kind!=='building')fail('FRAME');const p=r.pointsMm;if(!Array.isArray(p)||p.length<2)fail('ROUTE');let mm=0;
  p.forEach((v,i)=>{if(!Array.isArray(v)||v.length!==3)fail('COORD');v.forEach(int);if(i)mm+=Math.hypot(...v.map((x,j)=>x-p[i-1][j]))});return num(mm)/1000}
 for(const [id,r] of dict(ph.cableRoutes)){get(m.cables,id);lengths[id]=routeLength(r)}
 for(const [id,r] of dict(bag(ph.conductorRoutes))){if(own(get(m.conductors,id),'core'))fail('CORE_ROUTE');conductorLengths[id]=routeLength(r)}
 function intent(v){fields(v,['ends']);const [a,b]=pair(v.ends);ep(a,b);return [port(a),port(b)]}
 const intents=Object.fromEntries(dict(m.connections).map(([k,v])=>[k,intent(v)])), separate=Object.fromEntries(dict(m.separate).map(([k,v])=>[k,intent(v)]));
 const modes=new Map();
 function vkey(a,b){return key([a,b].sort())}
 for(const [id,s] of dict(m.scenarios)){fields(s,['profile','topologyComplete','injectionsComplete','injectionsMa','voltages']);if(s.profile!==null)get(m.profiles,s.profile);if(typeof s.topologyComplete!=='boolean'||typeof s.injectionsComplete!=='boolean')fail('BOOLEAN');
  const inj=new Map(),vs=new Map();
  for(const [,v] of dict(s.injectionsMa)){fields(v,['terminal','value']);const p=terminal(v.terminal);if(inj.has(p))fail('DUPLICATE_INJECTION');inj.set(p,v.value===null?null:int(v.value))}
  for(const [,v] of dict(s.voltages)){fields(v,['ends','valueV']);const [a,b]=pair(v.ends).map(terminal);ep(a,b);const k=vkey(a,b);if(vs.has(k))fail('DUPLICATE_VOLTAGE');vs.set(k,v.valueV===null?null:num(v.valueV))}
  modes.set(id,{s,inj,vs})
 }
 // Admission validates all declared scenarios without running any analysis.
 if(mode===null)return true;
 const selected=modes.get(mode);if(!selected)fail('SCENARIO');const {s,inj,vs}=selected,closed=complete&&s.topologyComplete;
 let steps=0;
 function paths(a,b){let found=false;const all=new Set(),seen=new Set([a]),walk=[];if(a===null||b===null)return {found,all:[]};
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
 const relations=Object.fromEntries(Object.entries(intents).map(([id,e])=>{const p=portSets?setPaths(e):paths(...e);return [id,{verdict:p.found?'PASS':p.unmapped?'UNKNOWN':closed?'FAIL':'UNKNOWN',relations:p.all.map(JSON.parse),wires:p.all.filter(k=>edges.get(k).wire).map(JSON.parse)}]}));
 const separation=Object.fromEntries(Object.entries(separate).map(([id,e])=>[id,portSets?separateSets(...e):paths(...e).found?'FAIL':closed?'PASS':'UNKNOWN']));
 const portConnectivity=Object.create(null);
 if(portSets)for(const [s,t] of scopes)for(const [id] of dict(t.ports)){const address=[...JSON.parse(s),id],p=setPaths([port(address)]);portConnectivity[key(address)]={verdict:p.found?'PASS':p.unmapped?'UNKNOWN':closed?'FAIL':'UNKNOWN',relations:p.all.map(JSON.parse),wires:p.all.filter(k=>edges.get(k).wire).map(JSON.parse)}}
 const reverse=Object.fromEntries([...edges].filter(([,e])=>e.wire).map(([id])=>[id,Object.keys(relations).filter(k=>relations[k].wires.some(w=>key(w)===id)).sort()]).concat([...incompleteWires.keys()].map(id=>[id,[]])));
 const currents=new Map(),visited=new Set(),balances=[];
 // The cut equation determines bridge currents even in a cyclic component.
 // Non-bridge currents need additional physical equations. Signed mA use the edge a→b orientation.
 for(const a of adj.keys()){if(visited.has(a))continue;const q=[a];visited.add(a);
  for(const u of q)for(const e of adj.get(u)){const v=e.a===u?e.b:e.a;if(!visited.has(v)){visited.add(v);q.push(v)}}
  if(!closed||!s.injectionsComplete||q.some(v=>inj.has(v)&&inj.get(v)===null)){balances.push('UNKNOWN');continue}
  const sum=q.reduce((n,v)=>n+BigInt(inj.get(v)??0),0n);balances.push(sum===0n?'PASS':'FAIL');if(sum!==0n)continue;
  const disc=new Map(),low=new Map();let seq=0;
  function walk(u,parentEdge){
   disc.set(u,++seq);low.set(u,seq);let subtotal=BigInt(inj.get(u)??0);
   for(const e of adj.get(u)){if(e===parentEdge)continue;const v=e.a===u?e.b:e.a;
    if(disc.has(v)){low.set(u,Math.min(low.get(u),disc.get(v)));continue}
    const x=walk(v,e);subtotal+=x;low.set(u,Math.min(low.get(u),low.get(v)));
    if(low.get(v)>disc.get(u))currents.set(key(e.id),e.a===v?x:-x);
   }
   return subtotal;
  }
  walk(a,null);
 }

 function check(value,limits,field,ma=null){const max=limits&&limits.profile===s.profile?limits[field]:null;return {value:value??null,max:max??null,verdict:value==null||max==null?'UNKNOWN':(ma===null?Math.abs(value)<=max:withinCurrent(ma,max))?'PASS':'FAIL'}}
 // Optional detached signed boundary evidence; old reports retain their exact shape.
 if(onEvidence)onEvidence({complete:closed,vertices:[...adj.keys()].sort().map(JSON.parse),edges:[...edges.values()].map(e=>({address:e.id,ends:[JSON.parse(e.a),JSON.parse(e.b)],ma:currents.has(key(e.id))?String(currents.get(key(e.id))):null}))});
 // Exact derived mA strings, not persisted project facts; ampere display is approximate.
 const currentMa=Object.fromEntries([...edges.keys(),...incompleteWires.keys()].map(k=>[k,currents.has(k)?String(absMa(currents.get(k))):null]));
 const amp=ma=>ma===null?null:Number(BigInt(ma))/1000;
 const current=Object.fromEntries([...edges].map(([k,e])=>[k,check(amp(currentMa[k]),e.limits,'maxCurrentA',currentMa[k])]).concat([...incompleteWires].map(([k,l])=>[k,check(null,l,'maxCurrentA')])));
 const terminalCurrentMa=Object.create(null);
 const terminalCurrent=Object.fromEntries([...terminalLimits].map(([k,l])=>{const es=adj.get(k);let ma=null;if(closed&&s.injectionsComplete&&!(inj.has(k)&&inj.get(k)===null)&&es.length&&es.every(e=>currents.has(key(e.id)))){const incoming=es.map(e=>(e.b===k?1n:-1n)*currents.get(key(e.id)));incoming.push(BigInt(inj.get(k)??0));if(incoming.reduce((a,b)=>a+b,0n)===0n)ma=String(incoming.reduce((a,b)=>a+(b>0n?b:0n),0n))}terminalCurrentMa[k]=ma;return [k,check(amp(ma),l,'maxCurrentA',ma)]}));
 const voltage=Object.fromEntries([...insulation].map(([k,r])=>[k,check(vs.get(vkey(r.a,r.b)),r.limits,'maxWorkingVoltageV')]));
 const verdicts=[...Object.values(current),...Object.values(terminalCurrent),...Object.values(voltage)].map(x=>x.verdict);
 const checked=verdicts.includes('FAIL')?'FAIL':closed&&s.injectionsComplete&&balances.every(v=>v==='PASS')&&verdicts.length&&verdicts.every(v=>v==='PASS')?'PASS':'UNKNOWN';
 // This verdict covers only declared limits, not the complete electrical installation.
 const coverage={scope:'declared-limits-only',unratedTerminals:[...adj.keys()].filter(k=>!terminalLimits.has(k)).sort().map(JSON.parse),unknownCurrent:Object.keys(current).filter(k=>current[k].verdict==='UNKNOWN').sort().map(JSON.parse),unknownTerminalCurrent:Object.keys(terminalCurrent).filter(k=>terminalCurrent[k].verdict==='UNKNOWN').sort().map(JSON.parse),unknownVoltage:Object.keys(voltage).filter(k=>voltage[k].verdict==='UNKNOWN').sort().map(JSON.parse),completeElectricalAssessment:false};
 return {relations,separation,reverse,current,terminalCurrent,currentMa,terminalCurrentMa,voltage,checked,coverage,balances:balances.sort(),lengths,conductorLengths,...(portSets?{portConnectivity}:{})};
}
const mutate=fn=>{const m=clone(F);fn(m);return m}, e=(...p)=>key(p), bad=(fn,rx)=>assert.throws(fn,rx);
let n=0;function test(id,fn){fn();n++;console.log(id+' PASS')}
module.exports={inspect,withinCurrent};
 if(require.main===module)(async()=>{
 test('C1-01',()=>{const r=inspect(F);assert.equal(r.relations.E1.verdict,'PASS');assert.deepEqual(r.relations.E1.wires,[['external','WP0'],['external','WP1']]);assert.equal(r.separation.PN,'PASS');assert.deepEqual(r.reverse[e('external','WP0')],['E1','E2'])});
 test('C1-02',()=>{const r=inspect(F);for(const k of ['M','N']){assert.deepEqual(r.current[e('fixed','P',k,'F0')],{value:32,max:25,verdict:'FAIL'});for(const f of ['F1','F2'])assert.deepEqual(r.current[e('fixed','P',k,f)],{value:16,max:16,verdict:'PASS'})}assert.equal(r.current[e('external','WP0')].value,32);assert.equal(r.checked,'FAIL')});
 test('C1-03',()=>{const r=inspect(mutate(m=>m.connections.Duplicate=clone(m.connections.E1)));assert.deepEqual(r.current,inspect(F).current)});
 test('C1-04',()=>{const r=inspect(mutate(m=>{m.scenarios.M1.injectionsMa.SP.value=16000;m.scenarios.M1.injectionsMa.SN.value=-16000;m.scenarios.M1.injectionsMa.H2P.value=0;m.scenarios.M1.injectionsMa.H2N.value=0}));assert.deepEqual(r.current[e('fixed','P','M','F0')],{value:16,max:25,verdict:'PASS'});assert.equal(r.checked,'PASS')});
 test('C1-05',()=>{const r=inspect(mutate(m=>{m.scenarios.M1.voltages.VM.valueV=-65;m.moduleTypes.Cross.fixed.F0.limits=null}));assert.deepEqual(r.voltage[e('insulation','P','M','D1')],{value:-65,max:60,verdict:'FAIL'});assert.equal(r.current[e('fixed','P','M','F0')].verdict,'UNKNOWN');assert.equal(r.checked,'FAIL')});
 test('C1-06',()=>{const r=inspect(mutate(m=>m.scenarios.M1.profile=null));assert.equal(r.checked,'UNKNOWN');assert.equal(r.current[e('fixed','P','M','F0')].value,32)});
 test('C1-07',()=>{const r=inspect(mutate(m=>m.scenarios.M1.injectionsMa.H2P.value=null));assert.equal(r.current[e('fixed','P','M','F0')].verdict,'UNKNOWN');assert.equal(r.relations.E1.verdict,'PASS')});
 test('C1-08',()=>{const r=inspect(mutate(m=>m.scenarios.M1.injectionsMa.SP.value=31000));assert.ok(r.balances.includes('FAIL'));assert.equal(r.current[e('fixed','P','M','F0')].value,null)});
 test('C1-09',()=>{const r=inspect(mutate(m=>m.conductors.Parallel={type:'Cu4',ends:[['S','BAT+'],['P','pIn']]}));assert.equal(r.relations.E1.verdict,'PASS');assert.equal(r.current[e('fixed','P','M','F0')].verdict,'FAIL');assert.equal(r.current[e('external','WP0')].verdict,'UNKNOWN');assert.equal(r.current[e('external','Parallel')].verdict,'UNKNOWN');assert.ok(r.relations.E1.wires.some(x=>key(x)===e('external','Parallel')))});
 test('C1-10',()=>{const r=inspect(mutate(m=>m.conductors.WP2.ends[1]=null));assert.equal(r.relations.E2.verdict,'UNKNOWN');assert.equal(r.current[e('external','WP0')].verdict,'UNKNOWN');assert.deepEqual(r.current[e('external','WP2')],{value:null,max:40,verdict:'UNKNOWN'});assert.deepEqual(r.reverse[e('external','WP2')],[]);assert.equal(r.separation.PN,'UNKNOWN')});
 test('C1-11',()=>{bad(()=>inspect(mutate(m=>m.conductors.WN0.core=['C0','p'])),/CORE_COLLISION/);bad(()=>inspect(mutate(m=>m.conductors.WN0.core=['C0','absent'])),/REFERENCE absent/);bad(()=>inspect(mutate(m=>m.conductors.WN0.type='Cu4')),/CONDUCTOR_TYPE/)});
 test('C1-12',()=>{bad(()=>inspect(mutate(m=>m.moduleTypes.Cross.parts={X:{type:'Cabinet'}})),/TYPE_CYCLE/);bad(()=>inspect(mutate(m=>m.moduleTypes.Cabinet.bindings.pIn.target=['M','missing'])),/REFERENCE missing/);bad(()=>inspect(mutate(m=>m.connections.E1.ends[0]=['P','absent','p'])),/SCOPE/)});
 test('C1-13',()=>{const r=inspect(F),a=mutate(m=>m.physical.cableRoutes.C0.pointsMm=[[0,0,0],[1000,0,0]]);assert.equal(r.lengths.C0,7);assert.equal(inspect(a).lengths.C0,1);assert.equal(a.cables.C0.lengthM,12);assert.deepEqual(inspect(a).current,r.current);assert.deepEqual(inspect(a).relations,r.relations)});
 test('C1-14',()=>{bad(()=>inspect(mutate(m=>m.physical.placements.MN.startUm=34999)),/RAIL_COLLISION/);bad(()=>inspect(mutate(m=>m.physical.placements.MN.startUm=100000)),/RAIL_BOUNDS/);bad(()=>inspect(mutate(m=>m.physical.placements.MN.node=['P','missing'])),/SCOPE/)});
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
 test('C1-26',()=>{const r=inspect(mutate(m=>{m.scenarios.M1.injectionsMa.SP.value=16000;m.scenarios.M1.injectionsMa.SN.value=-16000;m.scenarios.M1.injectionsMa.H2P.value=0;m.scenarios.M1.injectionsMa.H2N.value=0;delete m.scenarios.M1.voltages.VM}));assert.equal(r.voltage[e('insulation','P','M','D1')].verdict,'UNKNOWN');assert.equal(r.checked,'UNKNOWN')});
 assert.equal(n,26);console.log('B2c.1 26/26 PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
