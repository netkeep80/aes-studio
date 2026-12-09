'use strict';
// Integrated single-pole set profile; the earlier witnesses retain their original admission rules.
const assert=require('node:assert/strict'),db=require(require('node:path').resolve(process.argv[2],'src/core-node.cjs'));
const {report}=require('./cable-witness.cjs'),{planDefinitions,blank:oldBlank}=require('./closure-witness.cjs'),{references}=require('./cable-closure-witness.cjs');
const F=require('./port-project.json'),old=require('./cable-project.json');
const key=JSON.stringify,clone=x=>JSON.parse(key(x)),own=(o,k)=>Object.hasOwn(o,k),fail=x=>{throw Error(x)},e=(...p)=>key(p);
const kinds=['profiles','conductorTypes','cableTypes','moduleTypes'];
const blank=()=>({...oldBlank(),format:'AES/research-b2c-3',cableTypes:{}});
const run=(m,mode='M1')=>report(m,mode),mut=(f,m=F)=>{const x=clone(m);f(x);return x},bad=(fn,re)=>assert.throws(fn,re);
function equal(a,b,kind){try{assert.deepEqual(a,b);return true}catch{return false}}
function include(local,source,kind,root){return planDefinitions(local,source,kind,root,{kinds,blank,validate:p=>run(p,null),refs:references,equal})}
function project(){
 const p=blank();p.profiles=clone(F.profiles);p.conductorTypes=clone(F.conductorTypes);
 p.moduleTypes={T:{ports:{p:{a:true,b:true},q:{a:true},r:{}},terminals:{a:{},b:{},z:{}}},U:{ports:{p:{c:true}},terminals:{c:{}}}};
 p.nodes={A:{type:'T'},B:{type:'U'}};
 p.connections={E:{ends:[['A','p'],['B','p']]},Alias:{ends:[['A','q'],['A','p']]}};
 p.separate={S:{ends:[['A','p'],['B','p']]},Alias:{ends:[['A','q'],['A','p']]}};
 p.conductors={W:{type:'Cu4',ends:[['A','a'],['B','c']]}};
 p.scenarios={M1:{profile:'dc-test',topologyComplete:true,injectionsComplete:true,injectionsMa:{},voltages:{}}};return p
}
// Remove the unused unresolved port when checking a closed model.
const closed=()=>mut(m=>delete m.moduleTypes.T.ports.r,project());
let n=0;function test(id,fn){fn();n++;console.log(id+' PASS')}
(async()=>{
 test('C5-01',()=>{const r=run(F);assert.equal(r.base.portConnectivity[e('P','M','in')].verdict,'PASS');assert.equal(r.base.portConnectivity[e('P','N','in')].verdict,'PASS');assert.deepEqual(r.base.portConnectivity[e('P','M','in')].relations,[['fixed','P','M','F0']]);assert.equal(r.base.current[e('fixed','P','M','F0')].value,32);assert.deepEqual(r.cables,report(old).cables)});
 test('C5-02',()=>{const p=closed(),r=run(p).base;assert.equal(r.relations.E.verdict,'FAIL');assert.deepEqual(r.relations.E.wires,[['external','W']]);assert.equal(r.separation.S,'FAIL');assert.equal(r.portConnectivity[e('A','p')].verdict,'FAIL');assert.equal(r.relations.Alias.verdict,'FAIL');assert.equal(r.separation.Alias,'FAIL')});
 test('C5-03',()=>{const p=project(),r=run(p).base;assert.equal(r.relations.E.verdict,'FAIL');assert.equal(r.separation.S,'FAIL');assert.equal(r.portConnectivity[e('A','r')].verdict,'UNKNOWN');assert.equal(r.portConnectivity[e('A','q')].verdict,'PASS')});
 test('C5-04',()=>{const p=closed();p.conductors.V={type:'Cu4',ends:[['A','a'],['A','b']]};const r=run(p).base;assert.equal(r.relations.E.verdict,'PASS');assert.deepEqual(r.relations.E.wires,[['external','V'],['external','W']]);assert.deepEqual(r.portConnectivity[e('A','p')].wires,[['external','V']]);assert.deepEqual(r.reverse[e('external','V')],['Alias','E'])});
 test('C5-05',()=>{const p=closed();p.connections.Zero={ends:[['A','q'],['A','q2']]};p.separate.Zero=clone(p.connections.Zero);p.moduleTypes.T.ports.q2={a:true};const r=run(p).base;assert.equal(r.relations.Zero.verdict,'PASS');assert.deepEqual(r.relations.Zero.wires,[]);assert.equal(r.separation.Zero,'FAIL')});
 test('C5-06',()=>{const p=closed();delete p.conductors.W;const r=run(p).base;assert.equal(r.relations.E.verdict,'FAIL');assert.equal(r.separation.S,'PASS')});
 test('C5-07',()=>{const p=closed();p.conductors.W.ends[1]=null;const r=run(p).base;assert.equal(r.relations.E.verdict,'UNKNOWN');assert.equal(r.separation.S,'UNKNOWN');assert.deepEqual(r.reverse[e('external','W')],[])});
 test('C5-08',()=>{const p=project();p.connections.Empty={ends:[['A','r'],['A','p']]};p.separate.Empty=clone(p.connections.Empty);const r=run(p).base;assert.equal(r.relations.Empty.verdict,'UNKNOWN');assert.deepEqual(r.relations.Empty.wires,[]);assert.equal(r.separation.Empty,'UNKNOWN')});
 test('C5-09',()=>{const p=closed();p.conductors.V={type:'Cu4',ends:[['A','b'],['B','c']]};p.conductors.Parallel={type:'Cu4',ends:[['A','a'],['B','c']]};p.conductors.Dead={type:'Cu4',ends:[['A','a'],['A','z']]};const r=run(p).base;assert.equal(r.relations.E.verdict,'PASS');assert.deepEqual(r.relations.E.wires,[['external','Parallel'],['external','V'],['external','W']]);assert.deepEqual(r.reverse[e('external','Dead')],[])});
 test('C5-10',()=>{const p=closed();p.moduleTypes.T.terminals.x={};p.conductors.V={type:'Cu4',ends:[['A','a'],['A','b']]};for(const [k,a,b] of [['D1','a','z'],['D2','z','x'],['D3','x','a']])p.conductors[k]={type:'Cu4',ends:[['A',a],['A',b]]};assert.deepEqual(run(p).base.relations.E.wires,[['external','V'],['external','W']])});
 test('C5-11',()=>{for(const v of ['a',null,['a'],[],{a:false},{missing:true}])bad(()=>run(mut(m=>m.moduleTypes.Cross.ports.in=v),null),/PORT_SET|REFERENCE/);bad(()=>run({...old,format:'AES/research-b2c-2'},null),/FORMAT/);bad(()=>report({...F,format:'AES/research-b2c-1'},null),/FORMAT/)});
 test('C5-12',()=>{bad(()=>run(mut(m=>m.moduleTypes.Unused={ports:{p:{missing:true}},terminals:{}}),null),/REFERENCE missing/);bad(()=>run(mut(m=>m.connections.E1.ends[0]=['P','M','missing']),null),/REFERENCE missing/)});
 test('C5-13',()=>{assert.deepEqual(run(mut(m=>m.moduleTypes.Cross.ports.in=Object.fromEntries(Object.entries(m.moduleTypes.Cross.ports.in).reverse()))),run(F));assert.equal(run(blank(),null),true)});
 test('C5-14',()=>{const p=closed();p.moduleTypes.T.ports=JSON.parse('{"__proto__":{"a":true,"b":true},"q":{"a":true}}');p.connections.E.ends[0]=['A','__proto__'];p.connections.Alias.ends[1]=['A','__proto__'];p.separate.S.ends[0]=['A','__proto__'];p.separate.Alias.ends[1]=['A','__proto__'];assert.equal(run(p).base.portConnectivity[e('A','__proto__')].verdict,'FAIL')});
 test('C5-15',()=>{const p=mut(m=>{m.connections.Nested={ends:[['P','M','in'],['P','M','alias']]}});const r=run(p).base;assert.equal(r.relations.Nested.verdict,'PASS');assert.deepEqual(r.relations.Nested.relations,[['fixed','P','M','F0']]);assert.deepEqual(r.relations.Nested.wires,[])});
 test('C5-16',()=>{const x=clone(F);for(const t of Object.values(x.moduleTypes))for(const [id,p] of Object.entries(t.ports))if(Object.keys(p).length>1)t.ports[id]={[Object.keys(p)[0]]:true};const r=run(x).base,v=report(old).base;delete r.portConnectivity;delete v.portConnectivity;assert.deepEqual(r,v)});
 test('C5-17',()=>{const src=clone(F);src.moduleTypes.Cross.ports.in=Object.fromEntries(Object.entries(src.moduleTypes.Cross.ports.in).reverse());const p=include(F,src,'moduleTypes','Cross');assert.equal(p.root,'Cross');for(const k of kinds)assert.deepEqual(Object.keys(p.added[k]),[])});
 test('C5-18',()=>{const src=clone(F);src.moduleTypes.Cross.ports.in={b:true,a:true};const p=include(F,src,'moduleTypes','Cross');assert.equal(p.root,'Cross~1');assert.deepEqual(p.added.moduleTypes['Cross~1'].ports.in,{b:true,a:true});assert.deepEqual(F.moduleTypes.Cross.ports.in,{a:true,j:true})});
 test('C5-19',()=>{const p=include(blank(),F,'cableTypes','DC2');assert.equal(p.root,'DC2');assert.deepEqual(Object.keys(p.added.cableTypes),['DC2']);assert.deepEqual(Object.keys(p.added.moduleTypes),[])});
 const make=async root=>{const s=db.newStore(),g=await db.genesis(s,root,{publish:true});db.commit(s,g.stage);return [s,g.head]},stamp='2026-01-01T00:00:00.000Z';
 function admit(raw){const x=db.parseJson(raw),obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);if(!obj(x)||Object.keys(x).length!==1||!own(x,'projects')||!obj(x.projects)||Object.keys(x.projects).length!==1||!Object.keys(x.projects)[0].length)fail('ENVELOPE');const p=Object.values(x.projects)[0];run(p,null);return p}
 const [s,h]=await make({entry:null,settings:{},library:{},projects:{P1:F}}),[t,g]=await make({entry:null,settings:{},library:{},projects:{P1:blank()}});
 const p=admit(key({projects:{P1:db.readState(s,h,'/projects/P1')}})),ops=[{op:'test',path:'/projects',value:{P1:blank()}},{op:'add',path:'/projects/P2',value:p}],before=db.snapshot(t),rev=db.revision(t);
 test('C5-20',()=>{bad(()=>admit('{"projects":{"P":{},"\\u0050":{}}}'),/duplicate/i);bad(()=>admit(key({projects:{P1:{...old,format:'AES/research-b2c-2'}}})),/FORMAT/);assert.deepEqual(db.snapshot(t),before)});
 const cancel=await db.preparePatch(t,g,ops,{timestamp:stamp});db.cancel(cancel.stage);test('C5-21',()=>{assert.deepEqual(db.snapshot(t),before);assert.equal(db.revision(t),rev)});
 const st=await db.preparePatch(t,g,ops,{timestamp:stamp}),head=db.commit(t,st.stage),reopened=db.adoptStore(db.snapshot(t));assert.equal((await db.openDatabase(reopened,head)).status,'complete');
 test('C5-22',()=>{assert.deepEqual(db.readState(reopened,head,'/projects/P2'),F);assert.deepEqual(run(db.readState(reopened,head,'/projects/P2')),run(F));assert.deepEqual(db.readState(reopened,head,'/projects/P1'),blank())});
 const after=db.snapshot(t),newRev=db.revision(t);await assert.rejects(db.preparePatch(t,head,ops,{timestamp:stamp}));test('C5-23',()=>{assert.deepEqual(db.snapshot(t),after);assert.equal(db.revision(t),newRev)});
 test('C5-24',()=>{for(const x of [{projects:[F]},{projects:null},{projects:{'':F}},[{projects:{P:F}}],{projects:{P:F,Q:F}}])bad(()=>admit(key(x)),/ENVELOPE/);assert.deepEqual(admit(key({projects:JSON.parse('{"__proto__":'+key(F)+'}')})),F)});
 // Independent Floyd-Warshall connectivity and edge-subset path oracle on every
 // simple undirected graph with four labelled vertices. No reuse of graph DFS.
 let cases=0;
 test('C5-25',()=>{const vs=['a','b','c','d'],possible=[];for(let i=0;i<4;i++)for(let j=i+1;j<4;j++)possible.push([i,j]);
  const sets=[[0],[0,1],[0,1,2],[],[2,3]],others=[[0],[3],[1,3],[2],[]];
  for(let mask=0;mask<64;mask++){
   const edges=possible.map((p,i)=>({p,i})).filter(v=>mask&(1<<v.i));
   const R=Array.from({length:4},(_,i)=>Array.from({length:4},(_,j)=>i===j));
   for(const {p:[a,b]} of edges)R[a][b]=R[b][a]=true;
   for(let k=0;k<4;k++)for(let i=0;i<4;i++)for(let j=0;j<4;j++)R[i][j]=R[i][j]||(R[i][k]&&R[k][j]);
   for(let z=0;z<sets.length;z++)for(const complete of [true,false]){
    const a=sets[z],b=others[z],u=[...new Set([...a,...b])],closed=complete&&a.length&&b.length;
    const q=blank();q.profiles=clone(F.profiles);q.conductorTypes=clone(F.conductorTypes);
    q.moduleTypes={T:{ports:{p:Object.fromEntries(a.map(i=>[vs[i],true])),q:Object.fromEntries(b.map(i=>[vs[i],true]))},terminals:Object.fromEntries(vs.map(v=>[v,{}]))}};q.nodes={X:{type:'T'}};
    q.connections={E:{ends:[['X','p'],['X','q']]}};q.separate={S:clone(q.connections.E)};
    q.conductors=Object.fromEntries(edges.map(({p:[i,j],i:k})=>['W'+k,{type:'Cu4',ends:[['X',vs[i]],['X',vs[j]]]}]));
    q.scenarios={M1:{profile:'dc-test',topologyComplete:complete,injectionsComplete:true,injectionsMa:{},voltages:{}}};
    const r=run(q).base,connected=a.length&&b.length&&u.every(i=>R[u[0]][i]),separated=a.length&&b.length&&!a.some(i=>b.some(j=>R[i][j]));
    assert.equal(r.relations.E.verdict,connected?'PASS':closed?'FAIL':'UNKNOWN');assert.equal(r.separation.S,!a.length||!b.length?'UNKNOWN':!separated?'FAIL':closed?'PASS':'UNKNOWN');
    const used=new Set();
    if(a.length&&b.length)for(let sm=1;sm<(1<<edges.length);sm++){
     const chosen=edges.filter((_,k)=>sm&(1<<k)),deg=[0,0,0,0],links=[[],[],[],[]];
     for(const {p:[i,j]} of chosen){deg[i]++;deg[j]++;links[i].push(j);links[j].push(i)}
     const ends=deg.map((d,i)=>d===1?i:-1).filter(i=>i>=0);if(ends.length!==2||!ends.every(i=>u.includes(i))||deg.some(d=>d>2))continue;
     const seen=new Set([ends[0]]),todo=[ends[0]];for(const i of todo)for(const j of links[i])if(!seen.has(j)){seen.add(j);todo.push(j)}
     if(deg.some((d,i)=>d&&!seen.has(i)))continue;for(const {i} of chosen)used.add('W'+i)
    }
    const expected=[...used].sort();assert.deepEqual(r.relations.E.wires.map(v=>v[1]),expected);
    for(const {i} of edges)assert.deepEqual(r.reverse[e('external','W'+i)],used.has('W'+i)?['E']:[]);cases++
   }
  }assert.equal(cases,640);console.log('C5 exhaustive small graphs '+cases+'/640 PASS')});
 assert.equal(n,25);console.log('B2c.5 25/25 PASS')
})().catch(e=>{console.error(e);process.exitCode=1});
