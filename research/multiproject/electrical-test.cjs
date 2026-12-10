'use strict';
const {addressKey,pairKey}=require('./identity.cjs');
const assert=require('node:assert/strict'),db=require(require('node:path').resolve(process.argv[2],'src/core-node.cjs'));
const {analyze}=require('./electrical-witness.cjs'),{clone}=require('./hybrid-witness.cjs'),F=require('./s4-final-project.json');
const key=JSON.stringify,r=(n,d=1)=>({n:String(n),d:String(d)}),z=r(0),eq=(a,b)=>assert.deepEqual(a,b);
const pair=(a,b)=>[r(a),r(b)],W=(v,...a)=>v.edges[key(a)],B=(v,...a)=>v.boundaries[key(a)],one=(p,s='AC',m=new Map())=>analyze(p,s,m).worlds[0];
function fixture(){
 const p={format:'AES/research-s5-b2',name:'Синтетический DC/AC1 источник, реле и две нагрузки',sources:clone(F.sources),profiles:{...clone(F.profiles),ac:{currentKind:'AC1',description:'Синусоидальный контроль',source:'synthetic',frequencyHz:50}},
  moduleTypes:{Load:clone(F.moduleTypes.Load),Relay:clone(F.moduleTypes.Relay),Cross:clone(F.moduleTypes.Cross)},conductorTypes:{Cu4:clone(F.conductorTypes.Cu4)},cableTypes:{},nodes:{S:{type:'Load'},R:{type:'Relay'},J:{type:'Cross'},L1:{type:'Load'},L2:{type:'Load'}},connections:{},separate:{},cables:{},conductors:{},physical:{places:{},rails:{},placements:{},cableRoutes:{}},scenarios:{},initial:{R:{state:{q:'closed',x:{}}}}};
 p.moduleTypes.Load.quantities={U:{domain:'real',unit:'V',across:['p','n']},I:{domain:'real',unit:'A',through:'p',positive:'into'}};
 const wire=(id,a,b)=>p.conductors[id]={type:'Cu4',ends:[a,b]};
 wire('S',['S','p'],['R','a']);wire('R',['R','b'],['J','a']);wire('L1',['J','b'],['L1','p']);wire('L2',['J','c'],['L2','p']);wire('N1',['L1','n'],['S','n']);wire('N2',['L2','n'],['S','n']);
 const vals={SP:[['S','p'],[6,-8]],SN:[['S','n'],[-6,8]],L1P:[['L1','p'],[-3,4]],L1N:[['L1','n'],[3,-4]],L2P:[['L2','p'],[-3,4]],L2N:[['L2','n'],[3,-4]]};
 // Voltage is V(first)-V(second); no equality inferred from mere conductivity.
 const voltages=Object.fromEntries(['S','L1','L2'].map(k=>[pairKey([k,'n'],[k,'p']),[-120,0]]));
 p.scenarios.AC={profile:'ac',topologyComplete:true,injectionsComplete:true,injectionsA:Object.fromEntries(Object.values(vals).map(([terminal,value])=>[addressKey(terminal),value])),voltages};
 p.scenarios.DC={profile:'dc-test',topologyComplete:true,injectionsComplete:true,injectionsMa:Object.fromEntries(Object.values(vals).map(([terminal,value])=>[addressKey(terminal),value[0]*1000])),voltages:Object.fromEntries(Object.keys(voltages).map(k=>[k,-48]))};
 return p
}
const p=fixture(),mut=f=>{const x=clone(p);f(x);return x},bad=(f,re)=>assert.throws(f,re);
let n=0,cases=0;function test(id,f){f();n++;console.log(id+' PASS')}
(async()=>{
 const x=db.parseJson(key(p)),a=one(x),d=one(x,'DC');
 test('S5B2A-01 same physical graph DC and AC1',()=>{
  eq(Object.keys(a.edges),Object.keys(d.edges));eq(W(a,'external','S').currentA,pair(6,-8));eq(W(a,'fixed','J','F0').currentA,pair(6,-8));eq(W(a,'contact','R','K').currentA,pair(6,-8));eq(W(a,'external','S').rmsA2,r(100));eq(W(d,'external','S').currentA,pair(6,0));
  assert.equal(a.compatibility,'UNKNOWN');assert.equal(a.existenceProven,false)
 });
 test('S5B2A-02 source and loads passive sign',()=>{
  eq(B(a,'S').power.activeW,r(-720));eq(B(a,'S').power.reactiveVar,r(-960));eq(B(a,'L1').power.activeW,r(360));eq(B(a,'L1').power.reactiveVar,r(480));eq(B(a,'L2').power,B(a,'L1').power);
  eq(B(d,'S').power.activeW,r(-288));eq(B(d,'L1').power.activeW,r(144));assert.equal(B(a,'R'),undefined);assert.equal(B(a,'J'),undefined);
  assert.equal(B(one(mut(q=>delete q.moduleTypes.Load.quantities)),'L1'),undefined)
 });
 test('S5B2A-03 mode and cyclic ambiguity',()=>{
  const open=one(p,'AC',new Map([[key(['R']),['open']]]));assert.equal(W(open,'contact','R','K'),undefined);assert.equal(open.compatibility,'FAIL');
  const both=analyze(p,'AC',new Map([[key(['R']),['open','closed']]]));assert.equal(both.worlds.length,2);assert.equal(both.compatibility,'UNKNOWN');
  const cy=one(mut(q=>q.conductors.parallel=clone(q.conductors.L1)));eq(W(cy,'external','L1').currentA,[null,null]);eq(W(cy,'external','S').currentA,pair(6,-8))
 });
 test('S5B2A-04 unknown component and independent axis',()=>{
  const t=one(mut(q=>q.scenarios.AC.injectionsA['/L1/p'][1]=null));
  eq(W(t,'external','S').currentA,[r(6),null]);eq(W(t,'external','N1').currentA,pair(3,-4));eq(B(t,'L2').power.activeW,r(360));
  const inc=one(mut(q=>q.scenarios.AC.topologyComplete=false));eq(W(inc,'external','S').currentA,[null,null]);assert.equal(inc.compatibility,'UNKNOWN')
 });
 test('S5B2A-05 voltage paths and contradictions',()=>{
  const y=mut(q=>{const s=q.scenarios.AC;delete s.voltages[pairKey(["L1","n"],["L1","p"])];s.voltages[pairKey(["L1","p"],["S","p"])]=[10,0];s.voltages[pairKey(["S","n"],["L1","n"])]=[10,0]});
  eq(B(one(y),'L1').power.activeW,r(360));
  y.scenarios.AC.voltages[pairKey(["L1","n"],["L1","p"])]=[-119,0];
  const f=one(y);assert.equal(f.compatibility,'FAIL');eq(B(f,'L1').voltageV,[null,z]);eq(B(f,'L2').power.activeW,r(360));
  const b=one(mut(q=>q.scenarios.AC.injectionsA['/L1/n']=[1,-4]));assert.equal(B(b,'L1').balance,'FAIL');assert.equal(B(b,'L1').power,null)
 });
 test('S5B2A-06 admission all scenarios and order',()=>{
  const {pairSegments}=require('./identity.cjs');
  const p1=['x/y','~a'],p2=['x','y','~a'],id=pairKey(p1,p2);
  eq(pairKey(p2,p1),id);eq(pairSegments(id),[p2,p1].sort((a,b)=>addressKey(a)<addressKey(b)?-1:1));
  assert.notEqual(id,pairKey(['x','y/~a'],p2));
  bad(()=>pairSegments(addressKey([addressKey(p2),addressKey(p1)].sort().reverse())),/PAIR_ORDER/);
  bad(()=>one(mut(q=>q.scenarios.AC.injectionsA['/missing/p']=[1,0])),/ELECTRICAL_TERMINAL/);
  bad(()=>one(mut(q=>q.scenarios.AC.injectionsA['/S/p']={terminal:['S','p'],value:[1,0]})),/AC_PHASOR/);
  bad(()=>one(mut(q=>q.scenarios.AC.injectionsA.dup=clone(q.scenarios.AC.injectionsA['/S/p'])),'DC'),/IDENTITY_ADDRESS/);
  bad(()=>one(mut(q=>q.scenarios.AC.voltages[pairKey(["L1","n"],["L1","p"])]=[1])),/AC_PHASOR/);
  bad(()=>one(mut(q=>q.scenarios.AC.voltages[pairKey(["L1","n"],["L1","p"])]={ends:[['L1','n'],['L1','p']],value:[-120,0]})),/AC_PHASOR/);
  bad(()=>one(mut(q=>q.scenarios.AC.voltages[addressKey(['/L1/p','/L1/n'])]=[120,0])),/PAIR_ORDER/);
  bad(()=>one(mut(q=>q.scenarios.AC.voltages[addressKey(['/L1/p','/L1/p'])]=[0,0])),/SELF_PAIR/);
  bad(()=>one(mut(q=>q.scenarios.AC.voltages[pairKey(["L1","n"],["missing","p"])]=[0,0])),/ELECTRICAL_TERMINAL/);
  bad(()=>one(mut(q=>q.profiles.ac.frequencyHz=0)),/AC_PROFILE/);
  const rev=o=>Array.isArray(o)?o.map(rev):o&&typeof o==='object'?Object.fromEntries(Object.entries(o).reverse().map(([k,v])=>[k,rev(v)])):o;
  const before=key(x);eq(one(rev(x)),a);assert.equal(key(x),before)
 });
 test('S5B2A-07 finite independent KCL oracle',()=>{
  for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++)for(let k=-2;k<=2;k++)for(let l=-2;l<=2;l++){
   const q=mut(q=>{const v=q.scenarios.AC.injectionsA;
    v['/S/p']=[i+k,j+l];v['/S/n']=[-i-k,-j-l];v['/L1/p']=[-i,-j];v['/L1/n']=[i,j];v['/L2/p']=[-k,-l];v['/L2/n']=[k,l]});
   const t=one(q);eq(W(t,'external','S').currentA,pair(i+k,j+l));eq(W(t,'external','S').rmsA2,r((i+k)**2+(j+l)**2));eq(W(t,'external','L1').currentA,pair(i,j));eq(B(t,'L2').power.activeW,r(120*k));eq(B(t,'L2').power.reactiveVar,r(-120*l));cases++
  }assert.equal(cases,625)
 });
 const make=async root=>{const s=db.newStore(),g=await db.genesis(s,root,{publish:true});db.commit(s,g.stage);return [s,g.head]};
 const [src,sh]=await make({entry:null,settings:{},library:{},projects:{P:x}}),before=db.snapshot(src),incoming=db.parseJson(key(db.readState(src,sh,'/projects/P')));
 const [dst,dh]=await make({entry:null,settings:{},library:{},projects:{P:F}}),stage=await db.preparePatch(dst,dh,[{op:'add',path:'/projects/P2',value:incoming}],{timestamp:'2026-01-01T00:00:00.000Z'}),head=db.commit(dst,stage.stage),reopened=db.adoptStore(db.snapshot(dst));
 assert.equal((await db.openDatabase(reopened,head)).status,'complete');
 test('S5B2A-08 transfer with independent project',()=>{eq(one(db.readState(reopened,head,'/projects/P2')),a);eq(db.readState(reopened,head,'/projects/P'),F);eq(db.snapshot(src),before)});
 const historic=db.adoptStore(db.snapshot(reopened));assert.equal((await db.openDatabase(historic,head)).status,'complete');
 const edit=await db.preparePatch(reopened,head,[{op:'replace',path:'/projects/P2/scenarios/AC/voltages'+addressKey([pairKey(["L1","n"],["L1","p"])]),value:[-100,0]}],{timestamp:'2026-01-02T00:00:00.000Z'}),next=db.commit(reopened,edit.stage);
 assert.equal((await db.openDatabase(reopened,next)).status,'complete');
 test('S5B2A-09 revision and no derived persistence',()=>{const v=db.readState(reopened,next,'/projects/P2');eq(B(one(v),'L1').power.activeW,r(300));eq(v,mut(q=>q.scenarios.AC.voltages[pairKey(["L1","n"],["L1","p"])]=[-100,0]));eq(one(db.readState(historic,head,'/projects/P2')),a);eq(db.readState(reopened,next,'/projects/P'),F)});
 test('S5B2A-10 canonical internal cores and DC regression',()=>{
  const q=clone(F);q.format='AES/research-s5-b2';const before=key(q),v=one(q,'M2',new Map([[key(['A','K']),['closed']],[key(['B','K']),['closed']]]));
  const core=W(v,'internalCore','X','H','C','p');assert.ok(core);eq(core.rmsA2,r(1024));assert.ok(W(v,'contact','A','K','K'));assert.ok(W(v,'internal','X','H','L','W'));
  assert.ok(!Object.keys(v.edges).some(k=>k.includes('contact:')||k.includes('@[')));assert.equal(key(q),before);
  const old=require('./spatial-witness.cjs').geometry(F,'M2',new Map([[key(['A','K']),['closed']],[key(['B','K']),['closed']]]));
  assert.equal(old.base.base.network.checks[key(['internalCableCore','X','H','C','p'])].current.valueMa,'32000');
  assert.equal(old.base.base.network.checks[key(['internalCableCore','X','H','C','p'])].current.verdict,'FAIL')
 });
 assert.equal(n,10);console.log('S5-B2A finite KCL oracle '+cases+'/625 PASS');console.log('S5-B2A 10/10 PASS')
})().catch(e=>{console.error(e);process.exitCode=1});
