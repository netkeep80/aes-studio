'use strict';
// Regression oracle: exact delivered model + native DB, no alternative runtime.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {loadNative}=require('./native-test-source.cjs'),{nativeJsonSource,storePattern}=require('./build-native.cjs');
const [file,platform,out]=process.argv.slice(2);
(async()=>{
 const n=await loadNative(file,platform),{db,root,model}=n;
 const {checkModel,newProject,encodeProject,decodeProject,portablePayload,portableBytes}=new Function(nativeJsonSource(platform)+model+
   fs.readFileSync(path.join(__dirname,'portable-project.js'),'utf8')+'\nreturn {checkModel,newProject,encodeProject,decodeProject,portablePayload,portableBytes};')();
 const enc=t=>new TextEncoder().encode(t),copy=structuredClone,base=root.projects['P/2~x'];
 const bad=copy(base);bad.links.line2.wires.w2.routes={solar:[{x:11,y:22},{x:11,y:33}]};
 const fail=(value,source,target)=>assert.throws(()=>decodeProject(enc(JSON.stringify({projects:{P:value}}))),e=>e.message.includes(JSON.stringify(source))&&e.message.includes(JSON.stringify(target)));
 fail(bad,'/links/line2/wires/w2/routes/solar','/boards/solar');
 const good=copy(bad);good.links.line2.wires.w2.routes={main:[{x:11,y:22},{x:11,y:33}]};
 assert.deepEqual(decodeProject(enc(encodeProject('valid',good))).value,good);
 const noGeometry=copy(good),link=noGeometry.links.line2,wire=link.wires.w2;
 noGeometry.nodes[link.from.node].terminals[wire.a].entry=null;
 fail(noGeometry,'/links/line2/wires/w2/routes/main','/boards/main');
 delete noGeometry.links.line2.wires.w2.routes.main;checkModel(noGeometry);
 const removed=copy(good);
 for(const node of Object.values(removed.nodes))if(node.place?.board==='main')node.place=null;
 delete removed.boards.main;Object.values(removed.boards).sort((a,b)=>a.rank-b.rank).forEach((b,i)=>b.rank=i);
 fail(removed,'/links/line2/wires/w2/routes/main','/boards/main');
 for(const [lid,key] of [['line1','missing-A/~'],['line2','missing-B']]){
   const b=copy(base);b.links[lid].from.node=key;
   fail(b,'/links/'+lid+'/from/node','/nodes/'+key.replace(/~/g,'~0').replace(/\//g,'~1'));
 }
 const invalidPort=copy(base);invalidPort.links.line2.from.port='x/y~z';
 fail(invalidPort,'/links/line2/from/port','/nodes/'+base.links.line2.from.node+'/ports/x~1y~0z');
 const badCable=copy(base);badCable.links.line2.wires.w2.cable='missing/~c';
 fail(badCable,'/links/line2/wires/w2/cable','/cables/missing~1~0c');
 console.log('F01/F04 native gate: incident valid, foreign/deleted board and missing geometry refused; canonical field/target diagnostics PASS');
 // Reach the exact UTF-8 byte limit while every field stays within AES/5.
 const big=newProject('Large admitted project');for(let i=0;i<2300;i++){const t='界';big.nodes['n'+i]={rank:i,kind:'load',tag:t.repeat(32),name:t.repeat(160),rating:t.repeat(80),note:'',location:t.repeat(500),width:0,place:null,terminals:{}};}
 let need=portableBytes-1-portablePayload('big',big).bytes;
 for(const node of Object.values(big.nodes)){
   const n=Math.min(499,Math.floor(need/3));node.note='界'.repeat(n);need-=3*n;
   if(need<3){node.note+='x'.repeat(need);need=0;break;}
 }
 assert.equal(need,0);checkModel(big);
 for(let i=-1;i<=1;i++){
   if(i!==-1)big.title+='x';
   const p=portablePayload('big',big);assert.equal(p.bytes,portableBytes+i);
   if(i<=0){assert.equal(encodeProject('big',big),p.text);assert.deepEqual(decodeProject(enc(p.text)),{key:'big',value:big});}
   else{assert.throws(()=>encodeProject('big',big),/8 МиБ/);assert.throws(()=>decodeProject(enc(p.text)),/8 МиБ/);}
 }
 const bigRoot={...root,projects:{big}};
 async function container(name,r){
   const store=db.newStore(),head=db.commit(store,(await db.genesis(store,r,{publish:true,timestamp:'2026-01-01T00:00:00.000Z'})).stage);
   const cold=db.adoptStore(db.snapshot(store));assert.equal(db.storeInfo(cold).head,head);assert.equal((await db.openDatabase(cold,head)).status,'complete');assert.deepEqual(db.readState(cold,head),r);
   if(out){fs.mkdirSync(out,{recursive:true});const shell=fs.readFileSync(file,'utf8'),data=JSON.stringify(db.snapshot(store)).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');
     fs.writeFileSync(path.join(out,name+'.html'),shell.replace(storePattern,()=>'<script id="db-store" type="application/json">'+data+'</script>'));
   }
 }
 await container('large',bigRoot);
 console.log('F03 exact UTF-8 boundaries',portableBytes-1,portableBytes,portableBytes+1,'; over-limit valid native genesis/cold proof PASS');
 for(const [name,key,units] of [['B','P/2~x','cm'],['C','remap/~','in']]){
   const r={...root,settings:{units,example:name},library:{sample:{name,rating:name==='B'?42:99}},projects:{[key]:newProject('Occupied '+name),peer:newProject('Peer '+name)}};
   await container(name,r);
 }
 console.log('Independent native fixtures B/C proof PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
