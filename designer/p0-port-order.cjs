'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const html=fs.readFileSync(process.argv[2],'utf8');
const s=[...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].at(-1)[1];
const boundary=s.indexOf("'use strict';\nconst glyphs=");assert(boundary>0);
const box=s.slice(s.indexOf('function nodeBox('),s.indexOf('function drawBox('));
const api=new Function(s.slice(0,boundary)+'\n'+box+'\nreturn {makeDemo,checkModel,nodeBox,nodePorts,kinds};')();
const a=api.makeDemo(), n=a.nodes.q1;
n.ports={p2:{label:'P2',medium:'AC',dir:'in'},out:{label:'Out',medium:'AC',dir:'out'},p1:{label:'P1',medium:'AC',dir:'in'},in:{label:'In',medium:'AC',dir:'in'},A:{label:'A',medium:'AC',dir:'both'}};n.kind='custom';a.links.line1.to.port='p1';
api.checkModel(a);const b=structuredClone(a);b.nodes.q1.ports=Object.fromEntries(Object.entries(b.nodes.q1.ports).reverse());api.checkModel(b);assert.deepEqual(a,b);
const pos=m=>[...api.nodeBox('q1',m.nodes.q1,0,0,120,54).pins].map(([key,p])=>[key,p.x,p.y]);
console.log('P0-01 pin positions',JSON.stringify(pos(a)),JSON.stringify(pos(b)));
assert.deepEqual(pos(a),pos(b));assert.deepEqual(pos(a),[['in',30,0],['p1',60,0],['p2',90,0],['A',40,54],['out',80,54]]);
for(const kind of Object.keys(api.kinds).filter(k=>k!=='custom')){const n={kind};const expected=Object.entries(api.nodePorts(n));const original=[...expected.filter(([,p])=>p.dir==='in'),...expected.filter(([,p])=>p.dir!=='in')].map(([key])=>key);assert.deepEqual([...api.nodeBox('built-in',n,0,0,120,54).pins.keys()],original,kind);}
assert.deepEqual(Object.keys(a.nodes.q1.ports),['p2','out','p1','in','A']);
console.log('P0-01 native port permutations and built-in order PASS');
