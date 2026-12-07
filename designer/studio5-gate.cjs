'use strict';
// Shared subject boundary: native and browser use this exact implementation.
const db=require('../research/multiproject/subject-runtime.cjs');
const {validateProject}=require('../research/multiproject/physical-rating-witness.cjs');
const {clone,dict,own,fail}=require('../research/multiproject/hybrid-witness.cjs');
const pointer=id=>'/projects/'+id.replace(/~/g,'~0').replace(/\//g,'~1');
function admitProject(project){
 return validateProject(project)
}
function admitCollection(projects){
 db.assertJson(projects);
 for(const [id,p] of dict(projects)){
  try{admitProject(p)}catch(e){throw Error('PROJECT '+JSON.stringify(id)+': '+e.message,{cause:e})}
 }
 return true
}
function parseProject(raw){
 if(typeof raw!=='string')fail('PROJECT_TEXT');
 const envelope=db.parseJson(raw);
 if(dict(envelope).length!==1||!own(envelope,'projects'))fail('PROJECT_ENVELOPE');
 const entries=dict(envelope.projects);if(entries.length!==1)fail('PROJECT_ENVELOPE');
 admitCollection(envelope.projects);
 const [id,project]=entries[0];return {id,project}
}
async function readView(api){
 const head=await api.getHead(),projects=await api.read('/projects');
 admitCollection(projects);
 if(await api.getHead()!==head)fail('STALE_PROJECT_VIEW');
 return {head,projects:clone(projects)}
}
function planReplacement(view,id,candidate){
 db.assertJson(view.projects);dict(view.projects);
 if(typeof id!=='string'||!own(view.projects,id))fail('PROJECT_REFERENCE '+String(id));
 // Snapshot before an asynchronous request; validate the very same detached
 // value which will be offered to the trusted platform transaction.
 db.assertJson(candidate);const next=clone(candidate),old=clone(view.projects[id]);
 admitProject(next);
 return [{op:'test',path:pointer(id),value:old},{op:'replace',path:pointer(id),value:next}]
}
async function replaceProject(api,view,id,candidate){
 const head=view.head,ops=planReplacement(view,id,candidate);
 if(await api.getHead()!==head)fail('STALE_PROJECT_VIEW');
 return api.patch(ops)
}
async function replaceText(api,view,id,raw){
 if(typeof raw!=='string')fail('PROJECT_TEXT');
 return replaceProject(api,view,id,db.parseJson(raw))
}
module.exports={admitProject,admitCollection,parseProject,readView,planReplacement,replaceProject,replaceText};
