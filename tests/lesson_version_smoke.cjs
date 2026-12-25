const assert=require('node:assert/strict');
class Node{
 constructor(tag,text,cls){this.tag=tag;this.textContent=text??'';this.className=cls||'';this.children=[];}
 append(...nodes){this.children.push(...nodes);}
 replaceChildren(...nodes){this.children=nodes;}
}
global.window={};
global.el=(...args)=>new Node(...args);
require('../static/smart-lesson-upgrade.js');
const version={lesson_code:'ABC123DEF',data_version:'000000000',release_code:'000000002',target_version:'000000002',status:'update',components:{captions:{version:'000000001',target:'000000001',status:'ready'},vocabulary:{version:'000000000',target:'000000002',status:'update'}}};
const host=new Node('div');
window.SpeakyLessonVersion.render(host,version,'vi');
assert.match(host.children[0].textContent,/ABC123DEF.*000000000/);
assert.equal(host.children[1].textContent,'Cần nâng cấp');
assert.match(host.children[2].children[0].textContent,/000000002/);
assert.match(host.children[2].children[2].children[1].textContent,/000000000 \/ 000000002/);
window.SpeakyLessonVersion.render(host,{...version,data_version:'000000002',status:'current'},'en',true);
assert.equal(host.children.length,2);
assert.equal(host.children[1].textContent,'Current');
assert.match(host.children[0].textContent,/ABC123DEF.*000000002/);
console.log('Lesson version: stable nine-character ID, legacy/current data code, release and component checks');
