import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const req=createRequire(import.meta.url);
const core=req('../../.platform/src/core-node.cjs');
const {fixture,validate}=req('./integrated-b.cjs');
const eq=assert.deepEqual;
function report(id){console.log(id+' PASS')}
for(const [id,s] of [['J01','{"x":1,"\\u0078":2}'],['J02','{"x":"\\ud800"}'],['J03','{"x":-0}'],['J04','{"x":9007199254740992}'],['J05','{"x":1e999}'],['J06','['.repeat(34)+'0'+']'.repeat(34)]]){assert.throws(()=>core.parseJson(s));report(id)}
const m=fixture();validate(core.parseJson(JSON.stringify(m)));report('J07');
const weird='a/b~.😀';m.nodes[weird]={type:'source',supply:'none'};validate(m);
const store=core.newStore(),g=await core.genesis(store,{project:m},{publish:true});let head=core.commit(store,g.stage);
const h0=head, s0=core.readState(store,head), snap=()=>JSON.stringify(core.snapshot(store));
const path='/project/nodes/'+core.escapePtr(weird)+'/label';
async function apply(expected,ops){
 if(expected!==head)throw Error('STALE_EXPECTED_HEAD');
 const v=core.patch(core.readState(store,head),ops);validate(v.project);
 const p=await core.preparePatch(store,head,ops,{publish:true});head=core.commit(store,p.stage);
 eq(core.readState(store,head),v);return head;
}
const h1=await apply(h0,[{op:'add',path,value:'first'}]);assert.equal(core.readState(store,head,path),'first');report('T01');
const h2=await apply(h1,[{op:'replace',path,value:'second'}]);const before=snap();
await assert.rejects(()=>apply(h1,[{op:'replace',path,value:'stale'}]),/STALE_EXPECTED_HEAD/);assert.equal(snap(),before);report('T02');
await assert.rejects(()=>core.preparePatch(store,h1,[{op:'replace',path,value:'stale'}],{publish:true}));assert.equal(snap(),before);report('T03');
const h3=await apply(h2,[{op:'replace',path,value:'first'}]);
const h4=await apply(h3,[{op:'remove',path}]);eq(core.readState(store,head),s0);assert.notEqual(h4,h0);report('T04');
const h5=await apply(h4,[{op:'add',path,value:'first'}]);
const h6=await apply(h5,[{op:'replace',path,value:'second'}]);assert.equal(core.readState(store,h6,path),'second');assert.notEqual(h6,h2);report('T05');
const before2=snap();await assert.rejects(()=>apply(h6,[{op:'test',path,value:'first'},{op:'remove',path}]));assert.equal(snap(),before2);report('T06');
const copy=core.adoptStore(JSON.parse(snap()));assert.equal((await core.verifyDatabase(copy,h6,{anchorHead:h0})).status,'complete');for(const [h,val] of [[h1,'first'],[h2,'second'],[h3,'first'],[h5,'first'],[h6,'second']]){assert.equal((await core.openDatabase(copy,h)).status,'complete');assert.equal(core.readState(copy,h,path),val)}report('T07');
console.log('NATIVE DELTA 14/14 PASS');
