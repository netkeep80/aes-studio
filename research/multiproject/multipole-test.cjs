'use strict';
const assert=require('node:assert/strict'),db=require(require('node:path').resolve(process.argv[2],'src/core-node.cjs'));
const {analyze}=require('./electrical-witness.cjs'),{clone}=require('./hybrid-witness.cjs'),{binary,serial}=require('./hybrid-arithmetic.cjs'),{obliquePower,rotate}=require('./multipole-witness.cjs'),F=require('./s4-final-project.json');
const key=JSON.stringify,r=(n,d=1)=>({n:String(n),d:String(d)}),eq=(a,b)=>assert.deepEqual(a,b),R=(a,b)=>[r(a),r(b)],bad=(f,re)=>assert.throws(f,re);
const shell=()=>({format:'AES/research-s5-b2',name:'Синтетические многополюсники',sources:clone(F.sources),profiles:{...clone(F.profiles),ac:{currentKind:'AC1',description:'AC1',source:'synthetic',frequencyHz:50},three:{currentKind:'AC3',description:'Точный фазный подкласс',source:'synthetic',frequencyHz:50}},
 moduleTypes:{},conductorTypes:{Cu4:clone(F.conductorTypes.Cu4)},cableTypes:{},nodes:{},connections:{},separate:{},cables:{},conductors:{},physical:{places:{},rails:{},placements:{},cableRoutes:{}},scenarios:{},initial:{}});
const T=ts=>({ports:{},terminals:Object.fromEntries(ts.map(k=>[k,{}]))});
const wire=(p,id,a,b)=>p.conductors[id]={type:'Cu4',ends:[a,b]};
const U=(a,b)=>({domain:'real',unit:'V',across:[a,b]}),I=(a,positive='into')=>({domain:'real',unit:'A',through:a,positive});
function converter(){
 const p=shell(),c={...T(['ip','in','op','on']),powerBoundaries:{input:{terminals:{ip:true,in:true}},output:{terminals:{op:true,on:true}}},
  quantities:{Ui:U('ip','in'),Ii:I('ip'),Uo:U('op','on'),Io:I('op','out')},
  behavior:{parameters:{eta:{unit:'1',value:0.5}},inputs:{},modes:{on:{equations:{powerBalance:['eq',['mul',['ref','Uo'],['ref','Io']],['mul',['ref','eta'],['mul',['ref','Ui'],['ref','Ii']]]]},constraints:{}},off:{equations:{Io:['eq',['ref','Io'],['num',0,'A']]},constraints:{}}},transitions:{}}};
 p.moduleTypes={Converter:c,Two:T(['p','n'])};p.nodes={C:{type:'Converter'},S:{type:'Two'},L:{type:'Two'}};p.initial.C={state:{q:'on',x:{}}};
 for(const [id,a,b] of [['1',['S','p'],['C','ip']],['2',['C','in'],['S','n']],['3',['C','op'],['L','p']],['4',['L','n'],['C','on']]])wire(p,id,a,b);
 const vals=[['S','p',8],['S','n',-8],['C','ip',-8],['C','in',8],['C','op',2],['C','on',-2],['L','p',-2],['L','n',2]];
 const volts=[['C','ip','in',24],['C','op','on',48]];
 p.scenarios.D={profile:'dc-test',topologyComplete:true,injectionsComplete:true,injectionsMa:Object.fromEntries(vals.map(([n,k,i])=>[n+k,{terminal:[n,k],value:i*1000}])),voltages:Object.fromEntries(volts.map(([n,a,b,v])=>[a,{ends:[[n,a],[n,b]],valueV:v}]))};
 p.scenarios.A={profile:'ac',topologyComplete:true,injectionsComplete:true,injectionsA:Object.fromEntries(vals.map(([n,k,i])=>[n+k,{terminal:[n,k],value:[i,0]}])),voltages:Object.fromEntries(volts.map(([n,a,b,v])=>[a,{ends:[[n,a],[n,b]],value:[v,0]}]))};
 return p
}
function three(){
 const p=shell(),ts=['A','B','C','N'];p.moduleTypes.Four={...T(ts),powerBoundaries:{grid:{terminals:Object.fromEntries(ts.map(k=>[k,true])),phaseOrder:['A','B','C']}}};p.nodes={S:{type:'Four'},L:{type:'Four'}};
 const u=[[120,0],[-120,-120],[0,120],[0,0]],i=[[3,-2],[-5,-3],[2,5],[0,0]],inj={},voltages={};
 for(let k=0;k<4;k++){const t=ts[k];wire(p,t,['S',t],['L',t]);inj['S'+t]={terminal:['S',t],value:i[k]};inj['L'+t]={terminal:['L',t],value:i[k].map(x=>x===0?0:-x)};if(k<3)for(const n of ['S','L'])voltages[n+t]={ends:[[n,t],[n,'N']],value:u[k]}}
 p.scenarios.T={profile:'three',topologyComplete:true,injectionsComplete:true,injectionsA:inj,voltages};return p
}
const c=converter(),t=three(),C=key(['C']),L=key(['L']),S=key(['S']),one=(p,s,m=new Map())=>analyze(p,s,m).worlds[0],mut=(p,fn)=>{const x=clone(p);fn(x);return x};
let n=0,cases=0;function test(id,f){f();n++;console.log(id+' PASS')}
(async()=>{
 const d=one(c,'D'),a=one(c,'A'),b=one(t,'T');
 test('S5B2B-01 separate converter power boundaries',()=>{const x=d.multipoles[C];eq(x.groups.input.power.activeW,r(192));eq(x.groups.output.power.activeW,r(-96));eq(x.total.activeW,r(96));assert.equal(x.verdict,'PASS');assert.equal(d.laws[C].verdict,'PASS');assert.equal(d.existenceProven,false)});
 test('S5B2B-02 mode laws and explicit AC interpretation',()=>{
  const off=one(c,'D',new Map([[C,['off']]]));assert.equal(off.laws[C].verdict,'FAIL');assert.equal(off.compatibility,'FAIL');
  const eta=mut(c,p=>p.initial.C.parameters={eta:0.25});assert.equal(one(eta,'D').laws[C].verdict,'FAIL');
  assert.equal(a.laws[C].verdict,'UNKNOWN');const explicit=mut(c,p=>{for(const q of Object.values(p.moduleTypes.Converter.quantities))q.acCoordinate='real'});assert.equal(one(explicit,'A').laws[C].verdict,'PASS');
  const absent=mut(explicit,p=>delete p.moduleTypes.Converter.quantities.Io.acCoordinate);assert.equal(one(absent,'A').laws[C].verdict,'UNKNOWN')
 });
 test('S5B2B-03 partiality and inconsistent boundary',()=>{
  const x=one(mut(c,p=>p.scenarios.D.injectionsMa.Cip.value=null),'D').multipoles[C];assert.equal(x.groups.input.balance,'UNKNOWN');assert.equal(x.groups.input.power,null);eq(x.groups.output.power.activeW,r(-96));assert.equal(x.total,null);
  const y=one(mut(c,p=>p.scenarios.D.injectionsMa.Cip.value=-7000),'D');assert.equal(y.multipoles[C].groups.input.balance,'FAIL');assert.equal(y.compatibility,'FAIL');eq(y.multipoles[C].groups.output.power.activeW,r(-96))
 });
 test('S5B2B-04 strict declarations and orientation',()=>{
  bad(()=>one(mut(c,p=>p.moduleTypes.Converter.powerBoundaries.input.terminals.op=true),'D'),/POWER_BOUNDARY_OVERLAP/);
  bad(()=>one(mut(c,p=>delete p.moduleTypes.Converter.powerBoundaries.output),'D'),/POWER_BOUNDARY_COVERAGE/);
  bad(()=>one(mut(c,p=>p.moduleTypes.Converter.quantities.Ui.acCoordinate='rms'),'D'),/AC_COORDINATE/);
  const reverse=mut(c,p=>{const x=p.scenarios.D.voltages.ip;x.ends.reverse();x.valueV=-x.valueV;p.moduleTypes.Converter.powerBoundaries.input.terminals=Object.fromEntries(Object.entries(p.moduleTypes.Converter.powerBoundaries.input.terminals).reverse())});eq(one(reverse,'D').multipoles,d.multipoles)
 });
 test('S5B2B-05 physical three phase power',()=>{
  eq(Object.keys(b.edges),['["external","A"]','["external","B"]','["external","C"]','["external","N"]']);eq(b.edges[key(['external','N'])].currentA,R(0,0));eq(b.edges[key(['external','A'])].rmsA2,r(19));
  const load=b.multipoles[L],src=b.multipoles[S];assert.equal(load.groups.grid.symmetry,'PASS');assert.equal(src.groups.grid.symmetry,'PASS');
  eq(load.total,{activeW:r(1440),reactiveVarSqrt3:r(360)});eq(src.total,{activeW:r(-1440),reactiveVarSqrt3:r(-360)});assert.equal(analyze(t,'T').basis,'1,omega; omega=(-1+j*sqrt(3))/2')
 });
 test('S5B2B-06 asymmetry and unknown phase',()=>{
  const x=mut(t,p=>{p.scenarios.T.injectionsA.LB.value=[4,3];p.scenarios.T.injectionsA.SB.value=[-4,-3];p.scenarios.T.injectionsA.LN.value=[1,0];p.scenarios.T.injectionsA.SN.value=[-1,0]});
  const v=one(x,'T');assert.equal(v.multipoles[L].groups.grid.balance,'PASS');assert.equal(v.multipoles[L].groups.grid.symmetry,'FAIL');assert.equal(v.compatibility,'FAIL');assert.notEqual(v.multipoles[L].total,null);
  const y=one(mut(t,p=>p.scenarios.T.voltages.LB.value[1]=null),'T');assert.equal(y.multipoles[L].groups.grid.symmetry,'UNKNOWN');assert.equal(y.compatibility,'UNKNOWN');
  bad(()=>one(mut(t,p=>p.moduleTypes.Four.powerBoundaries.grid.phaseOrder=['A','A','C']),'T'),/PHASE_ORDER/)
 });
 test('S5B2B-07 finite independent oblique oracle',()=>{
  for(let a=-2;a<=2;a++)for(let b=-2;b<=2;b++)for(let c=-2;c<=2;c++)for(let d=-2;d<=2;d++){
   const u=[a,b].map(binary),i=[c,d].map(binary),x=obliquePower(u,i);
   const p2=(2*a-b)*(2*c-d)+3*b*d,q2=b*(2*c-d)-(2*a-b)*d;
   const check=(v,n,d)=>assert.equal(BigInt(v.n)*BigInt(d),BigInt(n)*BigInt(v.d));
   check(x.activeW,p2,4);check(x.reactiveVarSqrt3,q2,4);eq(x.apparentVA2,r((a*a+b*b-a*b)*(c*c+d*d-c*d)));
   eq(obliquePower(rotate(u),rotate(i)),x);eq(rotate(rotate(rotate(u))).map(serial),u.map(serial));cases++
  }assert.equal(cases,625)
 });
 test('S5B2B-08 multi-terminal reference independence',()=>{
  const p=mut(t,p=>{delete p.moduleTypes.Four.powerBoundaries.grid.phaseOrder});const x=one(p,'T').multipoles[L];assert.equal(x.groups.grid.reference,'A');eq(x.total,b.multipoles[L].total);
  const before=key(p),rev=o=>Array.isArray(o)?o.map(rev):o&&typeof o==='object'?Object.fromEntries(Object.entries(o).reverse().map(([k,v])=>[k,rev(v)])):o;eq(one(rev(p),'T').multipoles,one(p,'T').multipoles);assert.equal(key(p),before)
 });
 const make=async root=>{const s=db.newStore(),g=await db.genesis(s,root,{publish:true});db.commit(s,g.stage);return [s,g.head]};
 const [src,sh]=await make({entry:null,settings:{},library:{},projects:{T:t}}),before=db.snapshot(src),incoming=db.parseJson(key(db.readState(src,sh,'/projects/T')));
 const [dst,dh]=await make({entry:null,settings:{},library:{},projects:{C:c}}),stage=await db.preparePatch(dst,dh,[{op:'add',path:'/projects/T',value:incoming}],{timestamp:'2026-01-01T00:00:00.000Z'}),head=db.commit(dst,stage.stage),reopened=db.adoptStore(db.snapshot(dst));
 assert.equal((await db.openDatabase(reopened,head)).status,'complete');
 test('S5B2B-09 independent project transfer',()=>{eq(one(db.readState(reopened,head,'/projects/T'),'T'),b);eq(one(db.readState(reopened,head,'/projects/C'),'D'),d);eq(db.snapshot(src),before)});
 test('S5B2B-10 explicit two-terminal boundary is counted once',()=>{
  const q=mut(c,p=>{p.moduleTypes.Two.quantities={U:U('p','n'),I:I('p')};p.moduleTypes.Two.powerBoundaries={main:{terminals:{p:true,n:true}}};p.scenarios.D.voltages.source={ends:[['S','p'],['S','n']],valueV:24}});
  const v=one(q,'D');assert.equal(v.boundaries[S],undefined);eq(v.multipoles[S].total.activeW,r(-192));
  const no=mut(q,p=>delete p.moduleTypes.Two.powerBoundaries);eq(one(no,'D').boundaries[S].power.activeW,r(-192))
 });
 test('S5B2B-11 power coverage cannot be replaced by balance',()=>{
  const q=mut(c,p=>delete p.scenarios.D.voltages.ip),v=one(q,'D').multipoles[C];
  assert.equal(v.groups.input.balance,'PASS');assert.equal(v.groups.input.powerCoverage,'UNKNOWN');eq(v.groups.input.power,{activeW:null});eq(v.groups.output.power.activeW,r(-96));eq(v.total,{activeW:null});assert.equal(v.verdict,'UNKNOWN');
  const complete=one(c,'D').multipoles[C];assert.equal(complete.groups.input.powerCoverage,'PASS');assert.equal(complete.verdict,'PASS')
 });
 assert.equal(n,11);console.log('S5-B2B finite oblique oracle '+cases+'/625 PASS');console.log('S5-B2B 11/11 PASS')
})().catch(e=>{console.error(e);process.exitCode=1});
