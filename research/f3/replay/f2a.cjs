function experiment(){
 const own=(o,k)=>o!==null&&typeof o==="object"&&Object.hasOwn(o,k);
 const fail=code=>{throw Error(code)};
 const rec=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
 const fields=(x,required=[],optional=[])=>{if(!rec(x)||required.some(k=>!own(x,k))||Object.keys(x).some(k=>!required.includes(k)&&!optional.includes(k)))fail("SHAPE");return x};
 const dict=x=>{if(!rec(x)||Object.keys(x).some(k=>k.length===0))fail("DICT");return Object.entries(x)};
 const bag=x=>x===undefined?{}:x;
 const get=(x,k,code="REFERENCE")=>{if(typeof k!=="string"||!own(x,k))fail(code);return x[k]};
 const pair=x=>{if(!Array.isArray(x)||x.length!==2)fail("PAIR");return x};
 const scalar=x=>typeof x==="string"||typeof x==="boolean";
 const domain=x=>{if(!Array.isArray(x)||!x.length||x.some(v=>!scalar(v))||new Set(x).size!==x.length)fail("DOMAIN");return x};
 const subset=(src,dst)=>{if(!src.every(v=>dst.includes(v)))fail("DOMAIN_MISMATCH")};
 const key=x=>JSON.stringify(x);
 const clone=x=>JSON.parse(JSON.stringify(x));
 // Syntax is delegated to the native JSON parser. This second lexical pass only
 // detects duplicate decoded keys before the parsed object is admitted.
 function parseStrict(text){
  let value;try{value=JSON.parse(text)}catch{fail("JSON_SYNTAX")}
  let i=0;
  const ws=()=>{while(i<text.length&&" \t\r\n".includes(text[i]))i++};
  function str(){
   const start=i++;while(i<text.length){const c=text[i++];if(c==="\\"){i++;continue}if(c==='"')return JSON.parse(text.slice(start,i));}
   fail("JSON_SYNTAX");
  }
  function visit(depth){
   if(depth>64)fail("DEPTH_LIMIT");ws();
   if(text[i]==="{"){
    i++;ws();const seen=new Set();if(text[i]==="}"){i++;return}
    while(true){ws();const k=str();if(seen.has(k))fail("DUPLICATE_KEY");seen.add(k);ws();i++;visit(depth+1);ws();if(text[i++]==="}")return}
   }else if(text[i]==="["){
    i++;ws();if(text[i]==="]"){i++;return}
    while(true){visit(depth+1);ws();if(text[i++]==="]")return}
   }else if(text[i]==='"'){str()}
   else {while(i<text.length&&!(",]} \t\r\n".includes(text[i])))i++}
  }
  visit(0);
  return value;
 }
 function validate(m){
  fields(m,["format","moduleTypes","nodes","signals","cables","conductors","scenarios"]);
  if(m.format!=="AES/research-1")fail("FORMAT");
  const types=m.moduleTypes;
  for(const [,d] of dict(m.signals))domain(d);
  for(const [id,t] of dict(types)){
   fields(t,["terminals"],["fixed","states","inputs","outputs","rules","parts","bindings","wires","label"]);
   if(own(t,"label")&&typeof t.label!=="string")fail("SHAPE");
   for(const [,p] of dict(t.terminals))fields(p,[],["label"]);
   for(const [k,d] of dict(bag(t.inputs))){if(k==="self")fail("RESERVED_INPUT");domain(d)}
   for(const [,p] of dict(bag(t.parts))){fields(p,["type"],["bind"]);get(types,p.type,"TYPE")}
   if(own(t,"states")&&(!Object.keys(fields(t.states,[],Object.keys(t.states))).length||Object.keys(bag(t.parts)).length))fail("STATE_OWNER");
   if(own(t,"rules")&&!own(t,"states"))fail("STATE_OWNER");
   const internal=es=>{for(const [,e] of dict(bag(es)))for(const k of pair(e))get(t.terminals,k,"TERMINAL")};
   internal(t.fixed);
   for(const [,s] of dict(bag(t.states))){fields(s,[],["conduct"]);internal(s.conduct)}
   for(const [,r] of dict(bag(t.rules))){
    fields(r,["when","set"]);get(t.states,r.set,"STATE");
    for(const [k,v] of dict(r.when)){
     const d=k==="self"?Object.keys(t.states):get(bag(t.inputs),k,"INPUT");
     if(!d.includes(v))fail("RULE_VALUE");
    }
   }
   function endpoint(ref){
    const [p,k]=pair(ref),child=get(bag(t.parts),p,"PART");
    get(get(types,child.type).terminals,k,"TERMINAL");
   }
   for(const [k,ref] of dict(bag(t.bindings))){get(t.terminals,k,"TERMINAL");endpoint(ref)}
   for(const [,w] of dict(bag(t.wires)))for(const ref of pair(w))endpoint(ref);
   for(const [,o] of dict(bag(t.outputs))){
    fields(o,[],["state","input","child"]);if(Object.keys(o).length!==1)fail("OUTPUT");
    if(own(o,"state")){if(o.state!==true||!own(t,"states"))fail("OUTPUT")}
    else if(own(o,"input"))get(bag(t.inputs),o.input,"INPUT");
    else {const [p,k]=pair(o.child);const child=get(bag(t.parts),p,"PART");get(bag(get(types,child.type).outputs),k,"OUTPUT")}
   }
  }
  const done=new Set(),active=new Set();
  function typeWalk(id){if(active.has(id))fail("TYPE_CYCLE");if(done.has(id))return;active.add(id);for(const [,p] of dict(bag(get(types,id).parts)))typeWalk(p.type);active.delete(id);done.add(id)}
  for(const [id] of dict(types))typeWalk(id);
  function outputDomain(t,k){
   const o=get(bag(t.outputs),k,"OUTPUT");
   if(own(o,"state"))return Object.keys(t.states);
   if(own(o,"input"))return get(bag(t.inputs),o.input,"INPUT");
   const [p,name]=o.child;return outputDomain(get(types,get(t.parts,p).type),name);
  }
  function checkBinding(n,t,parent){
   const b=bag(n.bind);dict(b);
   if(Object.keys(b).length!==Object.keys(bag(t.inputs)).length)fail("BINDING");
   for(const [name,d] of dict(bag(t.inputs))){
    const v=get(b,name,"BINDING");if(!Array.isArray(v))fail("BINDING");
    let src;
    if(!parent&&v[0]==="external"&&v.length===2)src=get(m.signals,v[1],"SIGNAL");
    else if(parent&&v[0]==="in"&&v.length===2)src=get(bag(parent.inputs),v[1],"INPUT");
    else if(parent&&v[0]==="out"&&v.length===3)src=outputDomain(get(types,get(bag(parent.parts),v[1],"PART").type),v[2]);
    else fail("BINDING");
    subset(src,d);
   }
  }
  for(const [,t] of dict(types))for(const [,p] of dict(bag(t.parts)))checkBinding(p,get(types,p.type),t);
  const scopes=new Map(),resolving=new Set(),resolved=new Set();
  function visit(path,n,parent){
   if(scopes.size>=4096)fail("EXPANSION_LIMIT");
   const t=get(types,n.type,"TYPE");scopes.set(key(path),{path,n,t,parent});
   for(const [p,c] of dict(bag(t.parts)))visit([...path,p],c,path);
  }
  for(const [id,n] of dict(m.nodes)){
   fields(n,["type"],["bind","label"]);if(own(n,"label")&&typeof n.label!=="string")fail("SHAPE");
   checkBinding(n,get(types,n.type,"TYPE"),null);visit([id],n,null);
  }
  function resolve(path,kind,name){
   const id=key([path,kind,name]);if(resolved.has(id))return;if(resolving.has(id))fail("ALIAS_CYCLE");
   resolving.add(id);const o=scopes.get(key(path));if(!o)fail("REFERENCE");
   if(kind==="in"){
    const b=get(bag(o.n.bind),name,"BINDING");
    if(o.parent){if(b[0]==="in")resolve(o.parent,"in",b[1]);else resolve([...o.parent,b[1]],"out",b[2])}
   }else{
    const b=get(bag(o.t.outputs),name,"OUTPUT");
    if(own(b,"child"))resolve([...path,b.child[0]],"out",b.child[1]);else if(own(b,"input"))resolve(path,"in",b.input);
   }
   resolving.delete(id);resolved.add(id);
  }
  for(const o of scopes.values()){for(const k of Object.keys(bag(o.t.inputs)))resolve(o.path,"in",k);for(const k of Object.keys(bag(o.t.outputs)))resolve(o.path,"out",k)}
  function rootPin(ref){const [n,t]=pair(ref);get(get(types,get(m.nodes,n,"NODE").type).terminals,t,"TERMINAL")}
  for(const [,c] of dict(m.cables)){fields(c,["cores"],["label"]);if(!dict(c.cores).length)fail("CORES");for(const [,v] of dict(c.cores))fields(v,[],["label"])}
  const used=new Set();
  for(const [,w] of dict(m.conductors)){
   fields(w,["ends"],["cable","core","lengthM"]);
   for(const e of pair(w.ends))if(e!==null)rootPin(e);
   if(own(w,"cable")!==own(w,"core"))fail("CORE_PAIR");
   if(own(w,"cable")){get(get(m.cables,w.cable,"CABLE").cores,w.core,"CORE");const k=key([w.cable,w.core]);if(used.has(k))fail("CORE_COLLISION");used.add(k)}
   if(own(w,"lengthM")&&w.lengthM!==null&&(!Number.isFinite(w.lengthM)||w.lengthM<0))fail("LENGTH");
  }
  function stateTree(t,v){
   if(own(t,"states")){if(v!==null)get(t.states,v,"STATE");return}
   if(!rec(v))fail("STATE_TREE");
   const p=bag(t.parts);
   if(Object.keys(v).some(k=>!own(p,k))||Object.keys(p).some(k=>!own(v,k)))fail("STATE_TREE");
   for(const [k,n] of dict(p))stateTree(get(types,n.type),v[k]);
  }
  for(const [,s] of dict(m.scenarios)){
   fields(s,["inputs","states","nets","separate"]);
   if(Object.keys(s.inputs).length!==Object.keys(m.signals).length||!rec(s.inputs))fail("SCENARIO_INPUT");
   for(const [k,d] of dict(m.signals)){const v=get(s.inputs,k,"SCENARIO_INPUT");if(v!==null&&!d.includes(v))fail("SCENARIO_INPUT")}
   if(!rec(s.states)||Object.keys(s.states).length!==Object.keys(m.nodes).length)fail("STATE_TREE");
   for(const [k,n] of dict(m.nodes))stateTree(get(types,n.type),get(s.states,k,"STATE_TREE"));
   const owners=new Set();
   for(const [,net] of dict(s.nets)){
    fields(net,["terminals"]);let count=0;
    for(const [n,pins] of dict(net.terminals))for(const [p,v] of dict(pins)){
     fields(v);rootPin([n,p]);const k=key([n,p]);if(owners.has(k))fail("NET_OVERLAP");owners.add(k);count++;
    }
    if(!count)fail("EMPTY_NET");
   }
   for(const [,p] of dict(s.separate)){const [a,b]=pair(p);get(s.nets,a,"NET");get(s.nets,b,"NET");if(a===b)fail("SEPARATION")}
  }
  return {instances:scopes.size,occupied:used.size};
 }
 const doc={
  format:"AES/research-1",
  moduleTypes:{
   source:{terminals:{L:{},N:{}}},
   load:{terminals:{L:{},N:{}}},
   spdt:{terminals:{a:{},b:{},q:{}},inputs:{cmd:[true,false]},outputs:{value:{state:true}},states:{A:{conduct:{r:["a","q"]}},B:{conduct:{r:["b","q"]}}},rules:{a:{when:{cmd:true},set:"A"},b:{when:{cmd:false},set:"B"}}},
   follower:{terminals:{},inputs:{cmd:["A","B"]},states:{A:{},B:{}},outputs:{value:{state:true}},rules:{a:{when:{cmd:"A"},set:"A"},b:{when:{cmd:"B"},set:"B"}}},
   ats:{terminals:{A:{},B:{},Q:{}},inputs:{cmd:[true,false]},parts:{P:{type:"spdt",bind:{cmd:["in","cmd"]}},R:{type:"follower",bind:{cmd:["out","P","value"]}}},bindings:{A:["P","a"],B:["P","b"],Q:["P","q"]},outputs:{aux:{child:["R","value"]}}},
   comb:{terminals:{a:{},b:{},c:{}},fixed:{r1:["a","b"],r2:["a","c"]}}
  },
  signals:{available:[true,false]},
  nodes:{S:{type:"source"},H:{type:"load"},SA:{type:"ats",bind:{cmd:["external","available"]}},G:{type:"comb"}},
  cables:{C:{cores:{"1":{},"2":{},"3":{}}}},
  conductors:{W0:{ends:[["S","L"],["SA","A"]]},W1:{ends:[["SA","Q"],["G","a"]]},W2:{ends:[["G","b"],["H","L"]],cable:"C",core:"1",lengthM:null},W3:{ends:[["S","N"],["H","N"]],cable:"C",core:"2",lengthM:0}},
  scenarios:{normal:{inputs:{available:true},states:{S:{},H:{},SA:{P:"A",R:"A"},G:{}},nets:{L:{terminals:{S:{L:{}},H:{L:{}}}},N:{terminals:{S:{N:{}},H:{N:{}}}}},separate:{LN:["L","N"]}}}
 };
 const results=[];function t(id,expected,fn){let actual;try{actual=fn()}catch(e){actual=e.message}results.push({id,expected,actual,pass:JSON.stringify(expected)===JSON.stringify(actual)})}
 function mutate(fn){const m=clone(doc);fn(m);return validate(m)}
 t("P01",{instances:6,occupied:2},()=>validate(parseStrict(JSON.stringify(doc))));
 t("P02",{instances:6,occupied:2},()=>mutate(m=>{m.scenarios.normal.states.SA.P=null;m.scenarios.normal.inputs.available=null;m.conductors.W2.ends[1]=null}));
 t("P03",{instances:6,occupied:2},()=>mutate(m=>{m.nodes.S.label="new name"}));
 t("P04",{instances:6,occupied:2},()=>mutate(m=>{for(const k of Object.keys(m))if(rec(m[k]))m[k]=Object.fromEntries(Object.entries(m[k]).reverse())}));
 t("P05",{instances:7,occupied:2},()=>mutate(m=>{Object.defineProperty(m.nodes,"__proto__",{value:{type:"load"},enumerable:true});Object.defineProperty(m.scenarios.normal.states,"__proto__",{value:{},enumerable:true})}));
 t("P06",{instances:7,occupied:2},()=>mutate(m=>{m.nodes["a/b~."]={type:"load"};m.scenarios.normal.states["a/b~."]={}}));
 t("J01","DUPLICATE_KEY",()=>parseStrict('{"x":1,"x":2}'));
 t("J02","DUPLICATE_KEY",()=>parseStrict('{"x":{"a":1,"\\u0061":2}}'));
 t("J03","DUPLICATE_KEY",()=>parseStrict('[{"a":1,"a":2}]'));
 t("J04",true,()=>parseStrict('{"a":"{\\"a\\":2}","b":[{"a":1},{"a":2}]}').b.length===2);
 t("J05","JSON_SYNTAX",()=>parseStrict('{"a":1,}'));
 t("J06","DEPTH_LIMIT",()=>parseStrict("[".repeat(65)+"0"+"]".repeat(65)));
 t("I01","SHAPE",()=>mutate(m=>m.nodes.S.id="S"));
 t("I02","DICT",()=>mutate(m=>m.nodes=[]));
 t("I03","DICT",()=>mutate(m=>m.nodes[""]={type:"load"}));
 t("I04","NODE",()=>mutate(m=>m.conductors.W0.ends[0]=["missing","L"]));
 t("I05","TERMINAL",()=>mutate(m=>m.conductors.W0.ends[0]=["S","missing"]));
 t("I06","FORMAT",()=>mutate(m=>m.format="AES/2"));
 t("C01","CORE_COLLISION",()=>mutate(m=>m.conductors.W3.core="1"));
 t("C02","CORE",()=>mutate(m=>m.conductors.W3.core="9"));
 t("C03","CORE_PAIR",()=>mutate(m=>delete m.conductors.W3.core));
 t("C04","LENGTH",()=>mutate(m=>m.conductors.W3.lengthM=-1));
 t("C05","LENGTH",()=>mutate(m=>m.conductors.W3.lengthM=Infinity));
 t("C06","CORES",()=>mutate(m=>m.cables.C.cores={}));
 t("T01","TYPE",()=>mutate(m=>m.nodes.S.type="missing"));
 t("T02","TYPE_CYCLE",()=>mutate(m=>m.moduleTypes.comb.parts={loop:{type:"comb"}}));
 t("T03","STATE_OWNER",()=>mutate(m=>m.moduleTypes.ats.states={X:{}}));
 t("T04","PART",()=>mutate(m=>m.moduleTypes.ats.bindings.Q=["X","q"]));
 t("T05","TERMINAL",()=>mutate(m=>m.moduleTypes.spdt.states.A.conduct.r=["a","missing"]));
 t("D01","DOMAIN",()=>mutate(m=>m.signals.available=[true,true]));
 t("D02","DOMAIN_MISMATCH",()=>mutate(m=>m.signals.available=[true,false,"unknown"]));
 t("D03","RULE_VALUE",()=>mutate(m=>m.moduleTypes.spdt.rules.a.when.cmd="true"));
 t("D04","STATE",()=>mutate(m=>m.moduleTypes.spdt.rules.a.set="Z"));
 t("D05","SCENARIO_INPUT",()=>mutate(m=>m.scenarios.normal.inputs.available="true"));
 t("D06","STATE",()=>mutate(m=>m.scenarios.normal.states.SA.P="Z"));
 t("D07","STATE_TREE",()=>mutate(m=>delete m.scenarios.normal.states.SA.R));
 t("D08","RESERVED_INPUT",()=>mutate(m=>m.moduleTypes.spdt.inputs.self=[true,false]));
 t("D09","BINDING",()=>mutate(m=>m.nodes.SA.bind={}));
 t("D10","OUTPUT",()=>mutate(m=>m.moduleTypes.ats.parts.R.bind.cmd=["out","P","absent"]));
 t("N01","NET_OVERLAP",()=>mutate(m=>m.scenarios.normal.nets.N.terminals.S.L={}));
 t("N02","EMPTY_NET",()=>mutate(m=>m.scenarios.normal.nets.L.terminals={}));
 t("N03","NET",()=>mutate(m=>m.scenarios.normal.separate.LN=["L","missing"]));
 t("N04","SEPARATION",()=>mutate(m=>m.scenarios.normal.separate.LN=["L","L"]));
 t("A01","ALIAS_CYCLE",()=>mutate(m=>{
  m.moduleTypes.pass={terminals:{},inputs:{x:[true,false]},outputs:{v:{input:"x"}}};
  m.moduleTypes.loop={terminals:{},parts:{A:{type:"pass",bind:{x:["out","B","v"]}},B:{type:"pass",bind:{x:["out","A","v"]}}}};
  m.nodes.X={type:"loop"};m.scenarios.normal.states.X={A:{},B:{}};
 }));
 t("A02",{instances:9,occupied:2},()=>mutate(m=>{
  m.moduleTypes.loop={terminals:{},parts:{A:{type:"follower",bind:{cmd:["out","B","value"]}},B:{type:"follower",bind:{cmd:["out","A","value"]}}}};
  m.nodes.X={type:"loop"};m.scenarios.normal.states.X={A:"A",B:"B"};
 }));
 return {doc,results};
}
const {doc,results}=experiment();
console.log(JSON.stringify({doc,results},null,2));
if(results.some(x=>!x.pass))process.exitCode=1;
