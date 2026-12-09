'use strict';
const assert=require('node:assert/strict'),gate=require('./studio5-gate.cjs'),{fixture}=require('./studio5-fixture.cjs');
const eq=assert.deepEqual,key=JSON.stringify,clone=x=>JSON.parse(key(x));
function rows(n){return n.edges.flatMap(x=>x.members).concat(n.internal,n.incomplete,n.free)}
const p=fixture(),original=clone(p),subjects=gate.physicalMarkings(p);
const n=gate.globalPhysicalNetwork(p,'board'),b=gate.globalPhysicalNetwork(p,'building');
for(const m of [n,b]){
 const r=rows(m);eq(r.length,subjects.length);eq(m.total,subjects.length);eq(r.map(x=>key(x.address)).sort(),subjects.map(x=>key(x.address)).sort());
 assert.equal(new Set(r.map(x=>key(x.address))).size,r.length);
 assert(!r.some(x=>key(x.address)===key(['external','WP0'])));
 assert(r.some(x=>key(x.address)===key(['core','C0','p'])));
 assert(m.free.some(x=>key(x.address)===key(['internalCore','X','H','C','s'])));
 assert.equal(m.electricalContraction,false);
 for(const e of m.edges){
  assert(e.members.length>0);assert.notEqual(key(e.groups[0]),key(e.groups[1]));
  for(let i=1;i<e.points.length;i++){
   const [x,y]=e.points[i-1],[u,v]=e.points[i];assert((x===u)!==(y===v));
   for(const a of m.nodes)assert(!(x===u?x>a.x&&x<a.x+a.width&&Math.max(y,v)>a.y&&Math.min(y,v)<a.y+a.height:y>a.y&&y<a.y+a.height&&Math.max(x,u)>a.x&&Math.min(x,u)<a.x+a.width));
  }
 }
}
eq(n.edges.find(x=>key(x.groups)===key([['place','DB'],['place','R']])).members.length,6);
assert(!b.edges.some(x=>x.members.some(v=>key(v.address)===key(['core','C0','p']))));
assert(b.internal.some(x=>key(x.address)===key(['core','C0','p'])));
assert(n.nodes.some(x=>key(x.address)===key(['node','A','K'])&&x.kind==='unplaced'));
assert(n.nodes.some(x=>key(x.address)===key(['node','B','K'])&&x.kind==='unplaced'));
eq(p,original);console.log('S6C4GA-01 conservation, physical grouping, no alias, free cores and clear orthogonal lanes PASS');
const q=clone(p);q.conductors.W.ends[1]=null;
const u=gate.globalPhysicalNetwork(q,'board');assert(u.incomplete.some(x=>key(x.address)===key(['external','W'])&&x.ends[1]===null));
const marked=gate.markingCandidate(p,['core','C0','p'],{role:'plus',color:'red'});
eq(rows(gate.globalPhysicalNetwork(marked,'board')).find(x=>key(x.address)===key(['core','C0','p'])).marking,{role:'plus',color:'red'});
const reverse=clone(p);for(const name of ['nodes','conductors','cables','moduleTypes'])reverse[name]=Object.fromEntries(Object.entries(reverse[name]).reverse());reverse.physical.places=Object.fromEntries(Object.entries(reverse.physical.places).reverse());
eq(gate.globalPhysicalNetwork(reverse,'board'),n);
assert.throws(()=>gate.globalPhysicalNetwork(p,'other'),/NETWORK_SCALE/);
const empty=gate.globalPhysicalNetwork(gate.emptyProject('Empty'),'board');eq([empty.total,empty.nodes.length,empty.edges.length],[0,0,0]);
console.log('S6C4GA-02 incomplete ends, marking, deterministic order, empty and invalid scale PASS');
console.log('S6-C4g-A native global network 2/2 PASS');
