"use strict";
const assert=require("node:assert/strict");
const {fixture,validate,check,next,graph}=require("../f3/integrated-b.cjs");
const tests=[];
function t(id,expected,fn){let actual;try{actual=fn()}catch(e){actual={error:e.name,message:e.message}}const pass=JSON.stringify(actual)===JSON.stringify(expected);tests.push({id,expected,actual,pass})}
const scenario=m=>m.scenarios.normal;
function complete(power,old){const m=fixture(),s=scenario(m);s.inputs.power=power;s.states.P.SA.K=old;validate(m);return next(m,s).states.P.SA.K}
function unknown(old){const m=fixture(),s=scenario(m);s.inputs.power=null;s.states.P.SA.K=old;validate(m);return {next:next(m,s).states.P.SA.K,possible:[complete(false,old),complete(true,old)]}}
t("A01-known-false","off",()=>complete(false,"on"));
t("A02-known-true","on",()=>complete(true,"off"));
t("A03-null-input-old-on",{next:"on",possible:["off","on"]},()=>unknown("on"));
t("A04-null-input-old-off",{next:"off",possible:["off","on"]},()=>unknown("off"));
t("A05-null-state",{error:"TypeError",message:"Cannot convert undefined or null to object"},()=>{const m=fixture(),s=scenario(m);s.states.P.SA.K=null;validate(m);return next(m,s).states.P.SA.K});
t("A06-null-state-topology","UNKNOWN",()=>{const m=fixture(),s=scenario(m);s.states.P.SA.K=null;validate(m);return check(m,s,true).results.L});
t("A07-geometry-missing",{error:"Error",message:"SHAPE"},()=>{const m=fixture();delete m.physical;return validate(m)});
t("A08-views-missing",{error:"Error",message:"DICT"},()=>{const m=fixture();delete m.views;return validate(m)});
t("A09-route-independent",true,()=>{const m=fixture(),s=scenario(m),a=check(m,s,true);m.physical.cableRoutes.C.pointsMm=[[0,0,0],[1,1,1]];validate(m);return JSON.stringify(check(m,s,true))===JSON.stringify(a)});
t("A10-cable-core-identity",{error:"Error",message:"CORE_COLLISION"},()=>{const m=fixture();m.conductors.W2.core="1";return validate(m)});
t("A11-shared-path",true,()=>{const m=fixture(),s=scenario(m),g=graph(m,s.states);const a=g.path(["S","L"],["H1","L"]),b=g.path(["S","L"],["H2","L"]);return [a,b].every(p=>p.some(e=>JSON.stringify(e)==='["internal","P","feed"]'))});
console.log(JSON.stringify(tests,null,2));
if(tests.some(x=>!x.pass))process.exitCode=1;
