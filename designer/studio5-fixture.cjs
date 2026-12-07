'use strict';
const {clone}=require('../research/multiproject/hybrid-witness.cjs');
const F=require('../research/multiproject/s4-final-project.json');
// Reuse the already accepted C1B decoration of the full S4 control carrier.
function fixture(){
 const p=clone(F);p.format='AES/research-s5-c1b';p.name='Контрольный проект';
 const rows=v=>{for(const x of Object.values(v.limits||{}))x.basis=p.profiles[x.profile].currentKind==='DC'?'DC_ABS':'AC_RMS'};
 for(const t of Object.values(p.moduleTypes)){
  for(const g of ['terminals','fixed','bindings','insulation'])for(const x of Object.values(t[g]||{}))rows(x);
  for(const x of Object.values(t.behavior?.contacts||{}))rows(x)
 }
 for(const g of ['conductorTypes','cableTypes'])for(const x of Object.values(p[g]))rows(x);
 for(const s of Object.values(p.scenarios)){
  const basis=p.profiles[s.profile].currentKind==='DC'?'DC_ABS':'AC_RMS';
  for(const x of Object.values(s.conductorVoltages||{}))x.basis=basis;
  for(const g of ['cableVoltages','internalCableVoltages'])for(const c of Object.values(s[g]||{}))for(const q of ['toEarth','betweenCores'])for(const x of Object.values(c[q]||{}))x.basis=basis
 }return p
}
module.exports={fixture};
