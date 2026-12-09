'use strict';
const {memberKeys}=require('./identity.cjs');
// B2a: bounded passive witness, not a production validator or solver.
const assert=require('node:assert/strict');
const db=require(require('node:path').resolve(process.argv[2],'src/core-node.cjs'));
const F=require('./passive-fixtures.json');
const clone=x=>JSON.parse(JSON.stringify(x));
const own=(o,k)=>o!==null&&typeof o==='object'&&Object.hasOwn(o,k);
const get=(o,k)=>{if(typeof k!=='string'||!own(o,k))throw Error('REFERENCE '+String(k));return o[k]};
const key=x=>JSON.stringify(x), fail=x=>{throw Error(x)};
const pair=(x)=>{if(!Array.isArray(x)||x.length!==2)fail('PAIR');return x};
const entries=Object.entries;
function inspect(m,complete){
 const adj=new Map(),edges=[],used=new Set();
 const type=n=>get(m.moduleTypes,get(m.nodes,n).type);
 const pin=x=>{const [n,t]=pair(x);get(type(n).terminals,t);return key(x)};
 const port=x=>{const [n,p]=pair(x),t=type(n),q=Object.keys(get(t.ports,p))[0];return q===undefined?null:pin([n,q])};
 for(const t of Object.values(m.moduleTypes)){
  const mapped=new Set();
  for(const p of Object.values(t.ports)){const ks=memberKeys(p,'PORT_MAPPING');if(ks.length>1)fail('PORT_MAPPING');for(const k of ks){get(t.terminals,k);if(mapped.has(k))fail('PORT_MAPPING');mapped.add(k)}}
  for(const e of Object.values(t.fixed||{})){const [a,b]=pair(e);get(t.terminals,a);get(t.terminals,b);if(a===b)fail('SELF_FIXED')}
 }
 for(const [n,v] of entries(m.nodes))for(const t of Object.keys(type(n).terminals))adj.set(key([n,t]),[]);
 function add(id,a,b,wire){if(a===b)fail('SELF_EDGE');const edge={id,a,b,wire};edges.push(edge);adj.get(a).push(edge);adj.get(b).push(edge)}
 for(const n of Object.keys(m.nodes))for(const [id,[a,b]] of entries(type(n).fixed||{}))add(key(['fixed',n,id]),pin([n,a]),pin([n,b]),null);
 let closed=complete===true;
 for(const [id,c] of entries(m.cables)){
  if(!Object.keys(c.cores).length)fail('EMPTY_CORES');
  if(c.lengthM!==null&&(!Number.isFinite(c.lengthM)||c.lengthM<0))fail('LENGTH');
 }
 for(const [id,w] of entries(m.conductors)){
  const ends=pair(w.ends).map(x=>x===null?null:pin(x));
  if(own(w,'cable')!==own(w,'core'))fail('CORE_PAIR');
  if(own(w,'cable')){get(get(m.cables,w.cable).cores,w.core);const k=key([w.cable,w.core]);if(used.has(k))fail('CORE_COLLISION '+k);used.add(k)}
  if(ends.includes(null))closed=false;
  else add(key(['wire',id]),...ends,id);
 }
 for(const n of Object.keys(m.nodes))if(Object.values(type(n).ports).some(p=>!Object.keys(p).length))closed=false;
 const ends=(e)=>{const [a,b]=pair(e);if(key(a)===key(b))fail('SELF_INTENT');return [port(a),port(b)]};
 // Enumerate only in this small fixture. Vertex-simple paths; distinct parallel edges remain distinct.
 function paths(a,b){
  const wires=new Set();let found=false;
  if(a===null||b===null)return {found,wires:[]};
  const seen=new Set([a]),walk=[];
  function visit(u){
   if(u===b){found=true;for(const e of walk)if(e.wire!==null)wires.add(e.wire);return}
   for(const e of adj.get(u)){const v=e.a===u?e.b:e.a;if(seen.has(v))continue;seen.add(v);walk.push(e);visit(v);walk.pop();seen.delete(v)}
  }
  visit(a);return {found,wires:[...wires].sort()};
 }
 const relations=Object.fromEntries(entries(m.connections).map(([id,e])=>{const {found,wires}=paths(...ends(e));return [id,{verdict:found?'PASS':closed?'FAIL':'UNKNOWN',wires}]}));
 const separation=Object.fromEntries(entries(m.separate).map(([id,e])=>{const {found}=paths(...ends(e));return [id,found?'FAIL':closed?'PASS':'UNKNOWN']}));
 const reverse=Object.fromEntries(Object.keys(m.conductors).map(w=>[w,Object.keys(relations).filter(e=>relations[e].wires.includes(w)).sort()]));
 return {relations,separation,reverse};
}
const ep=(n)=>[n,'t'], p=(n)=>[n,'p'];
const wire=(a,b)=>({ends:[ep(a),ep(b)]});
const mutate=(m,fn)=>{const x=clone(m);fn(x);return x};
let passed=0;
function test(id,fn){fn();passed++;console.log(id+' PASS')}
(async()=>{
 const A=F.A,B=F.B;
 test('B2a-01',()=>{const r=inspect(A,true);assert.deepEqual(r.relations,F.expected.A);assert.deepEqual(r.separation,{LN:'PASS'});assert.deepEqual(r.reverse,{W1:['L'],W2:['L'],W3:['N'],W4:['N']})});
 test('B2a-02',()=>{const r=inspect(B,true);assert.deepEqual(r.relations,F.expected.B);assert.deepEqual(r.reverse,{W1:['E1','E2'],W2:['E1'],W3:['E2']})});
 test('B2a-03',()=>{const m=mutate(B,m=>Object.assign(m.conductors,{W4:wire('A','X'),W5:wire('X','B'),dead:wire('J','D'),loop1:wire('J','U'),loop2:wire('U','V'),loop3:wire('V','J')}));const r=inspect(m,true);assert.deepEqual(r.relations,F.expected.Balternate);for(const w of ['dead','loop1','loop2','loop3'])assert.deepEqual(r.reverse[w],[])});
 test('B2a-04',()=>{const m=mutate(B,m=>m.conductors.parallel=wire('A','J'));const r=inspect(m,true);assert.deepEqual(r.relations.E1.wires,['W1','W2','parallel']);assert.deepEqual(r.reverse.parallel,['E1','E2'])});
 test('B2a-05',()=>{const m=mutate(B,m=>m.connections.E3=[p('B'),p('C')]);const r=inspect(m,true);assert.deepEqual(r.relations.E3,{verdict:'PASS',wires:['W2','W3']});assert.deepEqual(Object.keys(r.relations),['E1','E2','E3']);assert.deepEqual(r.reverse.W1,['E1','E2'])});
 test('B2a-06',()=>{const m=mutate(A,m=>m.conductors.W2.ends[1]=null);const r=inspect(m,true);assert.deepEqual(r.relations.L,{verdict:'UNKNOWN',wires:[]});assert.equal(r.relations.N.verdict,'PASS');assert.equal(r.separation.LN,'UNKNOWN')});
 test('B2a-07',()=>{const m=mutate(A,m=>delete m.conductors.W2);assert.equal(inspect(m,true).relations.L.verdict,'FAIL');assert.equal(inspect(m,false).relations.L.verdict,'UNKNOWN')});
 test('B2a-08',()=>{const m=mutate(B,m=>m.moduleTypes.T.ports.p={});assert.deepEqual(inspect(m,true).relations.E1,{verdict:'UNKNOWN',wires:[]})});
 test('B2a-09',()=>{const m=mutate(A,m=>m.conductors.short={ends:[['S','l'],['S','n']]});assert.equal(inspect(m,false).separation.LN,'FAIL')});
 test('B2a-10',()=>{const m=mutate(A,m=>m.conductors.W4.core='1');assert.throws(()=>inspect(m,true),/CORE_COLLISION/);assert.throws(()=>inspect(mutate(A,m=>delete m.conductors.W1.core),true),/CORE_PAIR/)});
 test('B2a-11',()=>{const m=mutate(B,m=>m.nodes.A.type='J');assert.throws(()=>inspect(m,true),/REFERENCE J/);assert.throws(()=>inspect(mutate(A,m=>m.connections.L[1]=['A','p']),true),/REFERENCE A/)});
 test('B2a-12',()=>{const m=mutate(A,m=>{m.cableRoutes.C=[[0,0,0],[1000,0,0]];m.conductors=Object.fromEntries(Object.entries(m.conductors).reverse());m.nodes=Object.fromEntries(Object.entries(m.nodes).reverse())});assert.deepEqual(inspect(m,true),inspect(A,true));assert.equal(m.cables.C.lengthM,12)});
 test('B2a-13',()=>{const m=mutate(A,m=>{m.moduleTypes.T.fixed={F:['l','n']};m.connections={internal:[['S','L'],['S','N']]};m.separate={};m.conductors={}});assert.deepEqual(inspect(m,true).relations.internal,{verdict:'PASS',wires:[]})});
 test('B2a-14',()=>{const m=mutate(B,m=>m.moduleTypes.T.ports.q={t:true});assert.throws(()=>inspect(m,true),/PORT_MAPPING/)});
 const stamp='2026-01-01T00:00:00.000Z';
 const make=async root=>{const s=db.newStore(),g=await db.genesis(s,root,{publish:true});db.commit(s,g.stage);return [s,g.head]};
 const [s,h]=await make({entry:null,settings:{},library:{},projects:{P1:A,P2:B}});
 const original=db.readState(s,h,'/projects/P2');
 const [t,g]=await make({entry:null,settings:{},library:{},projects:{P2:A}});
 const payload=JSON.parse(JSON.stringify({projects:{P2:original}}));
 const st=await db.preparePatch(t,g,[{op:'test',path:'/projects',value:{P2:A}},{op:'add',path:'/projects/P3',value:payload.projects.P2}],{timestamp:stamp});
 const next=db.commit(t,st.stage);
 const reopened=db.adoptStore(db.snapshot(t));assert.equal((await db.openDatabase(reopened,next)).status,'complete');
 test('B2a-15',()=>{assert.deepEqual(db.readState(reopened,next,'/projects/P3'),B);assert.deepEqual(db.readState(reopened,next,'/projects/P2'),A);assert.deepEqual(inspect(db.readState(reopened,next,'/projects/P3'),true).relations,F.expected.B)});
 test('B2a-16',()=>{const m=mutate(B,m=>{m.connections={E1:[p('A'),p('B')]};m.conductors={D:wire('A','B')}});const r=inspect(m,true);assert.deepEqual(r.relations,{E1:{verdict:'PASS',wires:['D']}});assert.deepEqual(r.reverse,{D:['E1']})});
 assert.equal(passed,16);console.log('B2a 16/16 PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
