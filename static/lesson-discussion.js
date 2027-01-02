/* Persistent section beneath the learning panel. Never a result tab. */
(() => {
 'use strict';
 const valid=id=>typeof id==='string'&&/^[a-f0-9]{32}$/.test(id);
 const n=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e};
 const btn=(text,fn,cls='ld-action')=>{const b=n('button',cls,text);b.type='button';b.onclick=fn;return b};
 const t=(en,vi)=>document.documentElement.lang==='vi'?vi:en;
 const member=()=>['member','admin'].includes(window.SpeakyAuth?.role());
 const uid=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
 async function api(path,body){
   const r=await fetch('/api/discussion/'+path,{credentials:'same-origin',cache:'no-store',...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
   const data=await r.json();if(!r.ok)throw Object.assign(Error(typeof data.detail==='string'?data.detail:'Discussion unavailable ('+r.status+')'),{status:r.status});return data;
 }
 function explain(text){
   if(!window.SpeakyAuth?.require())return;
   const panel=document.querySelector('#ask-ai-root .ask-panel'),launch=document.querySelector('#ask-ai-root .ask-launch'),input=panel?.querySelector('textarea');
   if(!panel||!launch||!input)return;
   if(input.value.trim()&&!confirm(t('Replace your current Ask AI draft?','Thay bản nháp Ask AI hiện tại?')))return;
   if(panel.hidden)launch.click();
   const context=panel.querySelector('.ask-context input');if(context)context.checked=false;
   input.value=t('Explain the natural English expressions in this comment: ','Giải thích các cách diễn đạt tiếng Anh tự nhiên trong bình luận này: ')+text;
   input.focus();
 }
 function mount(host,{localId,publicationId}={}){
   if(!host||!window.SpeakyAuth?.public())return;
   const old=host.querySelector(':scope > .lesson-discussion');if(old)old.remove();
   const root=n('section','lesson-discussion');root.dataset.localId=localId||'';const head=n('header','ld-heading'),title=n('h3','','Discussion'),count=n('span','ld-count','');
   const sort=n('select','ld-sort');sort.setAttribute('aria-label',t('Sort comments','Sắp xếp bình luận'));
   for(const [value,label] of [['top',t('Top','Hữu ích nhất')],['new',t('Newest','Mới nhất')]]){const o=n('option','',label);o.value=value;sort.append(o)}
   const reload=btn(t('Refresh','Làm mới'),()=>load(),'ld-action ld-refresh');
   head.append(title,count,sort,reload);
   const composer=n('form','ld-composer'),replyLine=n('div','ld-replying'),field=n('textarea','ld-field');
   field.rows=2;field.maxLength=2000;field.placeholder=t('Share your thoughts in English…','Chia sẻ suy nghĩ của bạn bằng tiếng Anh…');field.setAttribute('aria-label',field.placeholder);
   const submit=n('button','ld-post',t('Post','Đăng'));submit.type='submit';
   const inputRow=n('div','ld-input-row');inputRow.append(field,submit);composer.append(replyLine,inputRow);replyLine.hidden=true;
   const notice=n('p','ld-status','');notice.setAttribute('role','status');
   const list=n('div','ld-comments');root.append(head,composer,notice,list);host.append(root);
   let id=valid(publicationId)?publicationId:null,comments=[],reply=null,busy=false,loading=false,canPost=false,postKey=null;
   const live=()=>root.isConnected;
   function controls(){
     composer.hidden=!id;
     field.readOnly=!canPost;
     submit.disabled=busy;
     submit.textContent=canPost?t('Post','Đăng'):member()?t('Connect','Kết nối'):t('Sign in','Đăng nhập');
     if(!canPost)field.placeholder=member()?t('Connect your community account to participate','Kết nối tài khoản cộng đồng để tham gia'):t('Sign in to join this discussion','Đăng nhập để tham gia thảo luận');
     else field.placeholder=t('Share your thoughts in English…','Chia sẻ suy nghĩ của bạn bằng tiếng Anh…');
   }
   function join(){
     if(member())window.SpeakyCommunityHome?.focusChatLogin?.();
     else window.SpeakyAuth?.require();
   }
   field.onclick=()=>{if(!canPost)join()};
   function setReply(comment){
     if(!canPost){join();return}
     reply=comment;postKey=null;replyLine.hidden=!reply;replyLine.replaceChildren();
     if(reply)replyLine.append(n('span','',t('Replying to ','Trả lời ')+ (reply.isAdmin?'Admin':reply.name)),btn('×',()=>setReply(null)));
     if(reply)field.focus();
   }
   function draw(){
     list.replaceChildren();count.textContent='· '+comments.filter(x=>!x.deleted).length+' '+t('comments','bình luận');
     if(!comments.length){list.append(n('p','ld-empty',t('No comments yet. Start the conversation.','Chưa có bình luận. Hãy bắt đầu cuộc thảo luận.')));return}
     const byId=new Map(comments.map(x=>[x.id,x])),children=new Map();
     for(const c of comments){
       const parent=byId.has(c.parent)&&c.parent!==c.id?c.parent:null;
       if(!children.has(parent))children.set(parent,[]);children.get(parent).push(c);
     }
     const sorted=rows=>[...rows].sort((a,b)=>sort.value==='top'?(b.helpful-a.helpful||b.created-a.created):b.created-a.created);
     const seen=new Set();
     function branch(c,container,depth){
       if(seen.has(c.id))return;seen.add(c.id);
       const row=n('article','ld-comment');if(depth)row.classList.add('ld-child');
       const info=n('div','ld-comment-byline');
       if(c.deleted)info.append(n('span','ld-deleted',t('Deleted comment','Bình luận đã xóa')));
       else {
         const avatar=n('span','ld-avatar',String(c.isAdmin?'A':c.name||'?').slice(0,1).toUpperCase());avatar.setAttribute('aria-hidden','true');info.append(avatar);
         const plate=window.SpeakyChatRoom?.discussionNameplate?.(c.points,c.name,c.isAdmin);
         info.append(plate||n('strong','',c.isAdmin?'Admin':c.name));
         const date=n('time','ld-time',new Date(c.created*1000).toLocaleString(document.documentElement.lang==='vi'?'vi-VN':'en-AU',{dateStyle:'medium',timeStyle:'short'}));date.dateTime=new Date(c.created*1000).toISOString();info.append(date);
       }
       row.append(info);
       if(!c.deleted){
         row.append(n('p','ld-text',c.text));
         const actions=n('div','ld-actions'),help=btn('👍 '+t('Helpful','Hữu ích')+' ('+c.helpful+')',()=>canPost?mutate({action:'helpful',id:c.id}):join());
         help.disabled=!!c.own||!!c.voted;help.setAttribute('aria-pressed',String(!!c.voted));help.title=t('+10 CP to the author, once per person','+10 CP cho tác giả, mỗi người một lần');
         actions.append(help,btn('↳ '+t('Reply','Trả lời'),()=>setReply(c))); if(document.querySelector('#ask-ai-root'))actions.append(btn(t('Explain English','Giải thích tiếng Anh'),()=>explain(c.text)));
         if(c.canDelete)actions.append(btn(t('Delete','Xóa'),()=>{if(confirm(t('Delete this comment?','Xóa bình luận này?')))mutate({action:'delete',id:c.id})}));
         row.append(actions);
       }
       container.append(row);
       // Cap visual indent to three levels; retain all deeper replies.
       const replies=children.get(c.id)||[];
       if(replies.length){
         const nested=n('div',depth<2?'ld-thread':'ld-thread ld-flat');row.append(nested);
         for(const child of [...replies].sort((a,b)=>a.created-b.created))branch(child,nested,depth+1);
       }
     }
     for(const c of sorted(children.get(null)||[]))branch(c,list,0);
     for(const c of comments)if(!seen.has(c.id))branch(c,list,0);
   }
   async function load(){
     if(loading||!live())return;loading=true;reload.disabled=true;
     try{
       if(valid(localId)&&!id){const d=await api('local/'+localId);if(!live())return;id=valid(d.publication)?d.publication:null;}
       controls();
       if(!id){notice.textContent=t('Publish this lesson to Home to open its discussion. Member publications must be approved first.','Đăng bài học lên Home để mở thảo luận. Bài của thành viên cần được duyệt.');return}
       const data=await api('thread/'+id);if(!live())return;
       comments=Array.isArray(data.items)?data.items:[];canPost=member()&&data.canPost===true;
       notice.textContent='';controls();draw();
     }catch(e){if(live()){if(e.status===404){id=null;canPost=false;comments=[];list.replaceChildren();count.textContent="";}notice.textContent=e.message;controls()}}
     finally{loading=false;reload.disabled=false}
   }
   async function mutate(body){
     if(busy||!id)return false;busy=true;controls();
     try{await api('thread/'+id,body);if(live())await load();return true}
     catch(e){if(live())notice.textContent=e.message;return false}
     finally{busy=false;controls()}
   }
   composer.onsubmit=async e=>{
     e.preventDefault();if(!canPost){join();return}
     const text=field.value.trim();if(!text||busy)return;
     postKey??=uid();const key=postKey;
     field.disabled=true;
     if(await mutate({action:'post',id:key,text,parent:reply?.id||null})){field.value='';postKey=null;setReply(null)}
     field.disabled=false;
   };
   field.oninput=()=>{postKey=null};
   sort.onchange=draw;
   root.addEventListener('discussion-published',()=>{id=null;if(!loading)load();else setTimeout(()=>{if(live())load()},500)});
   controls();load();return root;
 }
 function preview(host,item){
   host.querySelector('.ld-preview')?.remove();
   const wrapper=n('section','ld-preview');
   const header=n('div','ld-preview-heading');header.append(n('h3','',item.title),btn('×',()=>wrapper.remove()));
   wrapper.append(header);host.append(wrapper);mount(wrapper,{publicationId:item.id});wrapper.scrollIntoView({block:'start',behavior:'smooth'});
 }
 window.SpeakyDiscussion={mount,preview,refresh(localId){
   const root=document.querySelector('#results > .lesson-discussion');
   if(root?.dataset.localId===localId)root.dispatchEvent(new Event('discussion-published'));
 }};
})();
