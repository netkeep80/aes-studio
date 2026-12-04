function experiment(){
 const T={
  bus:{pins:{a:{},b:{},c:{}},fixed:{ab:["a","b"],ac:["a","c"]}},
  sw:{pins:{a:{},b:{},q:{}},states:{A:{aq:["a","q"]},OFF:{},B:{bq:["b","q"]}}},
  pair:{pins:{AL:{},AN:{},BL:{},BN:{},QL:{},QN:{}},parts:{L:{type:"sw",state:"power"},N:{type:"sw",state:"power"}},bindings:{AL:["L","a"],AN:["N","a"],BL:["L","b"],BN:["N","b"],QL:["L","q"],QN:["N","q"]}},
  ats:{pins:{AL:{},AN:{},BL:{},BN:{},QL:{},QN:{},C1:{},NC1:{},NO1:{},C2:{},NC2:{},NO2:{}},parts:{P:{type:"pair",state:"power"},R1:{type:"sw",state:"aux1"},R2:{type:"sw",state:"aux2"}},bindings:{AL:["P","AL"],AN:["P","AN"],BL:["P","BL"],BN:["P","BN"],QL:["P","QL"],QN:["P","QN"],C1:["R1","q"],NC1:["R1","a"],NO1:["R1","b"],C2:["R2","q"],NC2:["R2","a"],NO2:["R2","b"]}},
  panel:{pins:{AL:{},AN:{},BL:{},BN:{},H1:{},H2:{},HN:{},C1:{},NC1:{},NO1:{}},parts:{SA:{type:"ats",state:"ats"},G:{type:"bus"}},bindings:{AL:["SA","AL"],AN:["SA","AN"],BL:["SA","BL"],BN:["SA","BN"],H1:["G","b"],H2:["G","c"],HN:["SA","QN"],C1:["SA","C1"],NC1:["SA","NC1"],NO1:["SA","NO1"]},wires:{feed:[["SA","QL"],["G","a"]]}}
 };
 const key=(a)=>JSON.stringify(a), clone=x=>JSON.parse(JSON.stringify(x));
 function expand(types,nodes,states,external={}){
  const vertices=new Set(),edges=new Map();
  const pin=(p,t)=>key([...p,t]);
  function add(id,a,b){if(edges.has(id)||!vertices.has(a)||!vertices.has(b))throw Error("BAD_EDGE");edges.set(id,[a,b]);}
  function visit(path,type,s,stack){
   if(stack.includes(type))throw Error("TYPE_CYCLE");
   const t=types[type];if(!t)throw Error("BAD_TYPE");
   for(const p of Object.keys(t.pins))vertices.add(pin(path,p));
   function edgeSet(es){for(const [id,[a,b]] of Object.entries(es||{}))add(key([path,"internal",id]),pin(path,a),pin(path,b));}
   edgeSet(t.fixed);
   if(t.states){if(!Object.hasOwn(t.states,s))throw Error("BAD_STATE");edgeSet(t.states[s]);}
   for(const [id,p] of Object.entries(t.parts||{})){
    // State groups can be shared by sibling parts but are scoped to this instance.
    const child=p.state===undefined?undefined:typeof s==="object"&&s!==null?s[p.state]:s;
    visit([...path,id],p.type,child,[...stack,type]);
   }
   function endpoint(ref){
    const [part,p]=ref;if(!Object.hasOwn(t.parts||{},part))throw Error("BAD_PART");
    const q=pin([...path,part],p);if(!vertices.has(q))throw Error("BAD_PIN");return q;
   }
   for(const [p,ref] of Object.entries(t.bindings||{}))add(key([path,"binding",p]),pin(path,p),endpoint(ref));
   for(const [id,[a,b]] of Object.entries(t.wires||{}))add(key([path,"wire",id]),endpoint(a),endpoint(b));
  }
  for(const [id,n] of Object.entries(nodes))visit([id],n.type,states[id],[]);
  for(const [id,[a,b]] of Object.entries(external))add(key(["external",id]),key(a),key(b));
  return {vertices,edges};
 }
 function reach(g,a,b){
  a=key(a);b=key(b);if(!g.vertices.has(a)||!g.vertices.has(b))throw Error("BAD_QUERY");
  const adj=new Map([...g.vertices].map(x=>[x,[]]));
  for(const [x,y] of g.edges.values()){adj.get(x).push(y);adj.get(y).push(x);}
  const seen=new Set([a]),q=[a];for(const u of q)for(const v of adj.get(u))if(!seen.has(v)){seen.add(v);q.push(v)}return seen.has(b);
 }
 // Independent manual partition of panel interface; no recursive expansion.
 function oracle(s){
  const groups=[["H1","H2"],["HN"],["C1"],["NC1"],["NO1"],["AL"],["AN"],["BL"],["BN"]];
  function join(a,b){const x=groups.find(g=>g.includes(a)),y=groups.find(g=>g.includes(b));if(x!==y){x.push(...y);groups.splice(groups.indexOf(y),1)}}
  if(s.ats.power==="A"){join("AL","H1");join("AN","HN")}
  if(s.ats.power==="B"){join("BL","H1");join("BN","HN")}
  if(s.ats.aux1==="A")join("C1","NC1");if(s.ats.aux1==="B")join("C1","NO1");
  return groups;
 }
 const domains=["A","OFF","B"],pins=Object.keys(T.panel.pins),nodes={P:{type:"panel"}};
 function checkPartition(g,id,groups){
  return pins.every(a=>pins.every(b=>reach(g,[id,a],[id,b])===groups.some(v=>v.includes(a)&&v.includes(b))));
 }
 const scenarios=[];for(const power of domains)for(const aux1 of domains)for(const aux2 of domains)scenarios.push({ats:{power,aux1,aux2}});
 const results=[];function t(id,expected,fn){let actual;try{actual=fn()}catch(e){actual=e.message}results.push({id,expected,actual,pass:JSON.stringify(expected)===JSON.stringify(actual)})}
 scenarios.forEach((s,i)=>t("P"+String(i+1).padStart(2,"0"),true,()=>checkPartition(expand(T,nodes,{P:s}),"P",oracle(s))));
 t("I01",true,()=>{const s=scenarios[0],z=scenarios[26],g=expand(T,{P:{type:"panel"},Q:{type:"panel"}},{P:s,Q:z});return checkPartition(g,"P",oracle(s))&&checkPartition(g,"Q",oracle(z))&&pins.every(a=>pins.every(b=>!reach(g,["P",a],["Q",b])))});
 t("I02",true,()=>{const s=scenarios[0],g=expand(T,{P:{type:"panel"},Q:{type:"panel"}},{P:s,Q:s},{W:[["P","H1"],["Q","H1"]]});return reach(g,["P","AL"],["Q","AL"])&&!reach(g,["P","HN"],["Q","HN"])});
 t("I03",true,()=>{const x={...T,leaf:{pins:{p:{}}},alias:{pins:{p:{}},parts:{a:{type:"leaf"}},bindings:{p:["a","p"]}}};const g=expand(x,{"x.y":{type:"leaf"},x:{type:"alias"}},{});return g.vertices.size===3&&!reach(g,["x.y","p"],["x","a","p"])});
 t("N01","TYPE_CYCLE",()=>{const x=clone(T);x.bus.parts={cycle:{type:"bus"}};return expand(x,{X:{type:"bus"}},{})});
 t("N02","BAD_PIN",()=>{const x=clone(T);x.panel.bindings.H1=["G","missing"];return expand(x,nodes,{P:scenarios[0]})});
 t("N03","BAD_PART",()=>{const x=clone(T);x.panel.bindings.H1=["missing","b"];return expand(x,nodes,{P:scenarios[0]})});
 t("N04","BAD_STATE",()=>expand(T,nodes,{P:{ats:{power:"BAD",aux1:"A",aux2:"B"}}}));
 t("N05","BAD_EDGE",()=>expand(T,nodes,{P:scenarios[0]},{W:[["P","H1"],["P","missing"]]}));
 t("N06",true,()=>{const x=clone(T);delete x.panel.wires.feed;const g=expand(x,nodes,{P:scenarios[0]});return !reach(g,["P","AL"],["P","H1"])&&reach(g,["P","H1"],["P","H2"])});
 t("N07",true,()=>{const x=clone(T);x.panel.wires.err=[["SA","QL"],["SA","QN"]];const g=expand(x,nodes,{P:scenarios[0]});return reach(g,["P","AL"],["P","AN"])&&!checkPartition(g,"P",oracle(scenarios[0]))});
 t("O01",true,()=>{const x=clone(T);for(const t of Object.values(x))for(const k of Object.keys(t))if(t[k]&&typeof t[k]==="object")t[k]=Object.fromEntries(Object.entries(t[k]).reverse());return checkPartition(expand(x,nodes,{P:scenarios[0]}),"P",oracle(scenarios[0]))});
 // A composed controller: child states are keyed independently; two-stage feedback uses one old snapshot.
 function nestedStep(s,u){return {K:u.cmd?"on":"off",Q:s.K};}
 function flatStep(s,u){return {"A/K":u.cmd?"on":"off","A/Q":s["A/K"]};}
 t("C01",true,()=>["off","on"].every(K=>["off","on"].every(Q=>[false,true].every(cmd=>{const n=nestedStep({K,Q},{cmd}),f=flatStep({"A/K":K,"A/Q":Q},{cmd});return n.K===f["A/K"]&&n.Q===f["A/Q"]}))));
 t("C02",true,()=>{let n={K:"off",Q:"off"},f={"A/K":"off","A/Q":"off"};return [true,true,false,false,true].every(cmd=>{n=nestedStep(n,{cmd});f=flatStep(f,{cmd});return n.K===f["A/K"]&&n.Q===f["A/Q"]})});
 return results;
}
const results=experiment();
console.log(JSON.stringify(results,null,2));
if(results.some(x=>!x.pass))process.exitCode=1;
