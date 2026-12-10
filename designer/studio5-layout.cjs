'use strict';
const geometry=require('./ortho.js');
const {addressKey}=require('../research/multiproject/identity.cjs');
const {dict,shape,own}=require('../research/multiproject/hybrid-witness.cjs');
const reject=code=>{throw Error(code)};
const point=(p,predicate)=>Array.isArray(p)&&p.length===2&&p.every(predicate);
// Read-only layout of an already admitted document. Addresses are arrays;
// layout coordinates are transient screen coordinates, not physical geometry.
const defaultCardWidth=428;
function validCardWidth(width){return Number.isSafeInteger(width)&&width>=180&&width<=640}
function electricalCards(project,positions,cardWidth){
 if(!validCardWidth(cardWidth))reject('LAYOUT_CARD_WIDTH');
 const modules=[],ports=new Map(),used=new Set();
 const coordinate=n=>Number.isSafeInteger(n)&&n>=12;
 let defaultY=12,right=12+cardWidth,bottom=12;
 function visit(nodes,path){
  for(const k of Object.keys(nodes).sort()){
   const n=nodes[k],t=project.moduleTypes[n.type],address=[...path,k],key=addressKey(address);
   const pos=positions.get(key),x=pos?pos[0]:12,y=pos?pos[1]:defaultY;
   const height=35+Math.max(1,Object.keys(t.ports).length)*26;
   if(!coordinate(x)||!coordinate(y)||!Number.isSafeInteger(x+cardWidth)||!Number.isSafeInteger(y+height+12))throw Error('LAYOUT_COORDINATE');
   used.add(key);
   const ps=Object.keys(t.ports).sort().map((p,i)=>{
    const port={address:[...address,p],mapped:Object.keys(t.ports[p]).length>0,x:x+cardWidth,y:y+43+26*i};
    ports.set(JSON.stringify(port.address),port);return port
   });
   modules.push({address,type:n.type,label:n.label??k,x,y,width:cardWidth,height,ports:ps});
   defaultY+=height+12;right=Math.max(right,x+cardWidth);bottom=Math.max(bottom,y+height+12);
   visit(t.parts||{},address)
  }
 }
 visit(project.nodes,[]);
 for(const key of positions.keys())if(!used.has(key))throw Error('LAYOUT_NODE_REFERENCE');
 const boxes=modules.map(m=>({x:m.x,y:m.y,w:m.width,h:m.height}));
 for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++)
  if(geometry.overlapCard(boxes[i],boxes[j],12))throw Error('LAYOUT_OVERLAP');
 return {modules,ports,boxes,right,bottom}
}
function electricalRoutes(project,{modules,ports,boxes,right,bottom},manualPaths){
 const edges=[];let far=right,low=bottom;
 for(const id of Object.keys(project.connections).sort()){
  const ends=project.connections[id].ends,a=ports.get(JSON.stringify(ends[0])),b=ports.get(JSON.stringify(ends[1]));
  if(!a||!b)throw Error('PROJECTION_REFERENCE '+JSON.stringify(id));
  const lane=right+24+14*edges.length;
  if(!Number.isSafeInteger(lane+30))throw Error('LAYOUT_COORDINATE');
  const saved=manualPaths.get(id),savedPath=Array.isArray(saved)?saved.map(([x,y])=>({x,y})):null;
  const manual=validScreenPath(savedPath,a,b,boxes);
  const preferred=geometry.cleanPath([{x:a.x,y:a.y},{x:lane,y:a.y},{x:lane,y:b.y},{x:b.x,y:b.y}]);
  // Retain the cheap outer corridor when clear; otherwise use the exact
  // shared A* kernel, not a second implementation of obstacle search.
  const path=manual?savedPath:validScreenPath(preferred,a,b,boxes)?preferred:
   geometry.orthogonalRoute({x:a.x,y:a.y,dx:1,dy:0},{x:b.x,y:b.y,dx:1,dy:0},boxes,null,0);
  if(!validScreenPath(path,a,b,boxes))throw Error('LAYOUT_NO_ROUTE '+JSON.stringify(id));
  for(const q of path){far=Math.max(far,q.x);low=Math.max(low,q.y)}
  edges.push({id,ends:ends.map(x=>x.slice()),points:path.map(q=>[q.x,q.y]),manual})
 }
 for(const key of manualPaths.keys())if(!own(project.connections,key))throw Error('LAYOUT_CONNECTION_REFERENCE');
 const width=Math.max(520,right+40,far+30),height=Math.max(120,low+12);
 if(!Number.isSafeInteger(Math.ceil(width))||!Number.isSafeInteger(Math.ceil(height)))throw Error('LAYOUT_COORDINATE');
 return {modules,edges,width:Math.ceil(width),height:Math.ceil(height),right}
}
// A new arrangement is a presentation draft, never an implicit rewrite of stored positions/routes.
function arrangeElectrical(modules,cardWidth=defaultCardWidth){
 if(!validCardWidth(cardWidth))reject('LAYOUT_CARD_WIDTH');
 return arrangeCards(modules,cardWidth)
}
// Shared screen-only packing; callers provide actual card heights.
function arrangeCards(modules,cardWidth,origin=12){
 if(!modules.length)return new Map();
 const gap=96,width=cardWidth+gap;
 const total=modules.reduce((h,m)=>h+m.height+24,0);
 const columns=Math.max(1,Math.min(modules.length,Math.ceil(Math.sqrt(1.5*total/width))));
 const bottoms=Array(columns).fill(origin),positions=new Map();
 for(const m of modules){
  const column=bottoms.indexOf(Math.min(...bottoms));
  positions.set(addressKey(m.address),[origin+column*width,bottoms[column]]);
  bottoms[column]+=m.height+24
 }
 return positions
}
function electricalProjection(project,positions=new Map(),manualPaths=new Map(),cardWidth=defaultCardWidth){
 return electricalRoutes(project,electricalCards(project,positions,cardWidth),manualPaths)
}
function validScreenPath(path,a,b,boxes){
 return !!path&&path.length>=2&&path.every(q=>Number.isFinite(q.x)&&Number.isFinite(q.y)&&q.x>=0&&q.y>=0)
  &&path[0].x===a.x&&path[0].y===a.y&&path.at(-1).x===b.x&&path.at(-1).y===b.y
  &&geometry.clearPath(path,boxes)
}
function electricalSegments(edge){
 const result=[];
 for(let index=0;index<edge.points.length-1;index++){
  const [x,y]=edge.points[index],[u,v]=edge.points[index+1];
  if(x===u&&y===v)continue;
  if(x!==u&&y!==v)throw Error('LAYOUT_SEGMENT');
  result.push({index,horizontal:y===v,length:Math.abs(u-x)+Math.abs(v-y)})
 }
 return result
}
function slideElectricalSegment(layout,edgeId,index,delta){
 const edge=layout.edges.find(e=>e.id===edgeId);
 if(!edge||!Number.isInteger(index)||!Number.isFinite(delta)||!electricalSegments(edge).some(s=>s.index===index))throw Error('LAYOUT_SEGMENT');
 const path=edge.points.map(([x,y])=>({x,y})),boxes=layout.modules.map(m=>({x:m.x,y:m.y,w:m.width,h:m.height}));
 const moved=geometry.slideSegment(path,index,delta,boxes);
 if(!validScreenPath(moved,path[0],path.at(-1),boxes))throw Error('LAYOUT_ROUTE_COLLISION');
 return moved.map(q=>[q.x,q.y])
}

// Presentation palette only: deliberately unrelated to physical coreColors.
const connectionPalette=Object.freeze(['#22738c','#ab6026','#7563aa','#2d8262','#b44c65','#4874ae','#95802c','#966095','#317e77','#97524a']);
const isConnectionColor=value=>typeof value==='string'&&/^#[0-9a-f]{6}$/.test(value);
function connectionColor(id,colors=new Map()){
 if(colors.has(id))return colors.get(id);
 // Stable FNV-1a over the exact UTF-16 code units of the local key.
 // Palette collisions have no engineering meaning.
 let hash=2166136261;
 for(let i=0;i<id.length;i++)hash=Math.imul(hash^id.charCodeAt(i),16777619)>>>0;
 return connectionPalette[hash%connectionPalette.length]
}
function layoutState(document){
  const layout=document.layout;
  if(!own(document,'layout'))return {positions:new Map(),manualPaths:new Map(),colors:new Map(),cardWidth:defaultCardWidth,projection:electricalProjection(document)};
  shape(layout,['positions','routes'],['colors','network','cardWidth']);
  const cardWidth=own(layout,'cardWidth')?layout.cardWidth:defaultCardWidth;
  if(!validCardWidth(cardWidth)||own(layout,'cardWidth')&&cardWidth===defaultCardWidth)reject('LAYOUT_CARD_WIDTH');
  const positions=new Map(dict(layout.positions)),routes=new Map(dict(layout.routes));
  const colors=own(layout,'colors')?new Map(dict(layout.colors)):new Map();
  if(own(layout,'colors')&&!colors.size)reject('LAYOUT_COLORS_EMPTY');
  if(!positions.size&&!routes.size&&!colors.size&&!own(layout,'network')&&!own(layout,'cardWidth'))reject('LAYOUT_EMPTY');
  for(const [id,color] of colors){
   if(!own(document.connections,id))reject('LAYOUT_COLOR_REFERENCE '+id);
   if(!isConnectionColor(color))reject('LAYOUT_COLOR '+id)
  }
  for(const [key,p] of positions)
   if(!point(p,n=>Number.isSafeInteger(n)&&n>=12))reject('LAYOUT_POSITION '+key);
  // Compute card and port geometry once; reuse it for routing.
  const cards=electricalCards(document,positions,cardWidth);
  const manualPaths=new Map();
  for(const [id,bends] of routes){
   if(!own(document.connections,id))reject('LAYOUT_CONNECTION_REFERENCE '+id);
   if(!Array.isArray(bends)||bends.length>254||!bends.every(p=>point(p,n=>Number.isFinite(n)&&n>=0&&n<=51000)))reject('LAYOUT_ROUTE_POINTS '+id);
   const [a,b]=document.connections[id].ends.map(e=>{const p=cards.ports.get(JSON.stringify(e));return p?[p.x,p.y]:undefined});
   const path=[a,...bends,b];
   if(!path.every(p=>point(p,n=>Number.isFinite(n)&&n>=0&&n<=51000)))reject('LAYOUT_ROUTE_POINTS '+id);
   if(path.some((p,i)=>i>0&&p[0]===path[i-1][0]&&p[1]===path[i-1][1]))reject('LAYOUT_DEGENERATE '+id);
   manualPaths.set(id,path)
  }
  const projection=electricalRoutes(document,cards,manualPaths);
  for(const [id,path] of manualPaths){
   const edge=projection.edges.find(e=>e.id===id);
   // Unlike interactive temporary preferences, persisted data must not
   // disappear via automatic fallback during validation.
   if(!edge?.manual||JSON.stringify(edge.points)!==JSON.stringify(path))reject('LAYOUT_ROUTE_INVALID '+id)
  }
  return {positions,manualPaths,colors,cardWidth,projection}
 }
 // Store only explicit preferences, never derived port coordinates.
function layoutValue(positions,manualPaths,colors=new Map(),network=null,cardWidth=defaultCardWidth){
 if(!validCardWidth(cardWidth))reject('LAYOUT_CARD_WIDTH');
 if(!positions.size&&!manualPaths.size&&!colors.size&&network===null&&cardWidth===defaultCardWidth)return null;
 const ordered=map=>[...map.keys()].sort().map(key=>[key,map.get(key)]);
 const value={positions:Object.fromEntries(ordered(positions).map(([k,p])=>[k,p.slice()])),
  routes:Object.fromEntries(ordered(manualPaths).map(([k,path])=>[k,path.slice(1,-1).map(p=>p.slice())]))};
 if(colors.size)value.colors=Object.fromEntries(ordered(colors));
 if(network!==null)value.network=network;
 if(cardWidth!==defaultCardWidth)value.cardWidth=cardWidth;
 return value
}
function layoutSignature(value){
 if(value==null)return 'null';
 const ordered=x=>Object.keys(x).sort().map(k=>[k,x[k]]);
 const scopes=ordered(value.network||{}).map(([k,v])=>[k,ordered(v.positions),ordered(v.buses).map(([id,members])=>[id,ordered(members)])]);
 return JSON.stringify([ordered(value.positions),ordered(value.routes),ordered(value.colors||{}),scopes,value.cardWidth??defaultCardWidth])
}
module.exports={arrangeCards,defaultCardWidth,validCardWidth,electricalProjection,arrangeElectrical,electricalSegments,slideElectricalSegment,layoutState,layoutValue,layoutSignature,connectionColor,isConnectionColor};
