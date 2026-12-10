'use strict';
const {addressKey,pairKey}=require('./identity.cjs');
const assert=require('node:assert/strict'),db=require(require('node:path').resolve(process.argv[2],'src/core-node.cjs'));
const {clone}=require('./hybrid-witness.cjs'),{evaluateGroup,evaluateSeriesFault,seriesSquare,evaluateSeriesFaultRange,seriesRange,evaluateAC3Faults,phaseVoltage,evaluateDeviceAlternatives,evaluateAC3Protection,evaluateJointAlternatives,evaluateFaultCases,evaluateProtectionCases}=require('./group-protection-witness.cjs'),{checkMagnitude}=require('./sizing-witness.cjs'),F=require('./s4-final-project.json');
const {parameterClaimKey,parameterClaimDigest}=require('./characteristic-evidence.cjs');
const key=JSON.stringify,r=(n,d=1)=>({n:String(n),d:String(d)}),eq=assert.deepEqual,mut=(v,f)=>{const x=clone(v);f(x);return x};
const T={ports:{},terminals:{p:{},n:{}}};
function fixture(){
 const p={format:'AES/research-s5-c1b',name:'Двухполюсный синтетический аппарат',sources:clone(F.sources),profiles:clone(F.profiles),
 moduleTypes:{T:clone(T),Relay:clone(F.moduleTypes.Relay)},conductorTypes:{Cu4:clone(F.conductorTypes.Cu4)},cableTypes:{},nodes:{S:{type:'T'},R:{type:'Relay'},L:{type:'T'}},connections:{},separate:{},cables:{},conductors:{},physical:{places:{},rails:{},placements:{},cableRoutes:{}},scenarios:{},initial:{R:{state:{q:'closed',x:{}}}}};
 const t=p.moduleTypes.Relay;t.terminals.c={};t.terminals.d={};t.ports.left2={c:true};t.ports.right2={d:true};t.mountAccess['/c']=true;t.mountAccess['/d']=true;
 t.behavior.contacts.K2=clone(t.behavior.contacts.K);t.behavior.contacts.K2.ends=['c','d'];t.behavior.modes.closed.closedContacts.K2=true;
 for(const v of [...Object.values(t.behavior.contacts),p.conductorTypes.Cu4])for(const x of Object.values(v.limits||{}))x.basis='DC_ABS';
 for(const [id,a,b] of [['S',['S','p'],['R','a']],['L',['R','b'],['L','p']],['SN',['S','n'],['R','c']],['LN',['R','d'],['L','n']]])p.conductors[id]={type:'Cu4',ends:[a,b],lengthM:1};
 p.scenarios.D={profile:'dc-test',topologyComplete:true,injectionsComplete:true,injectionsMa:Object.fromEntries([['S','p',6000],['S','n',-6000],['L','p',-6000],['L','n',6000]].map(([n,k,value])=>[addressKey([n,k]),value])),voltages:{}};
 return p
}
const p=fixture(),a=['contact','R','K'],b=['contact','R','K2'],gp={poles:[{contact:a,downstream:['R','b']},{contact:b,downstream:['R','d']}],sources:[['S','p'],['S','n']],sourcesComplete:true,openMode:'open'};
const q={source:[['S','p'],['S','n']],receiving:[['L','p'],['L','n']],outgoing:[['external','S'],a,['external','L']],returning:[['external','SN'],b,['external','LN']],budgetV:null,budgetKind:'phasor'};
const definitions=[['conductorTypes','Cu4'],['moduleTypes','Relay','behavior','contacts','K'],['moduleTypes','Relay','behavior','contacts','K2']];
const m={profile:'dc-test',impedances:Object.fromEntries(definitions.map((definition,i)=>[addressKey(definition),{kind:i?'lumped':'perM',value:[i?r(1,20):r(1,10),0],when:{},source:'SYN'}]))};
const s={source:'SYN',complete:true,openCircuitV:[48,0],sourceOhm:[r(1,10),0],faultOhm:[0,0]};
const group=(project=p,req=gp)=>evaluateGroup(project,'D',req).worlds[0],fault=(project=p,model=m,source=s)=>evaluateSeriesFault(project,'D',q,model,source).worlds[0];
let n=0;function test(id,f){f();n++;console.log(id+' PASS')}
(async()=>{
 test('S5C2B2B2-01 common mode and separate pole currents',()=>{
  const x=group();eq(x.groupMode,'PASS');eq(x.cutIsolation,'PASS');eq(x.placement,'PASS');eq(x.poles.map(v=>v.current.square),[r(36),r(36)]);assert.ok(x.zone.some(v=>key(v)===key(['L','n'])));
 });
 test('S5C2B2B2-02 bypass, source completeness and wrong target mode',()=>{
  const z=mut(p,x=>{x.conductors.B={type:'Cu4',ends:[['R','a'],['R','b']]};x.scenarios.D.topologyComplete=false;x.scenarios.D.injectionsComplete=false});
  eq(group(z).cutIsolation,'FAIL');eq(group(z).placement,'FAIL');
  eq(group(p,{...gp,sourcesComplete:false}).placement,'UNKNOWN');
  eq(group(mut(p,x=>x.moduleTypes.Relay.behavior.modes.open.closedContacts={K2:true})).placement,'UNKNOWN');
  assert.throws(()=>group(p,mut(gp,x=>x.poles[1].contact=a)),/GROUP_DUPLICATE/)
 });
 test('S5C2B2B2-03 physical prospective fault, not normal load',()=>{
  const x=fault();eq(x.topology,'PASS');eq(x.prospectiveFault.square,r(6400));eq(x.contacts[key(a)].square,r(6400));eq(x.contacts[key(b)].square,r(6400));
  eq(checkMagnitude('DC',x.prospectiveFault,79),'FAIL');eq(checkMagnitude('DC',x.prospectiveFault,80),'PASS');
 });
 test('S5C2B2B2-04 missing and changed impedance',()=>{
  eq(fault(p,m,{...s,complete:false}).prospectiveFault.square,null);
  eq(fault(mut(p,x=>x.conductors.L.lengthM=null)).prospectiveFault.square,null);
  eq(fault(p,mut(m,x=>delete x.impedances[addressKey(definitions[1])])).prospectiveFault.square,null);
  eq(fault(mut(p,x=>x.conductors.L.lengthM=7)).prospectiveFault.square,r(1600));
 });
 test('S5C2B2B2-05 refuse alternate conducting paths',()=>{
  const z=mut(p,x=>{x.conductors.B={type:'Cu4',ends:[['R','a'],['R','b']],lengthM:1};x.scenarios.D.injectionsComplete=false});
  eq(fault(z).topology,'UNKNOWN');eq(fault(z).prospectiveFault.square,null);
  eq(fault(mut(p,x=>x.scenarios.D.topologyComplete=false)).prospectiveFault.square,null);
 });
 test('S5C2B2B2-06 exact AC and singularity algebra',()=>{
  eq(seriesSquare('AC1',[100,0],[[3,4]]),r(400));eq(seriesSquare('AC3',[100,0],[[3,1]]),r(10000,7));
  eq(seriesSquare('AC3',[100,0],[[3,1],[0,0]]),r(10000,7));eq(seriesSquare('DC',[48,0],[[0,0]]),null);
  eq(seriesSquare('AC1',[null,0],[[1,0]]),null);assert.throws(()=>seriesSquare('AC3',[100,0],[[0,1]]),/NEGATIVE_RESISTANCE/)
 });
 const store=db.newStore(),gen=await db.genesis(store,{entry:null,settings:{},library:{},projects:{P:p}},{publish:true});db.commit(store,gen.stage);const reopened=db.adoptStore(db.snapshot(store));assert.equal((await db.openDatabase(reopened,gen.head)).status,'complete');
 test('S5C2B2B2-07 immutable portable witness',()=>{
  const x=db.readState(reopened,gen.head,'/projects/P'),before=key(x);eq(fault(x),fault(p));eq(group(x),group(p));eq(key(x),before)
 });
 const i=(min,max=min)=>({min,max}),v=(a,b=0)=>[i(a),i(b)],B=(a,b,c=0,d=c)=>[i(a,b),i(c,d)];
 const rm={profile:m.profile,impedances:Object.fromEntries(Object.entries(m.impedances).map(([k,x])=>[k,{...x,value:x.value.map(a=>i(a))}]))};
 const rs={...s,openCircuitV:B(42,54),sourceOhm:B(r(1,10),r(2,10)),faultOhm:v(0)};
 const range=(project=p,model=rm,source=rs)=>evaluateSeriesFaultRange(project,'D',q,model,source).worlds[0];
 test('S5C2B2B2-08 physical fault range and independent length',()=>{
  const x=range();eq(x.prospectiveFault,{basis:'DC_ABS',minSquare:r(3600),maxSquare:r(8100),definedThroughout:true});eq(x.calculation,'PASS');
  eq(x.contacts[key(a)],x.prospectiveFault);eq(x.contacts[key(b)],x.prospectiveFault);
  const w=range(p,mut(rm,x=>x.impedances[addressKey(definitions[0])].value=B(r(1,10),r(2,10))));eq(w.prospectiveFault.minSquare,r(176400,121));
  eq(w.prospectiveFault.maxSquare,r(8100));
  const exact=range(p,rm,{...rs,openCircuitV:v(48),sourceOhm:v(r(1,10))});eq(exact.prospectiveFault.minSquare,r(6400));eq(exact.prospectiveFault.maxSquare,r(6400))
 });
 test('S5C2B2B2-09 AC cancellation, oblique projection and singularity',()=>{
  eq(seriesRange('AC1',v(100),[B(1,2,-4,-3),B(1,2,3,4)]),{basis:'AC_RMS',minSquare:r(10000,17),maxSquare:r(2500),definedThroughout:true});
  const w=seriesRange('AC3',v(100),[B(3,4,0,4)]);eq(w.minSquare,r(625));eq(w.maxSquare,r(40000,27));
  const singular=seriesRange('AC1',v(100),[B(0,1,-1,1)]);eq(singular.minSquare,r(5000));eq(singular.maxSquare,null);eq(singular.definedThroughout,false);
  assert.throws(()=>seriesRange('AC3',v(100),[B(0,2,0,4)]),/NEGATIVE_RESISTANCE/);
  assert.throws(()=>seriesRange('DC',v(100),[B(2,1)]),/FAULT_INTERVAL/)
 });
 test('S5C2B2B2-10 missing parameters, applicability and topology',()=>{
  eq(range(mut(p,x=>x.conductors.L.lengthM=null)).prospectiveFault.maxSquare,null);
  eq(range(p,mut(rm,x=>x.impedances[addressKey(definitions[0])].when={ambientC:[0,40]})).calculation,'UNKNOWN');
  eq(range(p,rm,{...rs,complete:false}).prospectiveFault.minSquare,null);
  eq(range(p,rm,{...rs,sourceOhm:B(null,r(2,10))}).prospectiveFault.maxSquare,null);
  eq(range(mut(p,x=>x.scenarios.D.topologyComplete=false)).calculation,'UNKNOWN')
 });
 test('S5C2B2B2-11 finite independent rational enclosure oracle',()=>{
  // Independent integer lattice: compare exact norm ratio by cross products.
  let cases=0;
  for(const mode of ['AC1','AC3'])for(let a=1;a<=3;a++)for(let b=-2;b<=0;b++)for(let c=1;c<=2;c++){
   const z=B(a,a+1,b,b+2),u=B(c,c+1,-1,1),e=seriesRange(mode,u,[z]);
   const f=(x,y)=>x*x+y*y-(mode==='AC3'?x*y:0);
   for(let x=2*a;x<=2*(a+1);x++)for(let y=2*b;y<=2*(b+2);y++)for(let m=2*c;m<=2*(c+1);m++)for(let n=-2;n<=2;n++){
    const A=BigInt(f(m,n)),D=BigInt(f(x,y));if(D===0n)continue;
    assert.ok(BigInt(e.minSquare.n)*D<=A*BigInt(e.minSquare.d));
    assert.ok(BigInt(e.maxSquare.n)*D>=A*BigInt(e.maxSquare.d));cases++
   }
  }eq(cases,8100);console.log('S5-C2B2B2 interval lattice '+cases+'/'+cases+' PASS')
 });
 function ac3(){
  const p=fixture(),ts=['u','v','w','zero'],role=['A','B','C','N'],t=p.moduleTypes.Relay;
  p.profiles.three={currentKind:'AC3',description:'Синтетический AC3',source:'synthetic',frequencyHz:50};
  p.moduleTypes.T={ports:{},terminals:Object.fromEntries(ts.map(k=>[k,{}])),powerBoundaries:{grid:{terminals:Object.fromEntries(ts.map(k=>[k,true])),phaseOrder:ts.slice(0,3)}}};
  const template=clone(t.behavior.contacts.K);
  t.terminals={};t.ports={};t.mountAccess={};t.quantities={};t.behavior.contacts={};t.behavior.modes.open.equations={};t.behavior.modes.closed.closedContacts={};
  p.conductors={};p.scenarios={};const inj={},volts={},paths={},poles=[],defs=[['conductorTypes','Cu4']];
  for(let j=0;j<4;j++){
   const k=role[j],term=ts[j],up='in'+k,down='out'+k,contact='K'+k;
   t.terminals[up]={};t.terminals[down]={};t.ports[up]={[up]:true};t.ports[down]={[down]:true};t.mountAccess['/'+up]=true;t.mountAccess['/'+down]=true;
   t.behavior.contacts[contact]={...clone(template),ends:[up,down]};t.behavior.modes.closed.closedContacts[contact]=true;
   for(const x of Object.values(t.behavior.contacts[contact].limits))Object.assign(x,{basis:'AC_RMS',profile:'three'});
   const a=['contact','R',contact];poles.push({contact:a,downstream:['R',down]});defs.push(['moduleTypes','Relay','behavior','contacts',contact]);
   p.conductors['S'+k]={type:'Cu4',ends:[['S',term],['R',up]],lengthM:1};
   p.conductors['L'+k]={type:'Cu4',ends:[['R',down],['L',term]],lengthM:1};
   paths[k]=[['external','S'+k],a,['external','L'+k]];
   const value=[[6,0],[-6,-6],[0,6],[0,0]][j];
   inj[addressKey(['S',term])]=value;inj[addressKey(['L',term])]=value.map(x=>x===0?0:-x);
   if(j<3)for(const x of ['S','L'])volts[pairKey([x,term],[x,'zero'])]=[[120,0],[-120,-120],[0,120]][j]
  }
  for(const x of Object.values(p.conductorTypes.Cu4.limits))Object.assign(x,{basis:'AC_RMS',profile:'three'});
  p.scenarios.T={profile:'three',topologyComplete:true,injectionsComplete:true,injectionsA:inj,voltages:volts};
  const request={sourceBoundary:{node:['S'],boundary:'grid'},targetBoundary:{node:['L'],boundary:'grid'},phaseV:i(120),source:'SYN',complete:true,paths,
   cases:Object.fromEntries(['AB','AC','AN','BC','BN','CN'].map(k=>[k,{sourceOhm:v(r(1,10)),faultOhm:v(0)}])),
   group:{poles,sources:ts.map(k=>['S',k]),sourcesComplete:true,openMode:'open'}};
  const model={profile:'three',impedances:Object.fromEntries(defs.map((definition,j)=>[addressKey(definition),{kind:j?'lumped':'perM',value:v(j?r(1,20):r(1,10)),when:{},source:'SYN'}]))};
  return {p,request,model}
 }
 const x3=ac3(),run3=(p=x3.p,q=x3.request,m=x3.model)=>evaluateAC3Faults(p,'T',q,m),one3=(...args)=>run3(...args).worlds[0];
 test('S5C2B2B2-12 AC3 physical six cases and pole identities',()=>{
  const x=one3();eq(x.coverage,'PASS');eq(x.group.placement,'PASS');eq(x.missing,[]);
  for(const [k,c] of Object.entries(x.cases)){eq(c.calculation,'PASS');eq(c.placement,'PASS');eq(c.prospectiveFault.minSquare,r(k.includes('N')?40000:120000));eq(c.prospectiveFault.maxSquare,c.prospectiveFault.minSquare)}
  eq(Object.keys(x.byPole[key(['contact','R','KA'])]),['AB','AC','AN']);
  eq(Object.keys(x.byPole[key(['contact','R','KN'])]),['AN','BN','CN']);
  eq(x.group.poles.map(v=>v.current.square),[r(36),r(36),r(36),r(0)]);
  eq(run3().completeProtectionAssessment,false)
 });
 test('S5C2B2B2-13 AC3 omissions, binding and fault topology',()=>{
  const missing=mut(x3.request,q=>delete q.cases.BC);eq(one3(x3.p,missing).coverage,'UNKNOWN');
  const wrong=mut(x3.request,q=>q.paths.A=q.paths.B);assert.throws(()=>one3(x3.p,wrong),/FAULT_PHASE_PATH_OVERLAP/);
  const rev=mut(x3.request,q=>q.group.sources.reverse());eq(one3(x3.p,rev).coverage,'PASS');
  const incomplete=mut(x3.request,q=>q.complete=false);eq(one3(x3.p,incomplete).cases.AB.calculation,'UNKNOWN');
  const bypass=mut(x3.p,p=>{p.conductors.Bypass={type:'Cu4',ends:[['R','inA'],['R','outA']],lengthM:1};p.scenarios.T.injectionsComplete=false});
  eq(one3(bypass).group.placement,'FAIL');eq(one3(bypass).cases.AN.calculation,'UNKNOWN');
  eq(one3(bypass).cases.BC.calculation,'PASS')
 });
 test('S5C2B2B2-14 AC3 phase convention and independent magnitude oracle',()=>{
  const coeff={A:[1,0],B:[-1,-1],C:[0,1],N:[0,0]};
  for(const k of ['AB','AC','AN','BC','BN','CN'])for(let u=1;u<=20;u++){
   const z=phaseVoltage(k,i(u)),[a,b]=z.map(v=>Number(v.min.n)/Number(v.min.d));
   eq([a,b],coeff[k[0]].map((x,j)=>u*(x-coeff[k[1]][j])));eq(a*a+b*b-a*b,k.includes('N')?u*u:3*u*u)
  }
  const box=phaseVoltage('BC',i(100,120));eq(box,[i(r(-120),r(-100)),i(r(-240),r(-200))]);
  const x=one3(x3.p,mut(x3.request,q=>q.phaseV=i(100,120)));assert.ok(x.cases.BC.prospectiveFault.minSquare!==null);
  assert.throws(()=>phaseVoltage('XX',i(1)),/FAULT_PHASE_PAIR/)
 });
 test('S5C2B2B2-15 AC3 three switched phases and unswitched neutral',()=>{
  const z=mut(x3.p,p=>{const t=p.moduleTypes.Relay;delete t.behavior.contacts.KN;delete t.behavior.modes.closed.closedContacts.KN;t.fixed={neutral:{ends:['inN','outN'],limits:{}}}});
  const q=mut(x3.request,q=>{q.group.poles=q.group.poles.filter(v=>v.contact[2]!=='KN');q.paths.N[1]=['fixed','R','neutral']});
  const m=mut(x3.model,m=>{delete m.impedances[addressKey(['moduleTypes','Relay','behavior','contacts','KN'])];const definition=['moduleTypes','Relay','fixed','neutral'];m.impedances[addressKey(definition)]={kind:'lumped',value:v(r(1,20)),when:{},source:'SYN'}});
  const x=one3(z,q,m);eq(x.coverage,'PASS');eq(x.cases.AN.contacts,[['contact','R','KA']]);eq(x.cases.AN.prospectiveFault.minSquare,r(40000));eq(run3(z,q,m).rolePoles.N,null)
 });
 const balancedReq=mut(x3.request,q=>q.balanced={sourcePhaseOhm:v(r(1,20)),faultPhaseOhm:v(0)});
 test('S5C2B2B2-16 balanced AC3 physical common-point fault',()=>{
  const x=one3(x3.p,balancedReq),b=x.balanced;
  eq(b.equalPhasePaths,'PASS');eq(b.calculation,'PASS');eq(b.placement,'PASS');eq(b.prospectiveFault.minSquare,r(160000));eq(b.prospectiveFault.maxSquare,r(160000));eq(b.neutralFaultCurrentZero,true);
  for(const k of ['A','B','C'])eq(x.byPole[key(['contact','R','K'+k])].ABC,b.prospectiveFault);
  assert.ok(!Object.hasOwn(x.byPole[key(['contact','R','KN'])],'ABC'));
  const z=one3(x3.p,mut(balancedReq,q=>q.phaseV=i(90,120)));eq(z.balanced.prospectiveFault.minSquare,r(90000));eq(z.balanced.prospectiveFault.maxSquare,r(160000))
 });
 test('S5C2B2B2-17 balanced AC3 refuse asymmetry and mere equal intervals',()=>{
  const z=mut(x3.p,p=>p.conductors.LC.lengthM=2),x=one3(z,balancedReq);
  eq(x.balanced.calculation,'UNKNOWN');eq(x.balanced.prospectiveFault.maxSquare,null);eq(x.cases.AB.calculation,'PASS');
  const m=mut(x3.model,m=>m.impedances[addressKey(['conductorTypes','Cu4'])].value=B(r(1,10),r(2,10)));
  eq(one3(x3.p,balancedReq,m).balanced.calculation,'UNKNOWN');
  const q=mut(balancedReq,q=>delete q.cases.BC);eq(one3(x3.p,q).balanced.calculation,'UNKNOWN');
  assert.throws(()=>one3(x3.p,mut(balancedReq,q=>q.balanced.sourcePhaseOhm=v(-1))),/NEGATIVE_RESISTANCE/)
 });
 test('S5C2B2B2-18 balanced AC3 portably invariant under conductor orientation',()=>{
  const z=mut(x3.p,p=>{for(const x of Object.values(p.conductors))x.ends.reverse()});
  eq(one3(z,balancedReq).balanced,one3(x3.p,balancedReq).balanced);
  const x=one3(x3.p,mut(balancedReq,q=>q.complete=false));eq(x.balanced.neutralFaultCurrentZero,null);eq(x.balanced.calculation,'UNKNOWN');
  const y=mut(x3.p,p=>{p.conductors.Bypass={type:'Cu4',ends:[['R','inC'],['R','outC']],lengthM:1};p.scenarios.T.injectionsComplete=false});
  eq(one3(y,balancedReq).balanced.placement,'FAIL');eq(one3(y,balancedReq).balanced.calculation,'UNKNOWN')
 });
 const altP=mut(x3.p,p=>{
  p.moduleTypes.Slow=clone(p.moduleTypes.Relay);
  p.moduleTypes.Weak=clone(p.moduleTypes.Relay);
  for(const x of Object.values(p.moduleTypes.Weak.behavior.contacts.KA.limits))x.max=5;
  p.moduleTypes.NoData=clone(p.moduleTypes.Relay);
 });
 const altM=mut(x3.model,m=>{
  for(const k of ['A','B','C','N'])for(const [type,z] of [['Slow',r(3,20)],['Weak',r(1,20)]]){
   const def=['moduleTypes',type,'behavior','contacts','K'+k];
   m.impedances[addressKey(def)]={kind:'lumped',value:v(z),when:{},source:'SYN'}
  }
 });
 const candidates={old:{type:'Relay'},slow:{type:'Slow'},weak:{type:'Weak'},unknown:{type:'NoData'}};
 const alts=(p=altP,m=altM,cs=candidates,q=balancedReq)=>evaluateDeviceAlternatives(p,'T',q,m,cs);
 test('S5C2B2B2-19 detached device replacement recalculates physical fault',()=>{
  const before=key(altP),modelBefore=key(altM),x=alts(),a=x.alternatives;
  eq(a.old.worlds[0].cases.AN.prospectiveFault.minSquare,r(40000));
  eq(a.slow.worlds[0].cases.AN.prospectiveFault.minSquare,r(22500));
  eq(a.slow.worlds[0].balanced.prospectiveFault.minSquare,r(90000));
  eq(a.slow.worlds[0].group.poles[0].definition,['moduleTypes','Slow','behavior','contacts','KA']);
  eq(a.slow.worlds[0].group.poles[0].current.square,r(36));
  eq(a.slow.worlds[0].group.placement,'PASS');
  eq(x.selected,null);eq(x.applied,false);eq(x.completeProtectionAssessment,false);eq(key(altP),before);eq(key(altM),modelBefore)
 });
 test('S5C2B2B2-20 independent violation and absent new evidence',()=>{
  const a=alts().alternatives;
  eq(a.weak.worlds[0].group.poles[0].rating,'FAIL');eq(a.weak.verdict,'FAIL');
  eq(a.unknown.worlds[0].cases.AN.prospectiveFault.maxSquare,null);eq(a.unknown.worlds[0].balanced.calculation,'UNKNOWN');eq(a.unknown.verdict,'UNKNOWN');
  eq(a.old.worlds[0].group.poles[0].rating,'PASS')
 });
 test('S5C2B2B2-21 reject changed interface and invalid original',()=>{
  const z=mut(altP,p=>p.moduleTypes.Slow.behavior.contacts.KA.ends.reverse());
  assert.throws(()=>alts(z,altM,{one:{type:'Slow'}}),/DEVICE_REPLACEMENT_INTERFACE/);
  const x=mut(altP,p=>delete p.moduleTypes.Relay);
  assert.throws(()=>alts(x,altM,{one:{type:'Slow'}}),/REFERENCE/);
  assert.throws(()=>alts(altP,altM,{one:{type:'missing'}}),/REFERENCE/);
  assert.throws(()=>alts(altP,altM,{}),/DEVICE_ALTERNATIVE_COUNT/);
  const m=mut(altM,m=>m.impedances[addressKey(['moduleTypes','Slow','behavior','contacts','KA'])].definition=['moduleTypes','Relay','behavior','contacts','KA']);
  assert.throws(()=>alts(altP,m,{one:{type:'Slow'}}),/SHAPE/)
 });
 test('S5C2B2B2-22 independent peer and deterministic portable alternatives',()=>{
  const p=mut(altP,p=>{p.nodes.Peer={type:'Relay'};p.initial.Peer={state:{q:'closed',x:{}}}});
  const before=key(p),x=alts(p,altM,{slow:{type:'Slow'}});
  eq(x.alternatives.slow.worlds[0].group.poles[0].definition[1],'Slow');eq(p.nodes.Peer.type,'Relay');eq(key(p),before);
  eq(alts(altP,altM,Object.fromEntries(Object.entries(candidates).reverse())),alts())
 });
 const altStore=db.newStore(),altGen=await db.genesis(altStore,{entry:null,settings:{},library:{},projects:{P:altP}},{publish:true});db.commit(altStore,altGen.stage);
 const altReopened=db.adoptStore(db.snapshot(altStore));assert.equal((await db.openDatabase(altReopened,altGen.head)).status,'complete');
 test('S5C2B2B2-23 alternatives after independent /5 reopen',()=>{
  const p=db.readState(altReopened,altGen.head,'/projects/P');eq(alts(p),alts())
 });
 const caseIds=['AB','AC','AN','BC','BN','CN','ABC'];
 const guarantee={breakingCapacityA:500,maxVoltageV:250,bandA:i(100,500),maxClearS:r(1,10),energyUpperA2s:10000,when:{}};
 const protection={profile:'three',devices:Object.fromEntries(['Relay','Slow','Weak'].map(type=>[type,{source:'SYN',nominalA:10,cases:Object.fromEntries(caseIds.map(id=>[id,clone(guarantee)]))}])),
  thermal:{[addressKey(['conductorTypes','Cu4'])]:{source:'SYN',k:100,maxDurationS:5,when:{}}},
  conditions:Object.fromEntries(caseIds.map(id=>[id,{requiredClearS:r(1,5),recoveryVoltageV:i(120,240)}]))};
 const prot=(p=altP,m=altM,pr=protection,q=balancedReq)=>evaluateAC3Protection(p,'T',q,m,pr).worlds[0];
 test('S5C2B2B2-24 group guarantees, independent energy and physical wire limits',()=>{
  const x=prot();eq(x.conditionalVerdict,'PASS');eq(x.verdict,'UNKNOWN');eq(x.missing,[]);
  for(const c of Object.values(x.cases)){eq(c.checks,{placement:'PASS',calculation:'PASS',voltage:'PASS',breakingCapacity:'PASS',faultBand:'PASS',clearing:'PASS',thermal:'PASS'});eq(c.clearTimeUpperS,r(1,10));eq(c.energyUpperA2s,r(10000));for(const row of Object.values(c.targets))eq(row.energyLimitA2s,r(160000))}
  eq(Object.keys(x.cases.ABC.targets).length,6);eq(Object.keys(x.cases.AN.targets).length,4);
  eq(x.loads[key(['contact','R','KA'])],'PASS')
 });
 test('S5C2B2B2-25 guaranteed band, capacity, recovery voltage and no false FAIL',()=>{
  const z=mut(protection,m=>{m.devices.Relay.cases.ABC.breakingCapacityA=350;m.devices.Relay.cases.AN.bandA=i(201,500);m.conditions.BN.recoveryVoltageV=i(260,270)});
  const x=prot(altP,altM,z);eq(x.cases.ABC.checks.breakingCapacity,'FAIL');eq(x.cases.ABC.clearTimeUpperS,null);eq(x.cases.AN.checks.faultBand,'UNKNOWN');eq(x.cases.AN.checks.clearing,'UNKNOWN');eq(x.cases.BN.checks.voltage,'FAIL');eq(x.cases.BN.checks.breakingCapacity,'UNKNOWN');eq(x.verdict,'FAIL');
  const q=mut(balancedReq,q=>q.phaseV=i(90,120)),m=mut(protection,m=>m.devices.Relay.cases.ABC.breakingCapacityA=350);
  eq(prot(altP,altM,m,q).cases.ABC.checks.breakingCapacity,'UNKNOWN')
 });
 test('S5C2B2B2-26 time and energy upper bounds, thermal applicability',()=>{
  const z=mut(protection,m=>{m.devices.Relay.cases.AN.energyUpperA2s=160001;m.devices.Relay.cases.BN.maxClearS=1;m.devices.Relay.cases.CN.energyUpperA2s=null});
  const x=prot(altP,altM,z);eq(x.cases.AN.checks.thermal,'UNKNOWN');eq(x.cases.BN.checks.clearing,'UNKNOWN');eq(x.cases.CN.checks.thermal,'UNKNOWN');
  const m=mut(protection,m=>m.thermal[addressKey(['conductorTypes','Cu4'])].when={ambientC:[0,40]});
  eq(prot(altP,altM,m).cases.AN.checks.thermal,'UNKNOWN');
  const w=mut(protection,m=>m.devices.Relay.cases.AN.when={ambientC:[0,40]});eq(prot(altP,altM,w).cases.AN.checks.voltage,'UNKNOWN');
  assert.throws(()=>prot(altP,altM,mut(protection,m=>m.thermal[addressKey(['conductorTypes','Cu4'])].maxDurationS=6)),/ADIABATIC_DURATION/);
  assert.throws(()=>prot(altP,altM,mut(protection,m=>m.thermal[addressKey(['conductorTypes','Cu4'])].definition=['conductorTypes','Cu4'])),/SHAPE/)
 });
 test('S5C2B2B2-27 replacement binds guarantees to actual type and current',()=>{
  const z=mut(protection,m=>{m.devices.Relay.cases.ABC.breakingCapacityA=350;m.devices.Slow.cases.ABC.breakingCapacityA=350;m.devices.Weak.nominalA=5});
  const x=evaluateDeviceAlternatives(altP,'T',balancedReq,altM,candidates,new Map(),new Map(),z),a=x.alternatives;
  eq(a.old.worlds[0].protection.cases.ABC.checks.breakingCapacity,'FAIL');eq(a.slow.worlds[0].protection.cases.ABC.checks.breakingCapacity,'PASS');eq(a.weak.worlds[0].protection.loads[key(['contact','R','KA'])],'FAIL');
  eq(a.unknown.worlds[0].protection.cases.AN.checks.breakingCapacity,'UNKNOWN');eq(x.selected,null);eq(x.applied,false);
  const m=mut(protection,m=>delete m.devices.Slow);eq(evaluateDeviceAlternatives(altP,'T',balancedReq,altM,{one:{type:'Slow'}},new Map(),new Map(),m).alternatives.one.worlds[0].protection.cases.AN.checks.thermal,'UNKNOWN')
 });
 test('S5C2B2B2-28 omissions, incomplete topology and strict parameters',()=>{
  const q=mut(balancedReq,q=>delete q.balanced);eq(prot(altP,altM,protection,q).coverage,'UNKNOWN');
  const w=mut(balancedReq,q=>q.complete=false);eq(prot(altP,altM,protection,w).cases.AN.energyUpperA2s,null);
  const m=mut(protection,m=>delete m.conditions.AN);eq(prot(altP,altM,m).cases.AN.checks.voltage,'UNKNOWN');
  assert.throws(()=>prot(altP,altM,mut(protection,m=>m.devices.Relay.cases.AN.energyUpperA2s=-1)),/PROTECTION_NUMBER/);
  assert.throws(()=>prot(altP,altM,mut(protection,m=>m.profile='dc-test')),/GUARANTEE_PROFILE/)
 });
 const jointP=mut(altP,p=>{
  for(const [type,section,limit] of [['Cu2',2.5,8],['Cu6',6,60],['Cu10',10,80],['CuUnknown',2.5,null]]){
   const z=clone(p.conductorTypes.Cu4);z.sectionMm2=section;z.limits.L1.max=limit;p.conductorTypes[type]=z
  }
  for(const z of Object.values(p.conductorTypes))z.limits.U1.max=250;
  for(const t of Object.values(p.moduleTypes))for(const v of Object.values(t.terminals)){
   v.limits={I:{quantity:'current',unit:'A',max:100,profile:'three',source:'SYN',when:{},basis:'AC_RMS'}};
   v.attachment={source:'SYN',maxEnds:1,sectionMm2:[2.5,6],materials:{Cu:true}}
  }
  p.scenarios.T.conductorVoltages=Object.fromEntries(Object.keys(p.conductors).map(id=>['/external/'+id,{kind:'exact',maxAbsV:id.endsWith('N')?0:120,basis:'AC_RMS'}]));
  for(const [id,val] of [['LA',[118.5,0]],['LB',[-118.5,-118.5]],['LC',[0,118.5]]])p.scenarios.T.voltages[pairKey(['L',({LA:'u',LB:'v',LC:'w'})[id]],['L','zero'])]=val
 });
 const jointM=mut(altM,m=>{
  for(const [type,z] of [['Cu2',r(1,5)],['Cu6',r(1,20)],['Cu10',r(1,20)],['CuUnknown',r(1,5)]]){
   const definition=['conductorTypes',type];m.impedances[addressKey(definition)]={kind:'perM',value:v(z),when:{},source:'SYN'}
  }
 });
 const jointG=mut(protection,m=>{
  for(const z of Object.values(m.devices))z.conventionalTripA=14;
  for(const type of ['Cu2','Cu6','Cu10','CuUnknown']){
   const definition=['conductorTypes',type];m.thermal[addressKey(definition)]={source:'SYN',k:100,maxDurationS:5,when:{}}
  }
 });
 const normal={model:{profile:'three',impedances:Object.fromEntries(Object.entries(jointM.impedances).map(([k,z])=>[k,{...z,value:[z.kind==='perM'?r(1,10):r(1,20),0]}]))},budgetsV:{A:2,B:2,C:2},tripFactor:r(29,20)};
 const jc=(type,wire)=>({type,wires:Object.fromEntries(Object.keys(jointP.conductors).map(id=>[id,wire]))});
 const jointCandidates={small:jc('Relay','Cu2'),medium:jc('Relay','Cu4'),large:jc('Slow','Cu6'),oversize:jc('Slow','Cu10')};
 const joint=(p=jointP,m=jointM,g=jointG,n=normal,cs=jointCandidates,q=balancedReq)=>evaluateJointAlternatives(p,'T',q,m,g,n,cs);
 test('S5C2B2B2-29 joint conditional ranking and independent normal and fault models',()=>{
  const before=key(jointP),x=joint(),a=x.alternatives;
  eq(a.small.worlds[0].checks.coordination,'FAIL');
  eq(a.medium.worlds[0].checks,{ratings:'PASS',attachments:'PASS',coordination:'PASS',voltage:'PASS',protection:'PASS'});
  eq(a.medium.worlds[0].normalPaths.A.verdict,'UNKNOWN');eq(a.medium.worlds[0].normalPaths.A.conditionalVerdict,'PASS');eq(a.medium.conditionalVerdict,'PASS');eq(a.large.conditionalVerdict,'PASS');eq(a.oversize.worlds[0].checks.attachments,'FAIL');
  eq(x.conditionalSelection.selected,'medium');eq(x.conditionalSelection.minimality,'PASS');
  eq(a.medium.worlds[0].normalPaths.A.drop.differenceV,[r(3,2),r(0)]);
  eq(a.medium.worlds[0].protection.cases.ABC.checks.breakingCapacity,'PASS');eq(x.selected,null);eq(x.applied,false);eq(x.verdict,'UNKNOWN');eq(key(jointP),before)
 });
 test('S5C2B2B2-30 joint missing cheaper evidence blocks proof of optimality',()=>{
  const x=joint(jointP,jointM,jointG,normal,{unknown:jc('Relay','CuUnknown'),medium:jc('Relay','Cu4')});
  eq(x.alternatives.unknown.conditionalVerdict,'UNKNOWN');eq(x.conditionalSelection.selected,'medium');eq(x.conditionalSelection.minimality,'UNKNOWN');
  const g=mut(jointG,m=>delete m.devices.Relay.conventionalTripA);
  const y=joint(jointP,jointM,g,normal,{medium:jc('Relay','Cu4')});eq(y.alternatives.medium.worlds[0].checks.coordination,'UNKNOWN');eq(y.conditionalSelection.selected,null)
 });
 test('S5C2B2B2-31 independent faults and normal observations survive replacement',()=>{
  const x=joint(jointP,jointM,jointG,normal,{large:jc('Relay','Cu6')});eq(x.alternatives.large.worlds[0].protection.cases.ABC.checks.breakingCapacity,'FAIL');
  const n=mut(normal,n=>n.model.impedances[addressKey(['conductorTypes','Cu6'])].value=[r(1,20),0]);
  const y=joint(jointP,jointM,jointG,n,{large:jc('Slow','Cu6')});eq(y.alternatives.large.worlds[0].normalPaths.A.checks.agreement,'FAIL');eq(y.alternatives.large.conditionalVerdict,'FAIL');
  eq(jointP.scenarios.T.voltages[pairKey(["L","u"],["L","zero"])],[118.5,0])
 });
 test('S5C2B2B2-32 strict scope, known rating objective and deterministic selection',()=>{
  assert.throws(()=>joint(jointP,jointM,jointG,normal,{x:mut(jc('Relay','Cu4'),c=>delete c.wires.SA)}),/ALTERNATIVE_SCOPE/);
  assert.throws(()=>joint(jointP,jointM,jointG,normal,{x:mut(jc('Relay','Cu4'),c=>c.wires.SA='Cu6')}),/ALTERNATIVE_MIXED_SECTION/);
  assert.throws(()=>joint(jointP,jointM,jointG,normal,{x:jc('NoData','Cu4')}),/JOINT_RANK_NOMINAL/);
  eq(joint(jointP,jointM,jointG,normal,Object.fromEntries(Object.entries(jointCandidates).reverse())),joint())
 });
 function twoFixture(mode,single=false){
  const p=fixture(),profile=mode==='DC'?'dc-test':'ac',basis=mode==='DC'?'DC_ABS':'AC_RMS';
  if(mode==='AC1')p.profiles.ac={currentKind:'AC1',description:'Синтетический AC1',source:'synthetic',frequencyHz:50};
  const g=clone(gp),request={source:clone(q.source),receiving:clone(q.receiving),paths:{A:clone(q.outgoing),N:clone(q.returning)},group:g,fault:{source:'SYN',complete:true,openCircuitV:v(48,mode==='DC'?0:36),sourceOhm:v(r(1,10)),faultOhm:v(0)}};
  if(single){
   const t=p.moduleTypes.Relay;delete t.behavior.contacts.K2;t.behavior.modes.closed.closedContacts={K:true};delete t.terminals.c;delete t.terminals.d;delete t.ports.left2;delete t.ports.right2;delete t.mountAccess['/c'];delete t.mountAccess['/d'];
   delete p.conductors.LN;p.conductors.SN.ends=[['S','n'],['L','n']];p.conductors.SN.lengthM=2;g.poles.pop();request.paths.N=[['external','SN']]
  }
  for(const [type,section,limit] of [['Cu2',2.5,8],['Cu6',6,60],['CuUnknown',2.5,null]]){
   const z=clone(p.conductorTypes.Cu4);z.sectionMm2=section;z.limits.L1.max=limit;p.conductorTypes[type]=z
  }
  for(const z of Object.values(p.conductorTypes))for(const x of Object.values(z.limits)){x.profile=profile;x.basis=basis;if(x.quantity!=='current')x.max=250}
  for(const c of Object.values(p.moduleTypes.Relay.behavior.contacts))for(const x of Object.values(c.limits)){x.profile=profile;x.basis=basis}
  for(const t of Object.values(p.moduleTypes))for(const v of Object.values(t.terminals)){
   v.limits={I:{quantity:'current',unit:'A',max:100,profile,source:'SYN',when:{},basis}};
   v.attachment={source:'SYN',maxEnds:1,sectionMm2:[2.5,6],materials:{Cu:true}}
  }
  p.moduleTypes.New=clone(p.moduleTypes.Relay);p.moduleTypes.Bad=clone(p.moduleTypes.Relay);p.moduleTypes.Bad.behavior.contacts.K.limits.L1.max=5;
  const sc=p.scenarios.D;sc.profile=profile;
  if(mode==='AC1'){
   sc.injectionsA=Object.fromEntries(Object.entries(sc.injectionsMa).map(([k,x])=>[k,[x/1000,0]]));delete sc.injectionsMa
  }
  const normalDrop=single?3.375:3.75;
  sc.voltages=Object.fromEntries([['S',request.source,48],['L',request.receiving,48-normalDrop]].map(([,ends,val])=>{const x=addressKey(ends[0])<addressKey(ends[1])?val:-val;return [pairKey(...ends),mode==='DC'?x:[x,0]]}));
  sc.conductorVoltages=Object.fromEntries(Object.keys(p.conductors).map(id=>['/external/'+id,{kind:'exact',maxAbsV:48,basis}]));
  const imp={},norm={};
  function add(definition,kind,z,nz){const k=addressKey(definition);imp[k]={kind,value:v(z),when:{},source:'SYN'};norm[k]={...imp[k],value:[nz,0]}}
  for(const type of Object.keys(p.conductorTypes))add(['conductorTypes',type],'perM',type==='Cu6'?r(1,20):r(1,10),r(1,8));
  for(const type of ['Relay','New','Bad'])for(const k of Object.keys(p.moduleTypes[type].behavior.contacts))add(['moduleTypes',type,'behavior','contacts',k],'lumped',type==='New'?r(3,20):r(1,20),r(1,16));
  const model={profile,impedances:imp},normal={model:{profile,impedances:norm},budgetsV:{A:4},tripFactor:r(29,20)};
  const protection={profile,devices:Object.fromEntries(['Relay','New','Bad'].map(type=>[type,{source:'SYN',nominalA:10,conventionalTripA:14,cases:{AN:{...clone(guarantee),bandA:i(10,500)}}}])),thermal:Object.fromEntries(Object.keys(p.conductorTypes).map(type=>{const definition=['conductorTypes',type];return [addressKey(definition),{source:'SYN',k:100,maxDurationS:5,when:{}}]})),conditions:{AN:{requiredClearS:r(1,5),recoveryVoltageV:i(48,60)}}};
  const c=(type,wire)=>({type,wires:Object.fromEntries(Object.keys(p.conductors).map(id=>[id,wire]))});
  return {p,request,model,normal,protection,candidates:{small:c('Relay','Cu2'),medium:c('Relay','Cu4'),large:c('New','Cu6')},c}
 }
 const twoRun=(x,cs=x.candidates)=>evaluateJointAlternatives(x.p,'D',x.request,x.model,x.protection,x.normal,cs);
 test('S5C2B2B2-33 unified DC physical joint alternatives',()=>{
  const x=twoFixture('DC'),before=key(x.p),z=twoRun(x),a=z.alternatives;
  eq(a.small.conditionalVerdict,'FAIL');eq(a.medium.conditionalVerdict,'PASS');eq(a.large.conditionalVerdict,'PASS');eq(z.conditionalSelection.selected,'medium');eq(z.conditionalSelection.minimality,'PASS');
  const f=evaluateFaultCases(x.p,'D',x.request,x.model).worlds[0];eq(f.cases.AN.prospectiveFault.minSquare,r(6400));eq(f.cases.AN.contacts,[['contact','R','K'],['contact','R','K2']]);eq(key(x.p),before);eq(z.selected,null);eq(z.applied,false)
 });
 test('S5C2B2B2-34 AC1 complex fault and two-pole replacement',()=>{
  const x=twoFixture('AC1'),f=evaluateFaultCases(x.p,'D',x.request,x.model).worlds[0];eq(f.cases.AN.prospectiveFault.maxSquare,r(10000));
  const z=twoRun(x);eq(z.conditionalSelection.selected,'medium');eq(z.alternatives.large.conditionalVerdict,'PASS');
  const a=evaluateDeviceAlternatives(x.p,'D',x.request,x.model,{a:{type:'Relay'},b:{type:'New'},bad:{type:'Bad'}},new Map(),new Map(),x.protection).alternatives;
  eq(a.b.worlds[0].cases.AN.prospectiveFault.minSquare,r(5625));eq(a.bad.verdict,'FAIL');eq(a.b.worlds[0].protection.cases.AN.checks.thermal,'PASS')
 });
 test('S5C2B2B2-35 single-pole DC and AC1 only claimed conductor interrupted',()=>{
  for(const mode of ['DC','AC1']){
   const x=twoFixture(mode,true),f=evaluateFaultCases(x.p,'D',x.request,x.model);
   eq(f.rolePoles.N,null);eq(f.worlds[0].cases.AN.contacts,[['contact','R','K']]);eq(f.worlds[0].cases.AN.placement,'PASS');assert.ok(!f.worlds[0].group.zone.some(a=>key(a)===key(['L','n'])));
   const z=twoRun(x);eq(z.alternatives.medium.conditionalVerdict,'PASS');eq(z.conditionalSelection.selected,'medium');eq(z.completeProtectionAssessment,false)
  }
 });
 test('S5C2B2B2-36 two-terminal independent unknown, voltage and scope',()=>{
  const x=twoFixture('AC1'),z=mut(x.protection,g=>g.devices.Relay.cases.AN.maxVoltageV=55);
  eq(evaluateProtectionCases(x.p,'D',x.request,x.model,z).worlds[0].cases.AN.checks.voltage,'FAIL');
  const missing=mut(x.model,m=>delete m.impedances[addressKey(['moduleTypes','New','behavior','contacts','K'])]);
  eq(twoRun({...x,model:missing},{one:x.c('New','Cu6')}).alternatives.one.conditionalVerdict,'UNKNOWN');
  const q=mut(x.request,q=>q.fault.complete=false);eq(evaluateProtectionCases(x.p,'D',q,x.model,x.protection).worlds[0].cases.AN.energyUpperA2s,null);
  assert.throws(()=>evaluateFaultCases(x.p,'D',mut(x.request,q=>q.group.sources.pop()),x.model),/FAULT_GROUP_SOURCES/);
  const y=twoRun(x,{unknown:x.c('Relay','CuUnknown'),medium:x.c('Relay','Cu4')});eq(y.conditionalSelection.selected,'medium');eq(y.conditionalSelection.minimality,'UNKNOWN')
 });
 const doc={kind:'document',reference:'Условный паспорт для испытания допуска, не реальное оборудование',revision:'R1',locator:'таблица 1',sha256:'1'.repeat(64)};
 const docX=twoFixture('DC'),wireDef=['conductorTypes','Cu4'],wireKey=addressKey(wireDef),devDef=['moduleTypes','Relay'];
 docX.p.sources.DOC=doc;
 docX.model.impedances[wireKey].source='DOC';
 docX.normal.model.impedances[wireKey].source='DOC';
 docX.protection.devices.Relay.source='DOC';
 docX.protection.thermal[wireKey].source='DOC';
 const admittedDoc=new Map();
 function admit(map,p,kind,profile,def,row){map.set(parameterClaimKey(kind,profile,def),parameterClaimDigest(p,kind,profile,def,row));return map}
 const pf=docX.model.profile;
 admit(admittedDoc,docX.p,'impedance-range',pf,wireDef,docX.model.impedances[wireKey]);
 admit(admittedDoc,docX.p,'impedance-point',pf,wireDef,docX.normal.model.impedances[wireKey]);
 admit(admittedDoc,docX.p,'device-guarantee',pf,devDef,docX.protection.devices.Relay);
 admit(admittedDoc,docX.p,'thermal',pf,wireDef,docX.protection.thermal[wireKey]);
 const docRun=(x=docX,claims=new Map(),cs={medium:docX.c('Relay','Cu4')})=>evaluateJointAlternatives(x.p,'D',x.request,x.model,x.protection,x.normal,cs,new Map(),claims);
 test('S5C2B2B2-37 documented joint claims require independent admission',()=>{
  const u=docRun().alternatives.medium.worlds[0];eq(u.protection.sourceStatus,'UNVERIFIED');eq(u.normalPaths.A.paths.outgoing[0].impedanceSourceStatus,'UNVERIFIED');eq(u.protection.cases.AN.checks.thermal,'UNKNOWN');eq(u.conditionalVerdict,'UNKNOWN');
  const z=docRun(docX,admittedDoc),w=z.alternatives.medium.worlds[0];eq(w.protection.sourceStatus,'ADMITTED');eq(w.normalPaths.A.paths.outgoing[0].impedanceSourceStatus,'ADMITTED');eq(w.protection.cases.AN.checks.thermal,'PASS');eq(w.conditionalVerdict,'PASS');eq(z.selected,null);
  eq(w.protection.cases.AN.targets[key(['external','S'])].sourceStatus,'ADMITTED')
 });
 test('S5C2B2B2-38 full range before projection and domain separation',()=>{
  const x=mut(docX,x=>x.model.impedances[wireKey].value=B(r(1,10),r(2,10)));
  const f=(x,claims)=>evaluateFaultCases(x.p,'D',x.request,x.model,new Map(),claims).worlds[0].cases.AN;
  eq(f(x,admittedDoc).prospectiveFault.maxSquare,null);
  const claims=admit(new Map(admittedDoc),x.p,'impedance-range',pf,wireDef,x.model.impedances[wireKey]);eq(f(x,claims).calculation,'PASS');
  const onlyPoint=new Map([[parameterClaimKey('impedance-range',pf,wireDef),admittedDoc.get(parameterClaimKey('impedance-point',pf,wireDef))]]);
  eq(f(docX,onlyPoint).calculation,'UNKNOWN');
  const onlyRange=new Map(admittedDoc);onlyRange.delete(parameterClaimKey('impedance-point',pf,wireDef));
  eq(docRun(docX,onlyRange).alternatives.medium.worlds[0].checks.voltage,'UNKNOWN')
 });
 test('S5C2B2B2-39 stale source definition and guarantee evidence',()=>{
  const x=mut(docX,x=>x.p.sources.DOC.revision='R2');eq(docRun(x,admittedDoc).alternatives.medium.conditionalVerdict,'UNKNOWN');
  const y=mut(docX,x=>x.p.conductorTypes.Cu4.sectionMm2=5);eq(docRun(y,admittedDoc).alternatives.medium.worlds[0].normalPaths.A.paths.outgoing[0].impedanceSourceStatus,'UNVERIFIED');
  const z=mut(docX,x=>x.protection.devices.Relay.cases.AN.breakingCapacityA=10);
  eq(docRun(z,admittedDoc).alternatives.medium.worlds[0].protection.cases.AN.checks.breakingCapacity,'UNKNOWN');
  const a=admit(new Map(admittedDoc),z.p,'device-guarantee',pf,devDef,z.protection.devices.Relay);eq(docRun(z,a).alternatives.medium.verdict,'FAIL');
  const th=mut(docX,x=>x.protection.thermal[wireKey].k=1);eq(docRun(th,admittedDoc).alternatives.medium.worlds[0].protection.cases.AN.targets[key(['external','S'])].sourceStatus,'UNVERIFIED')
 });
 test('S5C2B2B2-40 claims cannot transfer to another type or profile',()=>{
  const x=mut(docX,x=>{x.protection.devices.New=clone(x.protection.devices.Relay);x.model.impedances[addressKey(['conductorTypes','Cu6'])].source='DOC'});
  const a=new Map(admittedDoc);a.set(parameterClaimKey('device-guarantee',pf,['moduleTypes','New']),a.get(parameterClaimKey('device-guarantee',pf,devDef)));
  a.set(parameterClaimKey('impedance-range',pf,['conductorTypes','Cu6']),a.get(parameterClaimKey('impedance-range',pf,wireDef)));
  const w=docRun(x,a,{large:docX.c('New','Cu6')}).alternatives.large.worlds[0];eq(w.protection.sourceStatus,'UNVERIFIED');eq(w.protection.cases.AN.checks.calculation,'UNKNOWN');
  const ac=twoFixture('AC1');ac.p.sources.DOC=doc;ac.model.impedances[wireKey].source='DOC';
  const claims=new Map([[parameterClaimKey('impedance-range','ac',wireDef),admittedDoc.get(parameterClaimKey('impedance-range',pf,wireDef))]]);
  eq(evaluateFaultCases(ac.p,'D',ac.request,ac.model,new Map(),claims).worlds[0].cases.AN.calculation,'UNKNOWN')
 });
 const docStore=db.newStore(),docGen=await db.genesis(docStore,{entry:null,settings:{},library:{},projects:{P:docX.p}},{publish:true});db.commit(docStore,docGen.stage);
 const docReopened=db.adoptStore(db.snapshot(docStore));assert.equal((await db.openDatabase(docReopened,docGen.head)).status,'complete');
 test('S5C2B2B2-41 portable project does not carry admission authority',()=>{
  const x={...docX,p:db.readState(docReopened,docGen.head,'/projects/P')};
  eq(docRun(x).alternatives.medium.conditionalVerdict,'UNKNOWN');eq(docRun(x,admittedDoc),docRun(docX,admittedDoc));
  const q=mut(docX,x=>x.p.moduleTypes.Relay.behavior.contacts.K.limits.L1.max=5);
  eq(docRun(q).alternatives.medium.verdict,'FAIL')
 });
 assert.equal(n,41);console.log('S5-C2B2B2 preliminary 41/41 PASS')
})().catch(e=>{console.error(e);process.exitCode=1});
