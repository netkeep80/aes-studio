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
  fields(m,["format","moduleTypes","nodes","signals","cables","conductors","scenarios"],["physical","views"]);
  if(m.format!=="AES/research-1")fail("FORMAT");
  const types=m.moduleTypes;
  for(const [,d] of dict(m.signals))domain(d);
  for(const [id,t] of dict(types)){
   fields(t,["terminals"],["fixed","states","inputs","outputs","rules","parts","bindings","wires","label","widthUm"]);
   if(own(t,"label")&&typeof t.label!=="string")fail("SHAPE");
   for(const [,p] of dict(t.terminals))fields(p,[],["label"]);
   for(const [k,d] of dict(bag(t.inputs))){if(k==="self")fail("RESERVED_INPUT");domain(d)}
   for(const [,p] of dict(bag(t.parts))){fields(p,["type"],["bind","supply"]);get(types,p.type,"TYPE")}
   if(own(t,"states")&&(!rec(t.states)||!Object.keys(t.states).length||Object.keys(bag(t.parts)).length))fail("STATE_OWNER");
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
   fields(n,["type"],["bind","label","supply"]);if(own(n,"label")&&typeof n.label!=="string")fail("SHAPE");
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
  for(const [,c] of dict(m.cables)){fields(c,["cores"],["label","lengthM"]);if(!dict(c.cores).length)fail("CORES");for(const [,v] of dict(c.cores))fields(v,[],["label"])}
  const used=new Set();
  for(const [,w] of dict(m.conductors)){
   fields(w,["ends"],["cable","core","lengthM"]);
   for(const e of pair(w.ends))if(e!==null)rootPin(e);
   if(own(w,"cable")!==own(w,"core"))fail("CORE_PAIR");
   if(own(w,"cable")){get(get(m.cables,w.cable,"CABLE").cores,w.core,"CORE");const k=key([w.cable,w.core]);if(used.has(k))fail("CORE_COLLISION");used.add(k)}
   if(own(w,"lengthM")&&w.lengthM!==null&&(!Number.isFinite(w.lengthM)||w.lengthM<0))fail("LENGTH");
  }
  const stateMemo=new Map();
  function hasState(id){
   if(stateMemo.has(id))return stateMemo.get(id);
   const t=get(types,id,"TYPE");
   const yes=own(t,"states")||Object.values(bag(t.parts)).some(p=>hasState(p.type));
   stateMemo.set(id,yes);return yes;
  }
  function stateTree(nodes,v,partial=null,full=false){
   if(!rec(v))fail("STATE_TREE");
   const wanted=dict(nodes).filter(([,n])=>hasState(n.type));
   if(Object.keys(v).length!==wanted.length)fail("STATE_TREE");
   for(const [k,n] of wanted){
    const t=get(types,n.type),s=get(v,k,"STATE_TREE"),p=partial===null?null:get(partial,k,"STATE_TREE");
    if(own(t,"states")){
     if(s!==null)get(t.states,s,"STATE");else if(full)fail("INCOMPLETE_WORLD");
     if(partial!==null&&p!==null&&p!==s)fail("WORLD_CONTRADICTION");
    }else stateTree(bag(t.parts),s,p,full);
   }
  }
  function checkInputs(v,partial=null,full=false){
   if(!rec(v)||Object.keys(v).length!==Object.keys(m.signals).length)fail("SCENARIO_INPUT");
   for(const [k,d] of dict(m.signals)){
    const x=get(v,k,"SCENARIO_INPUT");
    if(x===null){if(full)fail("INCOMPLETE_WORLD")}else if(!d.includes(x))fail("SCENARIO_INPUT");
    if(partial!==null&&partial[k]!==null&&partial[k]!==x)fail("WORLD_CONTRADICTION");
   }
  }
  for(const [,s] of dict(m.scenarios)){
   fields(s,["inputs","states","nets","separate"],["alternatives"]);
   checkInputs(s.inputs);stateTree(m.nodes,s.states);
   if(own(s,"alternatives")){
    const worlds=dict(s.alternatives);if(!worlds.length)fail("EMPTY_WORLDS");if(worlds.length>64)fail("WORLD_LIMIT");
    for(const [,w] of worlds){fields(w,["inputs","states"]);checkInputs(w.inputs,s.inputs,true);stateTree(m.nodes,w.states,s.states,true);}
   }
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
 return {validate};
}
module.exports=experiment;
