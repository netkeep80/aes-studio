"use strict";
const A=require("./f2a-sparse.cjs")(), B=require("./f2b-adapter.cjs")(), C=require("./control-adapter.cjs")();
const assert=require("node:assert/strict");
const clone=x=>JSON.parse(JSON.stringify(x));
const own=(o,k)=>o!=null&&Object.hasOwn(o,k);
const key=x=>JSON.stringify(x);
const entries=o=>Object.entries(o||{});
const fail=x=>{throw Error(x)};
function fixture(){
 const m=clone(B.doc), t=m.moduleTypes;
 t.contact.inputs={cmd:[true,false]};
 t.contact.rules={on:{when:{cmd:true},set:"on"},off:{when:{cmd:false},set:"off"}};
 t.contact.outputs={value:{state:true}};
 t.ats.inputs={power:[true,false],aux:[true,false]};
 t.ats.parts.K.bind={cmd:["in","power"]};
 t.ats.parts.R.bind={cmd:["in","aux"]};
 t.ats.outputs={aux:{child:["R","value"]}};
 t.cabinet.inputs={power:[true,false],aux:[true,false]};
 t.cabinet.parts.SA.bind={power:["in","power"],aux:["in","aux"]};
 t.cabinet.outputs={aux:{child:["SA","aux"]}};
 m.signals={power:[true,false],aux:[true,false]};
 m.nodes.P.bind={power:["external","power"],aux:["external","aux"]};
 m.scenarios.normal.inputs={power:true,aux:false};
 m.scenarios.normal.states.P.SA.R="off";
 // Explicit sample of a conductor internal to a field-built assembly.
 return m;
}
function validate(m){
 // Validate the canonical sparse state directly, after structural type checks.
 const base=A.validate(m);
 B.validateTypeAliases(m.moduleTypes);
 const routes=B.validatePhysical(m);
 // Physical mounting of a purchased unit is not independent mounting of its
 // internal logical model. An independently rail-mounted ancestor cannot
 // contain another independent placement in this limited DIN profile.
 const mounted=new Map(Object.values(m.physical.placements).map(p=>[key(p.node),p]));
 for(const p of mounted.values()){
  let n=m.nodes[p.node[0]],t=m.moduleTypes[n.type];
  for(let j=1;j<p.node.length;j++){
   const ancestor=mounted.get(key(p.node.slice(0,j)));
   if(n.supply==="unit"||n.supply==="none"||ancestor?.rail!==undefined)fail("NESTED_PLACEMENT");
   n=t.parts[p.node[j]];t=m.moduleTypes[n.type];
  }
 }
 const bom=B.bom(m);
 // New scoped checks: extension dimensions, labels and supply enum on every
 // declared part, including parts below purchased units.
 const supply=n=>{if(own(n,"supply")&&n.supply!==null&&!["unit","assembly","none"].includes(n.supply))fail("SUPPLY")};
 for(const n of Object.values(m.nodes))supply(n);
 for(const t of Object.values(m.moduleTypes)){
  if(own(t,"widthUm")&&(!Number.isSafeInteger(t.widthUm)||t.widthUm<=0))fail("WIDTH");
  for(const p of Object.values(t.parts||{}))supply(p);
  for(const p of Object.values(t.terminals))if(own(p,"label")&&typeof p.label!=="string")fail("LABEL");
 }
 for(const c of Object.values(m.cables)){
  if(own(c,"label")&&typeof c.label!=="string")fail("LABEL");
  for(const p of Object.values(c.cores))if(own(p,"label")&&typeof p.label!=="string")fail("LABEL");
 }
 // Only assembly-internal wires are separate procurement items here; units and
 // omitted/unknown supply boundaries do not recursively count their internals.
 const internal=[];
 function visit(path,n){
  if(n.supply!=="assembly")return;
  const t=m.moduleTypes[n.type];
  for(const id of Object.keys(t.wires||{}))internal.push({path:[...path,id],lengthM:null});
  for(const [id,p] of entries(t.parts))visit([...path,id],p);
 }
 for(const [id,n] of entries(m.nodes))visit([id],n);
 return {base,routes,bom,internal};
}
function graph(m,states,omit){
 const v=new Set(),edges=new Map();
 const pin=(p,t)=>key([...p,t]);
 function add(id,a,b){
  const k=key(id);
  if(k===omit)return;
  if(edges.has(k)||!v.has(a)||!v.has(b))fail("BAD_EDGE");
  edges.set(k,{id,a,b});
 }
 function walk(path,t,s){
  for(const p of Object.keys(t.terminals))v.add(pin(path,p));
  for(const [id,[a,b]] of entries(t.fixed))add(["fixed",...path,id],pin(path,a),pin(path,b));
  if(t.states){
   if(s==null)fail("INCOMPLETE_STATE");
   for(const [id,[a,b]] of entries(t.states[s].conduct))add(["state",...path,id],pin(path,a),pin(path,b));
  }
  for(const [id,n] of entries(t.parts))walk([...path,id],m.moduleTypes[n.type],s?.[id]);
  const endpoint=([n,p])=>pin([...path,n],p);
  for(const [p,r] of entries(t.bindings))add(["binding",...path,p],pin(path,p),endpoint(r));
  for(const [id,[a,b]] of entries(t.wires))add(["internal",...path,id],endpoint(a),endpoint(b));
 }
 for(const [id,n] of entries(m.nodes))walk([id],m.moduleTypes[n.type],states[id]);
 for(const [id,w] of entries(m.conductors))if(w.ends.every(x=>x!==null))add(["conductor",id],key(w.ends[0]),key(w.ends[1]));
 const adj=new Map([...v].map(x=>[x,[]]));
 for(const [k,e] of edges){adj.get(e.a).push([e.b,k]);adj.get(e.b).push([e.a,k])}
 function path(a,b){
  a=key(a);b=key(b);if(!adj.has(a)||!adj.has(b))fail("BAD_QUERY");
  const prev=new Map([[a,null]]),q=[a];
  for(const x of q){if(x===b)break;for(const [y,k] of adj.get(x))if(!prev.has(y)){prev.set(y,[x,k]);q.push(y)}}
  if(!prev.has(b))return null;
  const r=[];for(let x=b;x!==a;){const [p,k]=prev.get(x);r.push(edges.get(k).id);x=p}
  return r.reverse();
 }
 return {path};
}
function worlds(m,s,limit=64){
 if(own(s,"alternatives")){
  const ws=Object.values(s.alternatives);if(!ws.length)fail("EMPTY_WORLDS");if(ws.length>limit)fail("WORLD_LIMIT");
  return ws.map(w=>w.states);
 }
 const unknown=[];
 function visit(t,st,p){
  if(t.states){if(st===null)unknown.push([p,Object.keys(t.states)]);return}
  for(const [id,n] of entries(t.parts))visit(m.moduleTypes[n.type],st?.[id],[...p,id]);
 }
 for(const [id,n] of entries(m.nodes))visit(m.moduleTypes[n.type],s.states[id],[id]);
 let result=[clone(s.states)];
 for(const [p,d] of unknown){
  if(result.length*d.length>limit)fail("WORLD_LIMIT");
  result=result.flatMap(x=>d.map(value=>{const y=clone(x);let z=y;for(const k of p.slice(0,-1))z=z[k];z[p.at(-1)]=value;return y}));
 }
 return result;
}
function check(m,s,complete){
 const gs=worlds(m,s).map(x=>graph(m,x));
 // An unfinished external conductor makes a negative claim unproven.
 const closed=complete===true&&!Object.values(m.conductors).some(w=>w.ends.includes(null));
 const groups=Object.fromEntries(entries(s.nets).map(([id,n])=>[id,entries(n.terminals).flatMap(([node,pins])=>Object.keys(pins).map(p=>[node,p]))]));
 const aggregate=(values,positive)=>values.every(Boolean)?(positive||closed?"PASS":"UNKNOWN"):values.every(v=>!v)?(!positive||closed?"FAIL":"UNKNOWN"):"UNKNOWN";
 const results=Object.fromEntries(entries(groups).map(([id,p])=>[id,aggregate(gs.map(g=>p.every(x=>g.path(p[0],x)!==null)),true)]));
 const separate=Object.fromEntries(entries(s.separate).map(([id,[a,b]])=>[id,aggregate(gs.map(g=>!groups[a].some(x=>groups[b].some(y=>g.path(x,y)!==null))),false)]));
 return {results,separate};
}
function next(m,s){
 if(own(s,"alternatives"))fail("SELECT_WORLD");
 // A validated partial scenario is a valid description, not a complete step input.
 // Do not choose a value for an unknown signal or state.
 if(Object.values(s.inputs).includes(null))fail("INCOMPLETE_INPUT");
 function partial(st){return st===null||(typeof st==="object"&&Object.values(st).some(partial))}
 if(partial(s.states))fail("INCOMPLETE_STATE");
 const c=C.compile(m.moduleTypes,m.nodes),flat=C.flatten(s.states);
 const f=C.flatStep(c,flat,s.inputs),states=clone(s.states);
 for(const [p,value] of entries(f)){const path=JSON.parse(p);let o=states;for(const k of path.slice(0,-1))o=o[k];o[path.at(-1)]=value}
 return {...clone(s),states};
}
function run(){
 const m=fixture(),s=m.scenarios.normal,tests=[];
 const t=(id,fn)=>{try{fn();tests.push({id,pass:true})}catch(e){tests.push({id,pass:false,error:String(e)})}};
 const eq=assert.deepStrictEqual, bad=(fn,rx)=>assert.throws(fn,rx);
 const state=(fn)=>{const a=clone(m);fn(a);return a};
 t("F01",()=>{const v=validate(m);eq(v.base,{instances:9,occupied:3});eq(v.routes.C,7);eq(v.bom.devices,{ats:1,bus:1,enclosure:1,load:2})});
 t("F02",()=>eq(check(m,s,true),{results:{L:"PASS",N:"PASS"},separate:{LN:"PASS"}}));
 t("F03",()=>{const p=graph(m,s.states).path(["S","L"],["H1","L"]);assert(p.some(x=>key(x)===key(["internal","P","feed"])));assert(p.some(x=>key(x)===key(["conductor","W1"])))});
 t("F04",()=>{const g=graph(m,s.states,key(["internal","P","feed"]));eq(g.path(["S","L"],["H1","L"]),null);eq(g.path(["S","L"],["H2","L"]),null);assert(g.path(["S","N"],["H1","N"]))});
 t("F05",()=>{const n=state(a=>a.scenarios.normal.inputs.power=false),x=next(n,n.scenarios.normal);eq(x.states.P.SA.K,"off");eq(check(n,x,true).results.L,"FAIL")});
 t("F06",()=>{const n=state(a=>a.scenarios.normal.inputs.aux=true),x=next(n,n.scenarios.normal);eq(x.states.P.SA.R,"on");eq(check(n,x,true),check(m,s,true))});
 t("F07",()=>{const n=state(a=>a.scenarios.normal.states.P.SA.K=null);validate(n);eq(check(n,n.scenarios.normal,true).results.L,"UNKNOWN")});
 t("F08",()=>{const n=state(a=>a.scenarios.normal.states.P.SA.R=null);validate(n);eq(check(n,n.scenarios.normal,true),check(m,s,true))});
 t("F09",()=>{const n=state(a=>a.conductors.W1.ends[1]=null);validate(n);eq(check(n,n.scenarios.normal,true).results.L,"UNKNOWN");eq(check(n,n.scenarios.normal,true).separate.LN,"UNKNOWN")});
 t("F10",()=>{const n=state(a=>a.conductors.short={ends:[["S","L"],["S","N"]]});validate(n);eq(check(n,n.scenarios.normal,true).separate.LN,"FAIL");eq(check(n,n.scenarios.normal,false).separate.LN,"FAIL")});
 t("F11",()=>{const n=state(a=>{a.views.schematic.symbols.S1.at=[44,99];a.physical.cableRoutes.C.pointsMm=[[0,0,0],[1000,0,0]]});const a=validate(m),b=validate(n);eq(a.bom,b.bom);eq(check(n,n.scenarios.normal,true),check(m,s,true));eq(b.routes.C,1)});
 t("F12",()=>{const v=validate(m);eq(v.internal,[{path:["P","feed"],lengthM:null}]);eq(v.bom.cables,2);eq(v.bom.freeCores,1)});
 t("F13",()=>{const n=state(a=>{a.nodes.P.supply="unit";delete a.physical.placements.M1;delete a.physical.placements.M2});eq(validate(n).internal,[])});
 t("F14",()=>bad(()=>validate(state(a=>delete a.nodes.H1)),/STATE_TREE|NODE|REFERENCE/));
 t("F15",()=>bad(()=>validate(state(a=>a.conductors.W2.core="1")),/CORE_COLLISION/));
 t("F16",()=>bad(()=>validate(state(a=>a.physical.placements.M2.startUm=104999)),/RAIL_COLLISION/));
 t("F17",()=>bad(()=>validate(state(a=>a.moduleTypes.ats.parts.R.supply="bad")),/SUPPLY/));
 t("F18",()=>bad(()=>validate(state(a=>a.moduleTypes.bus.terminals.a.label=10)),/LABEL/));
 t("F19",()=>bad(()=>validate(state(a=>delete a.scenarios.normal.states.P.SA.K)),/STATE_TREE/));
 t("F20",()=>bad(()=>validate(state(a=>a.moduleTypes.contact.rules.on.when.cmd="true")),/RULE_VALUE/));
 t("F21",()=>bad(()=>require("./f2a-adapter.cjs")().parseStrict('{"nodes":{"K":{},"\\u004b":{}}}'),/DUPLICATE_KEY/));
 t("F22",()=>{const n=state(a=>a.nodes.S.label="renamed");validate(n);eq(check(n,n.scenarios.normal,true),check(m,s,true))});
 t("F23",()=>bad(()=>worlds(state(a=>a.scenarios.normal.states.P.SA.K=null),state(a=>a.scenarios.normal.states.P.SA.K=null).scenarios.normal,1),/WORLD_LIMIT/));
 return tests;
}
module.exports={fixture,validate,check,next,graph,run};
if(require.main===module){const r=run();console.log(JSON.stringify(r,null,2));if(r.some(x=>!x.pass))process.exitCode=1;}
