'use strict';
const assert=require('node:assert/strict'),gate=require('./studio5-gate.cjs'),{fixture}=require('./studio5-fixture.cjs');
const {validatedPhysical}=require('../research/multiproject/physical-rating-witness.cjs');
const eq=assert.deepEqual,key=JSON.stringify,clone=x=>JSON.parse(key(x)),cmp=(a,b)=>key(a)<key(b)?-1:key(a)>key(b)?1:0;
const p=fixture(),original=clone(p),{geometry,inventory}=validatedPhysical(p);
const expected=[...Object.values(inventory.wires),...Object.values(inventory.cables).flatMap(c=>Object.values(c.cores))].map(w=>({address:w.address,type:w.type,ends:w.ends})).sort((a,b)=>cmp(a.address,b.address));
function verify(m,project=p,source=expected){
 eq(m.conductors.map(({address,type,ends})=>({address,type,ends})),source);
 eq(m.terminals.map(t=>key(t.address)).sort(),Object.keys(geometry.terminals).sort());
 eq(m.cards.map(c=>key(c.address)).sort(),Object.keys(inventory.nodes).sort());
 eq(m.electricalContraction,false);
 const coarse=gate.globalPhysicalNetwork(project,m.scale),membership=new Map(coarse.nodes.flatMap(g=>g.members.map(a=>[key(a),g.address])));
 for(const c of m.cards)eq(c.group,membership.get(key(c.address)));
 const ports=new Map(m.terminals.map(t=>[key(t.address),[t.x,t.y]]));
 for(const c of m.cards){
  assert(new Set(c.terminals.map(t=>key([t.x,t.y]))).size===c.terminals.length);
  for(const t of c.terminals)assert(c.terminals.length<=12?t.dx===0&&((t.dy===-1&&t.y===c.y)||(t.dy===1&&t.y===c.y+c.height)):t.dx===1&&t.dy===0&&t.x===c.x+c.width);
 }
 for(const w of m.conductors){
  const ends=w.ends??[null,null],known=ends.filter(x=>x!==null).length;
  if(!known){eq(w.points,null);continue}
  assert(w.points.length>=2);eq(w.stub,known===1);
  if(ends[0]!==null)eq(w.points[0],ports.get(key(ends[0])));
  if(ends[1]!==null)eq(w.points.at(-1),ports.get(key(ends[1])));
  for(let i=1;i<w.points.length;i++){
   const [x,y]=w.points[i-1],[u,v]=w.points[i];
   assert((x===u)!==(y===v));
   for(const a of m.cards)assert(!(x===u?x>a.x&&x<a.x+a.width&&Math.max(y,v)>a.y&&Math.min(y,v)<a.y+a.height:y>a.y&&y<a.y+a.height&&Math.max(x,u)>a.x&&Math.min(x,u)<a.x+a.width));
  }
 }
 for(let i=0;i<m.cards.length;i++)for(let j=i+1;j<m.cards.length;j++){
  const a=m.cards[i],b=m.cards[j];assert(!(a.x<b.x+b.width+12&&a.x+a.width+12>b.x&&a.y<b.y+b.height+12&&a.y+a.height+12>b.y))
 }
}
const a=gate.detailedPhysicalNetwork(p,'board'),b=gate.detailedPhysicalNetwork(p,'building');verify(a);verify(b);
assert(a.conductors.some(w=>key(w.address)===key(['core','C0','p'])));
assert(a.conductors.some(w=>key(w.address)===key(['internalCore','X','H','C','s'])&&w.points===null));
assert(a.terminals.some(t=>!t.pointKnown));
const columns=new Map();for(const c of a.cards){const k=key(c.group),items=columns.get(k)??[];items.push(c);columns.set(k,items)}
assert(new Set([...columns.values()].map(v=>v[0].x)).size===columns.size);
for(const items of columns.values()){assert(items.every(c=>c.x===items[0].x));assert(items.every((c,i)=>!i||c.y>=items[i-1].y+items[i-1].height+12))}
console.log('S6C4GB1-01 all inventory endpoints and S4 terminals exact, membership, unknown/free, orthogonal routes PASS');
const card=a.cards.find(c=>key(c.address)===key(['A','K'])),positions=new Map([[gate.addressKey(card.address),[card.x+80,card.y]]]),moved=gate.detailedPhysicalNetwork(p,'board',positions);
verify(moved);eq(moved.cards.find(c=>key(c.address)===key(card.address)).x,card.x+80);eq(p,original);
const other=a.cards.find(c=>key(c.address)!==key(card.address));
assert.throws(()=>gate.detailedPhysicalNetwork(p,'board',new Map([[gate.addressKey(card.address),[other.x,other.y]]])),/NETWORK_OVERLAP/);
assert.throws(()=>gate.detailedPhysicalNetwork(p,'board',new Map([[gate.addressKey(card.address),[-1,card.y]]])),/NETWORK_POSITION/);
assert.throws(()=>gate.detailedPhysicalNetwork(p,'board',new Map([['["missing"]',[12,12]]])),/NETWORK_NODE_REFERENCE/);
eq(gate.detailedPhysicalNetwork(p,'board'),a);
console.log('S6C4GB1-02 free relocation, complete endpoint invariants, overlap/coordinate/reference refusals and reset PASS');
const q=clone(p);q.conductors.W.ends[1]=null;
const u=gate.detailedPhysicalNetwork(q,'board'),w=u.conductors.find(w=>key(w.address)===key(['external','W']));
eq(w.ends,q.conductors.W.ends);assert(w.stub&&w.points.length===2);
const marked=gate.markingCandidate(p,['core','C0','p'],{role:'plus',color:'red'});
eq(gate.detailedPhysicalNetwork(marked,'board').conductors.find(w=>key(w.address)===key(['core','C0','p'])).marking,{role:'plus',color:'red'});
const reverse=clone(p);for(const field of ['nodes','conductors','cables','moduleTypes'])reverse[field]=Object.fromEntries(Object.entries(reverse[field]).reverse());
eq(gate.detailedPhysicalNetwork(reverse,'board'),a);
const empty=gate.detailedPhysicalNetwork(gate.emptyProject('Empty'),'board');eq([empty.total,empty.cards.length,empty.terminals.length],[0,0,0]);
console.log('S6C4GB1-03 incomplete stub, marking, deterministic order and empty project PASS');
console.log('S6-C4g-B1 native detail network 3/3 PASS');
