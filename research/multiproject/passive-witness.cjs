'use strict';
// Independent finite path oracle on the same admitted dictionary model.
const assert=require('node:assert/strict'),db=require(require('node:path').resolve(process.argv[2],'src/core-node.cjs'));
const {inspect}=require('./integrated-witness.cjs'),F=require('./passive-fixtures.json');
const key=JSON.stringify,clone=x=>JSON.parse(key(x)),entries=Object.entries;
const C=(id,k)=>['core',id,k],W=id=>['external',id],ep=n=>[n,'t'],p=n=>[n,'p'];
const wire=(a,b)=>({type:'Cu',ends:[ep(a),ep(b)]}),mutate=(m,fn)=>{const x=clone(m);fn(x);return x};
function oracle(m){
 const adjacency=new Map(),wires=new Set();let closed=m.scenarios.M1.topologyComplete;
 const type=n=>m.moduleTypes[m.nodes[n].type],ports=([n,k])=>Object.keys(type(n).ports[k]).map(t=>key([n,t]));
 for(const n of Object.keys(m.nodes))for(const t of Object.keys(type(n).terminals))adjacency.set(key([n,t]),[]);
 function add(ends,address=null){
  const id=address===null?null:key(address);if(id!==null)wires.add(id);
  if(ends.includes(null)){closed=false;return}
  const [a,b]=ends.map(key),edge={a,b,id};adjacency.get(a).push(edge);adjacency.get(b).push(edge)
 }
 for(const n of Object.keys(m.nodes))for(const f of Object.values(type(n).fixed??{}))add(f.ends.map(t=>[n,t]));
 for(const [id,c] of entries(m.cables))for(const [k,v] of entries(c.assignments))add(v.ends,C(id,k));
 for(const [id,w] of entries(m.conductors))add(w.ends,W(id));
 function paths(a,b){
  const used=new Set(),visited=new Set([a]);let found=false;
  function walk(u,path){
   if(u===b){found=true;for(const e of path)if(e.id!==null)used.add(e.id);return}
   for(const e of adjacency.get(u)){const v=e.a===u?e.b:e.a;if(visited.has(v))continue;visited.add(v);walk(v,[...path,e]);visited.delete(v)}
  }
  walk(a,[]);return {found,used}
 }
 function relation({ends}){
  const [a,b]=ends.map(ports);if(!a.length||!b.length)return {verdict:'UNKNOWN',wires:[]};
  const u=[...new Set([...a,...b])],used=new Set();let found=true;
  for(let i=0;i<u.length;i++)for(let j=i+1;j<u.length;j++){const v=paths(u[i],u[j]);found=found&&v.found;for(const k of v.used)used.add(k)}
  return {verdict:found?'PASS':closed?'FAIL':'UNKNOWN',wires:[...used].sort().map(JSON.parse)}
 }
 function separate({ends}){
  const [a,b]=ends.map(ports);if(!a.length||!b.length)return 'UNKNOWN';
  return a.some(x=>b.some(y=>paths(x,y).found))?'FAIL':closed?'PASS':'UNKNOWN'
 }
 const relations=Object.fromEntries(entries(m.connections).map(([k,v])=>[k,relation(v)]));
 return {relations,separation:Object.fromEntries(entries(m.separate).map(([k,v])=>[k,separate(v)])),
 reverse:Object.fromEntries([...wires].map(k=>[k,Object.keys(relations).filter(e=>relations[e].wires.some(w=>key(w)===k)).sort()]))}
}
function run(m,complete=true){
 const q={...m,scenarios:{...m.scenarios,M1:{...m.scenarios.M1,topologyComplete:complete}}},r=inspect(q);
 const result={relations:Object.fromEntries(entries(r.relations).map(([k,{verdict,wires}])=>[k,{verdict,wires}])),separation:r.separation,reverse:r.reverse};
 assert.deepEqual(result,oracle(q));return result
}
let passed=0;function test(id,fn){fn();passed++;console.log(id+' PASS')}
(async()=>{
 const A=F.A,B=F.B;
 test('B2a-01',()=>{const r=run(A);assert.deepEqual(r.relations,F.expected.A);assert.deepEqual(r.separation,{LN:'PASS'});assert.deepEqual(r.reverse,Object.fromEntries([[C('C','1'),['L']],[C('D','1'),['L']],[C('C','2'),['N']],[C('D','2'),['N']]].map(([k,v])=>[key(k),v])))});
 test('B2a-02',()=>{const r=run(B);assert.deepEqual(r.relations,F.expected.B);assert.deepEqual(r.reverse,{[key(C('C','1'))]:['E1','E2'],[key(W('W2'))]:['E1'],[key(W('W3'))]:['E2']})});
 test('B2a-03',()=>{const m=mutate(B,m=>Object.assign(m.conductors,{W4:wire('A','X'),W5:wire('X','B'),dead:wire('J','D'),loop1:wire('J','U'),loop2:wire('U','V'),loop3:wire('V','J')}));const r=run(m);assert.deepEqual(r.relations,F.expected.Balternate);for(const w of ['dead','loop1','loop2','loop3'])assert.deepEqual(r.reverse[key(W(w))],[])});
 test('B2a-04',()=>{const m=mutate(B,m=>m.conductors.parallel=wire('A','J'));const r=run(m);assert.deepEqual(r.relations.E1.wires,[C('C','1'),W('W2'),W('parallel')]);assert.deepEqual(r.reverse[key(W('parallel'))],['E1','E2'])});
 test('B2a-05',()=>{const m=mutate(B,m=>m.connections.E3={ends:[p('B'),p('C')]});const r=run(m);assert.deepEqual(r.relations.E3,{verdict:'PASS',wires:[W('W2'),W('W3')]});assert.deepEqual(Object.keys(r.relations),['E1','E2','E3']);assert.deepEqual(r.reverse[key(C('C','1'))],['E1','E2'])});
 test('B2a-06',()=>{const m=mutate(A,m=>m.cables.D.assignments['1'].ends[1]=null);const r=run(m);assert.deepEqual(r.relations.L,{verdict:'UNKNOWN',wires:[]});assert.equal(r.relations.N.verdict,'PASS');assert.equal(r.separation.LN,'UNKNOWN')});
 test('B2a-07',()=>{const m=mutate(A,m=>delete m.cables.D.assignments['1']);assert.equal(run(m).relations.L.verdict,'FAIL');assert.equal(run(m,false).relations.L.verdict,'UNKNOWN')});
 test('B2a-08',()=>{const m=mutate(B,m=>m.moduleTypes.T.ports.p={});assert.deepEqual(run(m).relations.E1,{verdict:'UNKNOWN',wires:[]})});
 test('B2a-09',()=>{const m=mutate(A,m=>m.conductors.short={type:'Cu',ends:[['S','l'],['S','n']]});assert.equal(run(m,false).separation.LN,'FAIL')});
 test('B2a-10',()=>{assert.throws(()=>run(mutate(A,m=>m.conductors.W4={core:['D','2'],ends:m.cables.D.assignments['2'].ends})),/SHAPE/);assert.throws(()=>run(mutate(A,m=>m.cables.D.assignments.missing={ends:[null,null]})),/REFERENCE/);assert.throws(()=>run(mutate(A,m=>m.cables.D.assignments=[])),/DICT/)});
 test('B2a-11',()=>{assert.throws(()=>run(mutate(B,m=>m.nodes.A.type='J')),/REFERENCE J/);assert.throws(()=>run(mutate(A,m=>m.connections.L.ends[1]=['A','p'])),/SCOPE/)});
 test('B2a-12',()=>{const m=mutate(A,m=>{m.physical.cableRoutes.C.pointsMm=[[0,0,0],[1000,0,0]];m.cables=Object.fromEntries(entries(m.cables).reverse());for(const c of Object.values(m.cables))c.assignments=Object.fromEntries(entries(c.assignments).reverse());m.nodes=Object.fromEntries(entries(m.nodes).reverse())});assert.deepEqual(run(m),run(A));assert.equal(m.cables.C.lengthM,12)});
 test('B2a-13',()=>{const m=mutate(A,m=>{m.moduleTypes.T.fixed={F:{ends:['l','n'],limits:null}};m.connections={internal:{ends:[['S','L'],['S','N']]}};m.separate={};m.conductors={};for(const c of Object.values(m.cables))c.assignments={}});assert.deepEqual(run(m).relations.internal,{verdict:'PASS',wires:[]})});
 test('B2a-14',()=>{const m=mutate(B,m=>m.moduleTypes.T.ports.q={t:true});assert.deepEqual(run(m),run(B));assert.equal(inspect(m).portConnectivity[key(['A','q'])].verdict,'PASS')});
 const stamp='2026-01-01T00:00:00.000Z';
 const make=async root=>{const s=db.newStore(),g=await db.genesis(s,root,{publish:true});db.commit(s,g.stage);return [s,g.head]};
 const [s,h]=await make({entry:null,settings:{},library:{},projects:{P1:A,P2:B}}),original=db.readState(s,h,'/projects/P2'),[t,g]=await make({entry:null,settings:{},library:{},projects:{P2:A}});
 const payload=clone({projects:{P2:original}}),st=await db.preparePatch(t,g,[{op:'test',path:'/projects',value:{P2:A}},{op:'add',path:'/projects/P3',value:payload.projects.P2}],{timestamp:stamp}),next=db.commit(t,st.stage);
 const reopened=db.adoptStore(db.snapshot(t));assert.equal((await db.openDatabase(reopened,next)).status,'complete');
 test('B2a-15',()=>{assert.deepEqual(db.readState(reopened,next,'/projects/P3'),B);assert.deepEqual(db.readState(reopened,next,'/projects/P2'),A);assert.deepEqual(run(db.readState(reopened,next,'/projects/P3')).relations,F.expected.B)});
 test('B2a-16',()=>{const m=mutate(B,m=>{m.connections={E1:{ends:[p('A'),p('B')]}};m.conductors={D:wire('A','B')};m.cables.C.assignments={}});const r=run(m);assert.deepEqual(r.relations,{E1:{verdict:'PASS',wires:[W('D')]}});assert.deepEqual(r.reverse,{[key(W('D'))]:['E1']})});
 test('B2a-17 recursive fixture identity',()=>{
  const fs=require('node:fs'),path=require('node:path');
  function walk(v,where){
   if(v===null||typeof v!=='object')return;
   if(Array.isArray(v)){assert(!v.some(x=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.hasOwn(x,'id')),where);v.forEach((x,i)=>walk(x,where+'/'+i));return}
   for(const [k,x] of entries(v)){
    assert(!k.startsWith('["'),where+'/'+k);
    if(k==='conductors')for(const [id,w] of entries(x))assert(!Object.hasOwn(w,'core')&&!Object.hasOwn(w,'cable'),where+'/'+k+'/'+id);
    walk(x,where+'/'+k)
   }
  }
  for(const name of fs.readdirSync(__dirname).filter(n=>n.endsWith('.json')))walk(db.parseJson(fs.readFileSync(path.join(__dirname,name),'utf8')),name)
 });
 assert.equal(passed,17);console.log('B2a 17/17 PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
