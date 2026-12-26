const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const workspace={querySelector:()=>null};
const ctx={window:{},document:{getElementById:id=>id==='workspace'?workspace:null},MutationObserver:class{observe(){}},fetch:async()=>({ok:false}),requestAnimationFrame:()=>{},setInterval:()=>{},JSON,Array};
vm.createContext(ctx);vm.runInContext(fs.readFileSync('static/native-ads.js','utf8'),ctx);
const plan=count=>Array.from(ctx.window.SpeakyNativeAds.plan(count));
assert.deepEqual(plan(0),[]);assert.deepEqual(plan(1),[]);
assert.deepEqual(plan(2),[1]);assert.deepEqual(plan(5),[2]);
assert.deepEqual(plan(6),[5]);assert.deepEqual(plan(24),[5,10]);
console.log('Native ads placement smoke passed');
