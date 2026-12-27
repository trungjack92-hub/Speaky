/* In-document navigation. No page reload or auth request when changing tabs. */
(() => {
 'use strict';
 const routes=Object.freeze({
   Home:'home',YouTube:'youtube','Say it Right':'say-it-right',Reaction:'reaction','Chat Room':'chat-room',
   History:'history',Vocabulary:'vocab',Dashboard:'dashboard',Audio:'audio',
   'Mind Map':'mind-map','Current Affairs':'current-affairs',Conversation:'conversation',
   'Grammar Practice':'grammar',Flashcards:'flashcards'
 });
 let ready=false;
 const read=()=>Object.keys(routes).find(mode=>'#'+routes[mode]===location.hash)||'Home';
 function sync(mode,{replace=false}={}){
   if(!Object.hasOwn(routes,mode))return;
   const hash='#'+routes[mode],target=location.pathname+location.search+hash;
   if(!ready||replace){history.replaceState({speakyMode:mode},'',target);ready=true}
   else if(location.hash!==hash||history.state?.speakyMode!==mode){history.pushState({speakyMode:mode},'',target)}
 }
 window.SpeakyNavigation={
   initialMode(){return new URLSearchParams(location.search).has('lesson')?'Home':read()},
   sync,
   listen(callback){window.addEventListener('popstate',()=>callback(read()))}
 };
})();
