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
     group.append(node('p',link?'Link another sign-in method to this account.':'Already a FluenBee member? Sign in using your password first, then link Google or Facebook in Membership.'));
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
 async function showProfile(editName=false){
   const dialog=node('dialog',undefined,'home-dialog member-profile');
   dialog.setAttribute('aria-label','My profile');
   const status=node('p','Loading profile…','home-status');
   status.setAttribute('role','status');
   const heading=node('div',undefined,'home-dialog-heading');
   heading.append(node('h2','My profile'),button('Close',()=>dialog.close()));
   dialog.append(heading,status);
   dialog.addEventListener('close',()=>dialog.remove());
   document.body.append(dialog);
   dialog.showModal();
   try{
     const profile=await json('/api/me/profile');
     if(!dialog.open)return;
     if(profile.accountKey!==state.accountKey)throw Error('Account changed. Reload before editing.');
     const intro=node('div',undefined,'profile-intro');
     const initial=node('strong'),name=node('b'),identity=node('div');
     function preview(nickname){
       name.textContent=nickname.trim()||profile.name;
       initial.textContent=Array.from(name.textContent)[0]?.toUpperCase()||'•';
     }
     preview(profile.name);
     identity.append(name);
     intro.append(initial,identity);
     const form=node('form'),fields={};
     function field(key,title,limit,tag='input'){
       const label=node('label',title),input=node(tag);
       if(tag==='select'){
         input.add(new Option('Not sure yet',''));
         for(const level of ['A1','A2','B1','B2','C1','C2'])input.add(new Option(level,level));
       }else input.maxLength=limit;
       input.value=profile[key];
       fields[key]=input;
       label.append(input);
       form.append(label);
     }
     field('name','Public display name / Tên công khai',30);
     fields.name.required=true;
     fields.name.minLength=2;
     form.append(node('small','Shown on your dashboard, chat history and comments. Other profile details stay private.'));
     if(profile.nickname && profile.nickname!==profile.name){
       form.append(button('Use my preferred name / Dùng tên riêng',()=>{
         fields.name.value=profile.nickname;
         fields.name.dispatchEvent(new Event('input',{bubbles:true}));
       }));
     }
     field('nickname','Private preferred name / Tên riêng',60);
     field('language','Native language',60);
     field('level','English level (CEFR)',0,'select');
     field('goal','Learning goal',160,'textarea');
     field('bio','About me',280,'textarea');
     fields.name.oninput=()=>preview(fields.name.value);
     const save=node('button','Save profile','profile-save');
     save.type='submit';
     form.append(save);
     form.oninput=()=>{status.textContent=''};
     form.onsubmit=async event=>{
       event.preventDefault();
       const data=Object.fromEntries(Object.entries(fields).map(([key,input])=>[key,input.value]));
       for(const input of form.elements)input.disabled=true;
       status.textContent='Saving…';
       try{
         const headers={'X-Speaky-Account':state.accountKey};
         const publicName=data.name.trim();
         delete data.name;
         const changed=publicName!==profile.name;
         if(changed){
           const result=await json('/api/chat/display-name',{name:publicName},headers);
           profile.name=result.name;
           fields.name.value=result.name;
           $('accountLabel').textContent=state.name=result.name;
         }
         const saved=await json('/api/me/profile',data,headers);
         saved.name=profile.name;
         for(const key in fields)fields[key].value=saved[key];
         preview(profile.name);
         state.name=profile.name;
         $('accountLabel').textContent=state.name;
         status.textContent='Profile saved.';
         if(changed)location.reload();
       }catch(error){status.textContent=error.message}
       finally{for(const input of form.elements)input.disabled=false}
     };
     status.textContent='';
     dialog.insertBefore(intro,status);

     dialog.insertBefore(form,status);
     if(editName===true){
       fields.name.focus();
       fields.name.select();
     }
   }catch(error){status.textContent=error.message}
 }
 async function showMembership(notice=""){
   if(state.role!=='member'||membershipDialog?.open)return;
   const dialog=node('dialog',undefined,'home-dialog admin-dialog'),body=node('div'),status=node('p','Loading membership…','home-status');
   membershipDialog=dialog;
   dialog.append(node('h2','FluenBee Membership'),status,body,button('Close',()=>dialog.close()));
   dialog.addEventListener('close',()=>{dialog.remove();membershipDialog=null});
   document.body.append(dialog);dialog.showModal();
   try{
     if(typeof notice==='string' && notice)body.append(node('p',notice,'home-status'));
     body.append(button('My profile',showProfile));
     const m=await refreshMembership();if(!dialog.open)return;
     status.textContent=(m.premium?'Premium':'Free')+' · '+m.credits+' usable AI credits';
     body.append(node('p','Free members can learn from saved lessons and join the community. Creating new AI lessons requires Premium credits. Video / podcast: 1 credit per started minute. Other AI requests: 1 credit.'));
     void socialButtons(body,true);
     const live=m.liveCheckout===true;
     if(live||m.testCheckout){
       body.append(node('h3',live?'Buy AI credits · Mua credits':'Stripe test mode'),
         node('p',live?'One-time payment in AUD. No subscription. Thanh toán một lần, không tự gia hạn.':
         'TEST ONLY · No real charge or usable credits. Test balance: '+m.testCredits));
       const offers=node('div');
       offers.style.cssText='display:grid;gap:10px;margin:16px 0';
       body.append(offers);
       for(const pack of m.packages){
         const id=requestId();
         const price='A$'+(pack.amount/100).toFixed(2);
         const b=button((live?'':'TEST · ')+pack.credits+' credits · '+price,async()=>{
           for(const item of offers.children)item.disabled=true;
           status.textContent='Opening Stripe Checkout…';
           try{
             const result=await json('/api/membership/checkout',{package:pack.id,request_id:id},
               {'X-Speaky-Account':state.accountKey,'X-Speaky-Mode':live?'live':'test'});
             const u=new URL(result.url);
             if(u.origin!=='https://checkout.stripe.com')throw Error('Invalid checkout URL');
             location.assign(u.href);
           }catch(e){
             status.textContent=e.message;
             for(const item of offers.children)item.disabled=false;
           }
         });
         b.style.padding='14px';
         offers.append(b);
       }
     }else body.append(node('p','Online payments are currently unavailable. Contact the administrator for credits.'));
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
   if(state.role==='member'){
     const label=$('accountLabel');
     const edit=button(state.name,()=>showProfile(true));
     edit.id=label.id;
     edit.className=label.className;
     edit.title='Edit display name / Đổi tên hiển thị';
     label.replaceWith(edit);
     edit.after(button('My profile',showProfile));
   }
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
 async function json(path,body,headers={}){
   const r=await fetch(path,{credentials:'same-origin',cache:'no-store',...(body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body)})});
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
 ready.then(async()=>{
   const url=new URL(location.href);
   const result=url.searchParams.get('membership'),key=url.searchParams.get('order');
   if(state.role!=='member'||!['success','cancel'].includes(result))return;
   let notice='Checkout cancelled. Thanh toán đã hủy.';
   if(result==='success'){
     if(!/^(live_)?[a-f0-9]{32}$/.test(key||''))return;
     notice='Payment pending. Check your balance before paying again.';
     try{
       const order=await json('/api/membership/orders/'+key,{});
       if(order.paid)notice=order.live?'Payment confirmed · Đã cộng credits.':'Test payment confirmed. No usable credits added.';
     }catch{notice='Unable to confirm payment. Check your balance before paying again.'}
   }
   url.searchParams.delete('membership');
   url.searchParams.delete('order');
   history.replaceState(history.state,'',url);
   await showMembership(notice);
 });
 window.SpeakyAuth={ready,role:()=>state.role,accountKey:()=>state.accountKey||state.role,public:()=>state.public,adminChatLinked:()=>state.adminChatLinked===true,
   require:requireMember,
   changed(){if(state.public)location.reload()},
   adminPanel,showMembership,observeResponse,socialButtons};
})();
