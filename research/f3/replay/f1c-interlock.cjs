function interlockExperiment(){
 const states={off:{},on:{}};
 const naive={states,rules:{release:{when:{request:false},set:"off"},blocked:{when:{other:"on"},set:"off"},engage:{when:{request:true,other:"off"},set:"on"}}};
 const priorityA={states,rules:{release:{when:{request:false},set:"off"},blocked:{when:{other:"on"},set:"off"},engage:{when:{request:true,other:"off"},set:"on"}}};
 const priorityB={states,rules:{release:{when:{request:false},set:"off"},preempted:{when:{priority:true},set:"off"},blocked:{when:{other:"on"},set:"off"},engage:{when:{request:true,priority:false,other:"off"},set:"on"}}};
 function one(t,s,env){
  const targets=new Set(Object.values(t.rules).filter(r=>Object.entries(r.when).every(([k,v])=>env[k]===v)).map(r=>r.set));
  if(targets.size>1)throw Error("CONFLICT");
  return targets.size?[...targets][0]:s;
 }
 function step(s,a,b,priority){
  return {A:one(priority?priorityA:naive,s.A,{request:a,other:s.B}),B:one(priority?priorityB:naive,s.B,{request:b,other:s.A,priority:a})};
 }
 const exclusive=s=>!(s.A==="on"&&s.B==="on");
 const tests=[];
 function t(id,expected,actual){tests.push({id,expected,actual,pass:JSON.stringify(expected)===JSON.stringify(actual)})}
 const off={A:"off",B:"off"},both={A:"on",B:"on"},aOn={A:"on",B:"off"},bOn={A:"off",B:"on"};
 t("I01",both,step(off,true,true,false));
 t("I02",false,exclusive(step(off,true,true,false)));
 t("I03",aOn,step(off,true,true,true));
 t("I04",off,step(bOn,true,true,true));
 t("I05",aOn,step(step(bOn,true,true,true),true,true,true));
 t("I06",off,step(aOn,false,true,true));
 t("I07",bOn,step(step(aOn,false,true,true),false,true,true));
 t("I08",true,[off,aOn,bOn].every(s=>[false,true].every(a=>[false,true].every(b=>exclusive(step(s,a,b,true))))));
 t("I09",true,[off,aOn,bOn].every(s=>[false,true].every(a=>[false,true].every(b=>{let q=s;for(let i=0;i<4;i++)q=step(q,a,b,true);return JSON.stringify(q)===JSON.stringify(a?aOn:b?bOn:off)}))));
 t("I10",off,step(both,true,true,true));
 return tests;
}
const results=interlockExperiment();
console.log(JSON.stringify(results,null,2));
if(results.some(x=>!x.pass))process.exitCode=1;
