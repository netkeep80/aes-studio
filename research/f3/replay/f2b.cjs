function experiment(){
 const own=(o,k)=>o!==null&&typeof o==="object"&&Object.hasOwn(o,k);
 const obj=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
 const fail=x=>{throw Error(x)};
 const get=(o,k,code="REFERENCE")=>{if(typeof k!=="string"||!own(o,k))fail(code);return o[k]};
 const entries=x=>{if(!obj(x))fail("DICT");return Object.entries(x)};
 const bag=x=>x===undefined?{}:x;
 const clone=x=>JSON.parse(JSON.stringify(x));
 const key=x=>JSON.stringify(x);
 const fields=(v,req,opt=[])=>{if(!obj(v)||req.some(k=>!own(v,k))||Object.keys(v).some(k=>!req.includes(k)&&!opt.includes(k)))fail("SHAPE");return v};
 const coord=(p,n)=>{if(!Array.isArray(p)||p.length!==n||!p.every(Number.isSafeInteger))fail("COORDINATE");return p};
 const positive=x=>Number.isSafeInteger(x)&&x>0;
 const nonnegative=x=>Number.isSafeInteger(x)&&x>=0;
 const length=x=>{if(x!==undefined&&x!==null&&(!Number.isFinite(x)||x<0))fail("LENGTH")};
 const types={
  source:{terminals:{L:{},N:{}}},
  enclosure:{terminals:{},widthUm:210000},
  load:{terminals:{L:{},N:{}},widthUm:17500},
  bus:{terminals:{a:{},b:{},c:{}},fixed:{ab:["a","b"],ac:["a","c"]},widthUm:35000},
  contact:{terminals:{a:{},q:{}},states:{off:{},on:{conduct:{r:["a","q"]}}}},
  ats:{terminals:{A:{},Q:{}},widthUm:105000,parts:{K:{type:"contact",supply:"none"},R:{type:"contact",supply:"none"}},bindings:{A:["K","a"],Q:["K","q"]}},
  cabinet:{terminals:{L:{},N:{},O1:{},O2:{}},parts:{Box:{type:"enclosure",supply:"unit"},SA:{type:"ats",supply:"unit"},G:{type:"bus",supply:"unit"}},bindings:{L:["SA","A"],O1:["G","b"],O2:["G","c"]},wires:{feed:[["SA","Q"],["G","a"]]}}
 };
 const doc={format:"AES/research-1",moduleTypes:types,nodes:{S:{type:"source",supply:"none"},P:{type:"cabinet",supply:"assembly"},H1:{type:"load",supply:"unit"},H2:{type:"load",supply:"unit"}},signals:{},
  cables:{C:{cores:{"1":{},"2":{},"3":{}},lengthM:12},D:{cores:{"1":{}},lengthM:null}},
  conductors:{W0:{ends:[["S","L"],["P","L"]],lengthM:1},W1:{ends:[["P","O1"],["H1","L"]],cable:"C",core:"1",lengthM:12},W2:{ends:[["P","O2"],["H2","L"]],cable:"C",core:"2",lengthM:12},W3:{ends:[["S","N"],["H1","N"]],lengthM:null},W4:{ends:[["S","N"],["H2","N"]],cable:"D",core:"1"}},
  scenarios:{normal:{inputs:{},states:{P:{SA:{K:"on",R:null}}},nets:{L:{terminals:{S:{L:{}},H1:{L:{}},H2:{L:{}}}},N:{terminals:{S:{N:{}},H1:{N:{}},H2:{N:{}}}}},separate:{LN:["L","N"]}}},
  physical:{places:{B:{kind:"building"},R:{kind:"room",parent:"B"},DB:{kind:"board",parent:"R"}},rails:{R1:{place:"DB",lengthUm:210000}},placements:{M1:{node:["P","SA"],rail:"R1",startUm:0},M2:{node:["P","G"],rail:"R1",startUm:105000},M3:{node:["H1"],place:"R"},M4:{node:["H2"],rail:"R1",startUm:192500}},cableRoutes:{C:{frame:"B",pointsMm:[[0,0,0],[3000,0,0],[3000,4000,0]]}}},
  views:{schematic:{symbols:{S1:{node:["S"],at:[0,0]},P1:{node:["P"],at:[100,0]},H1:{node:["H1"],at:[200,0]}},paths:{L1:{net:["normal","L"],points:[[0,0],[100,0],[200,0]]}}},wiring:{symbols:{A:{node:["P","SA"],at:[0,0]},G:{node:["P","G"],at:[200,0]}},paths:{W1:{conductor:"W1",points:[[0,0],[0,20],[100,20]]}}}}};
 function resolveNode(m,path){
  if(!Array.isArray(path)||path.length===0)fail("NODE_PATH");
  let n=get(m.nodes,path[0],"NODE"),t=get(m.moduleTypes,n.type,"TYPE");
  for(const p of path.slice(1)){n=get(bag(t.parts),p,"PART");t=get(m.moduleTypes,n.type,"TYPE");}
  return {n,t};
 }
 // Sparse scenario state: stateful leaves must still be explicit, including null.
 function stateShape(m,t,stack=[]){
  if(own(t,"states"))return true;
  return Object.values(bag(t.parts)).some(p=>{if(stack.includes(p.type))fail("TYPE_CYCLE");return stateShape(m,get(m.moduleTypes,p.type),[...stack,p.type])});
 }
 function denseToSparse(m,tree){
  const out=Object.create(null);
  function visit(t,v){
   if(own(t,"states")){if(v!==null)get(t.states,v,"STATE");return v}
   const r=Object.create(null);
   for(const [id,p] of entries(bag(t.parts))){const child=get(m.moduleTypes,p.type);if(stateShape(m,child))r[id]=visit(child,get(v,id,"STATE_TREE"));}
   return r;
  }
  for(const [id,n] of entries(m.nodes)){const t=get(m.moduleTypes,n.type);if(stateShape(m,t))out[id]=visit(t,get(tree,id,"STATE_TREE"))}
  return out;
 }
 function validateSparse(m,tree){
  function visit(children,v){
   const wanted=Object.entries(children).filter(([,n])=>stateShape(m,get(m.moduleTypes,n.type)));
   entries(v);if(Object.keys(v).length!==wanted.length)fail("STATE_TREE");
   for(const [id,n] of wanted){const t=get(m.moduleTypes,n.type),s=get(v,id,"STATE_TREE");if(own(t,"states")){if(s!==null)get(t.states,s,"STATE")}else visit(bag(t.parts),s)}
  }
  visit(m.nodes,tree);
 }
 function restoreDense(m,sparse){
  validateSparse(m,sparse);
  function visit(t,v){
   if(own(t,"states"))return v;
   return Object.fromEntries(Object.entries(bag(t.parts)).map(([id,p])=>{const c=get(m.moduleTypes,p.type);return [id,visit(c,stateShape(m,c)?get(v,id,"STATE_TREE"):undefined)]}));
  }
  return Object.fromEntries(Object.entries(m.nodes).map(([id,n])=>{const t=get(m.moduleTypes,n.type);return [id,visit(t,stateShape(m,t)?get(sparse,id,"STATE_TREE"):undefined)]}));
 }
 // Evaluate pure aliases for every type, even if it is never instantiated.
 function validateTypeAliases(types){
  const done=new Set(),active=new Set();
  function dag(id){if(active.has(id))fail("TYPE_CYCLE");if(done.has(id))return;active.add(id);for(const [,p] of entries(bag(get(types,id,"TYPE").parts)))dag(p.type);active.delete(id);done.add(id)}
  for(const [id] of entries(types))dag(id);
  for(const [root] of entries(types)){
   const scopes=new Map(),resolving=new Set(),resolved=new Set();
   function visit(path,n,parent){
    if(scopes.size>=4096)fail("EXPANSION_LIMIT");
    const t=get(types,n.type,"TYPE");scopes.set(key(path),{path,n,t,parent});
    for(const [id,p] of entries(bag(t.parts)))visit([...path,id],p,path);
   }
   visit([],{type:root},null);
   function resolve(path,kind,name){
    const id=key([path,kind,name]);if(resolved.has(id))return;if(resolving.has(id))fail("ALIAS_CYCLE");
    resolving.add(id);const o=scopes.get(key(path));if(!o)fail("SCOPE");
    if(kind==="in"){
     get(bag(o.t.inputs),name,"INPUT");
     if(o.parent!==null){const b=get(bag(o.n.bind),name,"BINDING");if(!Array.isArray(b))fail("BINDING");if(b[0]==="in"&&b.length===2)resolve(o.parent,"in",b[1]);else if(b[0]==="out"&&b.length===3)resolve([...o.parent,b[1]],"out",b[2]);else fail("BINDING")}
    }else{
     const b=get(bag(o.t.outputs),name,"OUTPUT");
     if(own(b,"child")){if(!Array.isArray(b.child)||b.child.length!==2)fail("OUTPUT");resolve([...path,b.child[0]],"out",b.child[1]);}
     else if(own(b,"input"))resolve(path,"in",b.input);
     else if(b.state!==true||!own(o.t,"states"))fail("OUTPUT");
    }
    resolving.delete(id);resolved.add(id);
   }
   for(const o of scopes.values()){for(const k of Object.keys(bag(o.t.inputs)))resolve(o.path,"in",k);for(const k of Object.keys(bag(o.t.outputs)))resolve(o.path,"out",k)}
  }
 }
 function validatePhysical(m){
  const p=fields(m.physical,["places","rails","placements","cableRoutes"]);
  const parents={building:null,room:"building",board:"room"};
  for(const [,v] of entries(p.places)){
   fields(v,["kind"],["parent"]);if(!own(parents,v.kind))fail("PLACE_KIND");
   if(v.kind==="building"){if(own(v,"parent"))fail("PLACE_PARENT")}
   else if(get(p.places,v.parent,"PLACE").kind!==parents[v.kind])fail("PLACE_PARENT");
  }
  for(const [,r] of entries(p.rails)){fields(r,["place","lengthUm"]);if(get(p.places,r.place,"PLACE").kind!=="board")fail("RAIL_PLACE");if(!positive(r.lengthUm))fail("RAIL_LENGTH")}
  const mounted=new Set(),byRail=new Map();
  for(const [,v] of entries(p.placements)){
   fields(v,["node"],["place","rail","startUm"]);const {t}=resolveNode(m,v.node),id=key(v.node);if(mounted.has(id))fail("DUPLICATE_PLACEMENT");mounted.add(id);
   if(own(v,"rail")){
    if(own(v,"place")||!nonnegative(v.startUm)||!positive(t.widthUm))fail("MOUNT");
    const rail=get(p.rails,v.rail,"RAIL"),end=v.startUm+t.widthUm;
    if(!Number.isSafeInteger(end)||end>rail.lengthUm)fail("RAIL_BOUNDS");
    if(!byRail.has(v.rail))byRail.set(v.rail,[]);byRail.get(v.rail).push([v.startUm,end]);
   }else{if(own(v,"startUm"))fail("MOUNT");get(p.places,v.place,"PLACE")}
  }
  for(const list of byRail.values()){list.sort((a,b)=>a[0]-b[0]);for(let i=1;i<list.length;i++)if(list[i][0]<list[i-1][1])fail("RAIL_COLLISION")}
  const routeLengths=Object.create(null);
  for(const [id,r] of entries(p.cableRoutes)){
   get(m.cables,id,"CABLE");fields(r,["frame","pointsMm"]);if(get(p.places,r.frame,"PLACE").kind!=="building")fail("FRAME");
   if(!Array.isArray(r.pointsMm)||r.pointsMm.length<2)fail("ROUTE");
   let mm=0;r.pointsMm.forEach((v,i)=>{coord(v,3);if(i){const a=r.pointsMm[i-1];mm+=Math.hypot(...v.map((x,j)=>x-a[j]))}});
   if(!Number.isFinite(mm))fail("ROUTE_LENGTH");routeLengths[id]=mm/1000;
  }
  for(const [,v] of entries(m.views)){
   fields(v,["symbols","paths"]);
   for(const [,s] of entries(v.symbols)){fields(s,["node","at"]);resolveNode(m,s.node);coord(s.at,2)}
   for(const [,s] of entries(v.paths)){
    fields(s,["points"],["net","conductor"]);
    if(own(s,"net")===own(s,"conductor"))fail("VIEW_TARGET");
    if(own(s,"net")){if(!Array.isArray(s.net)||s.net.length!==2)fail("VIEW_TARGET");get(get(m.scenarios,s.net[0],"SCENARIO").nets,s.net[1],"NET")}
    else get(m.conductors,s.conductor,"CONDUCTOR");
    if(!Array.isArray(s.points)||s.points.length<2)fail("VIEW_PATH");s.points.forEach(x=>coord(x,2));
   }
  }
  return routeLengths;
 }
 function bom(m){
  const devices=new Map(),unresolved=[];
  function walk(n,path,stack=[]){
   if(stack.includes(n.type))fail("TYPE_CYCLE");
   const t=get(m.moduleTypes,n.type,"TYPE"),s=n.supply;
   if(s===null||s===undefined){unresolved.push(path);return}
   if(s==="none")return;
   if(s==="unit"){devices.set(n.type,(devices.get(n.type)||0)+1);return}
   if(s!=="assembly")fail("SUPPLY");
   for(const [id,p] of entries(bag(t.parts)))walk(p,[...path,id],[...stack,n.type]);
  }
  for(const [id,n] of entries(m.nodes))walk(n,[id]);
  const cableRows=Object.create(null),used=new Set();
  for(const [id,c] of entries(m.cables)){length(c.lengthM);cableRows[id]={cores:Object.keys(c.cores).length,used:0,lengthM:c.lengthM??null}}
  let separate=0,knownWireM=0,unknownWire=0;
  for(const [,w] of entries(m.conductors)){
   length(w.lengthM);
   if(own(w,"cable")!==own(w,"core"))fail("CORE_PAIR");
   if(own(w,"cable")){
    const c=get(m.cables,w.cable,"CABLE");get(c.cores,w.core,"CORE");const k=key([w.cable,w.core]);if(used.has(k))fail("CORE_COLLISION");used.add(k);cableRows[w.cable].used++;
   }else{separate++;if(w.lengthM==null)unknownWire++;else knownWireM+=w.lengthM}
  }
  const rows=Object.values(cableRows);
  return {devices:Object.fromEntries([...devices].sort()),unresolved,cables:rows.length,cableRows,freeCores:rows.reduce((n,r)=>n+r.cores-r.used,0),knownCableM:rows.reduce((n,r)=>n+(r.lengthM??0),0),unknownCable:rows.filter(r=>r.lengthM===null).length,separate,knownWireM,unknownWire};
 }
 function topology(m){
  // Separate physical graph, no geometry inputs. For unknown state take no unproved edges.
  const vertices=new Set(),edges=[];
  const pin=(p,t)=>key([...p,t]);
  function walk(path,t,s){
   for(const p of Object.keys(t.terminals))vertices.add(pin(path,p));
   function edgeSet(es){for(const [a,b] of Object.values(bag(es)))edges.push([pin(path,a),pin(path,b)])}
   edgeSet(t.fixed);if(own(t,"states")&&s!=null)edgeSet(get(t.states,s,"STATE").conduct);
   for(const [id,n] of entries(bag(t.parts)))walk([...path,id],get(m.moduleTypes,n.type),s?.[id]);
   const ref=([id,p])=>pin([...path,id],p);
   for(const [p,r] of entries(bag(t.bindings)))edges.push([pin(path,p),ref(r)]);
   for(const [a,b] of Object.values(bag(t.wires)))edges.push([ref(a),ref(b)]);
  }
  for(const [id,n] of entries(m.nodes))walk([id],get(m.moduleTypes,n.type),m.scenarios.normal.states[id]);
  for(const w of Object.values(m.conductors))if(w.ends.every(x=>x!==null))edges.push(w.ends.map(key));
  const adj=new Map([...vertices].map(v=>[v,[]]));
  for(const [a,b] of edges){adj.get(a).push(b);adj.get(b).push(a)}
  function reach(a,b){const seen=new Set([key(a)]),q=[key(a)];for(const u of q)for(const v of adj.get(u))if(!seen.has(v)){seen.add(v);q.push(v)}return seen.has(key(b))}
  return [reach(["S","L"],["H1","L"]),reach(["S","L"],["H2","L"]),reach(["S","N"],["H1","N"]),reach(["S","L"],["S","N"])];
 }
 const results=[];const norm=x=>JSON.stringify(x);
 function t(id,expected,fn){let actual;try{actual=fn()}catch(e){actual=e.message}results.push({id,expected,actual,pass:norm(expected)===norm(actual)})}
 function mut(fn,check=validatePhysical){const m=clone(doc);fn(m);return check(m)}
 const dense={S:{},P:{Box:{},SA:{K:"on",R:null},G:{}},H1:{},H2:{}};
 t("S01",doc.scenarios.normal.states,()=>denseToSparse(doc,dense));
 t("S02",dense,()=>restoreDense(doc,doc.scenarios.normal.states));
 t("S03","STATE_TREE",()=>mut(m=>delete m.scenarios.normal.states.P.SA.R,m=>validateSparse(m,m.scenarios.normal.states)));
 t("S04","STATE_TREE",()=>mut(m=>m.scenarios.normal.states.S={},m=>validateSparse(m,m.scenarios.normal.states)));
 t("S05","STATE",()=>mut(m=>m.scenarios.normal.states.P.SA.K="bad",m=>validateSparse(m,m.scenarios.normal.states)));
 t("S06",true,()=>{const m=clone(doc);m.nodes.S2={type:"source",supply:"none"};validateSparse(m,m.scenarios.normal.states);return true});
 t("S07",true,()=>{const m={moduleTypes:{S:{terminals:{}}},nodes:{s:{type:"S"}}};validateSparse(m,{});return norm(restoreDense(m,{}))===norm({s:{}})});
 t("P01",{C:7},()=>validatePhysical(doc));
 t("P02",{C:7},()=>mut(m=>m.physical.placements.M2.startUm=105000));
 t("P03","RAIL_COLLISION",()=>mut(m=>m.physical.placements.M2.startUm=104999));
 t("P04","RAIL_BOUNDS",()=>mut(m=>m.physical.placements.M4.startUm=192501));
 t("P05","DUPLICATE_PLACEMENT",()=>mut(m=>m.physical.placements.M5={node:["P","SA"],place:"R"}));
 t("P06","PLACE_PARENT",()=>mut(m=>m.physical.places.R.parent="DB"));
 t("P07","RAIL_PLACE",()=>mut(m=>m.physical.rails.R1.place="R"));
 t("P08","PART",()=>mut(m=>m.physical.placements.M1.node=["P","absent"]));
 t("P09","MOUNT",()=>mut(m=>m.physical.placements.M1.place="DB"));
 t("P10","MOUNT",()=>mut(m=>delete m.moduleTypes.ats.widthUm));
 t("P11","RAIL_LENGTH",()=>mut(m=>m.physical.rails.R1.lengthUm=0));
 t("R01",{C:5},()=>mut(m=>m.physical.cableRoutes.C.pointsMm=[[0,0,0],[3000,4000,0]]));
 t("R02","FRAME",()=>mut(m=>m.physical.cableRoutes.C.frame="R"));
 t("R03","CABLE",()=>mut(m=>m.physical.cableRoutes.X=m.physical.cableRoutes.C));
 t("R04","COORDINATE",()=>mut(m=>m.physical.cableRoutes.C.pointsMm[0]=[0,0]));
 t("R05","ROUTE",()=>mut(m=>m.physical.cableRoutes.C.pointsMm=[[0,0,0]]));
 t("V01","NODE",()=>mut(m=>m.views.schematic.symbols.S1.node=["missing"]));
 t("V02","NET",()=>mut(m=>m.views.schematic.paths.L1.net=["normal","missing"]));
 t("V03","VIEW_TARGET",()=>mut(m=>m.views.schematic.paths.L1.conductor="W0"));
 t("V04","COORDINATE",()=>mut(m=>m.views.schematic.symbols.S1.at=[0,0,0]));
 t("V05","CONDUCTOR",()=>mut(m=>m.views.wiring.paths.W1.conductor="missing"));
 t("B01",{ats:1,bus:1,enclosure:1,load:2},()=>bom(doc).devices);
 t("B02",[2,3,1,12,1,2,1,1],()=>{const b=bom(doc);return [b.cables,b.cableRows.C.cores,b.freeCores,b.knownCableM,b.unknownCable,b.separate,b.knownWireM,b.unknownWire]});
 t("B03",true,()=>mut(m=>m.moduleTypes.ats.parts.K.supply="unit",m=>!own(bom(m).devices,"contact")));
 t("B04",[["H1"]],()=>mut(m=>m.nodes.H1.supply=null,m=>bom(m).unresolved));
 t("B05","CORE_COLLISION",()=>mut(m=>m.conductors.W2.core="1",bom));
 t("B06","LENGTH",()=>mut(m=>m.cables.C.lengthM=-1,bom));
 t("B07",12,()=>mut(m=>m.physical.cableRoutes.C.pointsMm=[[0,0,0],[100,0,0]],m=>bom(m).knownCableM));
 t("I01",[true,true,true,false],()=>topology(doc));
 t("I02",true,()=>mut(m=>{m.views.schematic.symbols.P1.at=[999,999];m.views.wiring.paths.W1.points=[[10,20],[30,40]];m.physical.placements.M2.startUm=120000;m.physical.cableRoutes.C.pointsMm=[[0,0,0],[700,800,900]]},m=>{validatePhysical(m);return norm(topology(m))===norm(topology(doc))&&norm(bom(m))===norm(bom(doc))}));
 t("I03",[false,false,true,false],()=>mut(m=>m.scenarios.normal.states.P.SA.K="off",topology));
 t("I04",true,()=>mut(m=>m.scenarios.normal.states.P.SA.R="on",m=>norm(topology(m))===norm(topology(doc))));
 const pass={terminals:{},inputs:{x:[true,false]},outputs:{v:{input:"x"}}};
 t("A01","ALIAS_CYCLE",()=>{const t={...types,pass,unused:{terminals:{},parts:{A:{type:"pass",bind:{x:["out","B","v"]}},B:{type:"pass",bind:{x:["out","A","v"]}}}}};validateTypeAliases(t);return true});
 t("A02",true,()=>{const t={...types,pass,unused:{terminals:{},inputs:{x:[true,false]},parts:{A:{type:"pass",bind:{x:["in","x"]}}},outputs:{v:{child:["A","v"]}}}};validateTypeAliases(t);return true});
 t("A03",true,()=>{const t={...types,state:{terminals:{},inputs:{x:["off","on"]},states:{off:{},on:{}},outputs:{v:{state:true}}},unused:{terminals:{},parts:{A:{type:"state",bind:{x:["out","B","v"]}},B:{type:"state",bind:{x:["out","A","v"]}}}}};validateTypeAliases(t);return true});
 t("A04","TYPE_CYCLE",()=>{const t={...types,unused:{terminals:{},parts:{X:{type:"unused"}}}};validateTypeAliases(t);return true});
 return {doc,results};
}
const {doc,results}=experiment();
console.log(JSON.stringify({doc,results},null,2));
if(results.some(x=>!x.pass))process.exitCode=1;
