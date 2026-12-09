'use strict';
const {memberKeys}=require('./identity.cjs');
// B2b: малый исследовательский корпус; не production resolver.
const assert=require('node:assert/strict');
const db=require(require('node:path').resolve(process.argv[2],'src/core-node.cjs'));
const clone=x=>JSON.parse(JSON.stringify(x)), own=(o,k)=>o!==null&&typeof o==='object'&&Object.hasOwn(o,k);
const get=(o,k)=>{if(typeof k!=='string'||!own(o,k))throw Error('REFERENCE '+String(k));return o[k]};
const key=JSON.stringify, entries=Object.entries, fail=x=>{throw Error(x)};
const pair=x=>{if(!Array.isArray(x)||x.length!==2)fail('PAIR');return x};
const put=(o,k,v)=>Object.defineProperty(o,k,{value:v,enumerable:true,writable:true,configurable:true});
const parts=t=>t.parts||{};
function ordered(types,roots){
 const done=new Set(),active=new Set(),out=[];
 function visit(id){if(active.has(id))fail('TYPE_CYCLE '+id);if(done.has(id))return;active.add(id);const t=get(types,id);for(const p of Object.values(parts(t)))visit(p.type);active.delete(id);done.add(id);out.push(id)}
 for(const id of roots)visit(id);return out;
}
function graph(m){
 const types=m.moduleTypes, scopes=new Map(), adj=new Map(), wires=new Set();
 const type=(id)=>get(types,id);
 const rel=(t,x)=>{const [p,k]=pair(x);get(type(get(parts(t),p).type).terminals,k);return x};
 for(const id of ordered(types,Object.keys(types))){
  const t=type(id),mapped=new Set();
  for(const p of Object.values(t.ports||{})){const ks=memberKeys(p,'PORT_MAPPING');if(ks.length>1)fail('PORT_MAPPING');for(const k of ks){get(t.terminals,k);if(mapped.has(k))fail('PORT_MAPPING');mapped.add(k)}}
  for(const [a,b] of Object.values(t.fixed||{}).map(pair)){get(t.terminals,a);get(t.terminals,b);if(a===b)fail('SELF_FIXED')}
  for(const [a,b] of entries(t.bindings||{})){get(t.terminals,a);rel(t,b)}
  for(const [a,b] of Object.values(t.wires||{}).map(pair)){rel(t,a);rel(t,b);if(key(a)===key(b))fail('SELF_WIRE')}
 }
 function expand(path,id){
  const t=type(id);scopes.set(key(path),t);
  for(const k of Object.keys(t.terminals))adj.set(key([...path,k]),[]);
  for(const [p,v] of entries(parts(t)))expand([...path,p],v.type);
 }
 for(const [n,v] of entries(m.nodes))expand([n],v.type);
 function scope(path){if(!scopes.has(key(path)))fail('SCOPE '+key(path));return scopes.get(key(path))}
 function terminal(ref){if(!Array.isArray(ref)||ref.length<2)fail('ADDRESS');get(scope(ref.slice(0,-1)).terminals,ref.at(-1));return key(ref)}
 function port(ref){if(!Array.isArray(ref)||ref.length<2)fail('ADDRESS');const p=get(scope(ref.slice(0,-1)).ports||{},ref.at(-1));const k=Object.keys(p)[0];return k===undefined?null:terminal([...ref.slice(0,-1),k])}
 function edge(a,b,w=null){a=terminal(a);b=terminal(b);if(a===b)fail('SELF_EDGE');if(w!==null){w=key(w);if(wires.has(w))fail('WIRE_ID');wires.add(w)}adj.get(a).push([b,w]);adj.get(b).push([a,w])}
 for(const [s,t] of scopes){const p=JSON.parse(s);for(const [a,b] of Object.values(t.fixed||{}))edge([...p,a],[...p,b]);for(const [a,b] of entries(t.bindings||{}))edge([...p,a],[...p,...b]);for(const [w,[a,b]] of entries(t.wires||{}))edge([...p,...a],[...p,...b],['internal',...p,w])}
 for(const [id,w] of entries(m.conductors||{})){const [a,b]=pair(w.ends);if(a!==null)terminal(a);if(b!==null)terminal(b);if(a!==null&&b!==null)edge(a,b,['external',id])}
 function paths(a,b){const result=new Set(),seen=new Set(),walk=[];let found=false;if(a===null||b===null)return {found,wires:[]};seen.add(a);
  function visit(u){if(u===b){found=true;for(const w of walk)if(w!==null)result.add(w);return}for(const [v,w] of adj.get(u)){if(seen.has(v))continue;seen.add(v);walk.push(w);visit(v);walk.pop();seen.delete(v)}}
  visit(a);return {found,wires:[...result].sort().map(JSON.parse)};
 }
 const relations=Object.fromEntries(entries(m.connections||{}).map(([id,e])=>{const [a,b]=pair(e);return [id,paths(port(a),port(b))]}));
 return {scopes,relations};
}
// Candidate planning function: never mutate source or local dictionary.
// Collision resolution is deterministic for the same ordered traversal; no global dedup search.
function include(local,source,root){
 const order=ordered(source,[root]);
 graph({moduleTypes:Object.fromEntries(order.map(id=>[id,get(source,id)])),nodes:{}});
 const reserved=new Set([...Object.keys(local),...order]), mapping=Object.create(null), added=Object.create(null);
 for(const id of order){
  const value=clone(get(source,id));for(const p of Object.values(parts(value)))p.type=get(mapping,p.type);
  let dst=id;
  if(own(local,id)){
   if(assertDeep(local[id],value)){put(mapping,id,id);continue}
   let i=1;while(reserved.has(id+'~'+i))i++;dst=id+'~'+i;reserved.add(dst);
  }
  put(mapping,id,dst);put(added,dst,value);
 }
 return {root:get(mapping,root),mapping,added};
}
function assertDeep(a,b){try{assert.deepEqual(a,b);return true}catch{return false}}
const leaf={ports:{p:{t:true}},terminals:{t:{}},ratingA:10};
const inner={ports:{a:{a:true},b:{b:true}},terminals:{a:{},b:{}},parts:{K:{type:'Leaf'},R:{type:'Leaf'}},bindings:{a:['K','t'],b:['R','t']},wires:{W:[['K','t'],['R','t']]}};
const outer={ports:{a:{a:true},b:{b:true}},terminals:{a:{},b:{}},parts:{M:{type:'Inner'}},bindings:{a:['M','a'],b:['M','b']}};
const model={format:'AES/research-s2c',name:'Сборки',moduleTypes:{Leaf:leaf,Inner:inner,Outer:outer},nodes:{P:{type:'Outer'},Q:{type:'Outer'}},connections:{E:[['P','a'],['Q','b']],EP:[['P','a'],['P','b']]},conductors:{W:{ends:[['P','b'],['Q','a']]}},cables:{}};
const expected={E:{found:true,wires:[['external','W'],['internal','P','M','W'],['internal','Q','M','W']]},EP:{found:true,wires:[['internal','P','M','W']]}};
const mut=(fn,m=model)=>{const x=clone(m);fn(x);return x};
let count=0;function test(id,fn){fn();count++;console.log(id+' PASS')}
(async()=>{
 test('B2b-01',()=>{const r=graph(model);assert.equal(r.scopes.size,8);assert.ok(r.scopes.has(key(['P','M','K'])));assert.ok(r.scopes.has(key(['Q','M','K'])))});
 test('B2b-02',()=>assert.deepEqual(graph(model).relations,expected));
 test('B2b-03',()=>{const m=mut(m=>m.connections.N=[['P','M','K','p'],['P','M','R','p']]);assert.deepEqual(graph(m).relations.N,{found:true,wires:[['internal','P','M','W']]})});
 test('B2b-04',()=>{const m=mut(m=>delete m.moduleTypes.Outer.bindings.a);assert.deepEqual(graph(m).relations.E,{found:false,wires:[]})});
 test('B2b-05',()=>{const m=mut(m=>delete m.moduleTypes.Inner.wires.W);assert.equal(graph(m).relations.E.found,false);assert.equal(graph(m).relations.EP.found,false)});
 test('B2b-06',()=>{const m={moduleTypes:{Leaf:leaf,Part:{ports:{},terminals:{},parts:JSON.parse('{"a/b":{"type":"Leaf"},"a":{"type":"Nest"},"__proto__":{"type":"Leaf"},"~":{"type":"Leaf"}}')},Nest:{ports:{},terminals:{},parts:{b:{type:'Leaf'}}}},nodes:{P:{type:'Part'}},connections:{E:[['P','a/b','p'],['P','a','b','p']],F:[['P','__proto__','p'],['P','~','p']]}};const r=graph(m);assert.equal(r.scopes.size,6);assert.equal(r.relations.E.found,false);assert.equal(r.relations.F.found,false)});
 test('B2b-07',()=>assert.throws(()=>graph(mut(m=>m.moduleTypes.Unused={terminals:{},parts:{K:{type:'Unused'}}})),/TYPE_CYCLE/));
 test('B2b-08',()=>assert.throws(()=>graph(mut(m=>m.moduleTypes.Inner.parts.K.type='Absent')),/REFERENCE Absent/));
 test('B2b-09',()=>assert.throws(()=>graph(mut(m=>m.moduleTypes.Inner.bindings.a=['K','absent'])),/REFERENCE absent/));
 test('B2b-10',()=>assert.throws(()=>graph(mut(m=>m.connections.E[0]=['P','Missing','p'])),/SCOPE/));
 const local=clone(model.moduleTypes), source=mut(m=>{m.moduleTypes.Leaf.ratingA=20;m.moduleTypes.Unused={terminals:{}}}).moduleTypes;
 let plan;
 test('B2b-11',()=>{const p=include({},source,'Outer');assert.deepEqual(Object.keys(p.added),['Leaf','Inner','Outer']);assert.equal(p.root,'Outer');assert.equal(p.added.Leaf.ratingA,20)});
 test('B2b-12',()=>{const p=include(local,clone(local),'Outer');assert.equal(p.root,'Outer');assert.deepEqual(Object.keys(p.added),[])});
 test('B2b-13',()=>{plan=include(local,source,'Outer');assert.equal(plan.root,'Outer~1');assert.equal(plan.added['Outer~1'].parts.M.type,'Inner~1');assert.equal(plan.added['Inner~1'].parts.K.type,'Leaf~1');assert.equal(plan.added['Inner~1'].parts.R.type,'Leaf~1');assert.equal(plan.added['Leaf~1'].ratingA,20);assert.deepEqual(local,model.moduleTypes);assert.equal(source.Inner.parts.K.type,'Leaf')});
 test('B2b-14',()=>{const l={...local,'Leaf~1':{terminals:{}}};const s=clone(source);s['Leaf~2']={terminals:{}};s.Inner.parts.Z={type:'Leaf~2'};const p=include(l,s,'Outer');assert.equal(p.mapping.Leaf,'Leaf~3');assert.equal(p.mapping['Leaf~2'],'Leaf~2');assert.equal(p.added['Inner~1'].parts.Z.type,'Leaf~2')});
 test('B2b-15',()=>{const s=clone(source);s.Leaf.parts={Z:{type:'Outer'}};const before=clone(s),old=clone(local);assert.throws(()=>include(local,s,'Outer'),/TYPE_CYCLE/);assert.deepEqual(s,before);assert.deepEqual(local,old);delete s.Leaf;assert.throws(()=>include(local,s,'Outer'),/REFERENCE Leaf/);assert.deepEqual(local,old)});
 const stamp='2026-01-01T00:00:00.000Z',make=async root=>{const s=db.newStore(),g=await db.genesis(s,root,{publish:true});db.commit(s,g.stage);return [s,g.head]};
 const root={entry:null,settings:{},library:source,projects:{P1:model,P2:clone(model)}};
 const [s,h]=await make(root);
 const ops=[{op:'test',path:'/projects/P1/moduleTypes',value:local},{op:'test',path:'/projects/P1/nodes',value:model.nodes},{op:'test',path:'/library',value:source},...entries(plan.added).map(([k,v])=>({op:'add',path:'/projects/P1/moduleTypes/'+k.replace(/~/g,'~0').replace(/\//g,'~1'),value:v})),{op:'add',path:'/projects/P1/nodes/Z',value:{type:plan.root}}];
 const prepared=await db.preparePatch(s,h,ops,{timestamp:stamp});const next=db.commit(s,prepared.stage);
 const project=db.readState(s,next,'/projects/P1');
 test('B2b-16',()=>{assert.equal(project.moduleTypes.Leaf.ratingA,10);assert.equal(project.moduleTypes['Leaf~1'].ratingA,20);assert.equal(project.nodes.Z.type,'Outer~1');assert.deepEqual(graph(project).relations,expected);assert.deepEqual(db.readState(s,next,'/projects/P2'),model);assert.deepEqual(db.readState(s,next,'/library'),source)});
 const before=db.snapshot(s),rev=db.revision(s);await assert.rejects(db.preparePatch(s,next,ops,{timestamp:stamp}));
 test('B2b-17',()=>{assert.deepEqual(db.snapshot(s),before);assert.equal(db.revision(s),rev);assert.deepEqual(db.readState(s,next,'/projects/P1'),project)});
 const [t,g]=await make({entry:null,settings:{},library:local,projects:{P1:model}});
 const payload=JSON.parse(JSON.stringify({projects:{P1:project}}));
 const st=await db.preparePatch(t,g,[{op:'test',path:'/projects',value:{P1:model}},{op:'add',path:'/projects/P3',value:payload.projects.P1}],{timestamp:stamp});const tn=db.commit(t,st.stage);
 const reopened=db.adoptStore(db.snapshot(t));assert.equal((await db.openDatabase(reopened,tn)).status,'complete');
 test('B2b-18',()=>{const p=db.readState(reopened,tn,'/projects/P3');assert.deepEqual(p,project);assert.deepEqual(graph(p).relations,expected);assert.deepEqual(db.readState(reopened,tn,'/projects/P1'),model);assert.deepEqual(db.readState(reopened,tn,'/library'),local)});
 test('B2b-19',()=>{const bad=clone(source);bad.Inner.bindings.a=['K','absent'];const old=clone(local);assert.throws(()=>include(local,bad,'Outer'),/REFERENCE absent/);assert.deepEqual(local,old)});
 test('B2b-20',()=>{const p=db.readState(reopened,tn,'/projects/P3');p.connections.EZ=[['Z','a'],['Z','b']];assert.deepEqual(graph(p).relations.EZ,{found:true,wires:[['internal','Z','M','W']]});assert.deepEqual(graph(p).relations.EP,expected.EP);assert.equal(graph(p).scopes.get(key(['Z','M','K'])).ratingA,20);assert.equal(graph(p).scopes.get(key(['P','M','K'])).ratingA,10)});
 test('B2b-21',()=>{const a=JSON.parse('{"__proto__":{"terminals":{},"ratingA":10}}'),b=JSON.parse('{"__proto__":{"terminals":{},"ratingA":20}}');const p=include(a,b,'__proto__');assert.equal(p.root,'__proto__~1');assert.equal(p.added['__proto__~1'].ratingA,20);assert.equal(a['__proto__'].ratingA,10);assert.equal(Object.getPrototypeOf(p.mapping),null)});
 const cancellation=await db.preparePatch(s,next,[{op:'add',path:'/projects/P1/nodes/Cancelled',value:{type:plan.root}}],{timestamp:stamp});db.cancel(cancellation.stage);
 test('B2b-22',()=>{assert.deepEqual(db.snapshot(s),before);assert.equal(db.revision(s),rev);assert.deepEqual(db.readState(s,next,'/projects/P1'),project)});
 assert.equal(count,22);console.log('B2b 22/22 PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
