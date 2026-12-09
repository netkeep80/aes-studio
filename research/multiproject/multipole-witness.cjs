'use strict';
// Exact finite multi-terminal boundaries and declared mode laws; not a solver.
const {dict,get,shape,own,fail}=require('./hybrid-witness.cjs');
const {memberKeys}=require('./identity.cjs');
const {rat,binary,zero,neg,add,sub,mul,cmp,serial,rational,relation}=require('./hybrid-arithmetic.cjs');
const {dcExact,phasorExact}=require('./power-witness.cjs');
const key=JSON.stringify,sort=xs=>[...xs].sort(),bag=x=>x===undefined?{}:x;
const z=x=>x!==null&&cmp(x,zero)===0n;
const plus=(a,b)=>a===null||b===null?null:add(a,b),minus=(a,b)=>a===null||b===null?null:sub(a,b);
const product=(a,b)=>z(a)||z(b)?zero:a===null||b===null?null:mul(a,b),scale=(x,n,d=1)=>product(x,rat(BigInt(n),BigInt(d)));
const opposite=x=>x===null?null:neg(x),sum=xs=>xs.reduce(plus,zero),square=x=>product(x,x);
const combine=xs=>xs.includes('FAIL')?'FAIL':xs.length&&xs.every(x=>x==='PASS')?'PASS':'UNKNOWN';
const eq=(a,b)=>a===null||b===null?'UNKNOWN':cmp(a,b)===0n?'PASS':'FAIL';
const pairEq=(a,b)=>combine(a.map((x,i)=>eq(x,b[i])));
const serialize=x=>x.map(serial),prefix=(path,a)=>a.length>path.length&&path.every((k,i)=>a[i]===k);
const leaf=t=>!['parts','fixed','bindings','wires','internalCables'].some(k=>Object.keys(t[k]||{}).length)&&!Object.keys(t.behavior?.contacts||{}).length;
function validateGroups(p,q){
 for(const [id,t] of dict(p.moduleTypes)){
  const dst=get(q.moduleTypes,id);delete dst.powerBoundaries;
  for(const [k,d] of dict(bag(t.quantities)))if(own(d,'acCoordinate')){
   if(!['real','imag','a','b'].includes(d.acCoordinate)||!(d.unit==='V'&&own(d,'across')||d.unit==='A'&&own(d,'through')))fail('AC_COORDINATE');
   delete dst.quantities[k].acCoordinate
  }
  if(!own(t,'powerBoundaries'))continue;
  if(!leaf(t))fail('POWER_BOUNDARY_OWNER');
  const used=new Set();
  for(const [,g] of dict(t.powerBoundaries)){
   shape(g,['terminals'],['phaseOrder']);
   const ts=memberKeys(g.terminals,'POWER_BOUNDARY_TERMINALS');
   if(ts.length<2)fail('POWER_BOUNDARY_TERMINALS');
   for(const k of ts){get(t.terminals,k);if(used.has(k))fail('POWER_BOUNDARY_OVERLAP');used.add(k)}
   if(own(g,'phaseOrder')){
    const a=g.phaseOrder;
    if(ts.length!==4||!Array.isArray(a)||a.length!==3||new Set(a).size!==3||a.some(k=>!ts.includes(k)))fail('PHASE_ORDER')
   }
  }
  if(used.size!==Object.keys(t.terminals).length||!used.size)fail('POWER_BOUNDARY_COVERAGE')
 }
}
function occurrences(p,fn){
 function walk(path,id,initial){
  const t=get(p.moduleTypes,id);fn(path,t,initial);
  for(const [k,n] of dict(bag(t.parts)))walk([...path,k],n.type,own(initial.parts||{},k)?initial.parts[k]:{})
 }
 for(const [k,n] of dict(p.nodes))walk([k],n.type,own(p.initial,k)?p.initial[k]:{})
}
// z=a+b omega; omega^2+omega+1=0, omega=(-1+j sqrt(3))/2.
const obliqueNorm=([a,b])=>minus(plus(square(a),square(b)),product(a,b));
function obliquePower([a,b],[c,d]){
 const p=minus(plus(product(a,c),product(b,d)),scale(plus(product(a,d),product(b,c)),1,2));
 const q=scale(minus(product(b,c),product(a,d)),1,2);
 const u2=obliqueNorm([a,b]),i2=obliqueNorm([c,d]);
 return {activeW:serial(p),reactiveVarSqrt3:serial(q),apparentVA2:serial(product(u2,i2)),voltageRmsV2:serial(u2),currentRmsA2:serial(i2)}
}
const rotate=([a,b],back=false)=>back?[minus(b,a),opposite(a)]:[opposite(b),minus(a,b)];
// The six coordinates of three symmetric phases measure only a,b,b-a.
// Check every known linear constraint, not just comparisons to phase A.
function phaseConsistency([a,b],[c,d],[e,f]){
 const forms=[[a,opposite(d)],[b,opposite(e)],[c,opposite(f)]];
 const known=forms.map(xs=>xs.filter(x=>x!==null));
 if(known.some(xs=>xs.length===2&&eq(xs[0],xs[1])==='FAIL'))return 'FAIL';
 const [x,y,z]=known.map(xs=>xs[0]??null);
 if(eq(plus(x,z),y)==='FAIL')return 'FAIL';
 return known.every(xs=>xs.length===2)?'PASS':'UNKNOWN'
}
function symmetry(g,volt,curr){
 return combine([phaseConsistency(...g.phaseOrder.map(volt)),phaseConsistency(...g.phaseOrder.map(curr))])
}
function power(mode,u,i){return mode==='DC'?dcExact(u[0],i[0]):mode==='AC3'?obliquePower(u,i):phasorExact('AC1',u,i)}
function sumPowers(mode,ps){
 const fields=mode==='DC'?['activeW']:mode==='AC3'?['activeW','reactiveVarSqrt3']:['activeW','reactiveVar'];
 return Object.fromEntries(fields.map(k=>[k,serial(sum(ps.map(p=>p===null?null:rational(p[k]))))]))
}
function multiPower(p,e,vs,axes){
 const rows=[];
 occurrences(p,(path,t)=>{
  if(!own(t,'powerBoundaries'))return;
  const groups=[];
  for(const id of sort(Object.keys(t.powerBoundaries))){
   const g=t.powerBoundaries[id],ts=memberKeys(g.terminals,'POWER_BOUNDARY_TERMINALS'),ref=own(g,'phaseOrder')?ts.find(k=>!g.phaseOrder.includes(k)):ts[0];
   const voltage=k=>vs.map(v=>v.get(key([...path,k]),key([...path,ref]))),current=k=>axes.map(v=>opposite(v.inj(key([...path,k]))));
   const balance=combine([0,1].map(i=>eq(sum(ts.map(k=>current(k)[i])),zero)));
   const sym=own(g,'phaseOrder')?(e.mode==='AC3'?symmetry(g,voltage,current):'NOT_APPLICABLE'):'NOT_APPLICABLE';
   // Current closure of this explicit boundary, not a guessed split of a multipole.
   const value=balance==='PASS'?sumPowers(e.mode,ts.filter(k=>k!==ref).map(k=>power(e.mode,voltage(k),current(k)))):null;
   const coverage=value!==null&&Object.values(value).every(x=>x!==null)?'PASS':'UNKNOWN';
   groups.push([id,{reference:ref,terminals:ts,balance,symmetry:sym,power:value,powerCoverage:coverage}])
  }
  const gs=groups.map(([,v])=>v),total=gs.every(g=>g.balance==='PASS')?sumPowers(e.mode,gs.map(g=>g.power)):null;
  rows.push([key(path),{groups:Object.fromEntries(groups),total,verdict:combine(gs.flatMap(g=>[g.balance,g.powerCoverage,...(g.symmetry==='NOT_APPLICABLE'?[]:[g.symmetry])]))}])
 });
 return Object.fromEntries(rows.sort(([a],[b])=>a<b?-1:a>b?1:0))
}
function selected(mode,d,v){
 if(mode==='DC')return v[0];
 if(mode==='AC1')return d.acCoordinate==='real'?v[0]:d.acCoordinate==='imag'?v[1]:null;
 if(mode==='AC3')return d.acCoordinate==='a'?v[0]:d.acCoordinate==='b'?v[1]:null;
 return null
}
function boundary(path,terminal,g,axes){
 if(!g.complete)return [null,null];
 const k=key([...path,terminal]),parts=[];
 for(const x of g.edges){
  const [a,b]=x.ends;
  if(key(a)===k&&!prefix(path,b))parts.push([key(x.address),-1]);
  else if(key(b)===k&&!prefix(path,a))parts.push([key(x.address),1])
 }
 return parts.length?axes.map(v=>sum(parts.map(([id,n])=>scale(v.curr.get(id)??null,n)))):[null,null]
}
function modeLaws(p,e,vs,axes,g,assignment){
 const rows=[];
 occurrences(p,(path,t,initial)=>{
  if(!t.behavior)return;
  const id=key(path),q=assignment.get(id),m=get(t.behavior.modes,q),env=Object.create(null),quantities={};
  for(const [k,v] of dict(t.behavior.parameters))env[k]=binary(own(initial.parameters||{},k)?initial.parameters[k]:v.value);
  for(const [k,v] of dict(initial.state.x))env[k]=binary(v);
  for(const [k,d] of dict(bag(t.quantities))){
   let v;
   if(own(d,'across'))v=vs.map(x=>x.get(...d.across.map(k=>key([...path,k]))));
   else if(own(d,'through')){v=boundary(path,d.through,g,axes);if(d.positive==='out')v=v.map(opposite)}
   else continue;
   const val=selected(e.mode,d,v);env[k]=val;Object.defineProperty(quantities,k,{value:{unit:d.unit,value:serial(val)},enumerable:true})
  }
  const derivative=x=>Array.isArray(x)&&(x[0]==='d'||x.slice(1).some(derivative));
  const equations=Object.fromEntries(dict(m.equations).map(([id,x])=>[id,{kind:derivative(x)?'differential':'algebraic',verdict:relation(x,env)}])),constraints=Object.fromEntries(dict(m.constraints).map(([id,x])=>[id,relation(x,env)]));
  rows.push([id,{mode:q,quantities,equations,constraints,verdict:combine([...Object.values(equations).filter(x=>x.kind==='algebraic').map(x=>x.verdict),...Object.values(constraints)])}])
 });
 return Object.fromEntries(rows.sort(([a],[b])=>a<b?-1:a>b?1:0))
}
module.exports={validateGroups,multiPower,modeLaws,obliquePower,obliqueNorm,rotate};
