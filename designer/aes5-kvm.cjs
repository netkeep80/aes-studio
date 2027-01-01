'use strict';
// Differential test only: the published editor never reads AES/4 as AES/5.
const fs=require('node:fs'),assert=require('node:assert/strict');
function load(path){
 const html=fs.readFileSync(path,'utf8'),src=[...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].at(-1)[1];
 const end=src.indexOf("'use strict';\nconst glyphs=");assert(end>0);
 return src.slice(0,end);
}
const old=new Function(load(process.argv[2])+'\nreturn {makeDemo,checkModel,calculateCircuit};')();
(async()=>{
const {model}=await require('./native-test-source.cjs').loadNative(process.argv[3],process.argv[4]);
const api=new Function(model+'\nreturn {makeDemo,checkModel,calculateCircuit,entries,wireEntries,put,drop,setEntity,removeEntity,address,addressParts,bundleAddress,edgeAddress,pruneDiagramRoutes};')();
const m=api.makeDemo(),base=old.makeDemo();
const projection=structuredClone(m);projection.format='AES/4';projection.order={};
function rankKeys(o){return Object.entries(o).sort((a,b)=>a[1].rank-b[1].rank).map(([k,v])=>{delete v.rank;return k})}
for(const k of ['boards','nodes','links','areas','cables'])projection.order[k]=rankKeys(projection[k]);
for(const l of Object.values(projection.links))l.wireOrder=rankKeys(l.wires);
for(const s of [...Object.values(projection.cables),...Object.values(projection.links).flatMap(l=>Object.values(l.wires))])if(s.design)s.design.members=Object.keys(s.design.members).sort();
assert.deepEqual(projection,base);old.checkModel(projection);
const groups=[...['boards','nodes','links','areas','cables'].map(k=>m[k]),...Object.values(m.links).map(l=>l.wires)];
let count=0;
for(const group of groups){
 const a=structuredClone(group),keys=Object.keys(a).sort((x,y)=>a[x].rank-a[y].rank);
 const reversed=Object.fromEntries(Object.entries(a).reverse());
 const order=o=>Object.keys(o).sort((x,y)=>o[x].rank-o[y].rank);
 assert.deepEqual(order(reversed),keys);
 if(keys.length){
  const k=keys[Math.floor(keys.length/2)],v=structuredClone(a[k]);
  api.put(a,k,{...v,rank:100000});assert.deepEqual(order(a),keys);
  api.drop(a,k);const expected=keys.filter(x=>x!==k);assert.deepEqual(order(a),expected);
  api.put(a,k,v);assert.deepEqual(order(a),[...expected,k]);
  assert.deepEqual(order(a).map(k=>a[k].rank),keys.map((_,i)=>i));
 }count++;
}
assert.equal(count,33);
const a=structuredClone(m),ids=['room','socket','appliance'];ids.forEach((id,i)=>a.nodes[id].power={role:'load',mode:'AC1',watts:[23,46,69][i],volts:230,pf:1});
const c=a.cables.c16;c.length=10;c.section=1.5;c.design={method:'B2',factor:1,drop:0.08243478260869566,members:{room:true,socket:true,appliance:true}};
api.checkModel(a);
const expected=api.calculateCircuit(a,c);assert.equal(expected.candidate.section,2.5);
for(const permutation of [[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]]){
 c.design.members=Object.fromEntries(permutation.map(i=>[ids[i],true]));api.checkModel(a);assert.deepEqual(api.calculateCircuit(a,c),expected);
}
for(const k of Object.keys(m.cables))assert.deepEqual(api.calculateCircuit(m,m.cables[k]),old.calculateCircuit(base,base.cables[k]));
for(const tokens of [['a/b','~x'],['a','b','~x'],['__proto__','constructor'],['2','1'],['','~1']])assert.deepEqual(api.addressParts(api.address(...tokens)),tokens);
assert.notEqual(api.address('a/b'),api.address('a','b'));
const d=structuredClone(m);d.diagramRoutes={panels:{[api.bundleAddress('main','reserve')]:{color:'#112233'}},free:{[api.edgeAddress('line1','w1')]:{points:[{x:1,y:2},{x:1,y:3}]}}};api.checkModel(d);
api.removeEntity(d,'links','line1');assert(!d.diagramRoutes.free);assert(d.diagramRoutes.panels);api.checkModel(d);
// A cable core has no independent stock fields after the real wire form saves it.
const assigned=structuredClone(m);
const assignedWire=Object.values(assigned.links).flatMap(l=>Object.values(l.wires)).find(w=>w.cable);
for(const k of ['mark','section','material','length','design'])delete assignedWire[k];
api.checkModel(assigned);
const invalidPartial=structuredClone(assigned);
Object.values(invalidPartial.links).flatMap(l=>Object.values(l.wires)).find(w=>w.cable).material='Cu';
assert.throws(()=>api.checkModel(invalidPartial));
const invalidLoose=structuredClone(assigned);
const loose=Object.values(invalidLoose.links).flatMap(l=>Object.values(l.wires)).find(w=>!w.cable);
delete loose.material;assert.throws(()=>api.checkModel(invalidLoose));
console.log('AES/5 cable core stock contract: assigned without stock accepted, partial and incomplete loose stock refused PASS');
const bad=[
 x=>x.order={boards:[]},x=>x.unexpected=[{id:'a'}],x=>x.nodes.q1.extra=[{id:'b'}],x=>x.links.line1.wires.w1.extra=[{id:'c'}],
 x=>x.nodes.q1.place.extra=[],x=>x.nodes.q1.terminals.out.entry.extra=[],x=>x.nodes.room.power.extra=[],x=>x.nodes.q1.xy={x:1,y:2,extra:[]},
 x=>x.nodes.q1.area=[],x=>x.cables.c16.design.extra=[],x=>x.cables.c16.design.members={room:false},x=>x.cables.c16.design.members={missing:true},
 x=>x.cables.c16.design.members=['room'],x=>x.links.line1.wireOrder=['w1'],x=>x.boards.main.rank=-1,x=>x.boards.main.rank=2.5,x=>x.boards.main.rank=1,
 x=>x.diagramRoutes={panels:{'["main","reserve"]':{color:'#123456'}}},x=>x.diagramRoutes={panels:{'/reserve/main':{color:'#123456'}}},
 x=>x.diagramRoutes={panels:{'/main/missing':{color:'#123456'}}},x=>x.diagramRoutes={free:{'/links/line1/wires/missing':{color:'#123456'}}},
 x=>x.diagramRoutes={free:{'/links/line1/wires/~2':{color:'#123456'}}},x=>x.diagramRoutes={free:{'/links/line1/wires/w1':{points:[{x:1,y:2,extra:[]},{x:1,y:3}]}}},
 x=>x.links.line1.wires.w1.routes={main:[{x:1,y:2,id:'x'}]},x=>x.links.line1.wires.w1.cable=[],x=>x.links.line1.wires.w1.core=[],x=>x.format='AES/4'
];
for(const [i,mutate] of bad.entries()){const x=structuredClone(m);mutate(x);assert.throws(()=>api.checkModel(x),undefined,'negative '+i)}
// Check array type confusion across every actual field, including optional geometry and styles.
const typed=structuredClone(m);
typed.links.line1.wires.w1.routes.main=[{x:1,y:2}];
typed.diagramRoutes={free:{'/links/line1/wires/w1':{color:'#123456',points:[{x:1,y:2},{x:1,y:3}]}}};
api.checkModel(typed);
let arrayCases=0;
function visit(value,path=[]){
 const isPointSequence=Array.isArray(value)&&(path.at(-2)==='routes'||path.at(-1)==='points');
 if(path.length&&!isPointSequence)for(const invalid of [[],[value]]){
  const copy=structuredClone(typed),parent=path.slice(0,-1).reduce((o,k)=>o[k],copy);
  Object.defineProperty(parent,path.at(-1),{value:invalid,enumerable:true,writable:true,configurable:true});
  assert.throws(()=>api.checkModel(copy),undefined,'array type confusion '+path.join('/'));arrayCases++;
 }
 if(value&&typeof value==='object')for(const [key,child] of Object.entries(value))visit(child,[...path,key]);
}
visit(typed);
assert(arrayCases>2800);
console.log('AES/5 KVM native PASS: exact AES/4 demo correspondence, 33 rank CRUD groups, six threshold permutations, strict address paths, 27 negative cases and '+arrayCases+' array type cases; no runtime converter');

})().catch(error=>{console.error(error);process.exitCode=1;});
