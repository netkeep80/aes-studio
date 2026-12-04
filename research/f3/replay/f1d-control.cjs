function experiment(){
 // Explicit lexical interfaces: a node imports scalar values from its parent,
 // children export named observations. Only primitives own state.
 const types={
  relay:{states:{off:{},on:{}},inputs:{cmd:{}},outputs:{value:{state:true}},rules:{on:{when:{cmd:true},set:"on"},off:{when:{cmd:false},set:"off"}}},
  follow:{states:{off:{},on:{}},inputs:{cmd:{}},outputs:{value:{state:true}},rules:{on:{when:{cmd:"on"},set:"on"},off:{when:{cmd:"off"},set:"off"}}},
  invert:{states:{off:{},on:{}},inputs:{cmd:{}},outputs:{value:{state:true}},rules:{on:{when:{cmd:"off"},set:"on"},off:{when:{cmd:"on"},set:"off"}}},
  duo:{inputs:{cmd:{}},parts:{K:{type:"relay",bind:{cmd:["in","cmd"]}},Q:{type:"follow",bind:{cmd:["out","K","value"]}}},outputs:{first:{child:["K","value"]},last:{child:["Q","value"]}}},
  panel:{inputs:{cmd:{}},parts:{D:{type:"duo",bind:{cmd:["in","cmd"]}},I:{type:"invert",bind:{cmd:["out","D","last"]}}},outputs:{out:{child:["I","value"]},first:{child:["D","first"]},last:{child:["D","last"]}}}
 };
 const key=p=>JSON.stringify(p),clone=x=>JSON.parse(JSON.stringify(x));
 const own=(o,k)=>o!=null&&Object.hasOwn(o,k);
 function target(t,env,old){
  const found=new Set();
  for(const r of Object.values(t.rules||{})){
   if(!own(t.states,r.set))throw Error("BAD_TARGET");
   for(const k of Object.keys(r.when))if(!own(env,k))throw Error("BAD_PREDICATE");
   if(Object.entries(r.when).every(([k,v])=>env[k]===v))found.add(r.set);
  }
  if(found.size>1)throw Error("CONFLICT");
  return found.size?[...found][0]:old;
 }
 // Compiler resolves signal aliases into exact primitive-state or external-input references.
 function compile(types,nodes){
  const scopes=new Map(),leaves=new Map(),resolving=new Set(),memo=new Map();
  function visit(path,n,parent,stack){
   const t=own(types,n.type)?types[n.type]:null;if(!t)throw Error("BAD_TYPE");
   if(stack.includes(n.type))throw Error("TYPE_CYCLE");
   const id=key(path);scopes.set(id,{path,n,parent,t});
   if(t.states){if(Object.keys(t.parts||{}).length)throw Error("MIXED_STATE_OWNER");leaves.set(id,{path,t});}
   for(const [name,child] of Object.entries(t.parts||{}))visit([...path,name],child,path,[...stack,n.type]);
  }
  for(const [name,n] of Object.entries(nodes))visit([name],n,null,[]);
  function resolve(path,kind,name){
   const id=key([path,kind,name]);if(memo.has(id))return memo.get(id);if(resolving.has(id))throw Error("ALIAS_CYCLE");
   resolving.add(id);
   const o=scopes.get(key(path));if(!o)throw Error("BAD_SCOPE");let r;
   if(kind==="in"){
    if(!own(o.t.inputs,name)||!own(o.n.bind,name))throw Error("BAD_INPUT");
    const b=o.n.bind[name];
    if(o.parent===null){if(b.length!==2||b[0]!=="external")throw Error("BAD_BINDING");r=["external",b[1]];}
    else if(b[0]==="in"&&b.length===2)r=resolve(o.parent,"in",b[1]);
    else if(b[0]==="out"&&b.length===3)r=resolve([...o.parent,b[1]],"out",b[2]);
    else throw Error("BAD_BINDING");
   }else{
    if(!own(o.t.outputs,name))throw Error("BAD_OUTPUT");
    const b=o.t.outputs[name];
    if(b.state===true&&o.t.states)r=["state",key(path)];
    else if(Array.isArray(b.child)&&b.child.length===2&&own(o.t.parts,b.child[0]))r=resolve([...path,b.child[0]],"out",b.child[1]);
    else if(typeof b.input==="string")r=resolve(path,"in",b.input);
    else throw Error("BAD_OUTPUT");
   }
   resolving.delete(id);memo.set(id,r);return r;
  }
  // Validate all ports, including currently unused aliases.
  for(const o of scopes.values()){
   for(const k of Object.keys(o.t.inputs||{}))resolve(o.path,"in",k);
   for(const k of Object.keys(o.t.outputs||{}))resolve(o.path,"out",k);
  }
  const plan=[...leaves].map(([id,o])=>({id,t:o.t,bind:Object.fromEntries(Object.keys(o.t.inputs||{}).map(k=>[k,resolve(o.path,"in",k)]))}));
  const outputs=Object.fromEntries(Object.entries(nodes).map(([id,n])=>[id,Object.fromEntries(Object.keys(types[n.type].outputs||{}).map(k=>[k,resolve([id],"out",k)]))]));
  return {plan,outputs};
 }
 function flatStep(comp,s,u){
  const read=([kind,k])=>{const src=kind==="external"?u:s;if(!own(src,k))throw Error("MISSING_VALUE");return src[k]};
  const next={};
  for(const p of comp.plan){
   if(!own(p.t.states,s[p.id]))throw Error("BAD_STATE");
   next[p.id]=target(p.t,{self:s[p.id],...Object.fromEntries(Object.entries(p.bind).map(([k,v])=>[k,read(v)]))},s[p.id]);
  }
  return next;
 }
 function flatOutputs(comp,s,u){
  return Object.fromEntries(Object.entries(comp.outputs).map(([id,ports])=>[id,Object.fromEntries(Object.entries(ports).map(([k,[kind,name]])=>[k,(kind==="external"?u:s)[name]]))]));
 }
 // Independent interpreter keeps nested state and closures. No compiled references or compiler resolver.
 function hierarchical(types,nodes,s,u){
  function instantiate(n,old,parentInputs,peerOutput,root=false){
   const t=types[n.type],children={};
   function inp(k){
    const b=n.bind[k];
    if(root){if(!own(u,b[1]))throw Error("MISSING_VALUE");return u[b[1]];}
    return b[0]==="in"?parentInputs(b[1]):peerOutput(b[1],b[2]);
   }
   function out(k){
    const p=t.outputs[k];if(p.state===true)return old;
    if(p.child)return children[p.child[0]].out(p.child[1]);
    return inp(p.input);
   }
   for(const [k,c] of Object.entries(t.parts||{}))children[k]=instantiate(c,old[k],inp,(peer,port)=>children[peer].out(port));
   function next(){
    if(t.states){
     if(!own(t.states,old))throw Error("BAD_STATE");
     // Separate rule evaluation: collect matching target values, no shared target() call.
     let chosen=old,matched=false;
     const env={self:old};for(const k of Object.keys(t.inputs||{}))env[k]=inp(k);
     for(const r of Object.values(t.rules||{})){
      let yes=true;for(const k in r.when)if(env[k]!==r.when[k])yes=false;
      if(yes){if(matched&&chosen!==r.set)throw Error("CONFLICT");chosen=r.set;matched=true;}
     }
     return chosen;
    }
    const result={};for(const k of Object.keys(children))result[k]=children[k].next();return result;
   }
   return {out,next};
  }
  const roots=Object.fromEntries(Object.entries(nodes).map(([id,n])=>[id,instantiate(n,s[id],null,null,true)]));
  return {next:Object.fromEntries(Object.entries(roots).map(([id,r])=>[id,r.next()])),outputs:Object.fromEntries(Object.entries(roots).map(([id,r])=>[id,Object.fromEntries(Object.keys(types[nodes[id].type].outputs||{}).map(k=>[k,r.out(k)]))]))};
 }
 function flatten(s,p=[],out={}){
  if(typeof s==="string")out[key(p)]=s;else for(const [k,v] of Object.entries(s))flatten(v,[...p,k],out);return out;
 }
 function canonical(x){if(x===null||typeof x!=="object")return x;if(Array.isArray(x))return x.map(canonical);return Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])]));}
 const equal=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
 const N={P:{type:"panel",bind:{cmd:["external","cmd"]}}},cp=compile(types,N);
 const init=(K,Q,I)=>({P:{D:{K,Q},I}}),d=["off","on"];
 const results=[];let transitions=0;
 function t(id,expected,fn){let actual;try{actual=fn()}catch(e){actual=e.message}results.push({id,expected,actual,pass:equal(expected,actual)})}
 function compare(ty,n,initial,inputs){
  const c=compile(ty,n);let nested=initial,flat=flatten(initial);
  for(const u of inputs){
   const h=hierarchical(ty,n,nested,u),f=flatStep(c,flat,u);
   transitions++;if(!equal(h.outputs,flatOutputs(c,flat,u))||!equal(flatten(h.next),f))return false;
   nested=h.next;flat=f;
  }
  return true;
 }
 let i=0;
 for(const K of d)for(const Q of d)for(const I of d)for(const cmd of [false,true])t("S"+(++i),true,()=>compare(types,N,init(K,Q,I),[{cmd}]));
 t("T01",true,()=>{for(const K of d)for(const Q of d)for(const I of d)for(let mask=0;mask<64;mask++){const us=Array.from({length:6},(_,j)=>({cmd:!!(mask&(1<<j))}));if(!compare(types,N,init(K,Q,I),us))return false;}return true;});
 t("T02",{P:{out:"on",first:"off",last:"off"}},()=>flatOutputs(cp,flatten(init("off","off","on")),{cmd:true}));
 t("T03",true,()=>{const nodes={P:N.P,Q:{type:"panel",bind:{cmd:["external","other"]}}},s={...init("off","on","off"),Q:{D:{K:"on",Q:"off"},I:"on"}};return compare(types,nodes,s,[{cmd:true,other:false},{cmd:false,other:true},{cmd:false,other:false}])});
 t("T04",true,()=>{const nodes={"a.b":N.P,a:{type:"panel",bind:{cmd:["external","other"]}}};const s={"a.b":{D:{K:"off",Q:"on"},I:"off"},a:{D:{K:"on",Q:"off"},I:"on"}};return compile(types,nodes).plan.length===6&&compare(types,nodes,s,[{cmd:true,other:false}]);});
 t("T05",true,()=>{const ty=clone(types);for(const v of Object.values(ty))for(const k of Object.keys(v))v[k]=Object.fromEntries(Object.entries(v[k]).reverse());return compare(ty,N,init("off","off","on"),[{cmd:true},{cmd:false},{cmd:true}]);});
 t("F01",true,()=>{const ty={...types,loop:{inputs:{},parts:{A:{type:"invert",bind:{cmd:["out","B","value"]}},B:{type:"invert",bind:{cmd:["out","A","value"]}}},outputs:{value:{child:["A","value"]}}}};return compare(ty,{L:{type:"loop",bind:{}}},{L:{A:"off",B:"off"}},[{},{},{},{}]);});
 t("F02",true,()=>{const ty={...types,loop:{inputs:{},parts:{A:{type:"invert",bind:{cmd:["out","B","value"]}},B:{type:"invert",bind:{cmd:["out","A","value"]}}},outputs:{value:{child:["A","value"]}}}};return compare(ty,{L:{type:"loop",bind:{}}},{L:{A:"on",B:"off"}},[{},{},{}]);});
 t("N01","TYPE_CYCLE",()=>{const ty=clone(types);ty.panel.parts.loop={type:"panel",bind:{cmd:["in","cmd"]}};return compile(ty,N)});
 t("N02","BAD_SCOPE",()=>{const ty=clone(types);ty.duo.parts.Q.bind.cmd=["out","absent","value"];return compile(ty,N)});
 t("N03","BAD_OUTPUT",()=>{const ty=clone(types);ty.duo.parts.Q.bind.cmd=["out","K","absent"];return compile(ty,N)});
 t("N04","BAD_INPUT",()=>{const ty=clone(types);ty.duo.parts.Q.bind={};return compile(ty,N)});
 t("N05","MISSING_VALUE",()=>flatStep(cp,flatten(init("off","off","off")),{}));
 t("N06","BAD_STATE",()=>flatStep(cp,flatten(init("bad","off","off")),{cmd:true}));
 t("N07","ALIAS_CYCLE",()=>{const ty={...types,pass:{inputs:{x:{}},outputs:{v:{input:"x"}}},loop:{inputs:{},parts:{A:{type:"pass",bind:{x:["out","B","v"]}},B:{type:"pass",bind:{x:["out","A","v"]}}},outputs:{v:{child:["A","v"]}}}};return compile(ty,{L:{type:"loop",bind:{}}})});
 t("N08","MIXED_STATE_OWNER",()=>{const ty=clone(types);ty.panel.states={off:{}};return compile(ty,N)});
 t("N09",["CONFLICT","CONFLICT"],()=>{const ty=clone(types);ty.relay.rules.conflict={when:{cmd:true},set:"off"};let h,f;try{hierarchical(ty,N,init("off","off","off"),{cmd:true})}catch(e){h=e.message}try{flatStep(compile(ty,N),flatten(init("off","off","off")),{cmd:true})}catch(e){f=e.message}return [h,f]});
 t("N10","BAD_TYPE",()=>{const ty=clone(types);ty.panel.parts.I.type="missing";return compile(ty,N)});
 return {results,transitions};
}
const {results,transitions}=experiment();
console.log(JSON.stringify({results,transitions},null,2));
if(results.some(x=>!x.pass))process.exitCode=1;
