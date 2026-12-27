'use strict';
// M3 FINAL AUDIT R2 — independent audit: exact delivered functions and native DB
// adapter for test, no production GUI, parser, database or math replacement.
// Arguments: designer directory, pinned HTML_DBMS directory, candidate HTML.
const assert=require('node:assert/strict'),path=require('node:path');
const [designer,platform,html]=process.argv.slice(2).map(p=>path.resolve(p));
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
 const nameForm=span(source,'function projectName(create=false){','function eraseNode(){');
 const boardForm=span(source,'function boardForm(edit=false){','function nextTag(kind){');
 const nodeForm=span(source,'function nodeForm(edit=false,at=null){','function linkForm(existingKey=null){');
 const h=new Function(parser+model+transfer+helpers+`
  let projectKey=null,projectHead='',model=null,projectBusy=false,routeEdit=null,persistState='',closed=false,shown=null;
  let api,mount={}, fields={}, callback, boardId='main', selected='q1', page='inventory', options=[];
  const fakeDialog={};
  const formElements=new Proxy({}, {get:(_,key)=>key==='namedItem'?()=>({add:o=>options.push(o)}):{value:fields[key]}});
  const $=sel=>sel==='#form'?{elements:formElements}:fakeDialog;
  // Minimal form adapter. Exact initial values unless explicitly edited.
  // Does NOT implement browser text-input normalization.
  const textInput=(name,value)=>{fields[name]=value;return '<input name="'+name+'" value="'+esc(value)+'">'};
  const numberInput=(name,value)=>{fields[name]=String(value);return ''};
  const areaField=value=>{fields.area=value??'';return ''};
  const board=()=>byId(model.boards,boardId), node=()=>byId(model.nodes,selected),nav=()=>{},normalizeUI=()=>{},render=()=>{};
  const act=()=>'',portRow=()=>'',terminalRow=()=>'',powerFields=()=>'',readPower=()=>node().power??null;
  const document={querySelectorAll:s=>s==='.terminalrow'?terminalEntries(node()).map(([k,t])=>({querySelectorAll:()=>[k,Object.keys(t.ports).join(' '),t.entry?.side??'',String(t.entry?.x??'')].map(value=>({value}))})):[]};
  const Option=class {constructor(label,value){this.label=label;this.value=value;}};
  const closeDialog=()=>{closed=true};const message=()=>{};const field=(label,content)=>{if(content.startsWith('<textarea name="note"'))fields.note=node().note;return content};
  const select=(name,opts)=>{const a=[...opts.matchAll(/<option value="([^"]*)"( selected)?/g)];if(a.length)fields[name]=(a.find(x=>x[2])??a[0])[1];return '<select name="'+name+'">'+opts+'</select>';};const commitButtons=()=>'';
  const modal=(title,body,footer,submit)=>{shown=body;callback=submit;};
  const studioVersion='2.2.70'; const val=k=>{if(!Object.hasOwn(fields,k))throw Error('Unknown test field '+k);return fields[k]};
  function showProject(key,value,head){projectKey=key;model=value;projectHead=head;}
 `+span(code,'function sameJSON(a,b)','function showProject(')+code.slice(code.indexOf('async function commitProjects(plan)'))+exporter+picker+nameForm+boardForm+nodeForm+`
 return {encodeProject,decodeProject,checkModel,makeDemo,newProject,calculateCircuit,physicalRows,address,str,opt,projectAddition,addProject,exportProject,studioPicker,
   state:()=>({projectKey,projectHead,model,projectBusy,closed,shown,persistState,options,fields}),
   setup:(a,key,value,head)=>{api=a;projectKey=key;model=value;projectHead=head;projectBusy=false;routeEdit=null;closed=false;shown=null;persistState=''},
   route:v=>{routeEdit=v},projectName,boardForm,nodeForm,submit:()=>callback(),editField:(k,v)=>fields[k]=v};`)();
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
 
 // Re-check the author-confirmed incident board rule using an independent
 // Cartesian product, with geometry and ownership treated independently.
 const demoLink=orig.links.line2, demoWire=demoLink.wires.w2;
 const sourceNode=orig.nodes[demoLink.from.node], destNode=orig.nodes[demoLink.to.node];
 const boards=['main','solar','reserve'];let positive=0,negative=0;
 for(const fboard of [null,'main','solar'])for(const tboard of [null,'main','solar'])for(const owner of boards)for(const fa of [false,true])for(const ta of [false,true]){
   const p=h.newProject('Matrix');p.areas=copy(orig.areas);for(const [i,k] of boards.entries())p.boards[k]={...copy(orig.boards.main),rank:i,tag:k,name:k};
   const f={...copy(sourceNode),rank:0,place:fboard?{board:fboard,row:1,slot:1}:null},t={...copy(destNode),rank:1,place:tboard?{board:tboard,row:2,slot:1}:null};
   if(!fa)f.terminals[demoWire.a].entry=null;if(!ta)t.terminals[demoWire.b].entry=null;
   p.nodes={F:f,T:t};p.links={L:{...copy(demoLink),rank:0,from:{...demoLink.from,node:'F'},to:{...demoLink.to,node:'T'},wires:{W:{...copy(demoWire),rank:0,routes:{[owner]:[{x:12,y:14},{x:12,y:28}]}}}}};
   const expected=(fboard===owner||tboard===owner)&&fa&&ta,raw=enc(JSON.stringify({projects:{P:p}}));
   if(expected){assert.deepEqual(h.decodeProject(raw).value,p);positive++}
   else{assert.throws(()=>h.decodeProject(raw),e=>e.message.includes('/links/L/wires/W/routes/'+owner)&&e.message.includes('/boards/'+owner));negative++}
 }
 assert.equal(positive+negative,108);log('F01 independent Cartesian admission matrix PASS',{positive,negative});
 // Distinct exact keys recorded by the Option adapter; real prior Chromium
 // witness separately checked lossless DOM values.
 const kcases=['A\u0000Z','A\rZ','A\nZ','A\r\nZ','__proto__','A/~Z','é','e\u0301','constructor','a"<>','  key  ','0','01'];const p0=h.newProject('Picker');
 const pickerStore=await native({...root,projects:{ordinary:p0}});
 for(const k of kcases){
   h.setup(adapt(pickerStore),'ordinary',p0,pickerStore.view);
   const p=h.decodeProject(enc(JSON.stringify({projects:{[k]:p0}})));await h.addProject(p.key,p.value);
   assert.deepEqual(db.readState(pickerStore.s,pickerStore.view,h.address('projects',k)),p0);
 }
 h.setup(adapt(pickerStore),'ordinary',p0,pickerStore.view);const beforePicker=snapshot(pickerStore);await h.studioPicker();
 assert.deepEqual(h.state().options.map(x=>x.value),['ordinary',...kcases].sort());
 assert.deepEqual(snapshot(pickerStore),beforePicker);
 log('F02 expanded native identity corpus, exact Option arguments and no write PASS',{keys:kcases.length});
 const refs=[
 ['board',p=>p.nodes.q1.place.board='x/y~z','/nodes/q1/place/board','/boards/x~1y~0z'],
 ['terminal',p=>p.links.line2.wires.w2.a='x/y~z','/links/line2/wires/w2/a','/nodes/q1/terminals/x~1y~0z'],
 ['area',p=>p.nodes.q1.area='x/y~z','/nodes/q1/area','/areas/x~1y~0z'],
 ['member',p=>p.cables.c16.design={members:{'x/y~z':true},factor:1,drop:3,method:'B2'},'/cables/c16/design/members/x~1y~0z','/nodes/x~1y~0z'],
 ['port',p=>p.nodes.q1.terminals.out.ports={'x/y~z':true},'/nodes/q1/terminals/out/ports/x~1y~0z','/nodes/q1/ports/x~1y~0z'],
 ['cable',p=>p.links.line2.wires.w2.cable='x/y~z','/links/line2/wires/w2/cable','/cables/x~1y~0z']
 ];
 for(const [name,mutate,from,to] of refs){const p=copy(orig);mutate(p);assert.throws(()=>h.decodeProject(enc(JSON.stringify({projects:{p}}))),e=>e.message.includes(JSON.stringify(from))&&e.message.includes(JSON.stringify(to)),name);}
 log('F04 six independent canonical source/target counterexamples refused PASS');
 // New F05: preservation of imported data when a normal edit form is
 // confirmed without a changed control, or an unrelated field is edited.
 const meta=copy(orig);meta.title='  Imported metadata  ';meta.boards.main.location='  Zone A  ';delete meta.boards.main.area;meta.nodes.q1.xy=null;meta.nodes.q1.freeXY=null;meta.nodes.q1.note='  Imported note  ';
 h.checkModel(meta);
 const editStore=await native({...root,projects:{peer:copy(orig)}});
 h.setup(adapt(editStore),'peer',orig,editStore.view);
 const pm=h.decodeProject(enc(h.encodeProject('imported',meta)));
 await h.addProject(pm.key,pm.value);
 const imported=snapshot(editStore);assert.deepEqual(imported.root.projects.imported,meta);
 async function deltaWitness(before,expected){
   const after=snapshot(editStore);assert.deepEqual(after.root,expected);assert.notEqual(after.head,before.head);
   assert.equal(Object.keys(after.store.records).length,Object.keys(before.store.records).length+1);
   for(const [k,v] of Object.entries(before.store.records))assert.equal(after.store.records[k],v);
   return after;
 }
 h.projectName(false);assert.equal(h.state().fields.title,meta.title);await h.submit();
 const expectedTitle=copy(imported.root);expectedTitle.projects.imported.title=meta.title.trim();
 const titleAfter=await deltaWitness(imported,expectedTitle);
 log('F05a OBSERVED no-op title Apply changes metadata and appends native revision',{before:meta.title,after:titleAfter.root.projects.imported.title});
 h.boardForm(true);assert.equal(h.state().fields.location,'  Zone A  ');h.editField('name','Only name changed');await h.submit();
 const expectedBoard=copy(titleAfter.root);Object.assign(expectedBoard.projects.imported.boards.main,{name:'Only name changed',area:'',location:'Zone A'});
 const boardAfter=await deltaWitness(titleAfter,expectedBoard);
 log('F05b OBSERVED unrelated name edit changes location and materializes absent area',{before:titleAfter.root.projects.imported.boards.main,after:boardAfter.root.projects.imported.boards.main});
 h.nodeForm(true);assert.equal(h.state().fields.note,'  Imported note  ');await h.submit();
 const expectedNode=copy(boardAfter.root);expectedNode.projects.imported.nodes.q1.note='Imported note';delete expectedNode.projects.imported.nodes.q1.xy;delete expectedNode.projects.imported.nodes.q1.freeXY;
 const nodeAfter=await deltaWitness(boardAfter,expectedNode);
 log('F05c OBSERVED no-op node Apply trims imported note and loses explicit null geometry fields',{noteBefore:boardAfter.root.projects.imported.nodes.q1.note,noteAfter:nodeAfter.root.projects.imported.nodes.q1.note,xyBefore:boardAfter.root.projects.imported.nodes.q1.xy,xyAfterOwn:Object.hasOwn(nodeAfter.root.projects.imported.nodes.q1,'xy'),freeXYAfterOwn:Object.hasOwn(nodeAfter.root.projects.imported.nodes.q1,'freeXY')});
 // Undo/Redo still append and preserve prior records, but do not prevent
 // the unintended commit.
 const beforeUndo=snapshot(editStore),u5=await db.prepareHistoryMove(editStore.s,editStore.view,'undo');
 editStore.view=editStore.head=db.commit(editStore.s,u5.stage);const undone5=snapshot(editStore);assert.deepEqual(undone5.root,boardAfter.root);
 const r5=await db.prepareHistoryMove(editStore.s,editStore.view,'redo');editStore.view=editStore.head=db.commit(editStore.s,r5.stage);const redone5=snapshot(editStore);
 assert.deepEqual(redone5.root,nodeAfter.root);
 for(const [k,v] of Object.entries(beforeUndo.store.records))assert.equal(redone5.store.records[k],v);
 const replay=db.adoptStore(redone5.store);assert.equal((await db.openDatabase(replay,redone5.head)).status,'complete');assert.deepEqual(db.readState(replay,redone5.head),nodeAfter.root);
 log('F05 native Undo/Redo and cold replay retain the unintended edit; history integrity PASS, GUI data-preservation FAIL');
 log('AUDIT R2 finished: A01-A06 and F01/F02/F04 scope pass; F05 deterministic exact handler counterexamples; no product modifications');
})().catch(err=>{console.error(err);process.exitCode=1});
