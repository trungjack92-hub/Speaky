/* Speaky Hub: self-contained vector icon layer. No external library or requests. */
(function(){
 'use strict';
 const NS='http://www.w3.org/2000/svg';
 const paths={
  Home:'M3 10.5 12 3l9 7.5V20H3z M9 20v-7h6v7',
  History:'M4 4h4v16H4z M11 4h3v16h-3z M17 5l3-1 4 15-3 1z',
  Dashboard:'M3 12a9 9 0 1 0 2.6-6.4L3 8 M3 3v5h5 M12 7v5l3 2',
  YouTube:'M5 5h14a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3z M10 9l5 3-5 3z',
  'Say it Right':'M20 11.5a8 8 0 0 1-8 8H4l2-4A8 8 0 1 1 20 11.5z M8 11l2.5 2.5L16 8',
  Vocabulary:'M5 3h12a2 2 0 0 1 2 2v16H6a3 3 0 0 1-3-3V6a3 3 0 0 1 2-3z M3 17a2 2 0 0 1 2-2h14 M8 7h7 M8 10h4',
  Reaction:'M21 11.5a8.5 8.5 0 0 1-8.5 8.5H4l2-4a8.5 8.5 0 1 1 15-4.5z M9 14c1.5 2 4.5 2 6 0 M9 10h.01 M15 10h.01',
  'Chat Room':'M20 10a7 7 0 0 1-7 7H4l2-3a7 7 0 1 1 14-4z M20 15a5 5 0 0 1 1 5l-3-1h-4 M9 10h.01 M13 10h.01 M17 10h.01',
  Audio:'M3 12v2a3 3 0 0 0 3 3h1v-6H5a2 2 0 0 0-2 2 M21 12v2a3 3 0 0 1-3 3h-1v-6h2a2 2 0 0 1 2 2 M3 12a9 9 0 0 1 18 0',
  All:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  'Food & Drink':'M5 3v6a3 3 0 0 0 6 0V3 M8 3v18 M19 3c-3 2-4 5-4 9h4 M19 3v18',
  Travel:'M22 2 9 15 M22 2l-7 20-4-9-9-4z',
  News:'M5 4h15v16H5a2 2 0 0 1-2-2V8h2 M5 4v14 M9 8h7 M9 12h7 M9 16h7',
  Sports:'M8 4h8v6a4 4 0 0 1-8 0z M8 6H4v2a4 4 0 0 0 4 4 M16 6h4v2a4 4 0 0 1-4 4 M12 14v5 M8 20h8',
  Music:'M9 18V5l11-2v12 M9 8l11-2 M9 18a3 2 0 1 1-6 0 3 2 0 0 1 6 0z M20 15a3 2 0 1 1-6 0 3 2 0 0 1 6 0z',
  Technology:'M7 4h10a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3z M9 9h6v6H9z M9 1v3 M15 1v3 M9 20v3 M15 20v3 M1 9h3 M1 15h3 M20 9h3 M20 15h3',
  Workplace:'M4 7h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z M8 7V4h8v3 M2 12h20 M10 12v2h4v-2',
  'Australian English':'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M3 12h18 M12 3a14 14 0 0 1 0 18 M12 3a14 14 0 0 0 0 18',
  'Daily Life':'M12 21s-9-5-9-11a5 5 0 0 1 9-3 5 5 0 0 1 9 3c0 6-9 11-9 11z',
  Entertainment:'M3 9h18v12H3z M3 9l-1-5 17-3 2 5z M7 3l3 5 M14 2l3 5 M10 12l5 3-5 3z',
  Business:'M3 21V3 M3 21h18 M7 16l5-5 4 3 5-8 M17 6h4v4',
  Science:'M9 3h6 M10 3v7L4 19a1 1 0 0 0 1 2h14a1 1 0 0 0 1-2l-6-9V3 M7 15h10',
  Podcasts:'M12 3a8 8 0 0 1 5 14 M12 3a8 8 0 0 0-5 14 M12 7a4 4 0 0 1 3 7 M12 7a4 4 0 0 0-3 7 M10 17a2 2 0 0 1 4 0l-1 5h-2z',
  General:'M3 6h7l2 2h9v12H3z',
  Classic:'M3 4h18v16H3z M8 4v16 M17 9l-3 3 3 3'
 };
 const alias={'Community Chat':'Chat Room','Current Affairs':'News','Mind Map':'Science','Grammar Practice':'Vocabulary','Conversation':'Chat Room','Flashcards':'History'};
 const route={home:'Home',youtube:'YouTube',history:'History',dashboard:'Dashboard',vocab:'Vocabulary',audio:'Audio','say-it-right':'Say it Right',reaction:'Reaction','mind-map':'Mind Map','current-affairs':'Current Affairs',conversation:'Conversation',grammar:'Grammar Practice',flashcards:'Flashcards'};
 function icon(key){
  const svg=document.createElementNS(NS,'svg');for(const [k,v] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.75','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',focusable:'false'}))svg.setAttribute(k,v);
  const p=document.createElementNS(NS,'path');p.setAttribute('d',paths[alias[key]||key]||paths.General);svg.append(p);return svg;
 }
 function decorate(sidebar){
  for(const row of sidebar.querySelectorAll('.hub-nav-item')){
   const glyph=row.querySelector('.hub-nav-icon');if(!glyph||glyph.dataset.hubVector==='1')continue;
   glyph.replaceChildren(icon(row.dataset.hubKey));glyph.dataset.hubVector='1';
  }
  const classic=sidebar.querySelector('.hub-plain');
  if(classic&&!classic.querySelector('.hub-footer-icon')){const mark=document.createElement('span');mark.className='hub-footer-icon';mark.append(icon('Classic'));classic.prepend(mark)}
  // Native history controls can retain an active flag after opening a video.
  // Use the application's existing hash route only when its matching row exists.
  const current=route[window.location.hash.slice(1)];
  const primary=[...sidebar.querySelectorAll('.hub-nav:not(.hub-category-nav) > .hub-nav-item')];
  if(current&&primary.some(row=>row.dataset.hubKey===current)){
   for(const row of primary){const yes=row.dataset.hubKey===current;row.classList.toggle('is-active',yes);row.setAttribute('aria-pressed',String(yes));if(yes)row.setAttribute('aria-current','page');else row.removeAttribute('aria-current')}
  }
 }
 function start(){
  const sidebar=document.getElementById('learningHubSidebar');if(!sidebar)return false;
  let queued=false;const schedule=()=>{if(!queued){queued=true;requestAnimationFrame(()=>{queued=false;decorate(sidebar)})}};
  decorate(sidebar);new MutationObserver(schedule).observe(sidebar,{childList:true,subtree:true});
  window.addEventListener('popstate',schedule);window.addEventListener('hashchange',schedule);document.addEventListener('click',schedule);
  return true;
 }
 if(!start()){const observer=new MutationObserver(()=>{if(start())observer.disconnect()});observer.observe(document.body,{childList:true})}
})();
