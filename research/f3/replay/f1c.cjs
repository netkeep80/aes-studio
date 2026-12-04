function experiment(){
  const relay={states:{off:{},on:{}},rules:{off:{when:{cmd:false},set:"off"},on:{when:{cmd:true},set:"on"}}};
  const latch={states:{off:{},on:{}},rules:{stop:{when:{stop:true},set:"off"},start:{when:{stop:false,start:true},set:"on"}}};
  const ats={states:{A:{},OFF:{},B:{}},rules:{aToOff:{when:{self:"A",a:false},set:"OFF"},bToOffA:{when:{self:"B",a:true},set:"OFF"},bToOffB:{when:{self:"B",a:false,b:false},set:"OFF"},offToA:{when:{self:"OFF",a:true},set:"A"},offToB:{when:{self:"OFF",a:false,b:true},set:"B"}}};
  const inverter={states:{off:{},on:{}},rules:{r0:{when:{cmd:false},set:"on"},r1:{when:{cmd:true},set:"off"}}};
  const input=(key)=>["input",key],state=(key)=>["state",key];
  function step(m,s,u){
    const next={};
    for(const [id,n] of Object.entries(m.nodes)){
      const t=m.types[n.type];if(!t||!Object.hasOwn(t.states,s[id]))throw Error("INVALID_STATE");
      const env={self:s[id]};
      for(const [k,[kind,key]] of Object.entries(n.bind||{})){
        if(k==="self"||!["input","state"].includes(kind))throw Error("INVALID_BINDING");
        const src=kind==="input"?u:s;
        if(!Object.hasOwn(src,key))throw Error("UNKNOWN_INPUT");
        env[k]=src[key];
      }
      const targets=new Set();
      for(const r of Object.values(t.rules)){
        if(!Object.hasOwn(t.states,r.set))throw Error("INVALID_TARGET");
        for(const k of Object.keys(r.when))if(!Object.hasOwn(env,k))throw Error("UNBOUND_PREDICATE");
        if(Object.entries(r.when).every(([k,v])=>env[k]===v))targets.add(r.set);
      }
      if(targets.size>1)throw Error("CONFLICT");
      next[id]=targets.size?[...targets][0]:s[id];
    }
    return next;
  }
  const key=s=>JSON.stringify(Object.entries(s).sort(([a],[b])=>a.localeCompare(b)));
  function settle(m,s,u,limit=20){
    const seen=new Map([[key(s),0]]),trace=[s];
    for(let i=1;i<=limit;i++){
      const n=step(m,s,u),k=key(n);
      trace.push(n);
      if(k===key(s))return {status:"FIXED",state:n,trace};
      if(seen.has(k))return {status:"CYCLE",period:i-seen.get(k),trace};
      seen.set(k,i);s=n;
    }
    return {status:"LIMIT",trace};
  }
  const pair=(type,bind)=>({types:{T:type},nodes:{K:{type:"T",bind}}});
  const R=pair(relay,{cmd:input("x")}),L=pair(latch,{start:input("start"),stop:input("stop")}),A=pair(ats,{a:input("a"),b:input("b")});
  // Control signal is state equality; a separate helper supplies a boolean in a fully specified world.
  const invertState={states:{off:{},on:{}},rules:{a:{when:{other:"off"},set:"on"},b:{when:{other:"on"},set:"off"}}};
  const copyState={states:{off:{},on:{}},rules:{a:{when:{other:"off"},set:"off"},b:{when:{other:"on"},set:"on"}}};
  const follower={types:{T:relay,F:copyState},nodes:{K:{type:"T",bind:{cmd:input("x")}},Q:{type:"F",bind:{other:state("K")}}}};
  const loop={types:{T:invertState},nodes:{K:{type:"T",bind:{other:state("K")}}}};
  const mutual={types:{T:invertState},nodes:{K:{type:"T",bind:{other:state("Q")}},Q:{type:"T",bind:{other:state("K")}}}};
  const two={types:{T:relay},nodes:{K:{type:"T",bind:{cmd:input("x")}},Q:{type:"T",bind:{cmd:input("y")}}}};
  function outcomes(m,s,worlds){
    if(!worlds.length)throw Error("EMPTY_WORLDS");
    const runs=worlds.map(u=>settle(m,s,u));
    if(runs.some(r=>r.status!=="FIXED"))return {status:"UNRESOLVED"};
    const distinct=new Map(runs.map(r=>[key(r.state),r.state]));
    return {status:distinct.size===1?"CERTAIN":"ALTERNATIVES",states:[...distinct.values()]};
  }
  function conduct(s){return s==="A"?["AL-QL","AN-QN"]:s==="B"?["BL-QL","BN-QN"]:[]}
  const bad={states:{off:{},on:{}},rules:{a:{when:{cmd:true},set:"off"},b:{when:{cmd:true},set:"on"}}};
  const same={states:{off:{},on:{}},rules:{a:{when:{cmd:true},set:"on"},b:{when:{cmd:true},set:"on"}}};
  const results=[],eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  function t(id,expected,fn){let actual;try{actual=fn()}catch(e){actual=e.message}results.push({id,expected,actual,pass:eq(expected,actual)})}
  t("R01",{K:"on"},()=>step(R,{K:"off"},{x:true}));
  t("R02",{K:"off"},()=>step(R,{K:"on"},{x:false}));
  t("R03",{K:"on"},()=>step(R,{K:"on"},{x:true}));
  t("R04","UNKNOWN_INPUT",()=>step(R,{K:"off"},{}));
  t("R05","INVALID_STATE",()=>step(R,{K:"bad"},{x:true}));
  t("R06",{K:"on",Q:"off"},()=>step(two,{K:"off",Q:"on"},{x:true,y:false}));
  t("L01",{K:"on"},()=>step(L,{K:"off"},{start:true,stop:false}));
  t("L02",{K:"on"},()=>step(L,{K:"on"},{start:false,stop:false}));
  t("L03",{K:"off"},()=>step(L,{K:"on"},{start:false,stop:true}));
  t("L04",{K:"off"},()=>step(L,{K:"on"},{start:true,stop:true}));
  t("L05",{K:"off"},()=>step(L,{K:"off"},{start:false,stop:false}));
  t("A01",["A","OFF","B","B"],()=>settle(A,{K:"A"},{a:false,b:true}).trace.map(x=>x.K));
  t("A02",["B","OFF","A","A"],()=>settle(A,{K:"B"},{a:true,b:true}).trace.map(x=>x.K));
  t("A03",["A","OFF","OFF"],()=>settle(A,{K:"A"},{a:false,b:false}).trace.map(x=>x.K));
  t("A04",["OFF","A","A"],()=>settle(A,{K:"OFF"},{a:true,b:true}).trace.map(x=>x.K));
  t("A05",["OFF","B","B"],()=>settle(A,{K:"OFF"},{a:false,b:true}).trace.map(x=>x.K));
  t("A06",["OFF","OFF"],()=>settle(A,{K:"OFF"},{a:false,b:false}).trace.map(x=>x.K));
  t("A07",true,()=>["A","B","OFF"].every(K=>[false,true].every(a=>[false,true].every(b=>{const r=settle(A,{K},{a,b});return r.status==="FIXED"&&r.state.K===(a?"A":b?"B":"OFF")}))));
  t("A08",true,()=>["A","B","OFF"].every(K=>[false,true].every(a=>[false,true].every(b=>settle(A,{K},{a,b}).trace.every(s=>{const c=conduct(s.K);return !(c.some(x=>x.startsWith("A"))&&c.some(x=>x.startsWith("B")))})))));
  t("A09",true,()=>["A","B","OFF"].every(K=>[false,true].every(a=>[false,true].every(b=>{const trace=settle(A,{K},{a,b}).trace;return trace.slice(1).every((s,i)=>!(["A","B"].includes(s.K)&&["A","B"].includes(trace[i].K)&&s.K!==trace[i].K))}))));
  t("C01","CONFLICT",()=>step(pair(bad,{cmd:input("x")}),{K:"off"},{x:true}));
  t("C02",{K:"on"},()=>step(pair(same,{cmd:input("x")}),{K:"off"},{x:true}));
  t("C03","UNBOUND_PREDICATE",()=>step(pair(relay,{}),{K:"off"},{x:true}));
  t("C04","INVALID_TARGET",()=>step(pair({states:{off:{}},rules:{r:{when:{},set:"bad"}}},{}),{K:"off"},{}));
  t("C05",true,()=>{const m=pair({...ats,rules:Object.fromEntries(Object.entries(ats.rules).reverse())},{a:input("a"),b:input("b")});return eq(settle(A,{K:"B"},{a:true,b:true}),settle(m,{K:"B"},{a:true,b:true}))});
  t("F01",[{K:"off",Q:"off"},{K:"on",Q:"off"},{K:"on",Q:"on"},{K:"on",Q:"on"}],()=>settle(follower,{K:"off",Q:"off"},{x:true}).trace);
  t("F02",["CYCLE",2],()=>{const r=settle(loop,{K:"off"},{});return [r.status,r.period]});
  t("F03",["CYCLE",2],()=>{const r=settle(mutual,{K:"off",Q:"off"},{});return [r.status,r.period]});
  t("F04",{K:"on",Q:"off"},()=>settle(mutual,{K:"on",Q:"off"},{}).state);
  t("F05",{K:"off",Q:"on"},()=>settle(mutual,{K:"off",Q:"on"},{}).state);
  t("F06","LIMIT",()=>settle(follower,{K:"off",Q:"off"},{x:true},1).status);
  t("F07",true,()=>{const m={...follower,nodes:Object.fromEntries(Object.entries(follower.nodes).reverse())};return key(step(m,{K:"off",Q:"off"},{x:true}))===key(step(follower,{K:"off",Q:"off"},{x:true}))});
  t("U01",{status:"ALTERNATIVES",states:[{K:"on"},{K:"off"}]},()=>outcomes(R,{K:"off"},[{x:true},{x:false}]));
  t("U02",{status:"CERTAIN",states:[{K:"A"}]},()=>outcomes(A,{K:"OFF"},[{a:true,b:true},{a:true,b:false}]));
  t("U03",{status:"ALTERNATIVES",states:[{K:"A"},{K:"B"}]},()=>outcomes(A,{K:"OFF"},[{a:true,b:false},{a:false,b:true}]));
  t("U04","EMPTY_WORLDS",()=>outcomes(R,{K:"off"},[]));
  t("U05",{status:"UNRESOLVED"},()=>outcomes(loop,{K:"off"},[{}]));
  t("U06",{status:"ALTERNATIVES",states:[{K:"on",Q:"off"},{K:"off",Q:"on"}]},()=>outcomes(two,{K:"off",Q:"off"},[{x:true,y:false},{x:false,y:true}]));
  return results;
}
const results=experiment();
console.log(JSON.stringify(results,null,2));
if(results.some(x=>!x.pass))process.exitCode=1;
