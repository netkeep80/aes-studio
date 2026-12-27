'use strict';
// Independent audit only: exercises exact delivered functions and a native DB
// adapter for test, no production GUI, parser, database or math replacement.
// Arguments: designer directory, pinned HTML_DBMS directory, candidate HTML,
// optional path to write renderer-generated HTML cases for independent parsing.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const [designer,platform,html,optionCases]=process.argv.slice(2).map(p=>path.resolve(p));
const {loadNative}=require(path.join(designer,'native-test-source.cjs'));
const log=(s,d)=>console.log(s,d===undefined?'':JSON.stringify(d));
const enc=t=>new TextEncoder().encode(t),copy=x=>JSON.parse(JSON.stringify(x));
function span(src,a,b){const x=src.indexOf(a),y=src.indexOf(b,x+1);assert(x>=0&&y>x&&src.indexOf(a,x+a.length)===-1,'exact source boundary: '+a);return src.slice(x,y)}
function perm(x){return Array.isArray(x)?x.map(perm):x&&typeof x==='object'?Object.fromEntries(Object.entries(x).reverse().map(([k,v])=>[k,perm(v)])):x;}
(async()=>{
 const n=await loadNative(html,platform),{db,root,source,model}=n;
 const parser=span(source,'const parsePortableJSON=','// A port names one functional circuit');
 const transfer=span(source,'// One complete project document;','\'use strict\';\nconst glyphs=');
 const code=span(source,'function sameJSON(a,b)','function importProjectForm()');
 const exporter=span(source,'async function exportProject()','function copyProjectForm()');
 const helpers=span(source,'const esc =','const $ =')+span(source,'const opt =','const empty =');
 const picker=span(source,'async function studioPicker(){','async function start(){');
 const h=new Function(parser+model+transfer+helpers+`
  let projectKey=null,projectHead='',model=null,projectBusy=false,routeEdit=null,persistState='',closed=false,shown=null;
  let api, mount={}; const fakeDialog={};const $=()=>fakeDialog;
  const closeDialog=()=>{closed=true};const message=()=>{};const field=(label,content)=>content;
  const select=(name,opts)=>'<select name="'+name+'">'+opts+'</select>';const commitButtons=()=>'';
  const modal=(title,body)=>{shown=body};
  const studioVersion='2.2.70'; const val=()=>{throw Error('test-only render')};
  function showProject(key,value,head){projectKey=key;model=value;projectHead=head;}
 `+span(code,'function sameJSON(a,b)','function showProject(')+span(code,'async function commitProjects(plan)','async function change(')+code.slice(code.indexOf('async function readProjects('))+exporter+picker+`
 return {encodeProject,decodeProject,checkModel,makeDemo,newProject,calculateCircuit,physicalRows,address,str,opt,projectAddition,addProject,exportProject,studioPicker,
   state:()=>({projectKey,projectHead,model,projectBusy,closed,shown,persistState}),
   setup:(a,key,value,head)=>{api=a;projectKey=key;model=value;projectHead=head;projectBusy=false;routeEdit=null;closed=false;shown=null;persistState=''},
   route:v=>{routeEdit=v}};`)();
 const orig=root.projects['P/2~x'];const payload=copy(orig);
 payload.title='Перенос ≠ имя / 🚀';payload.nodes.q1.note='строка\r\n<>&"';payload.nodes.q1.location='';payload.nodes.q1.power=null;
 payload.nodes.q1.xy=null;payload.nodes.q1.freeXY={x:0,y:0};
 // Actual custom local terminal definition, own special names, zero, null.
 const custom={kind:'custom',tag:'U1',name:'Клемма',rating:'',note:'',width:0,place:null,rank:Object.keys(payload.nodes).length,ports:{p:{label:'P',medium:'DC',dir:'both'}},terminals:Object.fromEntries([['a/b~c',{ports:{p:true},entry:null}],['__proto__',{ports:{p:true},entry:{x:0,side:'top'}}]])};
 payload.nodes.auditCustom=custom;payload.cables.c16.section=null;payload.cables.c16.length=null;
 h.checkModel(payload);db.assertJson(payload);
 const key='P/2~x';const targetKey='новый/~🚀';
 const sourceRoot={...root,settings:{units:'mm',example:'source only'},library:{sample:{name:'source',rating:7}},projects:{[key]:payload,other:{...copy(orig),title:'Source peer'}}};
 const destRoot={...root,settings:{units:'cm',example:'destination only'},library:{sample:{name:'different',rating:42}},projects:{[key]:{...copy(orig),title:'Occupied'},other:{...copy(orig),title:'Destination peer'}}};
 async function native(r){let s=db.newStore();let head=db.commit(s,(await db.genesis(s,r)).stage);return {s,head,view:head,exported:null,mode:'normal',ops:null,patchCount:0};}
 function snapshot(x){return {root:db.readState(x.s,x.view),store:db.snapshot(x.s),head:x.view};}
 function adapt(x){return {getHead:async()=>x.view,read:async p=>db.readState(x.s,x.view,p),patch:async ops=>{x.ops=copy(ops);x.patchCount++;let p=await db.preparePatch(x.s,x.view,ops,{preview:true});if(x.mode==='cancel'){db.cancel(p.stage);throw Error('Cancelled');}if(db.previewInfo(p.stage).occupied){db.cancel(p.stage);throw Error('SUCCESSOR_OCCUPIED');}x.view=x.head=db.commit(x.s,p.stage);return {head:x.head};},exportJson:async(text,filename)=>{assert.equal(filename,'aes-project.json');assert.deepEqual(db.parseJson(text),{projects:{[h.state().projectKey]:db.readState(x.s,x.view,h.address('projects',h.state().projectKey))}});if(x.mode==='cancel')throw Error('Cancelled');x.exported=text;return {initiated:true};}};}
 const a=await native(sourceRoot),b=await native(destRoot);const beforeA=snapshot(a),beforeB=snapshot(b);
 h.setup(adapt(a),key,db.readState(a.s,a.view,h.address('projects',key)),a.view);
 a.mode='cancel';await assert.rejects(h.exportProject(),/Cancelled/);assert.deepEqual(snapshot(a),beforeA);assert(!h.state().projectBusy);
 a.mode='normal';await h.exportProject();assert.deepEqual(snapshot(a),beforeA);assert.equal(a.patchCount,0);assert(h.state().closed);
 assert.deepEqual(db.parseJson(a.exported),{projects:{[key]:payload}});log('A01 export exact source root, cancel and no write PASS');
 const dec=h.decodeProject(enc(a.exported));assert.deepEqual(dec,{key,value:payload});
 h.setup(adapt(b),key,db.readState(b.s,b.view,h.address('projects',key)),b.view);
 await assert.rejects(h.addProject(dec.key,dec.value),/занят/);assert.deepEqual(snapshot(b),beforeB);assert.equal(b.patchCount,0);
 h.route({draft:true});await assert.rejects(h.addProject(targetKey,dec.value),/трассу/);assert.deepEqual(snapshot(b),beforeB);assert.equal(b.patchCount,0);h.route(null);
 b.mode='cancel';await assert.rejects(h.addProject(targetKey,dec.value),/Cancelled/);assert.deepEqual(snapshot(b),beforeB);assert(!h.state().projectBusy);
 b.mode='normal';await h.addProject(targetKey,dec.value);
 assert.deepEqual(b.ops,[{op:'test',path:'/projects',value:destRoot.projects},{op:'add',path:h.address('projects',targetKey),value:payload}]);
 const expected={...destRoot,projects:{...destRoot.projects,[targetKey]:payload}},after=snapshot(b);
 assert.deepEqual(after.root,expected);db.patch(after.root,[{op:'test',path:'',value:perm(expected)}]);
 assert.equal(Object.keys(after.store.records).length,Object.keys(beforeB.store.records).length+1);
 for(const [k,v] of Object.entries(beforeB.store.records))assert.equal(after.store.records[k],v);
 assert.deepEqual(snapshot(a),beforeA);assert.equal(h.state().projectKey,targetKey);assert.deepEqual(h.state().model,payload);
 log('A02 independent different settings/library and occupied ID; cancelled, draft, explicit remap, exact whole root, one append PASS');
 const oldStore=db.adoptStore(after.store);assert.equal((await db.openDatabase(oldStore,after.head)).status,'complete');assert.deepEqual(db.readState(oldStore,after.head),expected);
 const readB=db.readState(oldStore,after.head,h.address('projects',targetKey));const sourceCalc=h.calculateCircuit(payload,payload.cables.c16),destCalc=h.calculateCircuit(readB,readB.cables.c16);
 assert.deepEqual(destCalc,sourceCalc);assert.deepEqual(h.physicalRows(db.readState(oldStore,after.head,h.address('projects',targetKey))),h.physicalRows(payload));
 // Export historical current revision and refusal of new writes at occupied slot.
 assert.equal((await db.openDatabase(b.s,beforeB.head)).status,'complete');b.view=beforeB.head;h.setup(adapt(b),key,db.readState(b.s,b.view,h.address('projects',key)),b.view);
 const historic=snapshot(b);await h.exportProject();assert.deepEqual(db.parseJson(b.exported),{projects:{[key]:destRoot.projects[key]}});assert.deepEqual(snapshot(b),historic);
 await assert.rejects(h.addProject('history-free',payload),/SUCCESSOR_OCCUPIED/);assert.deepEqual(snapshot(b),historic);
 assert.equal((await db.openDatabase(b.s,after.head)).status,'complete');b.view=b.head=after.head;
 let u=await db.prepareHistoryMove(b.s,b.view,'undo');b.view=b.head=db.commit(b.s,u.stage);let undone=snapshot(b);assert.deepEqual(undone.root,destRoot);
 let r=await db.prepareHistoryMove(b.s,b.view,'redo');b.view=b.head=db.commit(b.s,r.stage);let redone=snapshot(b);assert.deepEqual(redone.root,expected);
 assert.equal(Object.keys(redone.store.records).length,Object.keys(beforeB.store.records).length+3);for(const [k,v] of Object.entries(after.store.records))assert.equal(redone.store.records[k],v);
 log('A03 independent cold replay, physical projection and existing calculation equality, historical export, occupied successor refusal, undo/redo PASS');
 // 96 exact typed round trips, varied JSON key order, null/zero and Unicode.
 for(let i=0;i<96;i++){
   const p=copy(payload);p.title='P '+i+' '+['é','e\u0301','🚀','\u2028'][i%4];p.nodes.auditCustom.terminals['a/b~c'].entry=i%2?null:{x:i/100,side:'bottom'};p.nodes.auditCustom.note=i%3?'':'\\n';p.nodes.auditCustom.freeXY=i%4?{x:i,y:0}:null;const k=['__proto__','constructor','a/b','a~b','é','e\u0301','0','0\n'][i%8]+':'+i;
   const val=h.decodeProject(enc(h.encodeProject(k,perm(p))));assert.equal(val.key,k);assert.deepEqual(val.value,p);db.patch({projects:{[k]:val.value}},[{op:'test',path:'/projects/'+db.escapePtr(k),value:p}]);
 }
 log('A04 96 exact semantic round trips, own keys, numeric zero and unknown values, permuted map order PASS');
 // G152 exit A -> B -> C. A second export starts from B's confirmed native
 // state, not the original in-memory model, and C has separate data/history.
 h.setup(adapt(b),targetKey,db.readState(b.s,b.view,h.address('projects',targetKey)),b.view);const beforeExportB=snapshot(b);await h.exportProject();assert.deepEqual(snapshot(b),beforeExportB);
 const second=h.decodeProject(enc(b.exported));assert.equal(second.key,targetKey);assert.deepEqual(second.value,payload);
 const thirdKey='__proto__',thirdRoot={...root,settings:{units:'in',example:'third only'},library:{sample:{name:'third',rating:99}},projects:{[targetKey]:{...h.newProject('Occupied on C')},other:{...h.newProject('C peer')}}};
 const d=await native(thirdRoot),beforeC=snapshot(d);h.setup(adapt(d),targetKey,thirdRoot.projects[targetKey],d.view);
 await assert.rejects(h.addProject(second.key,second.value),/занят/);assert.deepEqual(snapshot(d),beforeC);await h.addProject(thirdKey,second.value);
 const afterC=snapshot(d),expectedC={...thirdRoot,projects:{...thirdRoot.projects,[thirdKey]:payload}};assert.deepEqual(afterC.root,expectedC);db.patch(afterC.root,[{op:'test',path:'',value:perm(expectedC)}]);assert.equal(Object.keys(afterC.store.records).length,Object.keys(beforeC.store.records).length+1);for(const [k,v] of Object.entries(beforeC.store.records))assert.equal(afterC.store.records[k],v);
 const coldC=db.adoptStore(afterC.store);assert.equal((await db.openDatabase(coldC,afterC.head)).status,'complete');const readC=db.readState(coldC,afterC.head,h.address('projects',thirdKey));assert.deepEqual(readC,payload);assert.deepEqual(h.physicalRows(readC),h.physicalRows(payload));assert.deepEqual(h.calculateCircuit(readC,readC.cables.c16),sourceCalc);assert.deepEqual(snapshot(b),beforeExportB);assert.deepEqual(snapshot(a),beforeA);
 log('A05 A -> B -> C independent stores/settings/libraries, conflicting keys, cold replay and semantic equality PASS');
 // Strict refusal inputs cover G152 exit. Adapter checks no native call.
 const bad=[['version-2',JSON.stringify({projects:{P:{...payload,format:'AES/2'}}})],['version-4',JSON.stringify({projects:{P:{...payload,format:'AES/4'}}})],['literal-duplicate','{"projects":{"P":'+JSON.stringify(payload)+',"P":'+JSON.stringify(payload)+'}}'],['escaped-duplicate','{"projects":{"P":'+JSON.stringify(payload)+',"\\u0050":'+JSON.stringify(payload)+'}}'],['broken-refs',JSON.stringify({projects:{P:{...payload,boards:{}}}})],['future-type',JSON.stringify({projects:{P:{...payload,moduleTypes:{}}}})]];
 for(const [name,raw] of bad){const before=snapshot(d),calls=d.patchCount;assert.throws(()=>h.decodeProject(enc(raw)),name);assert.deepEqual(snapshot(d),before);assert.equal(d.patchCount,calls);}
 log('A06 six explicit G152 strict refusal cases; untouched C root/head/store PASS');
 
 // D06: a trace owner may be a real cabinet with NEITHER endpoint placed in it.
 const invalid=copy(payload),lid='line2',wkey=Object.keys(invalid.links[lid].wires)[0],w=invalid.links[lid].wires[wkey];
 const l=invalid.links[lid];const foreign='solar';assert(invalid.boards[foreign]&&invalid.nodes[l.from.node].place.board!==foreign&&invalid.nodes[l.to.node].place.board!==foreign);
 w.routes={[foreign]:[{x:11,y:22},{x:11,y:33}]};
 const admitted=h.decodeProject(enc(JSON.stringify({projects:{invalid}})));assert.deepEqual(admitted.value,invalid);
 h.setup(adapt(b),targetKey,db.readState(b.s,b.view,h.address('projects',targetKey)),b.view);const beforeInvalid=snapshot(b);await h.addProject('invalid-route',admitted.value);const afterInvalid=snapshot(b);assert.deepEqual(afterInvalid.root,{...beforeInvalid.root,projects:{...beforeInvalid.root.projects,'invalid-route':invalid}});
 log('F01 D06 confirmed subject admission defect (not parser loss)',{link:lid,wire:wkey,owner:foreign,endpoints:[invalid.nodes[l.from.node].place.board,invalid.nodes[l.to.node].place.board],actual:'accepted and native append'});
 // New project key corner: native JSON + current str allow these keys, but exact
 // GUI picker injects them into HTML attribute syntax. Produce actual markup.
 const kcases=['A\u0000Z','A\rZ','A\nZ','A\r\nZ','__proto__','A/~Z'];const p0=h.newProject('Picker');
 const pRoot={...root,projects:{ordinary:p0}};const c=await native(pRoot);const htmlCases=[];
 for(const k of kcases){const d=h.decodeProject(enc(JSON.stringify({projects:{[k]:p0}})));assert(h.str(k));h.setup(adapt(c),'ordinary',p0,c.view);await h.addProject(d.key,d.value);assert.deepEqual(db.readState(c.s,c.view,h.address('projects',k)),p0);}
 h.setup(adapt(c),'ordinary',p0,c.view);await h.studioPicker();const markup=h.state().shown;assert(typeof markup==='string');for(const k of kcases){const one='<select>'+h.opt(k,'Label',k)+'</select>';htmlCases.push({key:k,markup:one});}if(optionCases)fs.writeFileSync(optionCases,JSON.stringify({cases:htmlCases,actualPicker:markup},null,2));
 log('F02 candidate key counterexample generated from actual studioPicker/opt, all 6 native writes admitted',{keys:kcases,actualPickerLength:markup.length});
 // F03: checkModel admits projects that are larger than the existing portable
 // transport cap, and native state budget is larger. Real native genesis proof.
 const big=h.newProject('Large admitted project');for(let i=0;i<2300;i++){const text='界';big.nodes['n'+i]={rank:i,kind:'load',tag:text.repeat(32),name:text.repeat(160),rating:text.repeat(80),note:text.repeat(500),location:text.repeat(500),width:0,place:null,terminals:{}};}
 h.checkModel(big);const bytes=enc(JSON.stringify({projects:{big}})).length;assert(bytes>8*1024*1024);const bigRoot={...root,projects:{big}};const measure=db.measureJson(bigRoot);assert(measure.bytes<db.LIMITS.stateBytes);assert.throws(()=>h.encodeProject('big',big),/8 МиБ/);
 const large=await native(bigRoot);assert.equal(db.readState(large.s,large.view,'/projects/big/nodes/n2299/name'),big.nodes.n2299.name);assert.equal(Object.keys(db.snapshot(large.s).records).length,1);
 log('F03 current valid native project exceeds portable bound',{nodes:2300,portableBytes:bytes,stateBytes:measure.bytes,hostStateLimit:db.LIMITS.stateBytes,exportLimit:8*1024*1024,actual:'native genesis proof PASS, export refuses'});
 // F04: rejection occurs, but accepted normative ST-DATA-03 requires
 // identification of the problematic reference; two distinct bad links give
 // the same non-identifying message without a link or target key.
 const diagnostics=[];for(const [linkKey,target] of [['line1','missing-A'],['line2','missing-B']]){const p=copy(payload);p.links[linkKey].from.node=target;let refusal;assert.throws(()=>h.decodeProject(enc(JSON.stringify({projects:{p}}))),e=>{refusal=e.message;return true});assert(!refusal.includes(linkKey)&&!refusal.includes(target));diagnostics.push(refusal);}assert.equal(diagnostics[0],diagnostics[1]);log('F04 ST-DATA-03 diagnostic does not identify offending link/target',{cases:['line1/missing-A','line2/missing-B'],diagnostics});
 log('AUDIT done: A01-A06 PASS; F01/F02/F03/F04 counterexamples; no product modifications');
})().catch(err=>{console.error(err);process.exitCode=1});
