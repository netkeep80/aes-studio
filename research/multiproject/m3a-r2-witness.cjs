'use strict';
// Research assertions only. No product import/export, graph solver, schema
// admission, code path in Studio, or replacement of HTML_DBMS primitives.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../..'),db=require(path.resolve(process.argv[2],'src/core-node.cjs'));
const {address,addressParts,byId,dict,shape,str,validatePorts,checkTerminals,terminalFor,checkModel,newProject}=
 new Function(['model.js','engineering.js'].map(f=>fs.readFileSync(path.join(root,'designer',f),'utf8')).join('\n')+
 '\nreturn {address,addressParts,byId,dict,shape,str,validatePorts,checkTerminals,terminalFor,checkModel,newProject};')();
const own=Object.hasOwn, entries=Object.entries, copy=x=>db.parseJson(JSON.stringify(x));
const fail=code=>{throw Error(code)}, must=(v,code)=>{if(!v)fail(code)};
const get=(m,k)=>{must(dict(m)&&own(m,k),'REFERENCE '+k);return byId(m,k)};
const key=k=>str(k,80)&&!/[\u0000-\u001f\u007f]/.test(k);
const rootKey=k=>/^[a-zA-Z0-9_-]{1,80}$/.test(k);
function map(m,what,nonempty=false){must(dict(m)&&(!nonempty||Object.keys(m).length>0),'MAP '+what);for(const k of Object.keys(m))must(key(k),'KEY '+what);return m;}
const opt=(o,k)=>own(o,k)?map(o[k],k,true):{};
const optAddressMap=(o,k)=>{if(!own(o,k))return {};must(dict(o[k])&&Object.keys(o[k]).length>0,'MAP '+k);return o[k]};
// Budget values used only for the witness. Not a new product quota.
const cap={occurrences:3000,terminals:65536,incidences:65536,relations:65536,parameters:65536,depth:16};
const countKeys=['occurrences','terminals','incidences','relations','parameters'];
const emptyStats=()=>Object.fromEntries([...countKeys,'depth'].map(k=>[k,0]));
function tokens(s){must(typeof s==='string','ADDRESS');const ts=addressParts(s);must(address(...ts)===s,'ADDRESS');return ts}
function decOccurrence(types,tid,ts){
 let t=get(types,tid);
 for(let i=0;i<ts.length;i+=2){
  must(ts[i]==='parts'&&key(ts[i+1]),'OCCURRENCE');
  t=get(types,get(t.parts||{},ts[i+1]).type);
 }
 return t;
}
function relativeTerminal(types,tid,s,depth){
 const ts=tokens(s);must(ts.length>=2&&ts.length%2===0&&ts.at(-2)==='terminals'&&key(ts.at(-1)),'TERMINAL');
 const parts=ts.slice(0,-2);must(depth.includes(parts.length/2),'OWNERSHIP');
 const type=decOccurrence(types,tid,parts),terminal=get(type.terminals,ts.at(-1));
 return {type,terminal};
}
function rootOccurrence(p,s,ending=null){
 const ts=tokens(s);
 must(ts[0]==='nodes'&&rootKey(ts[1])&&ts.length>=2,'ROOT');
 if(ending){must(ts.length>=4&&ts.at(-2)===ending&&key(ts.at(-1)),'TARGET '+ending)}
 const stop=ending?ts.length-2:ts.length;
 must((stop-2)%2===0,'OCCURRENCE');
 const node=get(p.nodes,ts[1]),type=decOccurrence(p.moduleTypes,node.type,ts.slice(2,stop));
 return {type,ts:ts.slice(0,stop),target:ending?get(get(type,ending),ts.at(-1)):null};
}
function domain(d){
 shape(d,['quantity','unit','min','max','default','nullable','source']);
 must(str(d.quantity,80)&&str(d.unit,40)&&str(d.source,160)&&typeof d.nullable==='boolean'&&db.validNumber(d.min)&&db.validNumber(d.max)&&d.min<=d.max,'DOMAIN');
 value(d,d.default);
}
function value(d,v){must(v===null?d.nullable:db.validNumber(v)&&d.min<=v&&v<=d.max,'VALUE');return v}
function binding(parent,child,assignment){
 if(!dict(assignment)){value(child,assignment);return;}
 shape(assignment,['from']);const ts=tokens(assignment.from);
 must(ts.length===2&&ts[0]==='parameters'&&key(ts[1]),'PARAMETER SCOPE');
 const d=get(parent.parameters||{},ts[1]);
 must(d.quantity===child.quantity&&d.unit===child.unit&&d.min>=child.min&&d.max<=child.max&&(!d.nullable||child.nullable),'PARAMETER DOMAIN');
}
function parameter(p,ts,name){
 const {type}=rootOccurrence(p,address(...ts)),d=get(type.parameters||{},name);
 const overrides=byId(p.overrides||{},address(...ts));
 if(overrides&&own(overrides,name))return value(d,overrides[name]);
 if(ts.length>2){
  const pt=ts.slice(0,-2),parent=rootOccurrence(p,address(...pt)).type;
  const assignment=get(parent.parts,ts.at(-1)).parameters||{};
  if(own(assignment,name)){
   const v=assignment[name];return dict(v)?value(d,parameter(p,pt,tokens(v.from)[1])):value(d,v);
  }
 }
 return d.default;
}
// Acyclic type order, not a physical connectivity traversal. The temporary
// dependency sets are derived from parts, never stored or given IDs.
function topo(types){
 const ids=Object.keys(types).sort(),waiting=new Map(),parents=new Map(ids.map(k=>[k,[]]));
 for(const id of ids){
  const deps=new Set(Object.values(types[id].parts||{}).map(v=>v.type));waiting.set(id,deps.size);
  for(const dep of deps){get(types,dep);parents.get(dep).push(id)}
 }
 const order=ids.filter(k=>waiting.get(k)===0);
 for(let i=0;i<order.length;i++)for(const p of parents.get(order[i])){
  waiting.set(p,waiting.get(p)-1);if(waiting.get(p)===0)order.push(p);
 }
 must(order.length===ids.length,'TYPE_CYCLE');return order;
}
function closure(types,order,roots){
 const pending=[...roots],seen=new Set();
 while(pending.length){const id=pending.pop();if(seen.has(id))continue;seen.add(id);
  for(const part of Object.values(get(types,id).parts||{}))pending.push(part.type);
 }
 return order.filter(k=>seen.has(k));
}
function add(a,b,budget,child=false){
 // Saturate at cap+1, so a compact exponentially expanding DAG never
 // allocates an expanded graph or forms unsafe integer cardinalities.
 for(const k of countKeys)a[k]=Math.min(budget[k]+1,a[k]+b[k]);
 a.depth=Math.max(a.depth,b.depth+Number(child));return a;
}
function bounded(x,budget){for(const k of [...countKeys,'depth'])must(x[k]<=budget[k],'RESOURCE '+k)}
function validate(p,budget=cap){
 db.assertJson(p);shape(p,['moduleTypes','nodes'],['overrides']);map(p.moduleTypes,'moduleTypes');map(p.nodes,'nodes');
 for(const k of Object.keys(p.nodes))must(rootKey(k),'ROOT KEY');
 for(const [id,t] of entries(p.moduleTypes)){
  shape(t,['ports','terminals'],['parts','fixed','bindings','wires','parameters']);
  // The actual AES/5 port and terminal validators operate on a custom-node
  // interface. Supply only that ephemeral interface, no format conversion.
  validatePorts({kind:'custom',ports:t.ports});checkTerminals({kind:'custom',ports:t.ports,terminals:t.terminals});
  for(const [name,d] of entries(opt(t,'parameters')))domain(d);
  for(const [k,v] of entries(opt(t,'parts'))){shape(v,['type'],['parameters']);must(key(v.type),'TYPE KEY');get(p.moduleTypes,v.type);opt(v,'parameters')}
  for(const field of ['fixed','bindings','wires'])opt(t,field);
 }
 const order=topo(p.moduleTypes),stats=new Map();
 for(const id of order){
  const t=get(p.moduleTypes,id),s=emptyStats();
  s.occurrences=1;s.terminals=Object.keys(t.terminals).length;
  s.incidences=Object.values(t.terminals).reduce((n,v)=>n+Object.keys(v.ports).length,0);
  s.parameters=Object.keys(t.parameters||{}).length;
  for(const [k,v] of entries(t.fixed||{})){
   shape(v,['a','b']);relativeTerminal(p.moduleTypes,id,v.a,[0]);relativeTerminal(p.moduleTypes,id,v.b,[0]);
   must(v.a!==v.b,'SELF FIXED');s.relations++;
  }
  for(const [k,v] of entries(t.bindings||{})){
   get(t.terminals,k);
   must(dict(v)&&Object.keys(v).length>0,'BINDING SET');
   for(const [target,yes] of entries(v)){must(yes===true,'BINDING MEMBER');relativeTerminal(p.moduleTypes,id,target,[1]);s.relations++}
  }
  for(const [k,v] of entries(t.wires||{})){
   shape(v,['a','b']);relativeTerminal(p.moduleTypes,id,v.a,[0,1]);relativeTerminal(p.moduleTypes,id,v.b,[0,1]);
   must(v.a!==v.b,'SELF WIRE');s.relations++;
  }
  for(const part of Object.values(t.parts||{})){
   const child=get(p.moduleTypes,part.type);
   for(const [k,v] of entries(part.parameters||{}))binding(t,get(child.parameters||{},k),v);
   add(s,stats.get(part.type),budget,true);
  }
  bounded(s,budget);stats.set(id,s);
 }
 const total=emptyStats();
 for(const node of Object.values(p.nodes)){shape(node,['type']);must(key(node.type),'TYPE KEY');get(p.moduleTypes,node.type);add(total,stats.get(node.type),budget)}
 bounded(total,budget);
 for(const [k,vs] of entries(optAddressMap(p,'overrides'))){
  const {type}=rootOccurrence(p,k);
  for(const [name,v] of entries(map(vs,'override values',true)))value(get(type.parameters||{},name),v);
 }
 return {order,total,stats};
}
const port={label:'P',medium:'DC',dir:'both'};
const term=(ports={})=>({ports,entry:null});
const quantity=(def=80,nullable=true,min=0,max=100,unit='degC')=>({quantity:'temperature',unit,min,max,default:def,nullable,source:'synthetic test'});
const leaf=()=>({ports:{p:port,q:port,unknown:port},terminals:{a:term({p:true,q:true}),b:term({p:true})},parameters:{temperature:quantity()}});
const base=()=>{
 const Leaf=leaf(),Twin={ports:{p:port},terminals:{a:term({p:true}),b:term({p:true})},parameters:{temperature:quantity(70,true,0,95)},
  parts:{K:{type:'Leaf',parameters:{temperature:{from:'/parameters/temperature'}}},R:{type:'Leaf',parameters:{temperature:75}}},
  bindings:{a:{'/parts/K/terminals/a':true,'/parts/R/terminals/a':true}},
  wires:{W:{a:'/parts/K/terminals/b',b:'/parts/R/terminals/b'}}};
 const Pack={ports:{p:port},terminals:{a:term({p:true})},parameters:{temperature:quantity(80,true,0,90)},
  parts:{M:{type:'Twin',parameters:{temperature:{from:'/parameters/temperature'}}}},bindings:{a:{'/parts/M/terminals/a':true}}};
 return copy({moduleTypes:{Leaf,Twin,Pack,Unused:{ports:{},terminals:{}}},nodes:{P:{type:'Pack'},Q:{type:'Pack'}},
  overrides:{'/nodes/P':{temperature:85},'/nodes/P/parts/M/parts/K':{temperature:null}}});
};
const mutate=(fn,p=base())=>{const x=copy(p);fn(x);return x},bad=(fn,re)=>assert.throws(fn,re);
let groups=0;function test(label,fn){fn();console.log('M3AR2-'+String(++groups).padStart(2,'0'),label,'PASS')}
function expectReject(label,fn,re){test(label,()=>bad(()=>validate(mutate(fn)),re))}
function reverse(x){return dict(x)?Object.fromEntries(entries(x).reverse().map(([k,v])=>[k,reverse(v)])):x}
const pathOf=(...parts)=>address(...parts);
const pK='/nodes/P/parts/M/parts/K',pR='/nodes/P/parts/M/parts/R',qK='/nodes/Q/parts/M/parts/K';
async function run(){
 const p=base(),v=validate(p);
 test('typed local DAG and exact cardinalities',()=>{
  assert.deepEqual(v.total,{occurrences:8,terminals:14,incidences:18,relations:8,parameters:8,depth:2});
  assert.deepEqual(v.stats.get('Leaf'),{occurrences:1,terminals:2,incidences:3,relations:0,parameters:1,depth:0});
  assert.deepEqual(closure(p.moduleTypes,v.order,['Pack']),v.order.filter(k=>k!=='Unused'));
  assert(v.order.includes('Unused'));assert.deepEqual(validate(reverse(p)).order,v.order);
  assert.deepEqual(validate(reverse(p)).total,v.total);
 });
 test('native terminal incidence; functional ports not terminals',()=>{
  const t={...p.moduleTypes.Leaf,kind:'custom'};
  assert.equal(terminalFor(t,'p','a'),t.terminals.a);assert.equal(terminalFor(t,'p','b'),t.terminals.b);
  assert.equal(terminalFor(t,'q','a'),t.terminals.a);bad(()=>terminalFor(t,'q','b'));
  assert.deepEqual(Object.keys(t.terminals).filter(k=>own(t.terminals[k].ports,'unknown')),[]);
  assert.equal(rootOccurrence(p,pK+'/terminals/a','terminals').target,p.moduleTypes.Leaf.terminals.a);
  assert.equal(rootOccurrence(p,pK+'/ports/p','ports').target,p.moduleTypes.Leaf.ports.p);
  const wP='/nodes/P/parts/M/wires/W',wQ='/nodes/Q/parts/M/wires/W';
  const ownedP=rootOccurrence(p,wP,'wires'),ownedQ=rootOccurrence(p,wQ,'wires');
  assert.equal(ownedP.target,ownedQ.target);assert.notDeepEqual(ownedP.ts,ownedQ.ts);assert.notEqual(wP,wQ);
  bad(()=>rootOccurrence(p,pK+'/ports/p','terminals'),/TARGET/);
 });
 test('independent default, explicit binding, literal, override and unknown',()=>{
  const at=(s,x=p)=>parameter(x,tokens(s),'temperature');
  assert.equal(at(pK),null);assert.equal(at(pR),75);assert.equal(at(qK),80);
  const x=mutate(m=>delete m.overrides[pK]);validate(x);assert.equal(at(pK,x),85);
  const y=mutate(m=>{m.overrides['/nodes/P'].temperature=null;delete m.overrides[pK]});validate(y);assert.equal(at(pK,y),null);
  const z=mutate(m=>{delete m.overrides[pK];m.overrides[pR]={temperature:0}});validate(z);assert.equal(at(pR,z),0);
  const w=mutate(m=>delete m.moduleTypes.Twin.parts.K.parameters);validate(w);assert.equal(at(qK,w),80);
  const mid=mutate(m=>{delete m.overrides[pK];m.overrides['/nodes/P/parts/M']={temperature:17}});validate(mid);assert.equal(at(pK,mid),17);assert.equal(at(pR,mid),75);assert.equal(at(qK,mid),80);
  const independent=mutate(m=>{delete m.moduleTypes.Twin.parts.K.parameters;m.overrides['/nodes/Q']={temperature:12}});
  validate(independent);assert.equal(at(qK,independent),80);
 });
 test('canonical relative scoping, reserved names and slash boundaries',()=>{
  const t=leaf(),m={moduleTypes:{Leaf:t,Nest:{ports:{},terminals:{},parts:{b:{type:'Leaf'}}},
   Top:{ports:{},terminals:{},parts:Object.fromEntries([['a/b',{type:'Leaf'}],['a',{type:'Nest'}],['__proto__',{type:'Leaf'}],['~',{type:'Leaf'}]])}},
   nodes:{P:{type:'Top'}},overrides:{[pathOf('nodes','P','parts','a/b')]:{temperature:1},[pathOf('nodes','P','parts','a','parts','b')]:{temperature:2},
    [pathOf('nodes','P','parts','__proto__')]:{temperature:3},[pathOf('nodes','P','parts','~')]:{temperature:4}}};
  validate(m);for(const [k,n] of entries(m.overrides))assert.equal(parameter(m,tokens(k),'temperature'),n.temperature);
  bad(()=>rootOccurrence(m,'/nodes/P/parts/constructor'),/REFERENCE/);
 });
 test('own special definition and parameter keys, no inherited lookup',()=>{
  const t=leaf();t.parameters=Object.fromEntries([['a/b',quantity(2)],['__proto__',quantity(3)]]);
  const m={moduleTypes:Object.fromEntries([['__proto__',t],['Top',{ports:{},terminals:{},parameters:{'a/b':quantity(4)},parts:{K:{type:'__proto__',parameters:{'a/b':{from:'/parameters/a~1b'}}}}}]]),
   nodes:{P:{type:'Top'}},overrides:{'/nodes/P/parts/K':Object.fromEntries([['__proto__',5]])}};
  validate(m);assert.equal(parameter(m,tokens('/nodes/P/parts/K'),'a/b'),4);
  assert.equal(parameter(m,tokens('/nodes/P/parts/K'),'__proto__'),5);
  bad(()=>parameter(m,tokens('/nodes/P/parts/K'),'constructor'),/REFERENCE/);
 });
 expectReject('unknown type in unused definition',m=>m.moduleTypes.Unused.parts={K:{type:'missing'}},/REFERENCE/);
 expectReject('unused recursive type',m=>m.moduleTypes.Unused.parts={K:{type:'Unused'}},/TYPE_CYCLE/);
 expectReject('cycle between definitions',m=>m.moduleTypes.Leaf.parts={K:{type:'Pack'}},/TYPE_CYCLE/);
 expectReject('duplicate identity field',m=>m.moduleTypes.Leaf.id='Leaf');
 expectReject('rank forbidden on unordered parts',m=>m.moduleTypes.Twin.parts.K.rank=0);
 expectReject('array masquerading as KVM',m=>m.moduleTypes.Twin.parts=[{type:'Leaf'}],/MAP/);
 expectReject('empty optional map not canonical',m=>m.moduleTypes.Unused.parts={},/MAP/);
 expectReject('empty key',m=>m.moduleTypes.Twin.parts['']={type:'Leaf'},/KEY/);
 expectReject('native root-key policy preserved',m=>m.nodes['a/b']={type:'Leaf'},/ROOT KEY/);
 expectReject('terminal incidence must be true',m=>m.moduleTypes.Leaf.terminals.a.ports.p=false);
 expectReject('undeclared port',m=>m.moduleTypes.Leaf.terminals.a.ports.absent=true);
 expectReject('bad binding set membership',m=>m.moduleTypes.Twin.bindings.a['/parts/K/terminals/a']=false,/BINDING MEMBER/);
 expectReject('binding missing owner terminal',m=>m.moduleTypes.Twin.bindings.absent=m.moduleTypes.Twin.bindings.a,/REFERENCE/);
 expectReject('binding cannot skip an ownership boundary',m=>m.moduleTypes.Pack.bindings.a={'/parts/M/parts/K/terminals/a':true},/OWNERSHIP/);
 expectReject('binding cannot point to functional port',m=>m.moduleTypes.Twin.bindings.a={'/parts/K/ports/p':true},/TERMINAL/);
 expectReject('wire endpoint absent',m=>m.moduleTypes.Twin.wires.W.a='/parts/K/terminals/missing',/REFERENCE/);
 expectReject('wire cannot skip a child boundary',m=>m.moduleTypes.Pack.wires={W:{a:'/terminals/a',b:'/parts/M/parts/K/terminals/a'}},/OWNERSHIP/);
 expectReject('wire cannot escape local owner',m=>m.moduleTypes.Twin.wires.W.a='/nodes/Q/terminals/a',/OCCURRENCE|OWNERSHIP/);
 expectReject('wire cannot be a self-loop',m=>m.moduleTypes.Twin.wires.W.a=m.moduleTypes.Twin.wires.W.b,/SELF WIRE/);
 expectReject('malformed escaped target',m=>m.moduleTypes.Twin.wires.W.a='/parts/K~2/terminals/a');
 expectReject('fixed relation must stay on owner',m=>m.moduleTypes.Twin.fixed={F:{a:'/parts/K/terminals/a',b:'/terminals/b'}},/OWNERSHIP/);
 test('declared fixed relation on owner and distinct parallel physical wires',()=>{
  const x=mutate(m=>{m.moduleTypes.Leaf.fixed={F:{a:'/terminals/a',b:'/terminals/b'}};m.moduleTypes.Twin.wires.W2=copy(m.moduleTypes.Twin.wires.W)});
  assert.equal(validate(x).total.relations,14);
 });
 test('named local wires: owner-to-child, owner-to-owner and same-child endpoints',()=>{
  const x=mutate(m=>{
   m.moduleTypes.Twin.wires.WA={a:'/terminals/a',b:'/parts/K/terminals/a'};
   m.moduleTypes.Twin.wires.WB={a:'/terminals/a',b:'/terminals/b'};
   m.moduleTypes.Twin.wires.WC={a:'/parts/K/terminals/a',b:'/parts/K/terminals/b'};
  });assert.equal(validate(x).total.relations,14);
 });
 test('explicit conductive cycle is not a type cycle; no topology inferred',()=>{
  const cycle={moduleTypes:{Leaf:{ports:{},terminals:{a:term(),b:term(),c:term()},fixed:{
   X:{a:'/terminals/a',b:'/terminals/b'},Y:{a:'/terminals/b',b:'/terminals/c'},Z:{a:'/terminals/c',b:'/terminals/a'}}}},nodes:{P:{type:'Leaf'},Q:{type:'Leaf'}}};
  assert.equal(validate(cycle).total.relations,6);
  delete cycle.moduleTypes.Leaf.fixed;assert.equal(validate(cycle).total.relations,0);
  const x=mutate(m=>{delete m.moduleTypes.Twin.wires;delete m.moduleTypes.Twin.bindings;delete m.moduleTypes.Pack.bindings});
  assert.equal(validate(x).total.relations,0);assert.equal(validate(x).total.occurrences,8);
 });
 expectReject('unknown parameter name',m=>m.overrides[pK]={bad:1},/REFERENCE/);
 expectReject('override target must be an occurrence',m=>m.overrides[pK+'/terminals/a']={temperature:1},/OCCURRENCE/);
 expectReject('override of missing occurrence',m=>m.overrides['/nodes/P/parts/absent']={temperature:1},/REFERENCE/);
 expectReject('parameter outside domain',m=>m.overrides[pK]={temperature:101},/VALUE/);
 expectReject('unknown is not allowed in nonnullable domain',m=>{m.moduleTypes.Leaf.parameters.temperature.nullable=false},/PARAMETER DOMAIN|VALUE/);
 test('explicit unknown rejected independently of parameter alias rules',()=>{
  const x={moduleTypes:{Leaf:leaf()},nodes:{P:{type:'Leaf'}},overrides:{'/nodes/P':{temperature:null}}};
  x.moduleTypes.Leaf.parameters.temperature.nullable=false;bad(()=>validate(x),/VALUE/);
 });
 expectReject('quantity mismatch is not repaired by identical unit',m=>m.moduleTypes.Twin.parameters.temperature.quantity='other',/PARAMETER DOMAIN/);
 expectReject('reversed parameter bounds',m=>{m.moduleTypes.Unused.parameters={t:quantity(0,true,10,0)}},/DOMAIN/);
 expectReject('cross-unit binding forbidden',m=>m.moduleTypes.Twin.parameters.temperature.unit='K',/PARAMETER DOMAIN/);
 expectReject('source-domain must fit target domain',m=>m.moduleTypes.Twin.parameters.temperature.max=101,/PARAMETER DOMAIN/);
 expectReject('parameter binding cannot reference another occurrence',m=>m.moduleTypes.Twin.parts.K.parameters.temperature={from:'/nodes/Q/parameters/temperature'},/PARAMETER SCOPE/);
 expectReject('arbitrary expression is not accepted',m=>m.moduleTypes.Twin.parts.K.parameters.temperature={op:'add',value:1});
 expectReject('unit cannot be overridden per occurrence',m=>m.overrides[pK]={temperature:{value:1,unit:'K'}},/VALUE/);
 expectReject('default cannot exceed declared range',m=>m.moduleTypes.Leaf.parameters.temperature.default=101,/VALUE/);
 test('strict native JSON including duplicate escaped keys, number range and scalars',()=>{
  for(const raw of ['{"a":1,"\\u0061":2}','{"n":1e400}','{"n":9007199254740993}','{"n":-0}','{"n":1e-400}','{"s":"\\ud800"}'])bad(()=>db.parseJson(raw));
 });
 test('native value gate rejects non-JSON and negative zero directly',()=>{
  for(const n of [Infinity,NaN,-0,9007199254740992,undefined]){
   const x=base();x.overrides[pK].temperature=n;bad(()=>validate(x));
  }
 });
 test('exact finite graph corpus: every directed graph on 3 types',()=>{
  let acyclic=0,cyclic=0;const keys=['A','B','C'];
  for(let mask=0;mask<512;mask++){
   const adj=keys.map((_,i)=>keys.map((_,j)=>!!(mask&(1<<(3*i+j)))));
   const reach=adj.map(row=>[...row]); // independent finite cycle oracle
   for(let k=0;k<3;k++)for(let i=0;i<3;i++)for(let j=0;j<3;j++)reach[i][j]||=reach[i][k]&&reach[k][j];
   const types=Object.fromEntries(keys.map((k,i)=>{const parts=Object.fromEntries(keys.filter((_,j)=>adj[i][j]).map(t=>[t,{type:t}]));
    return [k,{ports:{},terminals:{},...(Object.keys(parts).length?{parts}:{})}]}));
   const model={moduleTypes:types,nodes:{P:{type:'A'}}};
   if(keys.some((_,i)=>reach[i][i])){bad(()=>validate(model),/TYPE_CYCLE/);cyclic++}
   else{const oracle=i=>1+keys.reduce((s,_,j)=>s+(adj[i][j]?oracle(j):0),0);assert.equal(validate(model).total.occurrences,oracle(0));acyclic++}
  }
  assert.equal(acyclic,25);assert.equal(cyclic,487);
 });
 test('resource bounds: compact DAG expansion, depth, sum across roots',()=>{
  const mk=n=>{const types={T0:{ports:{},terminals:{}}};for(let i=1;i<=n;i++)types['T'+i]={ports:{},terminals:{},parts:{L:{type:'T'+(i-1)},R:{type:'T'+(i-1)}}};return {moduleTypes:types,nodes:{P:{type:'T'+n}}}};
  assert.equal(validate(mk(3),{...cap,occurrences:15}).total.occurrences,15);
  bad(()=>validate(mk(3),{...cap,occurrences:14}),/RESOURCE occurrences/);
  bad(()=>validate(mk(3),{...cap,depth:2}),/RESOURCE depth/);
  bad(()=>validate(mk(60)),/RESOURCE occurrences/);
  bad(()=>validate(mutate(m=>m.nodes.Q={type:'Pack'}),{...cap,occurrences:7}),/RESOURCE occurrences/);
  bad(()=>validate(p,{...cap,terminals:13}),/RESOURCE terminals/);
  bad(()=>validate(p,{...cap,incidences:17}),/RESOURCE incidences/);
  bad(()=>validate(p,{...cap,relations:7}),/RESOURCE relations/);
  bad(()=>validate(p,{...cap,parameters:7}),/RESOURCE parameters/);
 });
 test('dependency-first equality via native Patch test, not literal parent equality',()=>{
  const local=base(),source=mutate(m=>{m.moduleTypes.Leaf.parameters.temperature.default=81;m.moduleTypes.Leaf.parameters.temperature.source='Leaf Twin Pack: different provenance'});
  const same=(a,b)=>{try{db.patch(a,[{op:'test',path:'',value:b}]);return true}catch(e){if(e.code==='INVALID_PATCH'&&e.message==='Test failed')return false;throw e}};
  assert(same(local.moduleTypes.Twin,source.moduleTypes.Twin));
  assert(!same(local.moduleTypes.Leaf,source.moduleTypes.Leaf));
  const child=source.moduleTypes.Leaf;
  const twin=db.patch(source.moduleTypes.Twin,[{op:'replace',path:'/parts/K/type',value:'Leaf~1'},{op:'replace',path:'/parts/R/type',value:'Leaf~1'}]);
  const pack=db.patch(source.moduleTypes.Pack,[{op:'replace',path:'/parts/M/type',value:'Twin~1'}]);
  assert(!same(local.moduleTypes.Twin,twin));assert(!same(local.moduleTypes.Pack,pack));
  assert(same(twin,reverse(twin)));assert.equal(twin.parts.K.parameters.temperature.from,'/parameters/temperature');
  assert.equal(pack.bindings.a['/parts/M/terminals/a'],true);assert.equal(child.parameters.temperature.source,'Leaf Twin Pack: different provenance');
  const combined=copy({moduleTypes:{...local.moduleTypes,'Leaf~1':child,'Twin~1':twin,'Pack~1':pack},nodes:{P:{type:'Pack'},R:{type:'Pack~1'}}});
  validate(combined);
  assert.deepEqual(local,base());assert.equal(source.moduleTypes.Twin.parts.K.type,'Leaf');
  assert.deepEqual(new Set(closure(combined.moduleTypes,validate(combined).order,['Pack~1'])),new Set(['Leaf~1','Twin~1','Pack~1']));
 });
 test('native AES/5 validation unchanged; research grammar not admitted',()=>{
  const n=newProject('baseline');checkModel(n);bad(()=>checkModel(p));bad(()=>checkModel({...n,moduleTypes:p.moduleTypes}));
 });
 const initial={entry:null,settings:{theme:'dark'},library:{Existing:{kind:'test'}},projects:{peer:newProject('peer')}};
 const s=db.newStore(),head=db.commit(s,(await db.genesis(s,initial)).stage),old=db.snapshot(s);
 const ops=[{op:'test',path:'/projects',value:initial.projects},{op:'add',path:address('projects','new/~'),value:p}];
 validate(p);const staged=await db.preparePatch(s,head,ops);db.cancel(staged.stage);
 test('native cancel leaves exact history',()=>assert.deepEqual(db.snapshot(s),old));
 const h=db.commit(s,(await db.preparePatch(s,head,ops)).stage),expected={...initial,projects:{...initial.projects,'new/~':p}},after=db.snapshot(s);
 const cold=db.adoptStore(after);assert.equal((await db.openDatabase(cold,h)).status,'complete');
 test('opaque native transaction and cold read exact, append only',()=>{
  assert.deepEqual(db.readState(s,h),expected);assert.deepEqual(db.readState(cold,h),expected);
  assert.equal(Object.keys(after.records).length,Object.keys(old.records).length+1);
  for(const [k,v] of entries(old.records))assert.equal(after.records[k],v);
 });
 await assert.rejects(db.preparePatch(cold,h,ops));
 test('stale test refuses occupied key without history change',()=>assert.deepEqual(db.snapshot(cold),after));
 console.log('M3-A R2',groups+' groups PASS; finite type corpus 512 (25 DAG,487 cycles)');
}
run().catch(e=>{console.error(e);process.exitCode=1});
