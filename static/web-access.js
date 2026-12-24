/* Server-authoritative roles. UI checks improve UX; API middleware enforces access. */
(() => {
 'use strict';
 let state={role:'guest',public:false,name:'',accountKey:''};
 const $=id=>document.getElementById(id);
 const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e};
 const button=(text,fn)=>{const b=node('button',text);b.type='button';b.onclick=fn;return b};
 const isMember=()=>state.role==='member'||state.role==='admin';
 function apply(){
   $('accessSignIn').hidden=isMember();
   if(state.suspended){$('accessSignIn').textContent='Web access suspended';$('accessSignIn').title='Contact the site administrator to restore access.'}
   $('adminSignIn').hidden=isMember()||!state.public;
   $('accountLabel').hidden=!isMember();$('accountLabel').textContent=state.name||'';
   $('webLogout').hidden=!isMember();
   $('aiSettings').hidden=state.role!=='admin';
   $('adminControl').hidden=state.role!=='admin';
   document.body.classList.toggle('guest-mode',!isMember());
 }
 function requireMember(){
   if(isMember())return true;
   if(state.suspended){alert('This account is suspended on the Web. Contact the site administrator.');return false}
   window.SpeakyCommunityHome?.focusChatLogin?.();
   return false;
 }
 async function json(path,body){
   const r=await fetch(path,{credentials:'same-origin',cache:'no-store',...(body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})});
   let d;try{d=await r.json()}catch{throw Error('Unexpected response')}
   if(!r.ok)throw Error(typeof d.detail==='string'?d.detail:'Request failed');return d;
 }
 async function adminPanel(){
   if(state.role!=='admin')return;
   const dialog=node('dialog',undefined,'home-dialog admin-dialog'), title=node('h2','Admin control'), close=button('Close',()=>dialog.close()),status=node('p','Loading members…','home-status'),list=node('div',undefined,'admin-member-list');
   dialog.append(title,node('p','Web access and member management. Suspension stops Web learning/chat access; it does not delete the community account, CP or iOS data. Review and approve member publications from Home.'),status,list,close);
   dialog.addEventListener('close',()=>dialog.remove());document.body.append(dialog);dialog.showModal();
   async function load(){
     try{
       const d=await json('/api/admin/members');if(!dialog.open)return;
       status.textContent='Web members · '+d.members.length+' · AI requests today (UTC)';list.replaceChildren();
       for(const m of d.members){
         const row=node('div',undefined,'admin-member-row'), info=node('div');info.append(node('strong',m.name),node('small',(m.suspended?'Suspended':'Active')+' · '+m.ai_today+' AI requests'));
         const action=button(m.suspended?'Resume':'Suspend',async()=>{
           if(!confirm((m.suspended?'Resume':'Suspend')+' Web access for '+m.name+'?'))return;
           action.disabled=true;try{await json('/api/admin/member-status',{id:m.id,suspended:!m.suspended});await load()}catch(e){status.textContent=e.message;action.disabled=false}
         });row.append(info,action);list.append(row);
       }
       if(!d.members.length)list.append(node('p','No members have signed in to the public Web yet.'));
     }catch(e){status.textContent=e.message}
   }
   await load();
 }
 const ready=(async()=>{
   try{const d=await json('/api/auth/session');if(['guest','member','admin'].includes(d.role))state=d}
   catch{state={role:'guest',public:true,name:'',accountKey:''}}
   apply();return state;
 })();
 $('accessSignIn').onclick=requireMember;
 $('adminControl').onclick=adminPanel;
 window.SpeakyAuth={ready,role:()=>state.role,accountKey:()=>state.accountKey||state.role,public:()=>state.public,adminChatLinked:()=>state.adminChatLinked===true,
   require:requireMember,
   changed(){if(state.public&&state.role!=='admin')location.reload()},
   adminPanel};
})();
