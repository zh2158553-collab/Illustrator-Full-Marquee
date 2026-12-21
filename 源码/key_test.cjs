'use strict';
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const dir=path.join(__dirname,'..','com.fullmarquee.illustrator');
const panel=fs.readFileSync(path.join(dir,'panel.js'),'utf8');
const els={},prefs={},calls=[],jobs=new Map();
let id=20,unload=null;
for(const k of ['note','start','repeat','action','hotkey'])els[k]={setAttribute(a,b){this[a]=b}};
function listeners(){return Array.from(jobs.values()).filter(p=>p.tag==='QuickKey.exe');}
function signal(msg) {
 const j=listeners()[0];assert.ok(j);jobs.delete(j.id);j.out(msg+'!\n'); j.exit();
}
const proc={
 createProcess(name,...args){
  const j={id:++id,tag:name.split('\\').pop(),args};jobs.set(j.id,j);return {err:0,data:j.id};
 },
 stdout(pid,cb){
  const job=jobs.get(pid);
  job.out=cb;
  if(job.tag==='Marquee.exe'){
    calls.push('drag');
    cb('BOX|120|200|340|440|set!\n');
  }else assert.deepEqual(job.args,['--alt-v']);
  return {err:0};
 },
 onquit(pid,cb){const j=jobs.get(pid); j.exit=cb;if(j.tag==='Marquee.exe'){jobs.delete(pid);cb();}},
 isRunning(pid){return {err:0,data:jobs.has(pid)}},
 terminate(pid){const j=jobs.get(pid);jobs.delete(pid);j.exit();return {err:0}}
};
const context={window:{addEventListener(e,cb){if(e==='unload')unload=cb;},location:{pathname:'/C:/mock/index.html'},
 __adobe_cep__:{evalScript(s,cb){if(s.includes('"mode":"set"')){calls.push('set');cb('DONE|5|0');}else{calls.push('prepare');cb('OK|3264|1921|test')}}},
 cep:{process:proc,fs:{readFile(){return {err:0,data:'/*REQUEST*/null'}}}}},
 localStorage:{getItem(k){return prefs[k]},setItem(k,v){prefs[k]=v}},
 document:{getElementById(k){return els[k]}},setTimeout(cb){cb()},clearTimeout(){}};
vm.runInNewContext(panel,context);
assert.equal(listeners().length,1);
for(let i=0;i<3;i++){
 signal('FIRE');
 assert.deepEqual(calls.splice(0),['prepare','drag','set']);assert.equal(listeners().length,1);
 assert.equal(els.start.disabled,false);
}
els.hotkey.checked=false;els.hotkey.onchange();
assert.equal(listeners().length,0);assert.equal(prefs['fullMarquee.altV'],'no');
els.start.onclick();assert.deepEqual(calls.splice(0),['prepare','drag','set']);assert.equal(listeners().length,0);
els.hotkey.checked=true;els.hotkey.onchange();signal('BUSY');
assert.equal(els.hotkey.checked,false);assert.equal(els.note['data-state'],'error');
els.hotkey.checked=true;els.hotkey.onchange();
assert.equal(listeners().length,1);
unload();assert.equal(jobs.size,0);
console.log('PASS shortcut to selection flow (3 consecutive runs), disabled state, manual drag, conflict warning, plugin unload.');

