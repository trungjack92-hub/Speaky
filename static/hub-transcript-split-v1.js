/* Only measure the sticky header; never relocate or recreate media. */
(()=>{
 'use strict';
 const host=document.getElementById('workspace');
 if(!host)return;
 const header=document.querySelector('body > header');
 const selector='body.speaky-hub-ui #workspace.hub-study-layout:not(.ll-layout):has(> .hub-study-creator > .youtube-clip-media > iframe#youtubePlayer):has(> #results > .result-panel > .youtube-transcript-list, > #results > .result-panel > div > .youtube-vocab-tools)';
 function measure(){
  const height=header?header.getBoundingClientRect().height:0;
  host.style.setProperty('--speaky-split-top',Math.ceil(height)+8+'px');
 }
 measure();
 if(header&&typeof ResizeObserver==='function')new ResizeObserver(measure).observe(header);
 window.addEventListener('resize',measure,{passive:true});
 host.addEventListener('click',event=>{
  const tab=event.target.closest?.('#results > .result-tabs > button');
  if(!tab)return;
  // The original tab handler runs first; wait for its layout to settle.
  requestAnimationFrame(()=>{
   if(!host.matches(selector)||!tab.classList.contains('active'))return;
   const media=host.querySelector('.youtube-clip-media');
   if(!media)return;
   const top=(header?.getBoundingClientRect().bottom||0)+8;
   // Bring the new two-column study area into view if reflow left it below the fold.
   const bounds=media.getBoundingClientRect(),tabBounds=tab.getBoundingClientRect();
   if(bounds.top>window.innerHeight-100||bounds.bottom<top||tabBounds.bottom<top){
     const nav=tab.parentElement;
     if(nav)window.scrollTo({top:Math.max(0,window.scrollY+nav.getBoundingClientRect().top-top),behavior:'instant'});
   }
  });
 });
})();
