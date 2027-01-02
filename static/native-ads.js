/* FluenBee Native Ads V2.1 — Home, vocabulary and Listening Lab. */
(() => {
 'use strict';
 const topics=['General','Food & Drink','Travel','News','Sports','Music','Technology','Workplace','Australian English','Daily Life','Entertainment','Business','Science','Podcasts'];
 const topicVi=['Khác','Ẩm thực','Du lịch','Tin tức','Thể thao','Âm nhạc','Công nghệ','Công sở','Tiếng Anh Úc','Đời sống','Giải trí','Kinh doanh','Khoa học','Podcast'];
 const workspace=document.getElementById('workspace');if(!workspace)return;
 const role=()=>window.SpeakyAuth?.role?.()==='admin',vi=()=>document.getElementById('vi')?.classList.contains('active');
 const tr=(en,vn)=>vi()?vn:en;
 const el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n};
 const button=(txt,cls,fn)=>{const b=el('button',cls,txt);b.type='button';b.onclick=fn;return b};
 const storageKey='speaky.nativeAds.v2.cap',cap=3;let counts={};
 try{const d=JSON.parse(sessionStorage.getItem(storageKey)||'{}');if(d&&typeof d==='object')counts=d;}catch{}
 const count=id=>Number(counts[id])||0;
 const record=id=>{counts[id]=count(id)+1;try{sessionStorage.setItem(storageKey,JSON.stringify(counts));}catch{}};
 const randomId=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
 let campaigns=[],available=false,busy=false,queued=false,generation=0,viewCategory=null,assignments=new Map(),rotation=Math.floor(Math.random()*100000);
 const selectedCategory=()=>workspace.querySelector('.home-categories .home-filter.active')?.dataset.filter||'All';
 const plan=n=>{const out=[];for(let i=0;i<Math.min(4,Math.ceil(n/5));i++)out.push(Math.min(n,2+i*5));return out;};
 // On a selected category use exact matches before general ads, never ads from other categories.
 function candidates(list,category,used,countsFn){
  const allowed=list.filter(c=>!used.has(c.id)&&countsFn(c.id)<cap);
  const specific=category==='All'?allowed:allowed.filter(c=>c.categories.includes(category));
  const general=category==='All'?[]:allowed.filter(c=>!c.categories.length);
  const order=a=>a.slice().sort((a,b)=>countsFn(a.id)-countsFn(b.id)||a.id.localeCompare(b.id));
  const rotated=a=>{a=order(a);if(!a.length)return a;const min=countsFn(a[0].id),end=a.findIndex(c=>countsFn(c.id)>min),k=end<0?a.length:end,offset=rotation%k;return [...a.slice(offset,k),...a.slice(0,offset),...a.slice(k)];};
  return [...rotated(specific),...rotated(general)];
 }
 function send(a,event){
  if(role())return;
  fetch('/api/native-ads/event',{method:'POST',credentials:'same-origin',keepalive:true,headers:{'Content-Type':'application/json'},
   body:JSON.stringify({id:a.c.id,event,nonce:a.nonce,token:a.c.token})}).catch(()=>{});
 }
 const tracked=new Map();
 const observer=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
  for(const entry of entries){const t=tracked.get(entry.target);if(!t)continue;
   clearTimeout(t.timer);t.timer=null;
   if(entry.isIntersecting&&entry.intersectionRatio>=0.5&&!t.a.seen){
    t.timer=setTimeout(()=>{
     if(!entry.target.isConnected||document.visibilityState==='hidden'||t.a.seen)return;
     t.a.seen=true;if(!role()){record(t.a.c.id);send(t.a,'impression');}
     observer.unobserve(entry.target);tracked.delete(entry.target);
    },1000);
   }
  }
 },{threshold:[0,.5,1]}):null;
 function clean(){for(const [card,t] of tracked)if(!card.isConnected){clearTimeout(t.timer);observer?.unobserve(card);tracked.delete(card);}}
 function makeAd(a,key,area='home'){
  const c=a.c,card=el('article','speaky-native-ad '+(area==='home'?'native-ad-video':'native-ad-horizontal'));
  card.dataset.nativeAd=key;card.dataset.nativeAdArea=area;
  card.setAttribute('aria-label',tr('Advertisement','Quảng cáo'));
  const cover=el('div','native-ad-cover');
  const img=el('img','native-ad-image');img.src=c.image;img.alt='';img.loading='lazy';img.referrerPolicy='no-referrer';img.onerror=()=>{img.hidden=true;cover.classList.add('native-ad-fallback')};cover.append(img);
  const body=el('div','native-ad-body'),brand=el('div','native-ad-brand');
  brand.append(el('strong','',c.sponsor),el('span','native-ad-tag',c.house?tr('FluenBee promotion','Giới thiệu từ FluenBee'):tr('Sponsored','Được tài trợ')));
  const title=el('h3','native-ad-title',vi()?(c.title_vi||c.title):c.title);title.title=title.textContent;
  const desc=el('p','native-ad-description',vi()?(c.description_vi||c.description):c.description);
  const action=el('a','native-ad-cta',c.url==='#homeSearch'?tr('Explore lessons','Khám phá bài học'):tr('Learn more','Tìm hiểu thêm'));
  const homeSearch=c.url==='#homeSearch'&&area==='home';
  action.href=c.url==='#homeSearch'&&!homeSearch?'/':c.url;
  action.onclick=e=>{if(!a.clicked){a.clicked=true;send(a,'click');}if(homeSearch){e.preventDefault();document.getElementById('homeSearch')?.focus();}};
  if(!homeSearch){action.target='_blank';action.rel='noopener noreferrer sponsored';}
  const footer=el('div','native-ad-footer');footer.append(action);
  body.append(brand,title);if(desc.textContent)body.append(desc);body.append(footer);card.append(cover,body);
  if(observer&&!a.seen){tracked.set(card,{a,timer:null});observer.observe(card);}
  return card;
 }
 function place(grid){
  const organic=Array.from(grid.children).filter(n=>n.matches('.home-lesson-card')&&n.querySelector('.home-cover-YouTube'));
  const existing=Array.from(grid.children).filter(n=>n.hasAttribute('data-native-ad'));
  const blocked=Boolean(document.getElementById('homeSearch')?.value.trim())||Boolean(workspace.querySelector('.home-filter.active[data-filter="Saved"]'));
  const category=selectedCategory(), context=blocked?'blocked':category;
  if(context!==viewCategory){viewCategory=context;assignments=new Map();rotation++;}
  const wanted=[],used=new Set(),eligible=campaigns.filter(c=>category==='All'||!c.categories.length||c.categories.includes(category));
  for(const [i,pos] of (blocked?[]:plan(organic.length)).entries()){
   let a=assignments.get(i);
   const latest=a&&eligible.find(c=>c.id===a.c.id);
   if(latest&&!used.has(latest.id)){a.c=latest;}
   else {
    const c=candidates(eligible,category,used,role()?()=>0:count)[0];if(!c){assignments.delete(i);continue;}
    a={c,nonce:randomId(),seen:false,clicked:false};assignments.set(i,a);
   }
   used.add(a.c.id);
   // Exclude rotating analytics token, keeping already viewed cards stable across refreshes.
   const {token,...creative}=a.c;
   wanted.push({pos,a,key:JSON.stringify(creative)+'|'+vi()+'|'+a.nonce});
  }
  for(const old of existing)if(!wanted.some(w=>w.key===old.dataset.nativeAd))old.remove();
  for(const w of wanted){
   const previous=organic[w.pos-1];if(previous.nextElementSibling?.dataset.nativeAd===w.key)continue;
   for(const old of Array.from(grid.children))if(old.dataset.nativeAd===w.key)old.remove();
   previous.after(makeAd(w.a,w.key));
  }
 }
 // Lesson placements share the same V2 campaigns, cap, impression and click logic.
 // No lesson category is inferred: only general campaigns are eligible here.
 const lessonStates={vocabulary:{scope:null,slots:new Map()},listening:{scope:null,slots:new Map()}};
 const visible=n=>!n.closest('[hidden]');
 const vocabPlan=n=>Array.from({length:Math.max(0,Math.min(3,Math.floor(n/4)))},(_,i)=>(i+1)*4);
 function lessonChoices(list,existing,number,countsFn,create){
  const eligible=list.filter(c=>Array.isArray(c.categories)&&!c.categories.length);
  const wanted=[],used=new Set(),reserved=new Map();
  const effective=id=>countsFn(id)+(reserved.get(id)||0);
  for(let i=0;i<number;i++){
   let a=existing.get(i),latest=a&&eligible.find(c=>c.id===a.c.id);
   if(latest&&(a.seen||effective(latest.id)<cap)){a.c=latest;}
   else{
    // Prefer different campaigns; reuse only when the session cap still permits.
    const c=candidates(eligible,'All',used,effective)[0]||candidates(eligible,'All',new Set(),effective)[0];
    if(!c){existing.delete(i);wanted.push(null);continue;}
    a=create(c);existing.set(i,a);
   }
   used.add(a.c.id);
   // Reserve not-yet-visible cards so one view cannot exceed the session cap.
   if(!a.seen)reserved.set(a.c.id,(reserved.get(a.c.id)||0)+1);
   wanted.push(a);
  }
  for(const i of existing.keys())if(i>=number)existing.delete(i);
  return wanted;
 }
 function placeLesson(area,scope,anchors){
  const state=lessonStates[area];
  if(state.scope!==scope){state.scope=scope;state.slots=new Map();rotation++;}
  const selector='[data-native-ad-area="'+area+'"]';
  const previous=Array.from(workspace.querySelectorAll(selector));
  const choices=lessonChoices(campaigns,state.slots,anchors.length,role()?()=>0:count,c=>({c,nonce:randomId(),seen:false,clicked:false}));
  const wanted=anchors.map((anchor,i)=>{
   const a=choices[i];if(!a)return null;
   const {token,...creative}=a.c;
   return {anchor,a,key:area+'|'+JSON.stringify(creative)+'|'+vi()+'|'+a.nonce};
  }).filter(Boolean);
  for(const old of previous)if(!wanted.some(w=>w.key===old.dataset.nativeAd))old.remove();
  for(const w of wanted){
   if(w.anchor.nextElementSibling?.dataset.nativeAd===w.key)continue;
   for(const old of previous)if(old.dataset.nativeAd===w.key)old.remove();
   w.anchor.after(makeAd(w.a,w.key,area));
  }
 }
 function lessonPlacements(){
  // The original UI divides real cards across two sibling sections.
  // Count visible phrase cards across both, never headings or ad cards.
  const first=Array.from(workspace.querySelectorAll('.youtube-vocab-group')).find(visible);
  const vocabularyScope=first?.parentElement||null;
  const groups=vocabularyScope?Array.from(vocabularyScope.children).filter(n=>n.matches('.youtube-vocab-group')&&visible(n)):[];
  const words=groups.flatMap(group=>Array.from(group.children).filter(n=>n.matches('.youtube-vocab-card')&&visible(n)));
  placeLesson('vocabulary',vocabularyScope,vocabPlan(words.length).map(n=>words[n-1]));
  // Exactly one compact card OUTSIDE the Listening Lab root; the fixed exercise,
  // player, input blanks, paragraph, feedback and navigation remain untouched.
  const listening=Array.from(workspace.querySelectorAll('.ll-root')).find(n=>visible(n)&&n.querySelector('.ll-sentence'));
  placeLesson('listening',listening||null,listening?[listening]:[]);
 }
 function schedule(){if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;reconcile();});}
 function reconcile(){
  const grid=workspace.querySelector('.home-grid');if(grid)place(grid);else{viewCategory=null;assignments=new Map();}
  lessonPlacements();
  clean();
  const header=workspace.querySelector('.home-feed-heading');
  if(header){const old=header.querySelector('.native-ad-admin');if(!role())old?.remove();else if(available&&!old)header.append(button(tr('Manage ads','Quản lý quảng cáo'),'native-ad-admin',edit));}
 }
 async function load(path,opts={}){
  const r=await fetch(path,{credentials:'same-origin',cache:'no-store',...opts});
  const d=await r.json();if(!r.ok)throw Error(typeof d.detail==='string'?d.detail:'Request failed');return d;
 }
 async function refresh(){
  if(busy)return;busy=true;const version=generation;
  try{const d=await load('/api/native-ads');if(version===generation){campaigns=Array.isArray(d.campaigns)?d.campaigns:[];available=true;schedule();}}
  catch{if(version===generation){campaigns=[];schedule();}}finally{busy=false;}
 }
 const fresh=()=>({enabled:false,house:false,sponsor:'',title:'',title_vi:'',description:'',description_vi:'',image:'/native-ads-demo.webp',url:'',categories:[],start_date:'',end_date:''});
 async function edit(){
  if(!role()||document.querySelector('.native-ad-dialog'))return;
  const d=el('dialog','native-ad-dialog'),panel=el('div','native-ad-panel');
  const top=el('div','native-ad-dialog-actions');top.append(el('h2','','Native Ads V2.1'),button('×','native-ad-admin',()=>d.close()));
  const status=el('p','native-ad-status','Loading…');status.setAttribute('role','status');
  const list=el('div','native-ad-campaign-list'),editor=el('div','native-ad-editor');
  panel.append(top,status,list,editor);d.append(panel);document.body.append(d);d.addEventListener('close',()=>d.remove());d.showModal();
  let rows=[];
  function showList(data){
   rows=data.campaigns;list.replaceChildren(button(tr('+ New campaign','+ Tạo chiến dịch'),'native-ad-cta',()=>showForm(null)));
   for(const c of rows){
    const stats=c.impressions?((100*c.clicks/c.impressions).toFixed(1)+'%'):'—';
    const b=button(c.sponsor+' · '+(c.enabled?'On':'Off'),'native-ad-campaign',()=>showForm(c));
    b.append(el('small','',c.impressions+' impressions · '+c.clicks+' clicks · CTR '+stats));list.append(b);
   }
   status.textContent=tr('Analytics: last 30 days (estimated).','Thống kê 30 ngày gần nhất (ước tính).');
  }
  function showForm(current){
   const c=current||fresh(),form=el('form','native-ad-form'),fields={},cats=el('fieldset','native-ad-categories');
   editor.replaceChildren(form);form.append(el('h3','',current?current.sponsor:tr('New campaign','Chiến dịch mới')));
   const label=(name,input)=>{const l=el('label','',name);l.append(input);form.append(l);};
   for(const [key,name] of [['enabled','Enabled'],['house','FluenBee house promotion (not paid)']]){
    const input=el('input');input.type='checkbox';input.checked=c[key];fields[key]=input;label(name,input);
   }
   for(const [key,name] of [['sponsor','Advertiser'],['title','Headline (EN)'],['title_vi','Headline (VI)'],['description','Description (EN)'],['description_vi','Description (VI)'],['image','Image URL'],['url','Destination URL'],['start_date','Start date (Melbourne)'],['end_date','End date (inclusive)']]){
    const input=el('input');input.type=key.endsWith('_date')?'date':'text';input.value=c[key]||'';fields[key]=input;label(name,input);
   }
   cats.append(el('legend','','Categories — none selected = all'));
   for(const [i,topic] of topics.entries()){const l=el('label'),check=el('input');check.type='checkbox';check.value=topic;check.checked=c.categories.includes(topic);l.append(check,document.createTextNode(vi()?topicVi[i]:topic));cats.append(l);}
   form.append(cats);
   const msg=el('p','native-ad-status');msg.setAttribute('role','status');
   const save=el('button','native-ad-cta','Save');save.type='submit';form.append(msg,save);
   form.onsubmit=async e=>{
    e.preventDefault();save.disabled=true;msg.textContent='Saving…';
    const campaign={};for(const [key,input] of Object.entries(fields))campaign[key]=input.type==='checkbox'?input.checked:input.value;
    campaign.categories=Array.from(cats.querySelectorAll('input:checked'),n=>n.value);
    try{const data=await load('/api/admin/native-ads',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:current?.id||null,campaign})});
     generation++;campaigns=[];assignments=new Map();for(const state of Object.values(lessonStates))state.slots=new Map();schedule();showList(data);editor.replaceChildren();status.textContent='Saved';
     if(busy)setTimeout(refresh,1000);else refresh();
    }catch(err){msg.textContent=err.message;}finally{save.disabled=false;}
   };
  }
  try{showList(await load('/api/admin/native-ads'));}catch(err){status.textContent=err.message;}
 }
 new MutationObserver(schedule).observe(workspace,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']});
 document.getElementById('homeSearch')?.addEventListener('input',schedule);
 for(const id of ['vi','en'])document.getElementById(id)?.addEventListener('click',schedule);
 refresh();setInterval(()=>{if(workspace.querySelector('.home-grid,.youtube-vocab-group,.ll-root'))refresh();},60000);
 window.SpeakyNativeAds={plan,candidates,vocabPlan,lessonChoices};
})();
