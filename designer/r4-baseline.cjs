'use strict';
// Reference oracle ONLY for tests. Never bundled into the application.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {webcrypto}=require('node:crypto');
const collections=['boards','nodes','links','areas','cables'];
const copy=x=>JSON.parse(JSON.stringify(x));
const own=(o,k)=>Object.hasOwn(o,k);
function keyed(items,fn=x=>{const {id,...value}=x;return value;}){
  assert.equal(new Set(items.map(x=>x.id)).size,items.length);
  return Object.fromEntries(items.map(x=>[x.id,fn(x)]));
}
function referenceShape(old){
  const m=copy(old), result={...m,format:'AES/3',order:{}};
  for(const name of collections){
    result.order[name]=m[name].map(x=>x.id);
    result[name]=keyed(m[name]);
  }
  result.links=keyed(m.links,l=>{
    const {id,wires,...value}=l;
    return {...value,wires:keyed(wires),wireOrder:wires.map(w=>w.id)};
  });
  if(m.diagramRoutes!=null){
    const groups=new Map();
    for(const {view,key,...value} of m.diagramRoutes){
      if(!groups.has(view))groups.set(view,new Map());
      assert(!groups.get(view).has(key));
      groups.get(view).set(key,value);
    }
    result.diagramRoutes=Object.fromEntries([...groups].map(([view,rows])=>[view,Object.fromEntries(rows)]));
  }
  return result;
}
function ordered(map,order,seen){
  assert(map&&typeof map==='object'&&!Array.isArray(map));
  assert(Array.isArray(order));
  assert.equal(new Set(order).size,order.length);
  assert.equal(Object.keys(map).length,order.length);
  return order.map(key=>{
    assert(typeof key==='string'&&own(map,key)&&!seen.has(key));
    seen.add(key);
    const value=map[key];
    assert(value&&typeof value==='object'&&!Array.isArray(value)&&!own(value,'id'));
    return {id:key,...value};
  });
}
function historicalWitness(kvm){
  const m=copy(kvm),seen=new Set(),{order,...result}=m;
  assert.equal(m.format,'AES/3');
  assert.deepEqual(Object.keys(order).sort(),[...collections].sort());
  result.format='AES/2';
  for(const name of collections)result[name]=ordered(m[name],order[name],seen);
  result.links=result.links.map(l=>{
    const {wireOrder,wires,...value}=l;
    return {...value,wires:ordered(wires,wireOrder,seen)};
  });
  if(m.diagramRoutes!=null)result.diagramRoutes=Object.entries(m.diagramRoutes).flatMap(([view,rows])=>Object.entries(rows).map(([key,value])=>{
    assert(!own(value,'view')&&!own(value,'key'));
    return {view,key,...value};
  }));
  return result;
}
function normalizeRoutes(m){
  m=copy(m);
  if(Array.isArray(m.diagramRoutes))m.diagramRoutes.sort((a,b)=>JSON.stringify([a.view,a.key]).localeCompare(JSON.stringify([b.view,b.key])));
  return m;
}
function reverseKeys(o){return Object.fromEntries(Object.entries(o).reverse());}
function permute(m){
  const p=copy(m);
  for(const name of collections)p[name]=reverseKeys(p[name]);
  for(const link of Object.values(p.links))link.wires=reverseKeys(link.wires);
  if(p.diagramRoutes)p.diagramRoutes=Object.fromEntries(Object.entries(p.diagramRoutes).reverse().map(([k,v])=>[k,reverseKeys(v)]));
  return p;
}
function main(root){
  const source=['model.js','engineering.js'].map(name=>fs.readFileSync(path.join(root,'designer',name),'utf8')).join('\n');
  const api=new Function('crypto',source+'\nreturn {makeDemo,checkModel,newWire,calculateCircuit,physicalRows};')(webcrypto);
  const old=api.makeDemo();
  const base=referenceShape(old);
  assert.deepEqual(historicalWitness(base),old);
  assert.deepEqual(historicalWitness(permute(base)),old);
  const physicalCount=api.physicalRows(old).length;
  assert.equal(Object.values(base.links).reduce((n,l)=>n+Object.keys(l.wires).length,0),physicalCount);
  // Real baseline array positions are observable. Numeric keys cannot preserve arbitrary
  // insertion order under Object.keys; references must not be inferred from that order.
  const variant=copy(old);
  variant.boards.unshift(...['2','1','__proto__','constructor'].map(id=>({id,name:'Щит '+id,tag:'T'+id,location:'',rows:1,slots:1})));
  variant.links[0].wires.push({...api.newWire('AC',2),id:'w-extra',routes:{main:[{x:1,y:2},{x:1,y:3}]}});
  variant.diagramRoutes=[{view:'free',key:'w:w1',color:'#112233',points:[{x:1,y:2},{x:1,y:3}]},{view:'panels',key:'__proto__',color:'#223344'},{view:'free',key:'l:line1',color:'#334455'}];
  api.checkModel(variant);
  const kvm=referenceShape(variant);
  assert.equal(variant.boards[0].id,'2');
  assert.equal(Object.keys(kvm.boards)[0],'1');
  assert(own(kvm.boards,'__proto__')&&own(kvm.boards,'constructor'));
  assert(own(kvm.diagramRoutes.panels,'__proto__'));
  assert.deepEqual(normalizeRoutes(historicalWitness(permute(kvm))),normalizeRoutes(variant));
  const recovered=historicalWitness(kvm);
  api.checkModel(recovered);
  for(const cable of variant.cables){
    const target=recovered.cables.find(c=>c.id===cable.id);
    assert.deepEqual(api.calculateCircuit(variant,cable),api.calculateCircuit(recovered,target));
  }
  for(const alter of [
    x=>x.order.boards.pop(),
    x=>x.order.boards.push(x.order.boards[0]),
    x=>x.order.boards[0]='absent',
    x=>x.boards.main.id='main',
    x=>x.links.line1.wires.w1.id='w1',
    x=>x.links.line1.wireOrder.push('absent'),
    x=>x.diagramRoutes.free['w:w1'].key='w:w1'
  ]){
    const bad=copy(kvm);alter(bad);assert.throws(()=>historicalWitness(bad));
  }
  console.log('R4-A baseline oracle PASS',JSON.stringify({boards:old.boards.length,nodes:old.nodes.length,links:old.links.length,areas:old.areas.length,cables:old.cables.length,wires:physicalCount,negative:7,scope:'test-only; no candidate implementation'}));
}

// R4-B: the candidate creates and validates native KVM, independently of the test oracle.
function verifyNative(referenceRoot,candidateRoot){
  const api=(root,native)=>{
    const source=['model.js','engineering.js'].map(name=>fs.readFileSync(path.join(root,'designer',name),'utf8')).join('\n');
    return new Function('crypto',source+'\nreturn {makeDemo,checkModel,calculateCircuit,physicalRows'+(native?',newProject,setEntity,removeEntity,put,drop,entries,wireEntries':'')+'};')(webcrypto);
  };
  const old=api(referenceRoot,false),candidate=api(candidateRoot,true);
  const a=old.makeDemo(),b=candidate.makeDemo();
  assert.deepEqual(b,referenceShape(a));
  assert.deepEqual(historicalWitness(b),a);
  const permuted=permute(b);
  candidate.checkModel(permuted);
  assert.deepEqual(historicalWitness(permuted),a);
  const addresses=m=>candidate.physicalRows(m).map(({linkKey,wireKey,link,wire})=>{
    assert.strictEqual(link,m.links[linkKey]);
    assert.strictEqual(wire,link.wires[wireKey]);
    return [linkKey,wireKey];
  });
  assert.deepEqual(addresses(permuted),addresses(b));
  for(const c of a.cables){
    const expected=old.calculateCircuit(a,c);
    assert.deepEqual(candidate.calculateCircuit(b,b.cables[c.id]),expected);
    assert.deepEqual(candidate.calculateCircuit(permuted,permuted.cables[c.id]),expected);
  }
  assert.equal(candidate.physicalRows(b).length,old.physicalRows(a).length);
  const extra=copy(b);
  for(const key of ['2','1','__proto__','constructor'])candidate.setEntity(extra,'boards',key,{tag:'T'+key,name:'Щит '+key,location:'',rows:1,slots:1});
  assert.deepEqual(extra.order.boards.slice(-4),['2','1','__proto__','constructor']);
  assert(own(extra.boards,'__proto__')&&own(extra.boards,'constructor'));
  candidate.checkModel(extra);
  candidate.setEntity(extra,'boards','2',{...extra.boards['2'],name:'Новое название'});
  assert.deepEqual(extra.order.boards.slice(-4),['2','1','__proto__','constructor']);
  candidate.removeEntity(extra,'boards','__proto__');
  assert(!own(extra.boards,'__proto__'));candidate.checkModel(extra);
  candidate.put(extra.links.line1.wires,extra.links.line1.wireOrder,'wire-extra',{...extra.links.line1.wires.w1,name:'Дополнительный провод'});
  candidate.checkModel(extra);
  candidate.drop(extra.links.line1.wires,extra.links.line1.wireOrder,'wire-extra');
  candidate.checkModel(extra);
  const negative=[
    x=>x.order.boards.pop(),
    x=>x.order.boards.push(x.order.boards[0]),
    x=>x.order.boards[0]='absent',
    x=>x.boards.main.id='main',
    x=>x.links.line1.wires.w1.id='w1',
    x=>x.links.line1.wireOrder.push('absent'),
    x=>x.diagramRoutes={free:{'w:w1':{key:'w:w1',color:'#112233'}}},
    x=>x.links.line1.to.node='missing',
    x=>x.links.line1.to.node=1,
    x=>{x.boards.q1={...x.boards.main};x.order.boards.push('q1');},
    x=>x.format='AES/2',
    x=>x.nodes=[],
    x=>x.links.line1.wires=[],
    x=>x.cables.c16.design.members=[1],
  ];
  for(const mutate of negative){const bad=copy(b);mutate(bad);assert.throws(()=>candidate.checkModel(bad));}
  assert.throws(()=>candidate.checkModel(a));
  console.log('R4-B native KVM witness PASS',JSON.stringify({collections:7,physicalRows:candidate.physicalRows(b).length,negative:negative.length+1,source:'native makeDemo/checkModel; baseline oracle test-only'}));
}

if(require.main===module){const reference=path.resolve(process.argv[2]||path.join(__dirname,'..'));main(reference);if(process.argv[3])verifyNative(reference,path.resolve(process.argv[3]));}
module.exports={referenceShape,historicalWitness,normalizeRoutes,permute};
