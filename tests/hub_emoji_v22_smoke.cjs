'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { update } = require('../scripts/install_hub_emoji_v22.cjs');
const link = '<link rel="stylesheet" href="hub-emoji-v22.css?v=2.2">';
for (const src of ['hub-shell-v2.js','learning-hub-ui.js']) {
  for(const vector of ['', '<link rel="stylesheet" href="hub-icons-v2.css?v=2.1">']) {
    const old = '<head>'+vector+'</head><body><script src="'+src+'"></script></body>';
    const next = update(old);
    assert(next.includes(link));
    assert.equal(next.replace(link+'\n',''),old);
    assert.equal(update(next),next);
    assert(next.indexOf(link)<next.indexOf('</head>'));
    if(vector) assert(next.indexOf(link)>next.indexOf(vector));
  }
}
assert.throws(()=>update('<head></head><body></body>'));
const css = fs.readFileSync(require('node:path').join(__dirname,'../static/hub-emoji-v22.css'),'utf8');
for(const key of ['Home','History','Dashboard','YouTube','Say it Right','Vocabulary','Reaction','Chat Room','All','News','Sports','Technology','Food & Drink','Travel','Business','Australian English','Music','Science','Entertainment','Daily Life','Podcasts','Workplace','General']) {
  assert(css.includes('[data-hub-key="'+key+'"]'));
}
assert(css.includes('position: static'));
assert(css.includes('overflow-y: auto'));
console.log('Hub Emoji V2.2 installer, existing asset order, category mapping and idempotence passed.');
