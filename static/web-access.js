/* Server-authoritative roles. UI checks improve UX; API middleware enforces access. */
(() => {
 'use strict';
 let state={role:'guest',public:false,name:'',accountKey:''};
 const $=id=>document.getElementById(id);
 const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e};
 const button=(text,fn)=>{const b=node('button',text);b.type='button';b.onclick=fn;return b};
 let membership=null, membershipDialog=null, membershipButton=null;
 const requestId=()=>crypto.randomUUID();
 async function socialButtons(container,link=false){
   try{
     const d=await json('/api/chat/social/providers');
     if(!Array.isArray(d.providers)||!d.providers.length||!container.isConnected)return;
     const group=node('div');group.style.display='grid';group.style.gap='8px';group.style.marginTop='12px';
     group.append(node('p',link?'Link another sign-in method to this account.':'Already a Speaky member? Sign in using your password first, then link Google or Facebook in Membership.'));
     const status=node('small','');status.setAttribute('role','status');
     for(const provider of d.providers){
       if(!['google','facebook'].includes(provider))continue;
       const b=button((link?'Link ':'Continue with ')+(provider==='google'?'Google':'Facebook'),async()=>{
         b.disabled=true;status.textContent='Connecting…';
         try{
           const result=await json('/api/chat/social/start',{provider,link});
           const u=new URL(result.url);
           if(u.origin!==(provider==='google'?'https://accounts.google.com':'https://www.facebook.com'))throw Error('Invalid sign-in URL');
           location.assign(u.href);
         }catch(e){b.disabled=false;status.textContent=e.message}
       });group.append(b);
     }
     group.append(status);container.append(group);
   }catch{}
 }
 function membershipLabel(){
   if(membershipButton)membershipButton.textContent=state.role==='admin'?'Admin · Unlimited':membership?((membership.premium?'Premium':'Free')+' · '+membership.credits+' Credits'):'Membership';
 }
 async function refreshMembership(){
   if(!isMember())return;
   membership=await json('/api/membership');membershipLabel();return membership;
 }
 async function showMembership(){
   if(state.role!=='member'||membershipDialog?.open)return;
   const dialog=node('dialog',undefined,'home-dialog admin-dialog'),body=node('div'),status=node('p','Loading membership…','home-status');
   membershipDialog=dialog;
   dialog.append(node('h2','Speaky Membership'),status,body,button('Close',()=>dialog.close()));
   dialog.addEventListener('close',()=>{dialog.remove();membershipDialog=null});
   document.body.append(dialog);dialog.showModal();
   try{
     const m=await refreshMembership();if(!dialog.open)return;
     status.textContent=(m.premium?'Premium':'Free')+' · '+m.credits+' usable AI credits';
     body.append(node('p','Free members can learn from saved lessons and join the community. Creating new AI lessons requires Premium credits. Video / podcast: 1 credit per started minute. Other AI requests: 1 credit.'));
     void socialButtons(body,true);
     body.append(node('h3','Payment sandbox'),node('p','TEST ONLY — no real money and no usable AI credits. Test balance: '+m.testCredits));
     if(m.testCheckout){
       for(const pack of m.testPackages){
         const id=requestId();
         const b=button('Test A$'+(pack.amount/100).toFixed(2)+' · '+pack.credits+' test credits',async()=>{
           b.disabled=true;
           try{const result=await json('/api/membership/checkout',{package:pack.id,request_id:id});const u=new URL(result.url);if(u.origin!=='https://checkout.stripe.com')throw Error('Invalid checkout URL');location.assign(u.href)}
           catch(e){status.textContent=e.message;b.disabled=false}
         });body.append(b);
       }
     }else body.append(node('p','Stripe sandbox is not configured. Contact the administrator for usable credits.'));
     body.append(node('h3','Recent credit transactions'));
     for(const t of m.transactions)body.append(node('p',(t.delta>0?'+':'')+t.delta+' '+(t.bucket==='test'?'TEST':'AI')+' · '+t.reason+' · '+new Date(t.created*1000).toLocaleString()));
   }catch(e){status.textContent=e.message}
 }
 function observeResponse(response){
   if(state.role==='member'){
     const credits=response.headers.get('X-Speaky-Credits');
     if(credits!==null&&/^\d+$/.test(credits)){membership={...membership,credits:Number(credits),premium:Number(credits)>0};membershipLabel()}
     if(response.status===402&&response.headers.get('X-Speaky-Premium-Required')==='1')void showMembership();
   }
   return response;
 }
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
   if(isMember()&&!membershipButton){membershipButton=button('Membership',showMembership);$('accountLabel').after(membershipButton);membershipLabel();if(state.role==='admin')membershipButton.disabled=true;else void refreshMembership().catch(()=>{});}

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
         const row=node('div',undefined,'admin-member-row'), info=node('div');info.append(node('strong',m.name),node('small',(m.suspended?'Suspended':'Active')+' · '+m.ai_today+' AI requests · '+(m.premium?'Premium':'Free')+' · '+m.credits+' credits'));
         const action=button(m.suspended?'Resume':'Suspend',async()=>{
           if(!confirm((m.suspended?'Resume':'Suspend')+' Web access for '+m.name+'?'))return;
           action.disabled=true;try{await json('/api/admin/member-status',{id:m.id,suspended:!m.suspended});await load()}catch(e){status.textContent=e.message;action.disabled=false}
         });
         const adjust=button('Adjust AI credits',async()=>{
           const raw=prompt('Credit change for '+m.name+' (e.g. 10 or -5):');if(raw===null)return;
           const delta=Number(raw);if(!Number.isInteger(delta)||delta===0||Math.abs(delta)>500){alert('Enter a non-zero integer between -500 and 500.');return}
           const reason=prompt('Reason for this adjustment:');if(!reason?.trim())return;
           if(!confirm('Apply '+delta+' usable AI credits to '+m.name+'?'))return;
           const body={id:m.id,request_id:requestId(),delta,reason:reason.trim()};
           adjust.disabled=true;try{await json('/api/admin/member-credits',body);await load()}catch(e){status.textContent=e.message+' — refresh the member list before retrying.';adjust.disabled=false}
         });
         const controls=node('div');controls.append(adjust,action);row.append(info,controls);list.append(row);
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
   changed(){if(state.public)location.reload()},
   adminPanel,showMembership,observeResponse,socialButtons};
})();
