'use strict';
// Finite structural and observation witness, not a simulator or solver.
const assert=require.main===module?require('node:assert/strict'):null,db=require('./subject-runtime.cjs');
const {memberKeys,occurrenceTypes}=require('./identity.cjs');
const {run,validateRows}=require('./characteristics-witness.cjs'),F=(require.main===module?require('./hybrid-project.json'):null);
const {evalExpr,relation:exactRelation,exactEnv}=require('./hybrid-arithmetic.cjs');
const clone=x=>JSON.parse(JSON.stringify(x)),own=(o,k)=>Object.hasOwn(o,k),obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x),fail=x=>{throw Error(x)};
function dict(x){if(!obj(x)||Object.keys(x).some(k=>!k))fail('DICT');return Object.entries(x)}
function get(x,k){if(typeof k!=='string'||!obj(x)||!own(x,k))fail('REFERENCE '+k);return x[k]}
function shape(x,req,opt=[]){dict(x);if(req.some(k=>!own(x,k))||Object.keys(x).some(k=>!req.includes(k)&&!opt.includes(k)))fail('SHAPE')}
const dim=(v=0,a=0,s=0,k=0)=>[v,a,s,k],unit=(d,abs=false)=>({d,abs}),same=(a,b)=>a.abs===b.abs&&a.d.every((x,i)=>x===b.d[i]),equalDim=(a,b)=>a.d.every((x,i)=>x===b.d[i]);
const units={'1':unit(dim()),V:unit(dim(1)),A:unit(dim(0,1)),s:unit(dim(0,0,1)),K:unit(dim(0,0,0,1)),degC:unit(dim(0,0,0,1),true),'1/s':unit(dim(0,0,-1)),W:unit(dim(1,1)), 'J/K':unit(dim(1,1,1,-1))};
const finite=v=>typeof v==='number'&&Number.isFinite(v), numeric=v=>v===null||finite(v);
function expr(e,env,states,derivative=false){
 if(!Array.isArray(e))fail('EXPR');
 const [o,a,b]=e;
 if(o==='ref'&&e.length===2)return get(env,a);
 if(o==='num'&&e.length===3&&finite(a))return get(units,b);
 if(o==='d'&&e.length===2&&derivative){const u=get(states,a);return unit(u.d.map((v,i)=>v-(i===2?1:0)))}
 if(e.length!==3||!['add','sub','mul','div'].includes(o))fail('EXPR');
 const l=expr(a,env,states),r=expr(b,env,states);
 if(o==='add'||o==='sub'){
  if(!equalDim(l,r))fail('DIMENSION');
  if(o==='add'){if(l.abs&&r.abs)fail('ABSOLUTE');return unit(l.d,l.abs||r.abs)}
  if(!l.abs&&r.abs)fail('ABSOLUTE');return unit(l.d,l.abs&&!r.abs)
 }
 if(l.abs||r.abs)fail('ABSOLUTE');return unit(l.d.map((v,i)=>v+(o==='mul'?1:-1)*r.d[i]))
}
function relation(e,env,states,eq=false){
 if(!Array.isArray(e)||e.length!==3||!(eq?e[0]==='eq':['eq','ge','le','gt'].includes(e[0])))fail('RELATION');
 if(!same(expr(e[1],env,states,eq),expr(e[2],env,states)))fail('DIMENSION')
}
function model(t,p){
 const b=t.behavior;shape(b,['parameters','inputs','modes','transitions'],['contacts']);
 const env=Object.create(null),states=Object.create(null),params=Object.create(null);
 function add(k,u){if(own(env,k))fail('DUPLICATE');env[k]=get(units,u)}
 add('t','s');
 for(const [k,q] of dict(t.quantities||{})){add(k,q.unit);if(q.role==='state')states[k]=env[k]}
 for(const [k,p] of dict(b.parameters)){shape(p,['unit','value']);if(!finite(p.value))fail('NUMBER');add(k,p.unit);params[k]=p.value}
 for(const [k,p] of dict(b.inputs)){shape(p,['unit']);add(k,p.unit)}
 const cs=own(b,'contacts')?b.contacts:{};
 for(const [,c] of dict(cs)){
  shape(c,['ends','limits']);if(!Array.isArray(c.ends)||c.ends.length!==2)fail('PAIR');
  const [u,v]=c.ends;get(t.terminals,u);get(t.terminals,v);if(u===v)fail('SELF_EDGE');
  validateRows(p,c.limits,'fixed')
 }
 if(!dict(b.modes).length)fail('MODE');
 for(const [,m] of dict(b.modes)){
  shape(m,['equations','constraints'],['closedContacts']);
  for(const [,e] of dict(m.equations))relation(e,env,states,true);for(const [,e] of dict(m.constraints))relation(e,env,states);
  if(Object.keys(cs).length&&!own(m,'closedContacts'))fail('CONTACT_SET');
  for(const k of memberKeys(own(m,'closedContacts')?m.closedContacts:{},'CONTACT_SET'))get(cs,k)
 }
 for(const [,tr] of dict(b.transitions)){
  shape(tr,['from','to','guard'],['reset']);get(b.modes,tr.from);get(b.modes,tr.to);relation(tr.guard,env,states);
  if(own(tr,'reset'))for(const [k,e] of dict(tr.reset))if(!same(get(states,k),expr(e,env,states)))fail('RESET_DIMENSION')
 }
 return {b,states,params,env}
}
// A read-only structural view: no rewriting of node/type/edge identities.
function passiveProject(p){
 const {initial,moduleTypes,...rest}=p;
 return {...rest,format:'AES/research-b2c-4',moduleTypes:Object.fromEntries(dict(moduleTypes).map(([id,{behavior,...t}])=>[id,t]))}
}
function admitBehavior(p,runtime={}){
 const scopes=runtime.occurrences??occurrenceTypes(p),models=new Map();
 for(const [k,t] of dict(p.moduleTypes))if(own(t,'behavior'))models.set(k,model(t,p));
 const occurrences=new Map();
 function walk(nodes,initial,path){
  for(const [k] of dict(initial))get(nodes,k);
  for(const [k,n] of dict(nodes)){
   const t=get(p.moduleTypes,n.type),m=models.get(n.type),entry=own(initial,k)?initial[k]:{},address=[...path,k];
   shape(entry,[],['state','parts','parameters']);
   if(own(entry,'parameters')){if(!m)fail('PARAMETER_OWNER');for(const [name,v] of dict(entry.parameters)){get(m.params,name);if(!numeric(v))fail('PARAMETER_VALUE')}}
   if(m){if(!own(entry,'state'))fail('INITIAL');shape(entry.state,['q','x']);get(m.b.modes,entry.state.q);const xs=entry.state.x;dict(xs);if(Object.keys(xs).length!==Object.keys(m.states).length)fail('INITIAL');
    for(const key of Object.keys(m.states))if(!numeric(get(xs,key)))fail('NUMBER');
    occurrences.set(JSON.stringify(address),{m:own(entry,'parameters')?{...m,params:Object.assign(Object.create(null),m.params,entry.parameters)}:m,state:clone(entry.state)});
   }else if(own(entry,'state'))fail('INITIAL');
   walk(t.parts||{},own(entry,'parts')?entry.parts:{},address);
   if(own(initial,k)&&!m&&!Object.keys(entry.parts||{}).length)fail('EMPTY_INITIAL')
  }
 }
 walk(p.nodes,p.initial,[]);
 run(passiveProject(p),null,null,{...runtime,occurrences:scopes,contacts:contactOccurrences(occurrences)});return occurrences
}
function admit(p,runtime={}){if(p.format!=='AES/research-s3-a')fail('FORMAT');return admitBehavior(p,runtime)}
function contacts(m,address,q){
 const set=q===null?null:new Set(Object.keys(get(m.b.modes,q).closedContacts||{}));
 return dict(m.b.contacts||{}).map(([id,c])=>({address:['contact',...address,id],ends:c.ends.map(k=>[...address,k]),limits:clone(c.limits),status:set===null?'UNKNOWN':set.has(id)?'CLOSED':'OPEN'})).sort((a,b)=>JSON.stringify(a.address).localeCompare(JSON.stringify(b.address)))
}
function contactOccurrences(occ,assignment=null){
 return new Map([...occ].flatMap(([k,o])=>contacts(o.m,JSON.parse(k),assignment===null?null:assignment.get(k)).map(({address,...c})=>[JSON.stringify(address),c])))
}
function value(e,env){return evalExpr(e,exactEnv(env))}
function guard(e,env){const v=exactRelation(e,exactEnv(env));return v==='UNKNOWN'?null:v==='PASS'}
function observationEnv(m,state,observations){
 const env=Object.assign(Object.create(null),m.params,state.x);
 for(const [k,v] of dict(observations)){if(!own(m.env,k)||own(m.params,k)||own(m.states,k)||!numeric(v))fail('OBSERVATION');env[k]=v}
 return env
}
function choose(m,state,env){
 const candidates=Object.entries(m.b.transitions).filter(([,tr])=>tr.from===state.q).map(([id,tr])=>[id,tr,guard(tr.guard,env)]),yes=candidates.filter(x=>x[2]===true),unknown=candidates.some(x=>x[2]===null);
 if(yes.length>1)return {status:'AMBIGUOUS'};
 if(unknown)return {status:'UNKNOWN'};
 if(!yes.length)return {status:'STAY'};
 return {status:'TRANSITION',transition:yes[0][1]}
}
function observe(m,state,observations){
 const result=choose(m,state,observationEnv(m,state,observations));
 return {status:result.status,state:result.status==='TRANSITION'?{q:result.transition.to,x:clone(state.x)}:clone(state)}
}
const address=(k)=>JSON.stringify([k,'K']),select=(p,k='A')=>admit(p).get(address(k)),rev=x=>Array.isArray(x)?x.map(rev):obj(x)?Object.fromEntries(Object.entries(x).reverse().map(([k,v])=>[k,rev(v)])):x;
const at=(m,q,T)=>observe(m,{q,x:{T}},{});
const bad=(fn,re)=>assert.throws(fn,re);
let count=0;function test(id,fn){fn();count++;console.log(id+' PASS')}
module.exports={admit,admitBehavior,passiveProject,contacts,contactOccurrences,model,expr,same,shape,dict,get,clone,own,numeric,fail,value,choose,observationEnv};
if(require.main===module)(async()=>{
 const p=db.parseJson(JSON.stringify(F)),a=select(p),b=select(p,'B'),m=a.m;
 test('A01',()=>{assert.equal(admit(p).size,2);assert.deepEqual(a.state,{q:'charge',x:{T:69}});assert.deepEqual(b.state,{q:'protect',x:{T:75}});assert.deepEqual(select(rev(p)).state,a.state);assert.deepEqual(at(m,'charge',80).state,{q:'protect',x:{T:80}});assert.equal(b.state.x.T,75);assert.equal(p.initial.A.parts.K.state.x.T,69)});
 test('A02',()=>{let q='charge';const result=[69,75,80,75,70].map(T=>(q=at(m,q,T).state.q));assert.deepEqual(result,['charge','charge','protect','protect','charge']);assert.equal(at(m,'protect',71).status,'STAY');assert.equal(at(m,'protect',70).status,'TRANSITION');assert.equal(at(m,'charge',79).status,'STAY')});
 test('A03',()=>{const charge=m.b.modes.charge,protect=m.b.modes.protect;assert.notDeepEqual(charge.equations,protect.equations);const observation={...m.params,eta:0.5,Uin:100,Iin:10,Uout:50,Iout:10};assert.equal(guard(charge.equations.powerBalance,observation),true);assert.equal(guard(charge.equations.powerBalance,{...m.params,Uin:100,Iin:10,Uout:90,Iout:10}),false);assert.equal(guard(protect.equations.Iout,observation),false);assert.equal(guard(charge.equations.powerBalance,{...observation,Iout:null}),null);assert.deepEqual(protect.equations.Iout,['eq',['ref','Iout'],['num',0,'A']]);assert.equal(value(['ref','Iout'],{}),null);assert.equal(value(['mul',['ref','Uout'],['ref','Iout']],{Uout:12}),null);assert.deepEqual(Object.keys(at(m,'charge',75).state).sort(),['q','x'])});
 test('A04',()=>{assert.equal(at(m,'charge',null).status,'UNKNOWN');const x=clone(p);x.moduleTypes.SolarController.behavior.transitions.other={from:'charge',to:'charge',guard:['ge',['ref','T'],['num',80,'degC']]};assert.equal(at(select(x).m,'charge',80).status,'AMBIGUOUS');assert.equal(at(select(rev(x)).m,'charge',80).status,'AMBIGUOUS');x.moduleTypes.SolarController.behavior.transitions.other.guard=['gt',['ref','Uin'],['num',0,'V']];assert.equal(at(select(x).m,'charge',80).status,'UNKNOWN');assert.equal(value(['div',['num',1,'1'],['num',0,'1']],{}),null);assert.notEqual(value(['mul',['num',Number.MAX_VALUE,'1'],['num',2,'1']],{}),null)});
 test('A05',()=>{const mutate=e=>{const x=clone(p);x.moduleTypes.SolarController.behavior.modes.charge.equations.T=e;return ()=>admit(x)};bad(mutate(['eq',['ref','Uin'],['ref','Iin']]),/DIMENSION/);bad(mutate(['eq',['ref','Uin'],['add',['ref','Uin'],['ref','Iin']]]),/DIMENSION/);bad(mutate(['eq',['ref','T'],['add',['ref','T'],['ref','Ta']]]),/ABSOLUTE/);bad(mutate(['eq',['d','T'],['ref','missing']]),/REFERENCE/);bad(mutate(['eq',['ref','T'],['sub',['ref','T'],['ref','Ta']]]),/DIMENSION/);assert.doesNotThrow(mutate(['eq',['ref','T'],['add',['ref','Ta'],['num',1,'K']]]));const x=clone(p);delete x.initial.B;bad(()=>admit(x),/INITIAL/);const z=clone(p);z.initial.A.parts.K.state.x.T=null;assert.equal(select(z).state.x.T,null)});
 const make=async root=>{const s=db.newStore(),g=await db.genesis(s,root,{publish:true});db.commit(s,g.stage);return [s,g.head]};
 const [s,h]=await make({entry:null,settings:{display:'A'},library:{},projects:{P:p}}),raw=JSON.stringify({projects:{P:db.readState(s,h,'/projects/P')}}),before=db.snapshot(s);
 const incoming=db.parseJson(raw).projects.P;admit(incoming);
 const occupied=clone(p);occupied.name='Другой проект';occupied.initial.A.parts.K.state.x.T=77;admit(occupied);const library={moduleTypes:{SolarController:{ports:{},terminals:{}}}};const [d,g]=await make({entry:null,settings:{display:'B'},library,projects:{P:occupied}});
 const ops=[{op:'test',path:'/projects',value:{P:occupied}},{op:'add',path:'/projects/P2',value:incoming}],stage=await db.preparePatch(d,g,ops,{timestamp:'2026-01-01T00:00:00.000Z'}),head=db.commit(d,stage.stage),reopened=db.adoptStore(db.snapshot(d));
 assert.equal((await db.openDatabase(reopened,head)).status,'complete');
 test('A06',()=>{const x=db.readState(reopened,head,'/projects/P2');assert.deepEqual(x,p);assert.deepEqual(select(x).state,a.state);assert.deepEqual(select(x,'B').state,b.state);assert.deepEqual(db.readState(reopened,head,'/projects/P'),occupied);assert.deepEqual(db.readState(reopened,head,'/library'),library);assert.deepEqual(db.readState(reopened,head,'/settings'),{display:'B'});assert.deepEqual(db.snapshot(s),before);assert.equal(at(select(x).m,'charge',80).status,'TRANSITION');assert.equal(guard(['gt',['ref','t'],['num',0,'s']],{t:1}),true)});
 test('A07',()=>{const old=require('./characteristics-project.json');assert.equal(run(old).checked,'FAIL');assert.equal(run(old,null),true);bad(()=>run(p,null),/FORMAT/)});
 assert.equal(count,7);console.log('S3-A 7/7 PASS')
})().catch(e=>{console.error(e);process.exitCode=1});
