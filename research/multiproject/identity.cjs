'use strict';
// A single address spelling for persistent composite keys. Runtime traversal
// can use path segments; their JSON serialization is never a stored key.
function addressKey(segments){
 if(!Array.isArray(segments)||!segments.length||segments.some(x=>typeof x!=='string'||!x.length))throw Error('IDENTITY_ADDRESS');
 return '/'+segments.map(x=>x.replace(/~/g,'~0').replace(/\//g,'~1')).join('/')
}
function addressSegments(value){
 if(typeof value!=='string'||!value.startsWith('/'))throw Error('IDENTITY_ADDRESS');
 const parts=value.slice(1).split('/');
 if(parts.some(x=>!x.length||/~(?![01])/.test(x)))throw Error('IDENTITY_ADDRESS');
 const result=parts.map(x=>x.replace(/~1/g,'/').replace(/~0/g,'~'));
 if(addressKey(result)!==value)throw Error('IDENTITY_ADDRESS');
 return result
}
function memberKeys(value,error='IDENTITY_SET'){
 if(value===null||typeof value!=='object'||Array.isArray(value)||Object.entries(value).some(([k,v])=>!k.length||v!==true))throw Error(error);
 return Object.keys(value).sort()
}
// Pair key is an address of two canonical address strings, sorted by UTF-16
// code units. A voltage value means V(first)-V(second).
function pairKey(a,b){
 const ends=[addressKey(a),addressKey(b)].sort();
 if(ends[0]===ends[1])throw Error('SELF_PAIR');
 return addressKey(ends)
}
function pairSegments(id){
 const ends=addressSegments(id);
 if(ends.length!==2)throw Error('PAIR');
 if(ends[0]===ends[1])throw Error('SELF_PAIR');
 if(ends[0]>ends[1])throw Error('PAIR_ORDER');
 return ends.map(addressSegments)
}
// A read-only occurrence index. The only value is the original type key;
// no generated type IDs or copies of type definitions.
function occurrenceTypes(project){
 const result=new Map(),active=new Set(),entries=x=>{
  if(x===null||typeof x!=='object'||Array.isArray(x)||Object.keys(x).some(k=>!k))throw Error('DICT');
  return Object.entries(x)
 };
 function walk(path,id){
  if(typeof id!=='string'||!Object.hasOwn(project.moduleTypes,id))throw Error('REFERENCE '+String(id));
  if(active.has(id))throw Error('TYPE_CYCLE');
  if(result.size>=512)throw Error('PROFILE_LIMIT');
  const t=project.moduleTypes[id];entries(t);result.set(JSON.stringify(path),id);active.add(id);
  for(const [k,v] of entries(t.parts===undefined?{}:t.parts))walk([...path,k],v.type);
  active.delete(id)
 }
 for(const [k,v] of entries(project.nodes))walk([k],v.type);
 return result
}
module.exports={addressKey,addressSegments,memberKeys,pairKey,pairSegments,occurrenceTypes};
