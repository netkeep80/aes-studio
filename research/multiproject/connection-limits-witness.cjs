'use strict';
// Finite declared-design attachment and contact-group witness, not a safety certification.
const {project,report:reportB}=require('./internal-cable-witness.cjs');
const {clone,dict,get,shape,own,fail}=require('./hybrid-witness.cjs');
const key=JSON.stringify,bag=x=>x===undefined?{}:x,entries=x=>dict(bag(x)),prefix=(a,b)=>a.length<=b.length&&a.every((k,i)=>k===b[i]);
const verdict=xs=>xs.includes('FAIL')?'FAIL':xs.length&&xs.every(x=>x==='PASS')?'PASS':'UNKNOWN';
const integer=v=>Number.isSafeInteger(v)&&v>=0;
function source(p,s){if(s!==null)get(p.sources,s)}
function strip(p){
 if(p.format!=='AES/research-s4-c')fail('FORMAT');
 const b=clone(p);b.format='AES/research-s4-b';
 for(const [id,t] of dict(p.moduleTypes)){
  const q=b.moduleTypes[id];delete q.contactGroups;
  for(const [,g] of entries(t.contactGroups)){
   shape(g,['members','maxClosed','source']);source(p,g.source);
   if(!Array.isArray(g.members)||!g.members.length||new Set(g.members).size!==g.members.length)fail('GROUP_MEMBERS');
   for(const k of g.members)get(t.behavior?.contacts,k);
   if(g.maxClosed!==null&&(!integer(g.maxClosed)||g.maxClosed>g.members.length))fail('GROUP_LIMIT')
  }
  for(const [k,v] of dict(t.terminals))if(own(v,'attachment')){
   delete q.terminals[k].attachment;
   const a=v.attachment;if(a===null)continue;
   shape(a,['source'],['maxEnds','sectionMm2','materials']);source(p,a.source);
   if(a.maxEnds!=null&&!integer(a.maxEnds))fail('ATTACHMENT_COUNT');
   if(a.sectionMm2!=null){const x=a.sectionMm2;if(!Array.isArray(x)||x.length!==2||x.some(n=>!Number.isFinite(n)||n<=0)||x[0]>x[1])fail('ATTACHMENT_SECTION')}
   if(a.materials!=null&&(!Array.isArray(a.materials)||a.materials.some(s=>typeof s!=='string'||!s.length)||new Set(a.materials).size!==a.materials.length))fail('ATTACHMENT_MATERIAL')
  }
 }
 return b
}
function groupStatus(g,closed){
 const count=g.members.filter(k=>closed.includes(k)).length;
 return {closed:count,maxClosed:g.maxClosed,verdict:g.source===null||g.maxClosed===null?'UNKNOWN':count>g.maxClosed?'FAIL':'PASS'}
}
function report(p,scenario,choices=new Map(),onEvidence=null){
 const b=strip(p),base=reportB(b,scenario,choices,onEvidence),ts=new Map(),types=new Map(),wires=[];
 const add=(address,owner,ends,type)=>wires.push({address,owner,ends,type:get(p.conductorTypes,type)});
 function walk(path,id){
  const t=get(p.moduleTypes,id);types.set(key(path),t);
  for(const [k,v] of dict(t.terminals))ts.set(key([...path,k]),{address:[...path,k],rule:v.attachment??null});
  for(const [k,w] of entries(t.wires))add(['internal',...path,k],path,w.ends.map(e=>[...path,...e]),w.type);
  for(const [k,n] of entries(t.parts))walk([...path,k],n.type)
 }
 for(const [k,n] of dict(p.nodes))walk([k],n.type);
 for(const [k,w] of dict(p.conductors)){
  const type=own(w,'type')?w.type:get(get(p.cableTypes,get(p.cables,w.core[0]).type).cores,w.core[1]).type;
  add(['external',k],null,w.ends,type)
 }
 for(const c of Object.values(base.internalCables))for(const [k,v] of dict(c.cores))if(v.ends!==null)add(v.address,c.owner,v.ends,get(get(p.cableTypes,c.type).cores,k).type);
 const typeGroups=Object.fromEntries(dict(p.moduleTypes).flatMap(([id,t])=>entries(t.contactGroups).map(([k,g])=>[key([id,k]),Object.fromEntries(dict(t.behavior.modes).map(([q,m])=>[q,groupStatus(g,m.closedContacts||[])]))])));
 const groups=Object.fromEntries([...types].flatMap(([path,t])=>entries(t.contactGroups).map(([k,g])=>{
  const worlds=base.network.worlds.map(w=>groupStatus(g,get(t.behavior.modes,w.modes[path]).closedContacts||[]));
  const vs=worlds.map(w=>w.verdict);return [key(['contactGroup',...JSON.parse(path),k]),{worlds,verdict:vs.every(v=>v==='FAIL')?'FAIL':vs.every(v=>v==='PASS')?'PASS':'UNKNOWN'}]
 })));
 const attachments=Object.fromEntries([...ts].map(([k,t])=>{
  const known=[],possible=[];
  for(const w of wires){
   if(w.ends.some(e=>e!==null&&key(e)===k)){known.push(w);continue}
   if(w.ends.includes(null)&&(w.owner===null||prefix(w.owner,t.address)&&t.address.length>w.owner.length))possible.push(w)
  }
  // One conductor can contribute at most one end at a given terminal: self-edges forbidden.
  const lo=known.length,hi=lo+possible.length,a=t.rule,valid=a!==null&&a.source!==null;
  const max=valid?a.maxEnds??null:null;
  const count=max===null?'UNKNOWN':lo>max?'FAIL':hi<=max?'PASS':'UNKNOWN';
  function compatibility(rule,ok){
   if(!valid||rule==null)return 'UNKNOWN';
   if(known.some(w=>!ok(w.type,rule)))return 'FAIL';
   return possible.some(w=>!ok(w.type,rule))?'UNKNOWN':'PASS'
  }
  const section=compatibility(a?.sectionMm2,(t,[min,max])=>min<=t.sectionMm2&&t.sectionMm2<=max);
  const material=compatibility(a?.materials,(t,set)=>set.includes(t.material));
  return [k,{known:known.map(w=>w.address).sort((a,b)=>key(a).localeCompare(key(b))),possible:possible.map(w=>w.address).sort((a,b)=>key(a).localeCompare(key(b))),minEnds:lo,maxEnds:hi,count,section,material,verdict:verdict([count,section,material])}]
 }));
 return {base,typeGroups,groups,attachments,declaredDesignOnly:true,completeMountingAssessment:false}
}
module.exports={strip,report,groupStatus};
