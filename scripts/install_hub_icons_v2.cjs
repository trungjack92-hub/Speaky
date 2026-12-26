'use strict';
const fs=require('node:fs'),path=require('node:path');
function update(s){
 if(!/(?:hub-shell-v2|learning-hub-ui)\.js/.test(s))throw Error('Chưa cài Learning Hub UI V1.0.1 hoặc V2.0.');
 const css='<link rel="stylesheet" href="hub-icons-v2.css?v=2.1">',js='<script src="hub-icons-v2.js?v=2.1"></script>';
 const hasCss=s.includes('hub-icons-v2.css'),hasJs=s.includes('hub-icons-v2.js');
 if(hasCss&&hasJs)return s;if(hasCss||hasJs)throw Error('Đã có asset icon chưa đầy đủ.');
 if((s.match(/<\/head>/gi)||[]).length!==1||(s.match(/<\/body>/gi)||[]).length!==1)throw Error('Không nhận diện được index.html');
 return s.replace(/<\/head>/i,css+'</head>').replace(/<\/body>/i,js+'</body>');
}
if(require.main===module){
 try{const dir=path.join(__dirname,'../static'),file=path.join(dir,'index.html');for(const name of ['hub-icons-v2.css','hub-icons-v2.js'])if(!fs.existsSync(path.join(dir,name)))throw Error('Thiếu '+name);const old=fs.readFileSync(file,'utf8'),next=update(old);if(next!==old){const temp=file+'.icons-'+process.pid;fs.writeFileSync(temp,next,{mode:fs.statSync(file).mode});if(fs.readFileSync(file,'utf8')!==old){fs.unlinkSync(temp);throw Error('index.html vừa thay đổi');}fs.renameSync(temp,file)}console.log('Speaky Hub Icon V2.1 ready.')}catch(e){console.error(e.message);process.exitCode=1}
}
module.exports={update};
