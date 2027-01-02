/* Speaky Learning Hub UI V1.0: presentation-only bridge to existing controls. */
(function () {
  'use strict';
  const d=document, body=d.body, header=body.querySelector(':scope > header');
  const modes=d.getElementById('modes'), workspace=d.getElementById('workspace');
  if(!body.classList.contains('speaky-app')||!header||!modes||!workspace||d.getElementById('learningHubSidebar'))return;
  const names={
    'Home':['Tổng quan','Overview','⌂'],
    'YouTube':['YouTube','YouTube','▶'],
    'Say it Right':['Say it Right','Say it Right','◈'],
    'Reaction':['Reaction','Reaction','◇'],
    'Audio':['Audio','Audio','♫'],
    'History':['Thư viện','Library','▤'],
    'Vocabulary':['Từ vựng','Vocabulary','▧'],
    'Dashboard':['Ôn luyện','Review','◷'],
    'Chat Room':['Chat Room','Chat Room','▱']
  };
  const order=['Home','History','Dashboard','YouTube','Say it Right','Vocabulary','Reaction','Audio','Chat Room'];
  const special=[['History','topHistory'],['Vocabulary','book'],['Dashboard','topDashboard']];
  const vi=()=>d.documentElement.lang.toLowerCase().startsWith('vi');
  const label=(key)=>names[key]?(names[key][vi()?0:1]):key;
  const node=(tag,cls,text)=>{const n=d.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
  const btn=(cls,text,handler)=>{const b=node('button',cls,text);b.type='button';if(handler)b.addEventListener('click',handler);return b;};
  const isMobile=()=>window.matchMedia('(max-width: 1040px)').matches;
  const getModes=()=>Array.from(modes.querySelectorAll('button[data-mode]')).filter(b=>b.dataset.mode);
  const sourceFor=key=>getModes().find(b=>b.dataset.mode===key)||d.getElementById(special.find(x=>x[0]===key)?.[1]||'');
  const active=b=>!!b&&(b.classList.contains('active')||b.getAttribute('aria-pressed')==='true');
  const blocked=b=>!b||b.disabled||b.hidden||b.getAttribute('aria-disabled')==='true';
  // The original controls stay mounted, retain IDs + handlers, and stay responsible for auth/busy state.
  function dispatch(key){
    const source=sourceFor(key);if(blocked(source))return false;source.click();return true;
  }
  let enabled=false, open=false, queued=false, categoryCache=[], pendingCategory='', pendingTimer=null, pendingChat=false, chatTimer=null;
  let lastNav='',lastCats='',lastLocale='';
  const sidebar=node('aside','hub-sidebar');sidebar.id='learningHubSidebar';sidebar.setAttribute('aria-label','Learning Hub');
  sidebar.inert=true;
  const logo=node('a','hub-brand');logo.href='/';
  const wordmark=node('img','hub-wordmark');
  wordmark.src='/bee-night.svg';
  wordmark.alt='FluenBee';
  wordmark.setAttribute('style','display:block;width:174px;max-width:100%;height:auto');
  logo.setAttribute('style','min-width:0');
  logo.append(wordmark);
  logo.addEventListener('click',e=>{if(sourceFor('Home')){e.preventDefault();dispatch('Home');setOpen(false);}});
  const close=btn('hub-close','×',()=>{setOpen(false);menu.focus();});close.setAttribute('aria-label','Close navigation');
  const brandRow=node('div','hub-brand-row');brandRow.append(logo,close);
  const navTitle=node('div','hub-nav-label','WORKSPACE');
  const nav=node('nav','hub-nav');nav.setAttribute('aria-label','Workspace');
  const catSection=node('section','hub-categories');catSection.hidden=true;
  const catTitle=node('div','hub-nav-label','CATEGORIES');const catNav=node('nav','hub-nav hub-category-nav');catNav.setAttribute('aria-label','Lesson categories');catSection.append(catTitle,catNav);
  const bottom=node('div','hub-sidebar-bottom');
  const old=btn('hub-plain',vi()?'Giao diện cũ':'Classic layout',()=>disable());bottom.append(old);
  sidebar.append(brandRow,navTitle,nav,catSection,bottom);
  const overlay=btn('hub-scrim','',()=>{setOpen(false);menu.focus();});overlay.setAttribute('aria-label','Close navigation');overlay.hidden=true;
  const menu=btn('hub-menu','☰',()=>{if(!enabled){enable();if(isMobile())setOpen(true);}else setOpen(!open);});
  menu.id='learningHubMenu';menu.setAttribute('aria-label','Open navigation');menu.setAttribute('aria-controls',sidebar.id);menu.setAttribute('aria-expanded','false');
  const modeLabel=node('span','hub-current-mode','Learning Hub');modeLabel.setAttribute('aria-live','polite');
  const headLeft=node('div','hub-header-left');headLeft.append(menu,modeLabel);
  // Only new DOM nodes are inserted. Never reparent the video, lesson, chat, ads or native navigation.
  body.insertBefore(sidebar,header);body.insertBefore(overlay,header);header.insertBefore(headLeft,header.firstChild);
  function setOpen(value){
    open=!!value&&enabled&&isMobile();
    body.classList.toggle('hub-nav-open',open);overlay.hidden=!open;
    sidebar.inert=!enabled||(isMobile()&&!open);
    menu.setAttribute('aria-expanded',String(open));
    menu.setAttribute('aria-label',enabled?(vi()?'Mở menu':'Open navigation'):'Learning Hub');
    if(open)close.focus();
  }
  function enable(){
    if(!getModes().length)return;
    enabled=true;body.classList.add('speaky-hub-ui');header.classList.add('hub-header');
    for(const [,id] of special)d.getElementById(id)?.classList.add('hub-original-control');
    refresh();setOpen(false);
  }
  function disable(){
    enabled=false;setOpen(false);body.classList.remove('speaky-hub-ui','hub-ready','hub-nav-open','hub-has-categories');header.classList.remove('hub-header');
    for(const [,id] of special)d.getElementById(id)?.classList.remove('hub-original-control');
    sidebar.inert=true;menu.textContent='Learning Hub';menu.setAttribute('aria-label','Learning Hub');menu.focus();
    clearTimeout(pendingTimer);pendingCategory='';clearTimeout(chatTimer);pendingChat=false;
  }
  function realCategories(){return Array.from(workspace.querySelectorAll('.home-categories button[data-filter]')).filter(x=>x.dataset.filter&&!x.hidden);}
  function requestCategory(key){
    const found=realCategories().find(x=>x.dataset.filter===key);
    if(found&&!blocked(found)){found.click();setOpen(false);return;}
    if(!dispatch('Home'))return;
    pendingCategory=key;clearTimeout(pendingTimer);pendingTimer=setTimeout(()=>{pendingCategory='';},2500);
    scheduled();
  }
  function revealChat(){
    const panel=d.getElementById('communitySidebar'), toggle=d.getElementById('communityChatToggle');
    if(!panel||panel.hidden)return false;
    // Existing toggle is the only action used to expand the chat.
    if(toggle&&toggle.getAttribute('aria-expanded')==='false'&&!blocked(toggle))toggle.click();
    panel.scrollIntoView({block:'nearest',behavior:'smooth'});return true;
  }
  function requestChat(){
    if(!body.classList.contains('community-home-page')){
      if(!dispatch('Home'))return;
      pendingChat=true;clearTimeout(chatTimer);chatTimer=setTimeout(()=>{pendingChat=false;},2500);scheduled();
    }else revealChat();
    setOpen(false);
  }
  function makeItem(key,icon,text,isActive,isBlocked,handler){
    const item=btn('hub-nav-item','',handler);item.dataset.hubKey=key;
    const glyph=node('span','hub-nav-icon',icon);glyph.setAttribute('aria-hidden','true');
    item.append(glyph,node('span','hub-nav-text',text));item.classList.toggle('is-active',isActive);
    item.setAttribute('aria-pressed',String(isActive));item.disabled=isBlocked;return item;
  }
  function refresh(){
    if(!enabled)return;
    const native=getModes();
    if(!native.length)return; // if native initialization fails, never hide originals
    if(!body.classList.contains('hub-ready'))body.classList.add('hub-ready');
    const keySet=new Set(native.map(x=>x.dataset.mode));
    special.forEach(([key,id])=>{const source=d.getElementById(id);if(source&&!source.hidden)keySet.add(key);});
    const keys=[...order.filter(k=>keySet.has(k)),...Array.from(keySet).filter(k=>!order.includes(k))];
    const current=keys.find(k=>active(sourceFor(k)));
    const real=realCategories();
    if(real.length)categoryCache=real.map(b=>({key:b.dataset.filter,text:b.textContent.trim()}));
    if(pendingCategory&&real.length){const t=real.find(b=>b.dataset.filter===pendingCategory);if(t&&!blocked(t)){pendingCategory='';clearTimeout(pendingTimer);t.click();setOpen(false);}}
    if(pendingChat&&body.classList.contains('community-home-page')){pendingChat=false;clearTimeout(chatTimer);revealChat();}
    const chat=d.getElementById('communitySidebar');
    const virtualChat=!!chat&&!keySet.has('Chat Room');
    // Rebuild only when native state/labels change (not on media time updates).
    const navSignature=JSON.stringify([vi(),current,keys.map(k=>[k,blocked(sourceFor(k)),active(sourceFor(k))]),virtualChat]);
    if(navSignature!==lastNav){
      const focused=nav.contains(d.activeElement)?d.activeElement?.dataset?.hubKey:'';
      nav.replaceChildren(...keys.map(k=>makeItem(k,names[k]?.[2]||'•',label(k),active(sourceFor(k)),blocked(sourceFor(k)),()=>{if(dispatch(k))setOpen(false);})));
      const clips=makeItem('Bee Clips','▷','Bee Clips',false,false,()=>location.assign('/bee-clips.html'));
      const context=makeItem('Bee Context','Aa','Bee Context',false,false,()=>location.assign('/bee-context.html'));
      nav.firstElementChild?.after(clips,context);
      if(virtualChat)nav.append(makeItem('Community Chat','▱',vi()?'Chat Room':'Chat Room',false,false,requestChat));
      if(focused)Array.from(nav.children).find(x=>x.dataset.hubKey===focused)?.focus();
      lastNav=navSignature;
    }
    const catSignature=JSON.stringify([vi(),categoryCache,real.map(x=>[x.dataset.filter,active(x),blocked(x)])]);
    if(catSignature!==lastCats){
      const focused=catNav.contains(d.activeElement)?d.activeElement?.dataset?.hubKey:'';
      catNav.replaceChildren(...categoryCache.map(c=>{
        const source=real.find(b=>b.dataset.filter===c.key);
        return makeItem(c.key,'·',c.text,active(source),source?blocked(source):blocked(sourceFor('Home')),()=>requestCategory(c.key));
      }));
      if(focused)Array.from(catNav.children).find(x=>x.dataset.hubKey===focused)?.focus();
      catSection.hidden=!categoryCache.length;
      lastCats=catSignature;
    }
    const hasCategories=!!real.length&&categoryCache.length===real.length;
    if(body.classList.contains('hub-has-categories')!==hasCategories)body.classList.toggle('hub-has-categories',hasCategories);
    const lang=vi()?'vi':'en';
    if(lastLocale!==lang){navTitle.textContent=vi()?'KHÔNG GIAN HỌC':'WORKSPACE';catTitle.textContent=vi()?'CHỦ ĐỀ':'CATEGORIES';old.textContent=vi()?'Giao diện cũ':'Classic layout';lastLocale=lang;}
    modeLabel.textContent=current?label(current):'Learning Hub';
    menu.textContent='☰';
  }
  function scheduled(){
    if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;if(!enabled){if(!body.classList.contains('hub-user-classic')&&getModes().length)enable();}else refresh();});
  }
  // Respect the explicitly chosen classic fallback until the user presses Learning Hub again.
  old.addEventListener('click',()=>body.classList.add('hub-user-classic'));
  menu.addEventListener('click',()=>{if(enabled)body.classList.remove('hub-user-classic');});
  // In-place changes by the original application remain the source of truth.
  const obs=new MutationObserver(scheduled);
  obs.observe(modes,{childList:true,subtree:true,attributes:true,attributeFilter:['class','aria-pressed','disabled','hidden','aria-disabled']});
  obs.observe(workspace,{childList:true,subtree:true,attributes:true,attributeFilter:['class','aria-pressed','disabled','hidden','aria-disabled']});
  for(const [,id] of special){const b=d.getElementById(id);if(b)obs.observe(b,{attributes:true,attributeFilter:['class','aria-pressed','disabled','hidden','aria-disabled']});}
  obs.observe(d.documentElement,{attributes:true,attributeFilter:['lang']});
  obs.observe(body,{attributes:true,attributeFilter:['class']});
  window.addEventListener('resize',()=>{if(enabled)setOpen(false);});
  d.addEventListener('keydown',e=>{if(e.key==='Escape'&&open){setOpen(false);menu.focus();}});
  if(getModes().length)enable();
})();
