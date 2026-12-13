'use strict';
// Executable contract research ONLY. Not an application validator, converter or renderer.
const fs=require('node:fs'),assert=require('node:assert/strict');
const html=fs.readFileSync(process.argv[2],'utf8');
const src=[...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].at(-1)[1];
const boundary=src.indexOf("'use strict';\nconst glyphs=");assert(boundary>0);
const section=(a,b)=>{const i=src.indexOf('function '+a+'('),j=src.indexOf('function '+b+'(',i+1);assert(i>=0&&j>i);return src.slice(i,j);};
const api=new Function(src.slice(0,boundary)+'\n'+section('autoPoints','wireDrawing')+'\n'+section('linePath','nodeBox')+'\nreturn {makeDemo,checkModel,nodePorts,autoPoints,displayedPoints,linePath};')();
const m=api.makeDemo();api.checkModel(m);
const link=m.links.line2;
assert.equal(link.from.node,'q1');assert.equal(link.to.node,'sa1');
const own=(o,k)=>Object.hasOwn(o,k);
const dict=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
// Synthetic observations; NOT geometry for any real manufacturer's apparatus.
const defs={q1:{'Q/1':{ports:{out:true},entry:{x:.25,side:'bottom'}},'Q~2':{ports:{out:true},entry:{x:.75,side:'bottom'}}},sa1:{'A/1':{ports:{a:true},entry:{x:.25,side:'top'}},'A~2':{ports:{a:true},entry:{x:.75,side:'top'}},unknown:{ports:{a:true},entry:null}}};
function validate(definitions){
  for(const [nid,ts] of Object.entries(definitions)){
    const n=m.nodes[nid];assert(n&&dict(ts));const used=new Set();
    for(const [key,t] of Object.entries(ts)){
      assert(key.length>0&&dict(t)&&!own(t,'id')&&dict(t.ports));
      for(const [p,v] of Object.entries(t.ports))assert(own(api.nodePorts(n),p)&&v===true);
      if(t.entry===null)continue;
      const e=t.entry;assert(dict(e)&&Number.isFinite(e.x)&&e.x>=0&&e.x<=1&&['top','bottom'].includes(e.side));
      const k=e.side+':'+e.x;assert(!used.has(k));used.add(k);
    }
  }
}
function resolve(definitions,end,key,box){
  if(key===null)return null;
  const ts=definitions[end.node];assert(ts&&own(ts,key),'unknown terminal');
  const t=ts[key];assert(own(t.ports,end.port),'incompatible port');
  if(!t.entry)return null;
  const side=t.entry.side==='top'?-1:1;
  return {x:box.x+box.w*t.entry.x,y:box.y+(side===1?box.h:0),side,node:end.node};
}
const boxes=new Map([['q1',{x:57,y:61,w:94,h:65}],['sa1',{x:155,y:61,w:143,h:65}]]);
function route(definitions,a,b,manual=[]){
  const start=resolve(definitions,link.from,a,boxes.get(link.from.node)),end=resolve(definitions,link.to,b,boxes.get(link.to.node));
  if(!start||!end)return null;
  const points=api.displayedPoints(start,end,manual,0,boxes,true);
  assert.strictEqual(points[0],start);assert.strictEqual(points.at(-1),end);
  assert(points.every((p,i)=>!i||p.x===points[i-1].x||p.y===points[i-1].y),'nonorthogonal sample');
  return points;
}
validate(defs);
const a=route(defs,'Q/1','A/1'),b=route(defs,'Q~2','A~2');
assert.notDeepEqual(a[0],b[0]);assert.notDeepEqual(a.at(-1),b.at(-1));
assert.deepEqual([a[0].x,a[0].y,b[0].x,b[0].y],[80.5,126,127.5,126]);
assert.deepEqual([a.at(-1).x,a.at(-1).y,b.at(-1).x,b.at(-1).y],[190.75,61,262.25,61]);
const shuffled=Object.fromEntries(Object.entries(defs).reverse().map(([k,v])=>[k,Object.fromEntries(Object.entries(v).reverse())]));
validate(shuffled);assert.deepEqual(route(shuffled,'Q/1','A/1'),a);
const old=boxes.get('q1');boxes.set('q1',{...old,x:old.x+49,w:188});
const moved=route(defs,'Q/1','A/1');assert.equal(moved[0].x,153);assert.equal(moved[0].y,126);assert.deepEqual(moved.at(-1),a.at(-1));boxes.set('q1',old);
const manual=[{x:80.5,y:148},{x:12,y:148},{x:12,y:38},{x:190.75,y:38}];
const path=route(defs,'Q/1','A/1',manual);assert.deepEqual(path.slice(2,-2),manual);assert.equal(api.linePath(path).startsWith('M80.5 126'),true);
assert.equal(route(defs,null,'A/1'),null);assert.equal(route(defs,'Q/1','unknown'),null);
assert.throws(()=>route(defs,'missing','A/1'));
assert.throws(()=>resolve(defs,{node:'q1',port:'in'},'Q/1',old));
for(const change of [d=>d.q1['Q/1'].entry.x=1.1,d=>d.q1['Q/1'].entry.side='left',d=>d.q1['Q/1'].ports={missing:true},d=>d.q1['Q/1'].id='Q/1',d=>d.q1['Q~2'].entry=d.q1['Q/1'].entry]){const bad=structuredClone(defs);change(bad);assert.throws(()=>validate(bad));}
assert.equal(m.format,'AES/3');assert(!own(m.nodes.q1,'terminals'));api.checkModel(m);
console.log('P0-04 A contract witness PASS: distinct selected terminals, permutation, move/resize, manual and automatic exact endpoints, unresolved and 7 negative cases; actual accepted router; synthetic geometry only; no runtime change');
console.log(JSON.stringify({a:api.linePath(a),b:api.linePath(b),moved:api.linePath(moved),manual:api.linePath(path)}));
