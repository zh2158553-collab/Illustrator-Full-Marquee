'use strict';
const fs = require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const dir=path.join(__dirname,'..','com.fullmarquee.illustrator');
const s=fs.readFileSync(path.join(dir,'Selection.jsx'),'utf8'),panel=fs.readFileSync(path.join(dir,'panel.js'),'utf8');
const make=(name,visibleBounds,extra)=>Object.assign({name,typename:'PathItem',editable:true,selected:false,visibleBounds},extra);
const layer=(items,opts)=>Object.assign({pageItems:items,visible:true,layers:[]},opts);
const inside=[120,380,150,330],cut=[290,320,310,300];
const mask=make('mask',[125,375,146,350],{clipping:true});
const clip=make('clip',[0,450,630,0],{typename:'GroupItem',clipped:true,pageItems:[mask,make('bleed',[0,450,630,0])]});
const cp=make('compound clip',[1,420,630,0],{typename:'GroupItem',clipped:true,pageItems:[make('cm',inside,{typename:'CompoundPathItem',pathItems:[{clipping:true}]})]});
const nested=make('masked group',[0,420,630,0],{typename:'GroupItem',pageItems:[make('sub1',inside),clip]});
const top=[
 make('inside',inside),make('cross',cut),make('touch left',[100,350,210,300]),make('touch bottom',[115,315,283,200]),
 make('touch top',[195,400,203,320]),make('touch right',[120,330,300,300]),make('surround',[30,455,320,143]),
 make('stroke',[99,340,124,320],{geometricBounds:[101,338,122,322]}),make('hidden',inside,{hidden:true}),
 make('locked',inside,{locked:true}),make('guide',inside,{guides:true}),make('disabled',inside,{editable:false}),
 make('text',inside,{typename:'TextFrame'}),make('photo',inside,{typename:'RasterItem'}),
 make('group',inside,{typename:'GroupItem',pageItems:[make('a',inside)]}),make('partially outside',[120,380,310,260],
 {typename:'GroupItem',pageItems:[make('b',inside),make('c',cut)]}),clip,nested,cp,make('extra',[330,380,345,360])];
const sub=layer([make('sublayer',inside)]), off=layer([make('hidden layer',inside)],{visible:false}),locked=layer([make('locked layer',inside)],{locked:true});
const all=top.concat(sub.pageItems,off.pageItems,locked.pageItems);
const main=layer(top,{layers:[sub]});
const doc={name:"A ' 异形图_%_()$.ai",views:[{}],activeView:{bounds:[-40,460,600,-20],zoom:1,rotateAngle:0},layers:[main,off,locked],activeLayer:main};
let textEdit=false;
Object.defineProperty(doc,'selection',{get(){return textEdit?{typename:'TextRange'}:all.filter(a=>a.selected)},set(s){assert.equal(s,null);all.forEach(a=>a.selected=false);}});
const base={app:{documents:[doc],activeDocument:doc,coordinateSystem:7},CoordinateSystem:{DOCUMENTCOORDINATESYSTEM:8}};
function run(r){let msg=vm.runInNewContext(s.replace('/*REQUEST*/null',()=>JSON.stringify(r)),base);assert.equal(base.app.coordinateSystem,7);return msg}
function req(x,y,a,b,mode='set') {
 const [l,t]=doc.activeView.bounds, z=doc.activeView.zoom;
 return {x0:(x-l)*z,x1:(a-l)*z,y0:(t-y)*z,y1:(t-b)*z,mode,stamp:run(null).split('|')[3]};
}
function expect(names){assert.deepEqual(doc.selection.map(a=>a.name).sort(),names.slice().sort());}
const picked=['clip','compound clip','group','inside','masked group','photo','sublayer','text'];
for(const zoom of [1,0.125,3.39583333333333,2.26388888888889,64]){
 doc.activeView.zoom=zoom;
 for (const box of [[100,400,300,200],[300,400,100,200],[300,200,100,400],[100,200,300,400]]){
  assert.equal(run(req(...box)),'DONE|8|0');expect(picked);
 }
}
console.log('PASS 4 drag directions x 5 zoom levels, visible stroke, four equal edges, overlays, children, clips, groups, text, photo, nested/locked/hidden layers.');
assert.equal(run(req(320,400,360,300,'add')),'DONE|1|0');expect(picked.concat('extra'));
assert.equal(run(req(320,400,360,300,'remove')),'DONE|1|0');expect(picked);
const r=req(100,400,300,200);doc.activeView.bounds[0]+=2;assert.match(run(r),/^ERR/);expect(picked);doc.activeView.bounds[0]-=2;
textEdit=true;assert.match(run(r),/^ERR/);textEdit=false;expect(picked);
doc.activeView.rotateAngle=7;assert.match(run(null),/^ERR/);doc.activeView.rotateAngle=0;expect(picked);
doc.activeLayer.isIsolated=true;assert.match(run(null),/^ERR/);doc.activeLayer.isIsolated=false;expect(picked);
base.app.documents=[];assert.match(run(null),/^ERR/);base.app.documents=[doc];
assert.match(run({...r,x1:r.x0}),/^ERR/);expect(picked);
assert.equal(run(req(400,400,500,300)),'DONE|0|0');expect([]);
console.log('PASS add/remove, stale view, text editing, rotated view, isolation, no document, empty selection.');
doc.activeView.zoom=1;
const elements={},actions=[],logs=[];
for (const key of ['start','action','repeat','note'])elements[key]={setAttribute(k,v){this[k]=v}};
const mock=Object.assign({document:{getElementById:k=>elements[k]},localStorage:{getItem(){return 'no'}},
    setTimeout:(cb)=>cb(),clearTimeout(){},window:{
    location:{pathname:'/C:/test%20%E6%8B%96%E6%A1%86/index.html'},
    __adobe_cep__:{evalScript(code,cb){cb(vm.runInNewContext(code,base))}},
    cep:{fs:{readFile(name){assert.equal(name,'C:\\test 拖框\\Selection.jsx');return {err:0,data:s}}},
        process:{createProcess(file,w,h,mode){logs.push([w,h,mode]);assert.equal(file,'C:\\test 拖框\\Marquee.exe');return {err:0,data:42}},
        stdout(id,cb){if(!actions.length)throw Error('No test result');const str=actions.shift();cb(str.slice(0,3));cb({data:str.slice(3)+'!\n'});return {err:0}},
        onquit(id,cb){cb()}}}}});
vm.runInNewContext(panel,mock);
function go(ops,loop=false) {elements.repeat.checked=loop; actions.push(...ops);elements.start.onclick();assert.equal(elements.start.disabled,false);assert.equal(actions.length,0);}
go(['BOX|140|60|340|260|set']);expect(picked);assert.deepEqual(logs[0],['640','480','once']);
go(['BOX|360|60|400|160|add','CANCEL'],true);expect(picked.concat('extra'));assert.equal(logs.length,3);
go(['BOX|360|60|400|160|remove']);expect(picked);
go(['VIEW']);assert.equal(elements.note['data-state'],'error');expect(picked);
go(['INVALID']);assert.equal(elements.note['data-state'],'error');expect(picked);
console.log('PASS simulated CEP script execution, panel paths, stdout chunks, continuous selection, cancel and failure guards.');
let trials=0;
const random=(()=>{let n=42;return ()=>{n=(n*16807)%2147483647;return n/2147483647;}})();
doc.layers=[layer([])];
for (let i=0;i<100;i++) {
 const z=0.1+random()*5, u=random()*900-450,v=random()*900-450;
 doc.activeView={zoom:z,bounds:[u,v,u+3264/z,v-1921/z],rotateAngle:0};
 const data=doc.layers[0].pageItems=[], goal=[];
 for (let j=0;j<40;j++) {
  const x=Math.floor(random()*1000), y=Math.floor(random()*940);
  const x2=x+Math.floor(random()*750),y2=y+Math.floor(random()*400);
  const obj=make('sample',[u+x/z,v-y/z,u+x2/z,v-y2/z]);data.push(obj);
  goal.push(x>130&&x2<1000&&y>120&&y2<830);
 }
 const info=run(null).split('|');assert.deepEqual(info.slice(1,3),['3264','1921']);
 const result=run({stamp:info[3],x0:130,y0:120,x1:1000,y1:830,mode:'set'});
 assert.match(result,/^DONE/);
 assert.deepEqual(data.map(p=>p.selected),goal);
 trials+=40;
}
console.log('PASS '+trials+' generated bounds in 100 panned/zoomed views.');


