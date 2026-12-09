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
module.exports={addressKey,addressSegments,memberKeys};
