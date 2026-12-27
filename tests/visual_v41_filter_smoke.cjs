const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const sandbox={window:{}};
vm.runInNewContext(fs.readFileSync('static/visual-word-building.js','utf8'),sandbox);
const {visibleWords,duplicateTarget}=sandbox.window.SpeakyVisualWordBuilding;
const w=(phrase,meaning='meaning',extra={})=>({phrase,meaning,...extra});
const words=[
 w('Visually, it looks stunning','beautiful in appearance'),
 w('looks stunning','beautiful',{visual_building:{asset:'aurora'}}),
 w('I think it probably looks like a pile of rubbish','bad'),
 w('a pile of rubbish','waste',{visual_building:{asset:'good'}}),
 w('pile of rubbish','waste'),
 w("it doesn't look stunning",'not beautiful'),
 w('sort through a pile of rubbish','sort'),
 w('looks stunning but tastes terrible','mixed evaluation'),
 w('it looks stunning','beautiful'),
 w('looks stunning','beautiful')
];
const original=JSON.stringify(words);
const visible=visibleWords(words);
assert.deepEqual(Array.from(visible,x=>x.phrase),['looks stunning','a pile of rubbish',"it doesn't look stunning",'sort through a pile of rubbish','looks stunning but tastes terrible']);
assert.equal(visible[0].visual_building.asset,'aurora');
assert.equal(visible[1].visual_building.asset,'good');
assert.equal(JSON.stringify(words),original);
assert.equal(duplicateTarget(words[0],words),'looks stunning');
assert.equal(visibleWords([words[0]]).length,1);
assert.equal(visibleWords([w('pitch','throw'),w('pitch','sales presentation')]).length,2);
console.log('V4.1 frontend filter: PASS');
