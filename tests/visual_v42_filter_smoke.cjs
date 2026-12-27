const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const sandbox={window:{}};
vm.runInNewContext(fs.readFileSync('static/visual-word-building.js','utf8'),sandbox);
const words=[{phrase:'looks stunning',meaning:'beautiful',visual_building:{asset:'preserved'}},{phrase:'What does that sound like to you?',meaning:'routine',vocabulary_quality:{version:1,decision:'hide'}},{phrase:'What are you getting at?',meaning:'idiom',vocabulary_quality:{version:1,decision:'keep'}}];
const original=JSON.stringify(words);
assert.deepEqual(Array.from(sandbox.window.SpeakyVisualWordBuilding.visibleWords(words),w=>w.phrase),['looks stunning','What are you getting at?']);
assert.equal(JSON.stringify(words),original);
console.log('V4.2 quality display: PASS');
