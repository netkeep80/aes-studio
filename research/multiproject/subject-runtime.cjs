'use strict';
// Native platform adapter; browser build links the pinned platform JSON
// functions at this same module boundary. No alternate JSON parser.
const db=require(require('node:path').resolve(process.argv[2],'src/core-node.cjs'));
const digestSha256=text=>require('node:crypto').createHash('sha256').update(text,'utf8').digest('hex');
module.exports={...db,digestSha256};
