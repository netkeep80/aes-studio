'use strict';
const assert=require('node:assert/strict'),db=require(require('node:path').resolve(process.argv[2],'src/core-node.cjs'));
const {report,groupStatus}=require('./connection-limits-witness.cjs'),{clone}=require('./hybrid-witness.cjs'),F=require('./connection-limits-project.json');
const key=JSON.stringify,mut=fn=>{const p=clone(F);fn(p);return p},baseChoices=new Map([['["A","K"]',['closed']],['["B","K"]',['closed']]]),run=(p,choices=baseChoices)=>report(p,'M2',choices),bad=(fn,re)=>assert.throws(fn,re);
const group=x=>key(['contactGroup',x,'pole']),gp=key(['Changeover','pole']),battery=key(['S','BAT+']),xp=key(['X','H','L','K','p']),xn=key(['X','H','L','K','n']),yn=key(['Y','H','L','K','n']);
let n=0;function test(id,fn){fn();n++;console.log(id+' PASS')}
(async()=>{
 const p=db.parseJson(key(F)),r=run(p);
 test('S4C-01 group identity and shared mode',()=>{
  assert.equal(r.groups[group('Q1')].verdict,'PASS');assert.equal(r.groups[group('Q2')].verdict,'PASS');
  assert.equal(r.base.network.contacts[key(['contact','Q1','NC'])],'CLOSED');assert.equal(r.base.network.contacts[key(['contact','Q1','NO'])],'OPEN');
  assert.equal(r.base.network.contacts[key(['contact','Q2','NO'])],'CLOSED');assert.equal(r.typeGroups[gp].gap.closed,0);assert.equal(r.typeGroups[gp].gap.verdict,'PASS');
  const x=mut(x=>delete x.moduleTypes.Changeover.contactGroups);assert.deepEqual(run(x).base,r.base);assert.deepEqual(run(x).groups,{})
 });
 test('S4C-02 incompatible and unknown modes',()=>{
  const x=mut(x=>x.moduleTypes.Changeover.behavior.modes.invalid={equations:[],constraints:[],closedContacts:{NC:true,NO:true}});
  assert.equal(run(x).typeGroups[gp].invalid.verdict,'FAIL');const y=run(x,new Map([...baseChoices,[key(['Q1']),['invalid']]]));assert.equal(y.groups[group('Q1')].verdict,'FAIL');assert.equal(y.groups[group('Q2')].verdict,'PASS');
  const z=run(x,new Map([...baseChoices,[key(['Q1']),['invalid','gap']]]));assert.equal(z.groups[group('Q1')].verdict,'UNKNOWN');assert.equal(z.base.network.worldCount,2);
  const a=mut(x=>x.moduleTypes.Changeover.contactGroups.pole.source=null);assert.equal(run(a).groups[group('Q1')].verdict,'UNKNOWN');assert.deepEqual(run(a).base,r.base);
  const b=mut(x=>x.moduleTypes.Changeover.contactGroups.pole.maxClosed=null);assert.equal(run(b).groups[group('Q1')].verdict,'UNKNOWN');
 });
 test('S4C-03 distinct physical end counting',()=>{
  const a=r.attachments;assert.equal(a[battery].minEnds,1);assert.equal(a[battery].maxEnds,1);assert.equal(a[battery].verdict,'PASS');assert.deepEqual(a[battery].known,[['external','WP0']]);
  assert.equal(a[xp].minEnds,1);assert.deepEqual(a[xp].known,[['internalCore','X','H','C','p']]);assert.equal(a[xp].verdict,'PASS');
  assert.equal(a[xn].minEnds,2);assert.equal(a[xn].count,'FAIL');assert.equal(a[xn].section,'PASS');assert.equal(a[xn].material,'PASS');assert.equal(a[yn].count,'FAIL');assert.ok(a[xn].known.some(v=>key(v)===key(['internal','X','H','L','W'])));
  assert.equal(r.base.network.checks[key(['internalCableCore','X','H','C','p'])].current.verdict,'FAIL');
  assert.equal(a[key(['Q1','c'])].minEnds,0);assert.equal(a[key(['Q1','c'])].verdict,'UNKNOWN');assert.equal(a[key(['P','M','a'])].minEnds,0)
 });
 test('S4C-04 section/material and known violations',()=>{
  const x=mut(x=>x.conductors.Bad={type:'Al6',ends:[['S','BAT+'],['Q1','c']]});const a=run(x).attachments[battery];assert.equal(a.minEnds,2);assert.equal(a.count,'FAIL');assert.equal(a.section,'FAIL');assert.equal(a.material,'FAIL');
  const y=mut(x=>{x.conductors.Bad={type:'Al6',ends:[null,['Q1','c']]}});const b=run(y).attachments[battery];assert.equal(b.minEnds,1);assert.equal(b.maxEnds,2);assert.equal(b.count,'UNKNOWN');assert.equal(b.section,'UNKNOWN');assert.equal(b.material,'UNKNOWN');assert.equal(run(y).attachments[xn].count,'FAIL');
  const z=mut(x=>{x.moduleTypes.SolarController.terminals['BAT+'].attachment.maxEnds=2;x.conductors.Maybe={type:'Cu4',ends:[null,['Q1','c']]}});const c=run(z).attachments[battery];assert.equal(c.count,'PASS');assert.equal(c.verdict,'PASS');
  const q=mut(x=>x.moduleTypes.SolarController.terminals['BAT+'].attachment.source=null);assert.equal(run(q).attachments[battery].verdict,'UNKNOWN');assert.deepEqual(run(q).base,r.base)
 });
 test('S4C-05 partial core owner and free core',()=>{
  const x=mut(x=>x.moduleTypes.Harness.internalCables.C.assignments.s={ends:[['L','K','p'],null]});const a=run(x).attachments;
  assert.equal(a[xp].minEnds,2);assert.equal(a[xp].maxEnds,2);assert.equal(a[xp].count,'FAIL');assert.equal(a[xn].maxEnds,3);assert.equal(a[battery].maxEnds,1);
  assert.equal(a[key(['X','H','R','K','p'])].maxEnds,2);assert.ok(a[key(['X','H','R','K','p'])].possible.every(v=>v[1]==='X'))
 });
 test('S4C-06 admission and permutation',()=>{
  for(const fn of [x=>x.moduleTypes.Changeover.contactGroups.pole.members=['NC'],x=>x.moduleTypes.Changeover.contactGroups.pole.members.missing=true,x=>x.moduleTypes.Changeover.contactGroups.pole.maxClosed=3,x=>x.moduleTypes.Changeover.contactGroups.pole.source='missing',x=>x.moduleTypes.Pin.terminals.p.attachment.maxEnds=-1,x=>x.moduleTypes.Pin.terminals.p.attachment.sectionMm2=[4,1],x=>x.moduleTypes.Pin.terminals.p.attachment.materials=['Cu'],x=>{x.moduleTypes.Unused=clone(x.moduleTypes.Changeover);x.moduleTypes.Unused.contactGroups.pole.members={missing:true}}])bad(()=>run(mut(fn)),/GROUP_|REFERENCE|ATTACHMENT_/);
  const before=key(p),rev=o=>Array.isArray(o)?o.map(rev):o&&typeof o==='object'?Object.fromEntries(Object.entries(o).reverse().map(([k,v])=>[k,rev(v)])):o;const x=rev(p);x.moduleTypes.Changeover.contactGroups.pole.members=Object.fromEntries(Object.entries(x.moduleTypes.Changeover.contactGroups.pole.members).reverse());assert.deepEqual(run(x),r);assert.equal(key(p),before);assert.equal(r.completeMountingAssessment,false)
 });
 let cases=0;
 test('S4C-07 finite group and attachment oracle',()=>{
  for(const max of [0,1,2,null])for(const src of ['SYN',null])for(let bits=0;bits<4;bits++){
   const closed=['NC','NO'].filter((_,i)=>bits&(1<<i)),g={members:['NC','NO'],maxClosed:max,source:src};
   const actual=groupStatus(g,closed),count=(bits&1)+((bits>>1)&1);
   assert.equal(actual.closed,count);assert.equal(actual.verdict,src===null||max===null?'UNKNOWN':count<=max?'PASS':'FAIL');cases++
  }
  for(const max of [0,1,2,3])for(const kind of ['known','possible','absent']){
   const x=mut(x=>{x.moduleTypes.SolarController.terminals['BAT+'].attachment.maxEnds=max;if(kind!=='absent')x.conductors.Extra={type:'Cu4',ends:[kind==='known'?['S','BAT+']:null,['Q1','c']]}});
   const counts=kind==='known'?[2]:kind==='possible'?[1,2]:[1],out=run(x).attachments[battery];
   assert.equal(out.count,counts.every(c=>c>max)?'FAIL':counts.every(c=>c<=max)?'PASS':'UNKNOWN');cases++
  }
  assert.equal(cases,44)
 });
 const make=async root=>{const s=db.newStore(),g=await db.genesis(s,root,{publish:true});db.commit(s,g.stage);return [s,g.head]};
 const [s,h]=await make({entry:null,settings:{},library:{},projects:{P:p}}),incoming=db.parseJson(key(db.readState(s,h,'/projects/P'))),before=db.snapshot(s);run(incoming);const [d,g]=await make({entry:null,settings:{other:true},library:{},projects:{P:require('./internal-cable-project.json')}}),stage=await db.preparePatch(d,g,[{op:'add',path:'/projects/P2',value:incoming}],{timestamp:'2026-01-01T00:00:00.000Z'}),head=db.commit(d,stage.stage),reopened=db.adoptStore(db.snapshot(d));assert.equal((await db.openDatabase(reopened,head)).status,'complete');
 test('S4C-08 transfer',()=>{const x=db.readState(reopened,head,'/projects/P2');assert.deepEqual(x,p);assert.deepEqual(run(x),r);assert.deepEqual(db.snapshot(s),before);assert.deepEqual(db.readState(reopened,head,'/projects/P'),require('./internal-cable-project.json'))});
 console.log('S4-C finite group/attachment oracle '+cases+'/44 PASS');assert.equal(n,8);console.log('S4-C 8/8 PASS')
})().catch(e=>{console.error(e);process.exitCode=1});
