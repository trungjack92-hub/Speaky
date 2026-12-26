const assert=require('node:assert/strict');
const {installMarkup,CSS,JS}=require('../scripts/install_learning_hub_ui.cjs');
const samples=[
 '<!doctype html><html><head><link href="style.css?v=99" rel="stylesheet"></head><body class="speaky-app"><nav id="modes"></nav><div id="speakyShell"><section id="workspace"></section></div><script src="native-ads.js?v=2.1"></script><script src="future-ads.js"></script></body></html>',
 '<HTML>\r\n<HEAD>\r\n<title>Speaky mới</title>\r\n</HEAD >\r\n<body class="speaky-app custom"><div id = "modes"></div><div id="speakyShell"><section id=\'workspace\'></section></div>\r\n<script src="new-script.js?v=bab5257"></script>\r\n</BODY >\r\n</HTML>'
];
for(const s of samples){
 const out=installMarkup(s);
 assert.equal(out.replace(CSS,'').replace(JS,''),s);
 assert.equal(installMarkup(out),out,'repeated installer does nothing');
 assert.equal(out.match(/learning-hub-ui\.css/g).length,1);
 assert.equal(out.match(/learning-hub-ui\.js/g).length,1);
}
assert.throws(()=>installMarkup(samples[0].replace('</body>',CSS+'</body>')),/tham chiếu/);
assert.throws(()=>installMarkup(samples[0].replace('</head>','')),/thẻ đóng/);
assert.throws(()=>installMarkup(samples[0].replace('id="workspace"','id="different"')),/shell/);
console.log('Adaptive HTML installer passed: minified HTML, changed versions, CRLF, idempotence, safe refusal');
