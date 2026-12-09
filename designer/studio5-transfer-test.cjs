'use strict';
const assert=require('node:assert/strict'),db=require(require('node:path').resolve(process.argv[2],'src/core-node.cjs'));
const gate=require('./studio5-gate.cjs'),{fixture}=require('./studio5-fixture.cjs');
const {assessProject}=require('../research/multiproject/physical-rating-witness.cjs');
const eq=assert.deepEqual,clone=x=>db.parseJson(JSON.stringify(x));
async function carrier(root){
 const store=db.newStore(),g=await db.genesis(store,root,{publish:true});db.commit(store,g.stage);
 let head=g.head,calls=0;
 const api={getHead:async()=>head,read:async path=>db.readState(store,head,path),patch:async ops=>{calls++;const res=await db.preparePatch(store,head,ops);head=db.commit(store,res.stage);return {head}}};
 return {store,initial:g.head,api,head:()=>head,calls:()=>calls,view:()=>gate.readView(api),root:()=>db.readState(store,head)}
}
(async()=>{
 const p=fixture();p.cables.C0.lengthM=null;
 // Real document metadata may travel, but external admission authority must not.
 p.sources.DOC={kind:'document',reference:'Искусственное свидетельство для теста',revision:'R1',locator:'1',sha256:'2'.repeat(64)};
 p.conductorTypes.Cu4.limits.L1.source='DOC';
 const peer=fixture();peer.name='Сосед источника';
 const base={entry:null,settings:{display:'source'},library:{moduleTypes:{Pin:clone(p.moduleTypes.Pin)},sources:{SYN:clone(p.sources.SYN)}},projects:{P1:p,Peer:peer}};
 const q=fixture();q.name='Существующий приёмник';q.conductorTypes.Cu4.limits.L1.max=41;
 const other={entry:null,settings:{display:'destination'},library:{moduleTypes:{Pin:{...clone(p.moduleTypes.Pin),sizeUm:[30000,20000,20000]}},sources:{SYN:clone(p.sources.SYN)}},projects:{P1:q}};
 const src=await carrier(base),dst=await carrier(other),s0=db.snapshot(src.store),d0=db.snapshot(dst.store),v=await dst.view();
 const raw=await gate.exportProject(src.api,await src.view(),'P1'),parsed=db.parseJson(raw);
 eq(parsed,{projects:{P1:p}});eq(src.calls(),0);eq(db.snapshot(src.store),s0);eq(src.head(),src.initial);
 eq(gate.parseProject(raw),{id:'P1',project:p});
 console.log('MPRD-01 export exact local document, no history or write PASS');
 for(const bad of [
  '{"projects":{"P1":{},"\\u00501":{}}}',
  JSON.stringify({projects:{P1:p},entry:null}),
  JSON.stringify({projects:{P1:{...p,format:'AES/2'}}}),
  JSON.stringify({projects:{P1:{...p,nodes:{Broken:{type:'Missing'}}}}}),
  JSON.stringify({projects:{P1:{...p,moduleTypes:{}}}}),
  JSON.stringify({projects:{P1:{...p,admittedRows:{}}}})
 ])await assert.rejects(gate.importProject(dst.api,v,bad,'New'));
 assert.throws(()=>gate.decodeImport(new Uint8Array([0xc3,0x28])),/INVALID_UTF8/);
 await assert.rejects(gate.importProject(dst.api,v,raw),/OCCUPIED/);eq(dst.calls(),0);eq(db.snapshot(dst.store),d0);
 console.log('MPRD-02 strict format, closure, authority and collision refusal PASS');
 const ops=gate.planImport(v,raw,'P/2~x');eq(ops.map(o=>[o.op,o.path]),[['test','/projects'],['add','/projects/P~12~0x']]);
 const cancelled=await db.preparePatch(dst.store,dst.head(),ops);db.cancel(cancelled.stage);eq(db.snapshot(dst.store),d0);eq(dst.head(),dst.initial);
 const res=await gate.importProject(dst.api,v,raw,'P/2~x'),actual=dst.root(),imported=actual.projects['P/2~x'];
 eq(res.head,dst.head());eq(actual,{...other,projects:{...other.projects,'P/2~x':p}});eq(dst.calls(),1);
 await assert.rejects(db.preparePatch(dst.store,dst.head(),ops),/Test failed/);
 await assert.rejects(gate.importProject(dst.api,v,raw,'Unoccupied'),/STALE_PROJECT_VIEW/);
 console.log('MPRD-03 cancel, explicit new key, one commit, unchanged destination PASS');
 // Independent complete data equality (object property order immaterial)
 // plus existing physical and electrical oracles, not an export hash alone.
 eq(imported,p);eq(imported.cables.C0.lengthM,null);
 eq(imported.conductorTypes.Cu4.limits.L1.max,40);eq(actual.projects.P1.conductorTypes.Cu4.limits.L1.max,41);
 const choices=new Map([['["A","K"]',['closed']],['["B","K"]',['closed']]]);
 const census=x=>{const out=[];const report=assessProject(x,'M2',choices,new Map(),({inventory,result})=>out.push({inventory,result}));return {report,out}};
 eq(census(imported),census(p));assert.equal(census(imported).report.verdict,'FAIL');
 const result=census(imported);assert(result.out.length>0);
 eq(result.out[0].inventory.totals.nodes.count,28);eq(result.out[0].inventory.totals.cables.count,5);
 console.log('MPRD-04 semantic equivalence, local definition collision, unknown and derived reports PASS');
 const back=await gate.exportProject(dst.api,await dst.view(),'P/2~x');eq(db.parseJson(back),{projects:{'P/2~x':p}});
 const past=db.adoptStore(db.snapshot(dst.store));eq((await db.openDatabase(past,dst.initial)).status,'complete');eq(db.readState(past,dst.initial),other);
 const reopened=db.adoptStore(db.snapshot(dst.store));eq((await db.openDatabase(reopened,dst.head())).status,'complete');eq(db.readState(reopened,dst.head()),actual);
 eq(db.storeInfo(dst.store).count,2);eq(db.snapshot(src.store),s0);
 console.log('MPRD-05 roundtrip and historical isolation PASS');
 console.log('MPR-D native transfer 5/5 PASS')
})().catch(e=>{console.error(e);process.exitCode=1});
