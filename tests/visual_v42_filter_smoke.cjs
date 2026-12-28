const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const sandbox={window:{}};
vm.runInNewContext(fs.readFileSync('static/visual-word-building.js','utf8'),sandbox);
const words=[{phrase:'looks stunning',meaning:'beautiful',visual_building:{asset:'preserved'}},{phrase:'What does that sound like to you?',meaning:'routine',vocabulary_quality:{version:1,decision:'hide'}},{phrase:'What are you getting at?',meaning:'idiom',vocabulary_quality:{version:1,decision:'keep'}}];
const original=JSON.stringify(words);
assert.deepEqual(Array.from(sandbox.window.SpeakyVisualWordBuilding.visibleWords(words),w=>w.phrase),['looks stunning','What does that sound like to you?','What are you getting at?']);
assert.equal(JSON.stringify(words),original);
console.log('V5.3 restores previously score-hidden cards: PASS');

const long={phrase:'fundamental breakthrough needed to make life multiplanetary',chunk_review_v52:{version:1,decision:'split',children:['fundamental breakthrough','life multiplanetary']}};
const kids=[{phrase:'fundamental breakthrough'},{phrase:'life multiplanetary'}];
assert.deepEqual(Array.from(sandbox.window.SpeakyVisualWordBuilding.visibleWords([long,...kids]),w=>w.phrase),kids.map(w=>w.phrase));
assert.deepEqual(Array.from(sandbox.window.SpeakyVisualWordBuilding.visibleWords([long,kids[0]]),w=>w.phrase),[long.phrase,kids[0].phrase]);
console.log('Long originals hidden only with available replacement cards: PASS');
