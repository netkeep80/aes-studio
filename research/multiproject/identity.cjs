'use strict';
// A single address spelling for persistent composite keys. Runtime traversal
// can use path segments; their JSON serialization is never a stored key.
function addressKey(segments){
 if(!Array.isArray(segments)||!segments.length||segments.some(x=>typeof x!=='string'||!x.length))throw Error('IDENTITY_ADDRESS');
 return '/'+segments.map(x=>x.replace(/~/g,'~0').replace(/\//g,'~1')).join('/')
}
module.exports={addressKey};
