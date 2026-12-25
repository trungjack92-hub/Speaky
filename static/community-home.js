/* Speaky's private Community Home pilot. No sample cards, no automatic publication. */
(() => {
 'use strict';
 const idPattern=/^[a-f0-9]{32}$/;
 const labels={YouTube:'YouTube / Listening',say:'Say It Right',reaction:'Reaction'};
 const topics=['General','Australian English','Workplace'];
 let key='speaky.community.bookmarks.v1';
 const allowed=()=>window.SpeakyAuth?.require()??true;
 const guest=()=>window.SpeakyAuth?.role()==='guest';
 let bridge={}, current=null, pendingPublish=false, filter='For you', chatHidden=false, shellReady=false;
 const $=id=>document.getElementById(id);
 const n=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e};
 const btn=(text,cls,fn)=>{const b=n('button',cls,text);b.type='button';b.onclick=fn;return b};
 const t=(en,vi)=>document.documentElement.lang==='vi'?vi:en;
 const loadSaved=()=>{try{const x=JSON.parse(localStorage.getItem(key)||'[]');return new Set(Array.isArray(x)?x.filter(v=>typeof v==='string'&&idPattern.test(v)):[])}catch{return new Set()}};
 let bookmarks=loadSaved();
 function saveBookmarks(){try{localStorage.setItem(key,JSON.stringify([...bookmarks]))}catch{}}
 async function api(path,body,signal){
   const r=await fetch(path,{credentials:'same-origin',cache:'no-store',signal,...(body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})});
   let d;try{d=await r.json()}catch{throw Error('Unexpected server response')}
   if(!r.ok)throw Error(typeof d.detail==='string'?d.detail:'Request failed ('+r.status+')');return d;
 }
 function link(id){return new URL('/?lesson='+encodeURIComponent(id),location.origin).href}
 function closeLink(){if(new URLSearchParams(location.search).has('lesson'))history.replaceState(history.state,'',location.pathname+location.hash)}
 function live(v){return current===v&&v.root.isConnected}
 async function open(v,id){
   if(!idPattern.test(id)||!live(v)||v.opening||!allowed())return;
   v.opening=true;v.status.textContent=t('Opening saved lesson…','Đang mở bài học…');
   try{
     const lesson=await api('/api/community/open',{id},v.controller.signal);
     if(live(v)){closeLink();bridge.open(lesson,lesson.data?.history_id||id)}
   }catch(e){if(live(v)){v.status.textContent=e.message;closeLink()}}
   finally{v.opening=false}
 }
 function duration(v){return Number.isInteger(v)&&v>0?Math.floor(v/60)+':'+String(v%60).padStart(2,'0'):''}
 function draw(v){
   if(!live(v))return;
   v.grid.replaceChildren();
   for(const button of v.filters.children){button.classList.toggle('active',button.dataset.filter===filter);button.setAttribute('aria-pressed',String(button.dataset.filter===filter))}
   const q=($('homeSearch').value||'').trim().toLocaleLowerCase();
   const items=v.items.filter(x=>(!q||[x.title,x.author,x.topic,labels[x.kind]].join(' ').toLocaleLowerCase().includes(q))&&
     (filter==='Saved'?bookmarks.has(x.id):topics.includes(filter)?x.topic===filter:true));
   items.sort((a,b)=>filter==='Popular'?b.opens-a.opens||b.published-a.published:b.published-a.published);
   if(!items.length){
     const empty=n('div','home-empty');
     if(v.loading)empty.append(n('strong','','Loading lessons…'));
     else if(v.failed)empty.append(n('strong','','Could not load lessons'),btn('Retry','home-action',()=>load(v)));
     else if(!v.items.length&&guest())empty.append(n('strong','','No published lessons yet'),n('p','','New community lessons will appear here.'));
     else if(!v.items.length)empty.append(n('strong','',t('No published lessons yet','Chưa có bài học được đăng')),n('p','',t('Publish a saved lesson to start your community feed. Your learning history stays private until you choose to share.','Đăng một bài học đã lưu để bắt đầu. Lịch sử học không tự động được chia sẻ.')),btn(t('Publish a saved lesson','Đăng bài học đã lưu'),'home-primary',()=>publishDialog(v)));
     else empty.append(n('strong','',t('No matching lessons','Không có bài học phù hợp')),btn('Clear filters','home-action',()=>{filter='For you';$('homeSearch').value='';draw(v)}));
     v.grid.append(empty);return;
   }
   const visible=items.slice(0,v.visible);
   for(const item of visible){
     const card=n('article','home-lesson-card');
     const cover=btn('','home-cover home-cover-'+item.kind,()=>open(v,item.id));cover.setAttribute('aria-label','Open '+item.title);
     const fallback=n('span','home-cover-fallback');
     // An honest cover for lessons without video thumbnails, not unrelated demo photos.
     fallback.append(n('span','home-cover-symbol',item.kind==='YouTube'?'▶':item.kind==='say'?'Aa':'↗'),n('span','home-cover-type',labels[item.kind]||'Lesson'));
     cover.append(fallback);
     if(item.kind==='YouTube'&&typeof item.youtube_id==='string'&&/^[a-zA-Z0-9_-]{11}$/.test(item.youtube_id)){
       const img=n('img','home-thumbnail');img.alt='';img.loading='lazy';img.referrerPolicy='no-referrer';
       img.onerror=()=>img.remove();img.src='https://i.ytimg.com/vi/'+item.youtube_id+'/hqdefault.jpg';cover.append(img);
     }
     const length=duration(item.duration);if(length)cover.append(n('span','home-length',length));
     const info=n('div','home-card-info'),title=btn(item.title,'home-card-title',()=>open(v,item.id));
     title.title=item.title;
     const meta=n('div','home-card-meta',(labels[item.kind]||item.kind)+(item.status==='pending'?' · Pending review':''));
     const bottom=n('div','home-card-bottom'),owner=n('span','home-author',item.author),actions=n('div','home-card-actions');
     const mark=btn(bookmarks.has(item.id)?'★':'☆','home-icon-btn',()=>{
       if(!allowed())return;
       bookmarks.has(item.id)?bookmarks.delete(item.id):bookmarks.add(item.id);saveBookmarks();draw(v);
     });mark.setAttribute('aria-label',bookmarks.has(item.id)?'Remove bookmark':'Save bookmark');mark.setAttribute('aria-pressed',String(bookmarks.has(item.id)));mark.title='Bookmark';
     const share=btn('↗','home-icon-btn',async()=>{
       if(!allowed())return;
       const message=item.title+'\n'+link(item.id);
       if(chatHidden)toggleChat();
       if(window.SpeakyChatRoom?.prepareShare?.(message)){v.status.textContent='Lesson added to chat draft. Press Send to share.';return}
       try{await navigator.clipboard.writeText(link(item.id));v.status.textContent='Lesson link copied.'}catch{v.status.textContent=link(item.id)}
     });share.setAttribute('aria-label','Share lesson');share.title='Share lesson';
     const unpublish=btn('⋯','home-icon-btn',async()=>{
       if(!confirm('Remove this lesson from Community Feed? It will remain in History.'))return;
       unpublish.disabled=true;
       try{await api('/api/community/unpublish',{id:item.id});if(live(v)){v.status.textContent='Unpublished. Your lesson is still in History.';await load(v)}}
       catch(e){if(live(v)){v.status.textContent=e.message;unpublish.disabled=false}}
     });unpublish.setAttribute('aria-label','Unpublish '+item.title);unpublish.title='Unpublish';
     actions.append(mark,share);
     if(item.can_manage??!guest())actions.append(unpublish);
     if(item.can_approve)actions.append(btn('Approve','home-action',async()=>{
       if(!confirm('Approve this lesson for the public catalogue? Review its content first.'))return;
       try{await api('/api/community/approve',{id:item.id});await load(v);v.status.textContent='Lesson approved.'}catch(e){v.status.textContent=e.message}
     }));bottom.append(owner,actions);info.append(title,meta,bottom);card.append(cover,info);v.grid.append(card);
   }
   if(visible.length<items.length)v.grid.append(btn('Show more lessons','home-more',()=>{v.visible+=24;draw(v)}));
 }
 async function load(v){
   v.loading=true;v.failed=false;draw(v);
   try{const d=await api('/api/community/feed',undefined,v.controller.signal);if(live(v)){v.items=(Array.isArray(d.items)?d.items:[]).filter(x=>x&&idPattern.test(x.id)&&Object.hasOwn(labels,x.kind));v.status.textContent=''}}
   catch(e){if(live(v)){v.failed=true;v.status.textContent=e.message}}
   finally{if(live(v)){v.loading=false;draw(v)}}
 }
 // The sidebar is a permanent sibling of #workspace; never destroy its session on navigation.
 function toggleChat(){
   chatHidden=!chatHidden;
   $('speakyShell').classList.toggle('speaky-chat-collapsed',chatHidden);
   const toggle=$('communityChatToggle');
   toggle.textContent=chatHidden?'＋':'−';toggle.setAttribute('aria-expanded',String(!chatHidden));
   toggle.setAttribute('aria-label',chatHidden?'Expand community chat':'Collapse community chat');
   $('communityChatHost').hidden=chatHidden;
   window.SpeakyChatRoom.setVisible(!chatHidden);
 }
 async function publishDialog(v,preset=null){
   const fromHistory=!!preset;
   const active=()=>fromHistory?v.root.isConnected:live(v);
   if(!active()||v.dialog?.isConnected||!allowed())return;
   const dialog=n('dialog','home-dialog'),form=n('form','home-publish-form');v.dialog=dialog;
   const title=n('h2','','Publish a saved lesson'),close=btn('×','home-icon-btn',()=>dialog.close());close.setAttribute('aria-label','Close');
   const heading=n('div','home-dialog-heading');heading.append(title,close);
   const notice=n('p','',window.SpeakyAuth?.public()?'Your lesson title and thumbnail will be public after approval. Signed-in learners can open and save the whole lesson. Do not publish private information or content you do not have permission to share.':'Select a saved lesson to share within this private Speaky website. Review its contents first.');
   const search=n('input');search.type='search';search.placeholder='Search saved lessons';search.setAttribute('aria-label','Search saved lessons');
   const lessonLabel=n('label','','Lesson'),select=n('select');select.required=true;lessonLabel.append(select);
   const topicLabel=n('label','','Topic'),topic=n('select');for(const name of topics){const o=n('option','',name);o.value=name;topic.append(o)}topicLabel.append(topic);
   const consentLabel=n('label','home-publish-consent'),consent=n('input');consent.type='checkbox';consent.required=true;
   consentLabel.append(consent,n('span','','I have reviewed this lesson and want to share it with the community.'));
   const status=n('p','home-dialog-status','Loading history…');status.setAttribute('role','status');
   const submit=n('button','home-primary','Publish lesson');submit.type='submit';submit.disabled=true;
   form.append(heading,notice,search,lessonLabel,topicLabel,consentLabel,status,submit);dialog.append(form);v.root.append(dialog);
   if(fromHistory){search.hidden=true;select.disabled=true;}
   dialog.addEventListener('close',()=>{dialog.remove();v.dialog=null});
   dialog.showModal();
   let rows=[];
   function options(){const choice=select.value;select.replaceChildren();const placeholder=n('option','','Choose a lesson');placeholder.value='';select.append(placeholder);
     for(const x of rows.filter(x=>String(x.title).toLocaleLowerCase().includes(search.value.toLocaleLowerCase()))){const o=n('option','',x.title+' · '+labels[x.kind]);o.value=x.id;select.append(o)}
     if([...select.options].some(o=>o.value===choice))select.value=choice;
   }
   search.oninput=options;
   try{const d=fromHistory?[preset]:await api('/api/history',undefined,v.controller.signal);if(!active()||!dialog.isConnected)return;
     rows=d.filter(x=>x&&idPattern.test(x.id)&&Object.hasOwn(labels,x.kind));options();if(fromHistory)select.value=preset.id;status.textContent=rows.length?(preset?.titleUnavailable?t('Original title unavailable. The saved title will be used.','Chưa lấy được tên gốc. Bài sẽ dùng tên đã lưu.'):''):'No eligible saved lessons. Create one first.';submit.disabled=!rows.length
   }catch(e){status.textContent=e.message}
   form.onsubmit=async e=>{
     e.preventDefault();if(submit.disabled||!idPattern.test(select.value)||!consent.checked)return;
     submit.disabled=true;status.textContent='Publishing…';
     try{
       const result=await api('/api/community/publish',{id:select.value,topic:topic.value});
       if(active()){
         filter='For you';$('homeSearch').value='';
         if(fromHistory){
           status.textContent=result.status==='pending'?t('Submitted for admin review.','Đã gửi để admin duyệt.'):t('Published to Home.','Đã đăng lên Home.');
           submit.hidden=true;
           const view=btn(t('View Home','Xem Home'),'home-primary',()=>{dialog.close();bridge.navigate('Home')});form.append(view);
         }else{dialog.close();await load(v);if(result.status==='pending')v.status.textContent='Submitted for admin review.'}
       }
     }
     catch(err){status.textContent=err.message;submit.disabled=false}
   };
 }
 function mount(host,locale){
   const root=n('div','home-feed');
   const header=n('div','home-feed-heading'),title=n('h1','home-title','Community lessons'),publish=btn('Publish lesson','home-action',()=>publishDialog(v));
   header.append(title);if(!guest())header.append(publish);
   const filters=n('div','home-filters'),status=n('p','home-status'),grid=n('div','home-grid');
   status.setAttribute('role','status');
   root.append(header,filters,status,grid);host.replaceChildren(root);
   const v={root,grid,filters,status,locale,items:[],visible:24,loading:true,failed:false,controller:new AbortController()};current=v;
   for(const name of ['For you','Latest','Popular','Australian English','Workplace','Saved']){const b=btn(name,'home-filter',()=>{filter=name;v.visible=24;draw(v)});b.dataset.filter=name;filters.append(b)}
   $('homeSearch').oninput=()=>{v.visible=24;draw(v)};
   load(v);
   if(pendingPublish){pendingPublish=false;publishDialog(v)}
 }
 function dispose(){if(!current)return;current.controller.abort();if(current.dialog?.open)current.dialog.close();current=null;$('homeSearch').oninput=null}
 function setup(callbacks){
   bridge=callbacks;if(shellReady)return;shellReady=true;
   if(window.SpeakyAuth?.public()&&window.SpeakyAuth.role()!=='admin'){key+='.'+window.SpeakyAuth.accountKey();bookmarks=loadSaved()}
   $('communityChatToggle').onclick=toggleChat;
   window.SpeakyChatRoom.mount($('communityChatHost'),document.documentElement.lang);
   // Search remains in the same place across modes; Enter searches Home without refreshing.
   $('homeSearch').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();if(!current)bridge.navigate('Home');else draw(current)}});
   const logo=document.querySelector('body > header .logo');
   logo?.addEventListener('click',e=>{if(e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;e.preventDefault();bridge.navigate('Home')});
   const actions=$('createActions');actions.replaceChildren();
   for(const [title,target] of [['YouTube / Podcast','YouTube'],['Say It Right','Say it Right'],['Reaction','Reaction'],['Audio (existing tool)','Audio'],['Mind Map (existing tool)','Mind Map'],['Current Affairs','Current Affairs']]){
     actions.append(btn(title,'home-create-item',()=>{if(bridge.navigate(target))$('createMenu').open=false}));
   }
   actions.append(btn('Publish saved lesson','home-create-item',()=>{
     $('createMenu').open=false;
     if(current)publishDialog(current);
     else {pendingPublish=true;if(!bridge.navigate('Home'))pendingPublish=false}
   }));
   document.addEventListener('pointerdown',e=>{if($('createMenu').open&&!$('createMenu').contains(e.target))$('createMenu').open=false});
   document.addEventListener('keydown',e=>{if(e.key==='Escape')$('createMenu').open=false});
 }
 window.SpeakyCommunityHome={setup,mount,dispose,publishFromHistory(panel,lesson){
   if(!panel?.isConnected||!lesson||lesson.kind!=='YouTube'||panel.querySelector('dialog[open]'))return;
   return publishDialog({root:panel},lesson);
 },focusChatLogin(){
   if(chatHidden)toggleChat();
   const host=$('communityChatHost');host?.scrollIntoView?.({block:'nearest',behavior:'smooth'});
   window.SpeakyChatRoom?.requestLogin?.();
   host?.querySelector('input')?.focus();
 },openPublished(id){if(!idPattern.test(id))return;if(!current&&!bridge.navigate('Home'))return;if(current)open(current,id)},openLinkedLesson(){const id=new URLSearchParams(location.search).get('lesson');if(id&&idPattern.test(id)&&current)open(current,id)}};
})();
