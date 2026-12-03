// Deliberately red until the titular/legal team resolves the pending decisions in dist.
const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
function files(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?files(path.join(dir,e.name)):[path.join(dir,e.name)]);}
test('PUBLICATION GATE: no pending legal markers anywhere in dist (including HTML comments)',()=>{
 for(const file of files('dist').filter(f=>/\.(?:html|css|m?js|json|txt)$/i.test(f)))assert.doesNotMatch(fs.readFileSync(file,'utf8'),/\[ADV\]|\[definir/i,file+' — pending legal approval; intentionally blocks publication');
});
