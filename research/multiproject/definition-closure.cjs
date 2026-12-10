'use strict';
// A single collision planner over typed dependency edges, independent of subject profile.
const {get,clone,own,fail}=require('./hybrid-witness.cjs');
const key=JSON.stringify,put=(o,k,v)=>Object.defineProperty(o,k,{value:v,enumerable:true,writable:true,configurable:true});
const dictionaries=ks=>Object.fromEntries(ks.map(k=>[k,Object.create(null)]));
function equivalent(a,b){
 if(a===b)return true;
 if(a===null||b===null||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
 if(Array.isArray(a))return a.length===b.length&&a.every((v,i)=>equivalent(v,b[i]));
 const keys=Object.keys(a);return keys.length===Object.keys(b).length&&keys.every(k=>own(b,k)&&equivalent(a[k],b[k]))
}
function planDefinitions(local,source,rootKind,root,{kinds,blank,validate,refs,equal=equivalent}){
 // Explicit profile-specific references and admission, one collision planner.
 validate(local);
 const closure=dictionaries(kinds),order=[],active=new Set(),done=new Set();
 function visit(kind,id){const k=key([kind,id]);if(active.has(k))fail('TYPE_CYCLE');if(done.has(k))return;active.add(k);
  const v=get(get(source,kind),id);for(const r of refs(kind,v))visit(r.kind,r.o[r.field]);active.delete(k);done.add(k);put(closure[kind],id,clone(v));order.push([kind,id])
 }
 visit(rootKind,root);
 validate({...blank(),...clone(closure)});
 const reserved=Object.fromEntries(kinds.map(k=>[k,new Set([...Object.keys(local[k]),...Object.keys(closure[k])])])),mapping=dictionaries(kinds),added=dictionaries(kinds),assigned=Object.fromEntries(kinds.map(k=>[k,new Set()]));
 for(const [kind,id] of order){
  const v=clone(closure[kind][id]);
  for(const r of refs(kind,v))r.o[r.field]=get(mapping[r.kind],r.o[r.field]);
  let dst=id;
  if(own(local[kind],id)){
   if(equal(local[kind][id],v,kind)){put(mapping[kind],id,id);assigned[kind].add(id);continue}
   // Reuse only an equal local collision suffix not reserved as another source key.
   const prefix=id+'~', candidates=Object.keys(local[kind]).filter(k=>{
    if(!k.startsWith(prefix)||own(closure[kind],k)||assigned[kind].has(k))return false;
    const tail=k.slice(prefix.length),i=Number(tail);return Number.isSafeInteger(i)&&i>0&&String(i)===tail
   }).sort((a,b)=>Number(a.slice(prefix.length))-Number(b.slice(prefix.length)));
   const reuse=candidates.find(k=>equal(local[kind][k],v,kind));
   if(reuse!==undefined){put(mapping[kind],id,reuse);assigned[kind].add(reuse);continue}
   let i=1;while(reserved[kind].has(id+'~'+i))i++;dst=id+'~'+i;reserved[kind].add(dst)
  }
  assigned[kind].add(dst);put(mapping[kind],id,dst);put(added[kind],dst,v)
 }
 return {root:get(mapping[rootKind],root),mapping,added}
}
module.exports={planDefinitions,equivalent};
