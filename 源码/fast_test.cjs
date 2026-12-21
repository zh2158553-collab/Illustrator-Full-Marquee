'use strict';
const fs=require('node:fs'), vm=require('node:vm'), path=require('node:path'), assert=require('node:assert/strict');
const dir=path.join(__dirname,'..','com.fullmarquee.illustrator');
function harness(folder) {
    const source=fs.readFileSync(path.join(folder,'Selection.jsx'),'utf8');
    const js=fs.readFileSync(path.join(folder,'panel.js'),'utf8');
    const state={reads:0,writes:0,batches:0,clears:0,failed:false,frame:0};
    function item(id,bounds,more) {
        return Object.assign({
            id,typename:'PathItem',editable:true,sel:false,bounds,
            get visibleBounds(){state.reads++;return this.bounds},
            get selected(){return this.sel}, set selected(v){state.writes++;this.sel=v}
        },more||{});
    }
    const layer=(pageItems)=>({visible:true,pageItems,layers:[]});
    const main=layer([]), sub=layer([]);main.layers.push(sub);
    const view={bounds:[0,1000,1600,0],zoom:1,rotateAngle:0};
    const doc={name:'模拟文件.ai',activeView:view,views:[view],layers:[main],activeLayer:main};
    function objects(){return main.pageItems.concat(sub.pageItems)}
    Object.defineProperty(doc,'selection',{
        get(){return objects().filter(p=>p.sel)},
        set(value){
            if(value&&state.failed)throw Error('fallback');
            for(const p of objects())p.sel=false;
            if(!value){state.clears++;return}
            state.batches++;
            for(let i=0;i<Math.min(value.length,1000);i++)value[i].sel=true;
        }
    });
    const base=vm.createContext({app:{activeDocument:doc,documents:[doc],coordinateSystem:3},CoordinateSystem:{DOCUMENTCOORDINATESYSTEM:7}});
    const els={},timers=[];
    for(const name of ['start','action','repeat','note'])els[name]={setAttribute(k,v){this[k]=v}};
    let mouseUp,exit,prepare,delay=false,broken=false;
    const cef={
        window:{location:{pathname:'/C:/test/index.html'},
        __adobe_cep__:{evalScript(code,callback){
            const out=vm.runInContext(code,base);
            assert.equal(base.app.coordinateSystem,3);
            if(out.startsWith('INDEX|')){
                state.frame++;const reply=()=>callback(broken?'INDEX|bad':out);
                if(delay)prepare=reply;else reply();
            }else callback(out);
        }},cep:{fs:{readFile(){return {err:0,data:source}}},process:{
            createProcess(){return {err:0,data:432}},
            stdout(pid,cb){mouseUp=cb;return {err:0}},
            onquit(pid,cb){exit=cb;}
        }}},
        document:{getElementById(id){return els[id]}},localStorage:{getItem(){return 'no'}},
        setTimeout(cb){timers.push(cb);return timers.length},clearTimeout(){}
    };
    vm.runInNewContext(js,cef);
    function drag(box,mode='set',opts={}){
        delay=!!opts.delay;broken=!!opts.broken;prepare=null;
        state.failed=!!opts.failed;state.reads=0;state.frame=0;
        els.start.onclick();assert.equal(els.start.disabled,true,els.note.textContent);
        const pre=state.reads;
        if(opts.change)opts.change();
        state.reads=0;state.batches=0;state.writes=0;state.clears=0;
        mouseUp(['BOX',...box,mode].join('|')+'!\n');exit();
        if(prepare)prepare();
        while(timers.length)timers.shift()();
        assert.equal(els.start.disabled,false);assert.notEqual(els.note['data-state'],'error',els.note.textContent);
        return {pre,reads:state.reads,changes:state.clears+state.batches+state.writes, count:doc.selection.length};
    }
    function grid(n) {
        main.pageItems=Array.from({length:n},(_,i)=>{
            const x=(i%100)*50+5,y=1000-50*Math.floor(i/100)-5;
            return item(i,[x,y,x+10,y-10]);
        });
        sub.pageItems=[];
    }
    return {state,drag,doc,main,sub,view,item,grid};
}
function sample(ctx){
    ctx.grid(5000);const hit=ctx.drag([0,0,400,250]);
    assert.equal(hit.count,40);
    return hit;
}
if(process.argv[2])console.log('before',sample(harness(process.argv[2])));
const ctx=harness(dir),{main,sub,doc,item,grid,drag,state,view}=ctx;
const after=sample(ctx);console.log('after',after);
assert.equal(after.reads,40);assert.equal(after.changes,1);assert.equal(state.frame,1);
assert.equal(drag([400,250,0,0],'set',{delay:true}).count,40);
assert.equal(drag([0,0,400,250],'set',{broken:true}).count,40);
assert.equal(drag([0,0,400,250],'set',{failed:true}).count,40);
assert.equal(drag([0,0,400,250],'remove').count,0);
assert.equal(drag([0,0,400,250],'add').count,40);
assert.equal(drag([0,0,400,250],'set',{change:()=>main.pageItems.push(item(5000,[10,990,20,980]))}).count,41);
assert.equal(drag([0,0,400,250],'set',{change:()=>main.pageItems[0].bounds=[400,990,410,980]}).count,40);
grid(5000);
assert.equal(drag([0,0,2000,2000],'set').count,1600);
grid(5000);
main.pageItems.forEach((p,i)=>p.bounds=i<1350?[2,998,12,985]:[440,800,450,790]);
const big=drag([0,0,60,60]);
assert.equal(big.count,1350);assert.equal(state.writes,350);assert.equal(state.batches,1);
console.log('PASS 1350 selections with array cap, dense-layer tail, slow/malformed snapshots, old host fallback, layer changes, offscreen drag.');
const g=item(0,[1,999,100,960],{typename:'GroupItem',clipped:true,pageItems:[item(-1,[30,975,40,970],{clipping:true})]});
main.pageItems=[g,item(1,[15,985,18,980]),item(2,[16,984,19,981]),item(3,[16,984,19,981],{locked:true})];
sub.pageItems=[item(4,[18,980,23,976]),item(5,[18,980,23,976],{hidden:true})];
assert.equal(drag([15,15,45,35]).count,3);
assert.deepEqual(doc.selection.map(p=>p.id),[0,2,4]);
let seed=40; const rand=()=>{seed=seed*16807%2147483647;return seed/2147483647;};
sub.pageItems=[];
for(let t=0;t<80;t++){
 const z=0.11+rand()*5,ox=rand()*200-110,oy=rand()*1000;
 view.zoom=z;view.bounds=[ox,oy,ox+1600/z,oy-1000/z];
 const expect=[];
 main.pageItems=Array.from({length:300},(_,i)=>{
   const x=rand()*2000-200,y=rand()*1100-100,x2=x+rand()*100,y2=y+rand()*100;
   if(x>80+z*0.0001&&y>110+z*0.0001&&x2<850-z*0.0001&&y2<630-z*0.0001)expect.push(i);
   return item(i,[ox+x/z,oy-y/z,ox+x2/z,oy-y2/z]);
 });
 drag([850,630,80,110]);assert.deepEqual(doc.selection.map(p=>p.id),expect);
}
console.log('PASS 24000 randomized comparisons of optimized path, nested layers, masking, exact contact and locked art.');


