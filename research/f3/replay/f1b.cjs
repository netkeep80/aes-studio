function experiment(){
  const fixtures={
    distribution:{
      terminals:{SL:{},SN:{},Ga:{},Gb:{},Gc:{},Xa:{},Xb:{},Xc:{},Ya:{},Yb:{},H1L:{},H2L:{},H1N:{},H2N:{}},
      edges:{W0:["SL","Ga"],G1:["Ga","Gb"],G2:["Ga","Gc"],W1:["Gb","H1L"],W2:["Gc","H2L"],W3:["SN","Xa"],X1:["Xa","Xb"],X2:["Xa","Xc"],Y1:["Ya","Yb"],W4:["Xb","H1N"],W5:["Xc","H2N"]},
      nets:{L:{SL:{},H1L:{},H2L:{}},N:{SN:{},H1N:{},H2N:{}}}
    },
    terminalBlock:{
      terminals:{a:{},x:{},y:{},b:{}},edges:{W1:["a","x"],W2:["y","b"]},nets:{N:{a:{},b:{}}}
    },
    redundant:{
      terminals:{a:{},b:{},x:{}},edges:{W1:["a","b"],W2:["a","x"],W3:["x","b"]},nets:{N:{a:{},b:{}}}
    },
    transfer:{
      terminals:{A:{},B:{},Q:{}},edges:{},nets:{A:{A:{},Q:{}},B:{B:{}}}
    }
  };
  const clone=m=>JSON.parse(JSON.stringify(m));
  function graph(m,extra={},omit=""){
    const adj=new Map(Object.keys(m.terminals).map(k=>[k,[]]));
    for(const [id,p] of Object.entries({...m.edges,...extra}).sort(([a],[b])=>a.localeCompare(b))){
      if(id===omit)continue;
      if(p.length!==2||!adj.has(p[0])||!adj.has(p[1]))throw Error("dangling "+id);
      adj.get(p[0]).push([p[1],id]);adj.get(p[1]).push([p[0],id]);
    }
    function path(a,b){
      if(!adj.has(a)||!adj.has(b))throw Error("unknown terminal");
      const prev=new Map([[a,null]]),q=[a];
      for(let i=0;i<q.length;i++){const u=q[i];if(u===b)break;for(const [v,id] of adj.get(u))if(!prev.has(v)){prev.set(v,[u,id]);q.push(v)}}
      if(!prev.has(b))return null;
      const result=[];for(let u=b;u!==a;){const [p,id]=prev.get(u);result.push(id);u=p}
      return result.reverse();
    }
    return {path};
  }
  function query(m,a,b,worlds=[{}],complete=true){
    if(!worlds.length)throw Error("empty scenarios");
    const paths=worlds.map(w=>graph(m,w).path(a,b));
    if(paths.every(p=>p!==null))return "CONNECTED";
    if(complete&&paths.every(p=>p===null))return "DISCONNECTED";
    return "UNKNOWN";
  }
  function check(m,worlds=[{}],complete=true,exclusive=[]){
    const owner=new Map(),reports={};
    for(const [id,net] of Object.entries(m.nets)){
      const members=Object.keys(net).sort();
      if(!members.length)throw Error("empty net");
      for(const x of members){if(!Object.hasOwn(m.terminals,x)||owner.has(x))throw Error("invalid net membership");owner.set(x,id)}
      if(!worlds.length)throw Error("empty scenarios");
      const satisfied=worlds.map(w=>{const g=graph(m,w);return members.slice(1).every(x=>g.path(members[0],x)!==null)});
      reports[id]=satisfied.every(Boolean)?"PASS":complete&&satisfied.every(v=>!v)?"FAIL":"UNKNOWN";
    }
    const separation={};
    for(const [a,b] of exclusive){
      if(!Object.hasOwn(m.nets,a)||!Object.hasOwn(m.nets,b)||a===b)throw Error("invalid separation");
      // Evaluate the complete assertion per world (not just individual pairs).
      const violations=worlds.map(w=>{const g=graph(m,w);return Object.keys(m.nets[a]).some(x=>Object.keys(m.nets[b]).some(y=>g.path(x,y)!==null))});
      separation[a+"/"+b]=violations.every(Boolean)?"FAIL":complete&&violations.every(v=>!v)?"PASS":"UNKNOWN";
    }
    return {reports,separation};
  }
  function required(m,a,b,edge){
    const g=graph(m);return g.path(a,b)!==null&&graph(m,{},edge).path(a,b)===null;
  }
  const eq=(x,y)=>JSON.stringify(x)===JSON.stringify(y), results=[];
  function t(id,expected,fn){let actual;try{actual=fn()}catch(e){actual="REJECT"}results.push({id,expected,actual,pass:eq(expected,actual)})}
  const d=fixtures.distribution, k=fixtures.terminalBlock, r=fixtures.redundant, a=fixtures.transfer;
  t("D01",{reports:{L:"PASS",N:"PASS"},separation:{"L/N":"PASS"}},()=>check(d,[{}],true,[["L","N"]]));
  t("D02",["W0","G1","W1"],()=>graph(d).path("SL","H1L"));
  t("D03",["W0","G2","W2"],()=>graph(d).path("SL","H2L"));
  t("D04",[true,true,false],()=>[required(d,"SL","H1L","W0"),required(d,"SL","H2L","W0"),required(d,"SN","H1N","W0")]);
  t("D05","DISCONNECTED",()=>query(d,"Xa","Ya"));
  t("D06",{reports:{L:"FAIL",N:"PASS"},separation:{"L/N":"PASS"}},()=>{const m=clone(d);delete m.edges.W0;return check(m,[{}],true,[["L","N"]])});
  t("D07",{reports:{L:"PASS",N:"PASS"},separation:{"L/N":"FAIL"}},()=>{const m=clone(d);m.edges.short=["Gb","Xb"];return check(m,[{}],true,[["L","N"]])});
  t("D08",{reports:{L:"PASS",N:"PASS"},separation:{}},()=>{const m=clone(d);m.edges.short=["Gb","Xb"];return check(m)});
  t("D09","REJECT",()=>{const m=clone(d);m.nets.N.SL={};return check(m)});
  t("D10","REJECT",()=>{const m=clone(d);m.nets.N.missing={};return check(m)});
  t("D11",true,()=>{const m=clone(d);m.edges=Object.fromEntries(Object.entries(m.edges).reverse());m.terminals=Object.fromEntries(Object.entries(m.terminals).reverse());return Object.keys(d.terminals).every(x=>Object.keys(d.terminals).every(y=>eq(graph(d).path(x,y),graph(m).path(x,y))))});
  t("K01","DISCONNECTED",()=>query(k,"a","b"));
  t("K02","UNKNOWN",()=>query(k,"a","b",[{}],false));
  t("K03","UNKNOWN",()=>query(k,"a","b",[{}, {link:["x","y"]}]));
  t("K04","CONNECTED",()=>query(k,"a","b",[{link:["x","y"]}]));
  t("K05",["W1","link","W2"],()=>graph(k,{link:["x","y"]}).path("a","b"));
  t("K06","CONNECTED",()=>query(k,"a","x",[{}],false));
  t("R01",["W1"],()=>graph(r).path("a","b"));
  t("R02",[false,false,false],()=>["W1","W2","W3"].map(e=>required(r,"a","b",e)));
  t("R03",["W2","W3"],()=>graph(r,{},"W1").path("a","b"));
  const wa={pa:["A","Q"]},wb={pb:["B","Q"]},off={};
  t("A01","CONNECTED",()=>query(a,"A","Q",[wa]));
  t("A02","DISCONNECTED",()=>query(a,"B","Q",[wa]));
  t("A03","UNKNOWN",()=>query(a,"A","Q",[wa,wb,off]));
  t("A04","DISCONNECTED",()=>query(a,"A","B",[wa,wb,off]));
  t("A05","CONNECTED",()=>query(a,"A","B",[{...wa,...wb}]));
  t("A06","UNKNOWN",()=>query(a,"A","B",[wa,wb,{...wa,...wb}]));
  t("A07","DISCONNECTED",()=>query(a,"A","B",[wa,wb]));
  t("A08","CONNECTED",()=>query(a,"A","B",[{...wa,...wb}]));
  t("A09","REJECT",()=>query(a,"A","B",[]));
  t("A10",{reports:{A:"UNKNOWN",B:"PASS"},separation:{"A/B":"UNKNOWN"}},()=>check(a,[wa,wb],true,[["A","B"]]));
  t("A11",{reports:{A:"PASS",B:"PASS"},separation:{"A/B":"PASS"}},()=>check(a,[wa],true,[["A","B"]]));
  t("A12",{reports:{A:"PASS",B:"PASS"},separation:{"A/B":"FAIL"}},()=>check(a,[{...wa,...wb}],true,[["A","B"]]));
  const c={terminals:{a:{},b:{},c:{}},edges:{},nets:{N:{a:{},b:{},c:{}}}};
  const w1={ab:["a","b"]},w2={ac:["a","c"]},both={...w1,...w2};
  t("C01",{reports:{N:"FAIL"},separation:{}},()=>check(c,[w1,w2]));
  t("C02",{reports:{N:"UNKNOWN"},separation:{}},()=>check(c,[w1,w2],false));
  t("C03",{reports:{N:"UNKNOWN"},separation:{}},()=>check(c,[w1,both]));
  t("C04",{reports:{N:"PASS"},separation:{}},()=>check(c,[both]));
  t("C05","REJECT",()=>check(c,[]));
  t("C06",["UNKNOWN","UNKNOWN"],()=>[query(c,"a","b",[w1,w2]),query(c,"a","c",[w1,w2])]);
  return results;
}
const results = experiment();
console.log(JSON.stringify(results, null, 2));
if (results.some(x => !x.pass)) process.exitCode = 1;
