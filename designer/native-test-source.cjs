'use strict';
// Test-only extraction: prove the delivered entry is the exact current source,
// then evaluate selected original model functions without starting a browser.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {entrySource,modules,storePattern,digest}=require('./build-native.cjs');
async function loadNative(filename,platform){
  const db=require(path.resolve(platform,'src/core-node.cjs'));
  const html=fs.readFileSync(filename,'utf8'),match=storePattern.exec(html);
  assert(match,'native store');const store=db.parseStore(match[1]),head=db.storeInfo(store).head;
  assert.equal((await db.openDatabase(store,head)).status,'complete');
  const root=db.readState(store,head),source=root.entry.source;
  assert.equal(root.entry.type,'application/javascript');assert.equal(root.entry.export,'main');
  const version=/^export async function main\(api,mount\)\{\nconst studioVersion="(2\.2\.\d+)";/.exec(source)[1];
  assert.equal(source,entrySource(version,platform),'exact original source entry');
  assert(!/\b(?:localStorage|AESDB|demoWorkspace|demoEdition|downloadJSON|downloadHTML)\b/.test(source),'no former persistence path');
  const pin=require('./platform-pin.json');
  assert.equal(digest(html.replace(storePattern,()=>storePattern.exec(fs.readFileSync(path.resolve(platform,'dist/html_dbms.html'),'utf8'))[0])),pin.shellSha256,'unchanged trusted host');
  const read=n=>fs.readFileSync(path.join(__dirname,n),'utf8');
  const model=modules.slice(0,2).map(read).join('\n');
  return {db,root,source,model,wiring:read('wiring.js')};
}
module.exports={loadNative};
