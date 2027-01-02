/* FluenBee Web Chat Room — the Swift iOS API contract, through the same-origin Web proxy. */
(() => {
  'use strict';
  const ranks = [
    ['Explorer',0,'Explorer'],['Active Member',100,'ActiveMember'],['Contributor',500,'Contributor'],
    ['Mentor',1500,'Mentor'],['Ambassador',5000,'Ambassador'],['Legend',10000,'Legend']
  ];
  const reactions = {heart:['❤️','Heart'],thanks:['🙏','Thank you'],laugh:['😂','Laugh'],wow:['😮','Wow'],sad:['😢','Sad'],clap:['👏','Clap']};
  const draft = {name:null,text:'',reply:null,pending:null,sending:false};
  let active = null;
  const node = (tag, cls, content) => {
    const n = document.createElement(tag); if(cls) n.className=cls;
    if(content !== undefined) n.textContent=content; return n;
  };
  const makeButton = (label, cls, fn) => {
    const b=node('button',cls,label); b.type='button'; if(fn) b.addEventListener('click',fn); return b;
  };
  const iconPaths={
    users:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M22 21v-2a4 4 0 0 0-3-3.9M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M17 3.2a4 4 0 0 1 0 7.6',
    award:'M17 8a5 5 0 1 1-10 0 5 5 0 0 1 10 0M8 12l-2 9 6-3 6 3-2-9',
    like:'M7 10v11M7 10l4-7c2 0 3 2 2 4l-1 3h6c2 0 3 1 2.5 3l-1.5 6a2 2 0 0 1-2 2H7M3 10h4v11H3z',
    reply:'M9 10l-6 5 6 5M3 15h12a6 6 0 0 0 6-6V5'
  };
  function icon(name){
    const ns='http://www.w3.org/2000/svg', svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
    svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('class','cr-icon');svg.setAttribute('aria-hidden','true');
    path.setAttribute('d',iconPaths[name]);path.setAttribute('fill','none');path.setAttribute('stroke','currentColor');path.setAttribute('stroke-width','1.8');path.setAttribute('stroke-linecap','round');path.setAttribute('stroke-linejoin','round');svg.append(path);return svg;
  }
  const publicMode=()=>window.SpeakyAuth?.public?.()===true;
  const webAdmin=()=>window.SpeakyAuth?.role?.()==='admin';
  const linkedAdmin=()=>webAdmin()&&window.SpeakyAuth?.adminChatLinked?.()===true;
  const format=n=>new Intl.NumberFormat('en-AU').format(n);
  const rankFor=points=>Number.isInteger(points)&&points>=0 ? [...ranks].reverse().find(r=>points>=r[1]) : null;
  // Presentation alone is derived from the existing CP thresholds; no writes or new rank system.
  const nameplateTheme={Explorer:'explorer',ActiveMember:'active',Contributor:'contributor',Mentor:'mentor',Ambassador:'ambassador',Legend:'legend'};
  const MOTION_KEY='speaky.chat.nameplate.pause.v1';
  function readMotionPreference(){try{return localStorage.getItem(MOTION_KEY)==='1'}catch{return false}}
  function nameplate(rank, name, {size='',action=null,label='',admin=false}={}){
    if(admin)name='Admin';
    const theme=admin?'admin':nameplateTheme[rank?.[2]]||'unknown';
    const animated=['contributor','mentor','ambassador','legend','admin'].includes(theme);
    const cls='cr-np cr-np-'+theme+(size?' cr-np-'+size:'')+(animated?' cr-np-animated':'');
    const plate=action?makeButton('',cls,action):node('span',cls);
    const surface=node('span','cr-np-surface'),particles=node('span','cr-np-particles');
    surface.setAttribute('aria-hidden','true');particles.setAttribute('aria-hidden','true');
    if(theme==='ambassador'||theme==='legend'||theme==='admin')for(let i=0;i<5;i++)particles.append(node('i'));
    plate.append(surface,particles,node('span','cr-np-name',name||''));
    if(action)plate.setAttribute('aria-label',label||name);
    plate.title=name||'';
    return plate;
  }
  const storeReset=(name=null)=>{
    Object.assign(draft,{name,text:'',reply:null,pending:null,sending:false});
  };

  async function api(path, body, externalSignal) {
    const controller=new AbortController();
    const abort=()=>controller.abort();
    if (externalSignal?.aborted) abort(); else externalSignal?.addEventListener('abort',abort,{once:true});
    const timer=setTimeout(abort,20000);
    try {
      const response=await fetch(path==='auth-admin'?'/api/auth/admin-login':'/api/chat/'+path,{
        method:body===undefined?'GET':'POST',
        ...(body===undefined?{}:{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),
        credentials:'same-origin',cache:'no-store',signal:controller.signal
      });
      let data;
      try{data=await response.json()}catch{throw Object.assign(new Error('The community server returned an unexpected response.'),{status:response.status})}
      if(!response.ok) throw Object.assign(new Error(typeof data.detail==='string'?data.detail:'Check the details and try again.'),{status:response.status});
      return data;
    } catch(e) {
      if (e.name==='AbortError') throw new Error(externalSignal?.aborted?'Chat closed.':'Connection timed out. Please try again.');
      throw e;
    } finally {clearTimeout(timer);externalSignal?.removeEventListener('abort',abort)}
  }

  class View {
    constructor(host,locale){
      this.host=host; this.vi=locale==='vi'; this.controller=new AbortController(); this.closed=false; this.visible=true; this.sessionChecking=false;
      this.messages=[]; this.snapshot=''; this.connected=false; this.refreshing=null; this.scheduled=null;
      this.name=null; this.guest=false; this.authDialog=null;this.adminConnecting=false;this.bridgeError=''; this.pending=new Set(); this.confirmed=new Set(); this.panelSelection=null;
      this.motionPaused=readMotionPreference();
      this.onVisibility=()=>{this.root.classList.toggle('cr-np-page-hidden',document.hidden||!this.visible);this.syncMotion();if(!document.hidden&&this.visible&&(this.name||this.guest))this.refresh()};
      this.onOutside=e=>{if(this.menu&&!this.menu.contains(e.target)&&e.target!==this.menuAnchor&&!this.menuAnchor?.contains(e.target))this.closeMenu()};
      this.onEscape=e=>{if(e.key==='Escape'){if(this.menu)this.closeMenu(true);else if(this.panelSelection)this.closeRanks()}};
      this.onResize=()=>this.closeMenu();
      document.addEventListener('visibilitychange',this.onVisibility);
      document.addEventListener('pointerdown',this.onOutside);
      document.addEventListener('keydown',this.onEscape);
      window.addEventListener('resize',this.onResize);
      this.root=node('div','cr-root');
      this.root.classList.toggle('cr-np-paused',this.motionPaused);
      this.root.classList.toggle('cr-np-page-hidden',document.hidden);
      // Observe only animated nameplates. Paused/offscreen cards retain their static appearance.
      this.motionObserver=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
        for(const entry of entries)entry.target.classList.toggle('cr-np-offscreen',!entry.isIntersecting);
      }):null;
      host.replaceChildren(this.root);
      const heading=node('div','cr-heading');
      const titles=node('div'); titles.append(node('h1','cr-title','Community Chat'),node('p','cr-lead',this.t('Practise real English. Help each other grow.','Luyện tiếng Anh thực tế cùng cộng đồng.')));
      this.rankButton=makeButton('Community Ranks','cr-outline cr-ranks-button',()=>this.openRanks({name:this.name,own:true}));this.rankButton.prepend(icon('award'));
      heading.append(titles,this.rankButton);
      this.layout=node('div','cr-layout');
      this.root.append(heading,this.layout);
      this.layout.append(node('div','cr-loading',this.t('Connecting to Chat Room…','Đang kết nối Chat Room…')));
      this.checkSession();
    }
    t(en,vi){return this.vi?vi:en}
    live(){return !this.closed&&this.root.isConnected}
    dispose(){
      this.closed=true; clearTimeout(this.scheduled); this.controller.abort(); this.closeAuth(); this.closeMenu();this.motionObserver?.disconnect();
      document.removeEventListener('visibilitychange',this.onVisibility);
      document.removeEventListener('pointerdown',this.onOutside);
      document.removeEventListener('keydown',this.onEscape);
      window.removeEventListener('resize',this.onResize);
    }
    setVisible(visible){
      if(this.visible===visible)return;
      this.visible=visible;this.root.classList.toggle('cr-np-page-hidden',document.hidden||!visible);
      this.syncMotion();
      if(!visible){clearTimeout(this.scheduled);this.closeMenu();return}
      if(this.name||this.guest){this.refresh();this.schedule()}
    }
    setLocale(locale){
      const vi=locale==='vi';if(this.vi===vi)return;this.vi=vi;
      if(this.aiDisclosure)this.aiDisclosure.textContent=this.aiDisclosureText();
      // Keep the existing login form/draft intact if the locale changes mid-entry.
      if(this.guest){this.renderGuestComposer();this.setConnection(this.connected);this.renderFeed();this.renderAccount();return}
      if(this.name&&this.field){this.field.placeholder=this.t('Write a message…','Viết tin nhắn…');this.setConnection(this.connected);this.renderFeed();this.renderAccount();this.renderReply();this.renderRanks()}
    }
    syncMotion(){
      if(!this.motionObserver)return;
      // Drop detached targets after a feed or rank-panel redraw.
      this.motionObserver.disconnect();
      if(this.motionPaused||document.hidden||!this.visible)return;
      for(const plate of this.root.querySelectorAll('.cr-np-animated')){
        plate.classList.add('cr-np-offscreen');this.motionObserver.observe(plate);
      }
    }
    toggleMotion(button){
      this.motionPaused=!this.motionPaused;
      this.root.classList.toggle('cr-np-paused',this.motionPaused);
      try{localStorage.setItem(MOTION_KEY,this.motionPaused?'1':'0')}catch{}
      button.setAttribute('aria-pressed',String(this.motionPaused));
      button.textContent=this.motionPaused?this.t('Resume','Bật lại'):this.t('Pause','Tạm dừng');
      for(const plate of document.querySelectorAll?.('.lesson-discussion .cr-np')||[])plate.classList.toggle('cr-np-offscreen',this.motionPaused);
      this.syncMotion();
    }
    async checkSession(){
      if(this.sessionChecking||!this.live())return;
      this.sessionChecking=true;
      try {
        const session=await api('session',undefined,this.controller.signal);
        if(!this.live())return;
        if(session.authenticated===true&&typeof session.name==='string')this.start(session.name);
        else if(session.authenticated===false){storeReset();if(publicMode())this.start(null);else this.showAuth();if(linkedAdmin())await this.connectAdmin()}
        else throw new Error('Unexpected community session response.');
      } catch(e){
        if(!this.live())return;
        if(publicMode()&&window.SpeakyAuth?.role?.()==='guest'){this.start(null);return}
        // An unavailable session endpoint is not proof that the member signed out.
        this.rankButton.hidden=true;this.layout.replaceChildren();
        const retry=node('div','cr-auth cr-session-retry');
        retry.append(node('h2','',this.t('Could not check your session','Chưa kiểm tra được phiên đăng nhập')),
          node('p','',e.status===401?this.t('Your Web session may have expired. Reload the page to sign in to FluenBee.','Phiên Web có thể đã hết hạn. Tải lại trang để đăng nhập FluenBee.'):this.t('Check your connection and retry. You do not need to re-enter your community credentials yet.','Kiểm tra kết nối và thử lại. Chưa cần nhập lại tài khoản cộng đồng.')),
          makeButton(this.t('Retry connection','Thử kết nối lại'),'cr-primary',()=>this.checkSession()));
        this.layout.append(retry);
      } finally {this.sessionChecking=false}
    }
    closeAuth(){
      const dialog=this.authDialog;
      this.authDialog=null;
      if(dialog){if(dialog.open)dialog.close();dialog.remove()}
    }
    async connectAdmin(){
      if(!linkedAdmin()||!this.live()||this.adminConnecting)return false;
      this.adminConnecting=true;this.bridgeError='';
      if(this.guest)this.renderGuestComposer();
      try{
        const session=await api('admin-session',{},this.controller.signal);
        if(!this.live())return false;
        if(!session.authenticated||typeof session.name!=='string')throw Error('Unexpected admin chat session.');
        storeReset(session.name);this.start(session.name);return true;
      }catch(e){
        this.bridgeError=e.message;
        if(this.live()&&!this.guest)this.showAuth(e.message);
        return false;
      }finally{
        this.adminConnecting=false;if(this.live()&&this.guest)this.renderGuestComposer();
      }
    }
    async requestLogin(){
      if(!this.name&&linkedAdmin()){
        if(this.adminConnecting)return;
        if(await this.connectAdmin())return;
        if(!this.live())return;
      }
      if(this.guest)this.showAuth(this.bridgeError);
      else if(!this.name){this.showAuth(this.bridgeError);this.layout.querySelector('input')?.focus()}
      else this.field?.focus();
    }
    showAuth(notice='',registering=false,prefill=''){
      const overlay=this.guest&&this.chat?.isConnected;
      if(!overlay){
        this.guest=false;this.name=null;this.connected=false;clearTimeout(this.scheduled);this.closeMenu();this.closeRanks();
        this.layout.replaceChildren();this.rankButton.hidden=true;this.syncMotion();
      }
      const card=node('div','cr-auth');
      card.append(node('div','cr-auth-icon','💬'),node('h2','',registering?this.t('Create a community account','Tạo tài khoản cộng đồng'):this.t('Join the community','Tham gia cộng đồng')));
      const description=webAdmin()&&!registering
        ?this.t('You are signed in as Web Admin. Connect your existing community account to retain chat history and CP.','Bạn đã đăng nhập Admin Web. Kết nối tài khoản cộng đồng hiện có để giữ lịch sử chat và CP.')
        :this.t('Use your existing community email, or your Web administrator username. Registration requires an email.','Dùng email tài khoản cộng đồng hoặc username Admin Web. Đăng ký mới cần email.');
      card.append(node('p','',description));
      const form=node('form','cr-auth-form');
      function field(label,type,name,autocomplete,max,value=''){
        const l=node('label','',label),input=node('input');input.type=type;input.name=name;input.autocomplete=autocomplete;input.required=true;input.maxLength=max;input.value=value;
        l.append(input);form.append(l);return input;
      }
      const display=registering?field(this.t('Display name','Tên hiển thị'),'text','name','nickname',200):null;
      const email=field(registering?'Email':this.t('Email or admin username','Email hoặc username Admin'),registering?'email':'text','email','username',320,prefill);
      const password=field(this.t('Password','Mật khẩu'),'password','password',registering?'new-password':'current-password',registering?128:1024);
      if(registering)password.minLength=12;
      const status=node('p','cr-auth-status',notice);status.setAttribute('role','status');
      const submit=node('button','cr-primary',registering?this.t('Create account','Đăng ký'):this.t('Sign in','Đăng nhập'));submit.type='submit';
      const toggle=makeButton(registering?this.t('Already have an account? Sign in','Đã có tài khoản? Đăng nhập'):this.t('New to the community? Create account','Chưa có tài khoản? Đăng ký'),'cr-link',()=>this.showAuth('',!registering,email.value));
      form.append(status,submit,toggle);
      const providers=node('div','cr-social');form.append(providers);
      queueMicrotask(()=>window.SpeakyAuth?.socialButtons?.(providers,false));
      form.addEventListener('submit',async e=>{
        e.preventDefault();if(submit.disabled)return;
        submit.disabled=toggle.disabled=true; status.textContent=this.t('Connecting…','Đang kết nối…');
        const credentials={email:email.value.trim(),password:password.value};
        let registered=false;
        try{
          if(!registering&&!credentials.email.includes('@')&&credentials.email){
            if(webAdmin()&&!linkedAdmin())throw Error(this.t('You are already signed in as Web Admin. Enter your existing community email or configure the admin chat link.','Bạn đã đăng nhập Admin Web. Hãy nhập email cộng đồng hiện có hoặc cấu hình liên kết Admin Chat.'));
            const admin=await api('auth-admin',{username:credentials.email,password:credentials.password});
            if(!admin.authenticated||admin.role!=='admin')throw Error('Admin sign-in failed.');
            // Reload once to let the server-authoritative Web role and personal DB initialize.
            location.reload();return;
          }
          if(registering){await api('register',{...credentials,name:display.value.trim()});registered=true}
          const session=await api('login',credentials);
          if(session.authenticated&&typeof session.name==='string'){
            storeReset(session.name);
            if(this.live())this.start(session.name);else if(active?.live())active.checkSession();
            window.SpeakyAuth?.changed?.();
          }
        } catch(error){
          if(this.live()){
            if(registered)this.showAuth(this.t('Account created. Please sign in.','Đã tạo tài khoản. Vui lòng đăng nhập.'),false,email.value);
            else status.textContent=error.message;
          }
        } finally{password.value='';submit.disabled=toggle.disabled=false}
      });
      if(overlay){
        const close=makeButton('×','cr-close cr-auth-dismiss',()=>this.closeAuth());close.setAttribute('aria-label','Close sign-in');card.prepend(close);
        card.append(form);
        if(!this.authDialog){
          const dialog=node('dialog','cr-auth-dialog');dialog.setAttribute('aria-label','Community sign-in');
          dialog.addEventListener('close',()=>{if(this.authDialog===dialog){this.authDialog=null;dialog.remove()}});
          this.authDialog=dialog;this.root.append(dialog);
        }
        this.authDialog.replaceChildren(card);
        if(!this.authDialog.open)this.authDialog.showModal();
        email.focus();
      }else{card.append(form);this.layout.append(card)}

    }
    start(name){
      if(!this.live())return;
      if(draft.name!==name)storeReset(name);
      this.closeAuth();this.closeMenu();this.closeRanks();clearTimeout(this.scheduled);
      this.guest=name===null;this.name=name;this.field=null;this.sendButton=null;this.notice=null; this.messages=[]; this.snapshot=''; this.connected=false; this.confirmed.clear();
      this.layout.replaceChildren();this.rankButton.hidden=this.guest;
      this.chat=node('div','cr-chat');
      const bar=node('div','cr-header');
      const group=node('div','cr-group');
      const groupIcon=node('span','cr-group-icon');groupIcon.append(icon('users'));group.append(groupIcon);
      const groupTitle=node('div');groupTitle.append(node('strong','','English Community'));
      this.connection=node('span','cr-connection');this.connection.setAttribute('role','status');groupTitle.append(this.connection);group.append(groupTitle);
      this.account=node('div','cr-account');
      bar.append(group,this.account);
      this.aiDisclosure=node('div','cr-ai-disclosure',this.aiDisclosureText());this.aiDisclosure.hidden=true;
      this.feed=node('div','cr-feed');this.feed.setAttribute('role','log');this.feed.setAttribute('aria-label','Community messages');this.feed.setAttribute('aria-live','off');
      this.feed.addEventListener('scroll',()=>this.closeMenu(),{passive:true});
      this.notice=node('div','cr-notice');this.notice.setAttribute('role','status');this.notice.hidden=true;
      if(this.guest){
        this.composer=node('div','cr-composer cr-guest-composer');
        this.chat.append(bar,this.aiDisclosure,this.feed,this.composer);this.layout.append(this.chat);
        this.renderGuestComposer();this.setConnection(false,true);this.renderAccount();this.renderFeed(true);this.refresh();this.schedule();return;
      }
      this.composer=node('form','cr-composer');
      this.replyRow=node('div','cr-reply-row');this.replyRow.hidden=true;
      const inputRow=node('div','cr-input-row');
      const box=node('div','cr-input-wrap');
      this.field=node('textarea','cr-input');this.field.rows=1;this.field.maxLength=2000;this.field.placeholder=this.t('Write a message…','Viết tin nhắn…');this.field.setAttribute('aria-label','Message');this.field.value=draft.text;
      this.field.addEventListener('input',()=>{draft.text=this.field.value;this.resizeField();this.updateSend()});
      this.field.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();if(!this.sendButton.disabled)this.composer.requestSubmit()}});
      this.emojiButton=makeButton('☺','cr-emoji',e=>this.openComposerEmoji(e.currentTarget));this.emojiButton.setAttribute('aria-label','Add emoji');
      box.append(this.field,this.emojiButton);
      this.sendButton=node('button','cr-primary cr-send',this.t('Send ➤','Gửi ➤'));this.sendButton.type='submit';this.sendButton.disabled=true;
      inputRow.append(box,this.sendButton);this.composer.append(this.replyRow,this.notice,inputRow);
      if(publicMode())this.composer.append(node('small','cr-public-notice',this.t('Community chat may be visible to visitors. Don’t share private information.','Tin nhắn cộng đồng có thể hiển thị công khai. Không chia sẻ thông tin riêng tư.')));
      this.composer.addEventListener('submit',e=>{e.preventDefault();this.send()});
      this.chat.append(bar,this.aiDisclosure,this.feed,this.composer);this.layout.append(this.chat);
      this.setConnection(false,true);this.renderAccount();this.renderReply();this.resizeField();this.renderFeed(true);
      this.refresh();this.schedule();
    }
    renderGuestComposer(){
      if(!this.guest||!this.composer)return;
      const label=this.adminConnecting?this.t('Connecting admin chat…','Đang kết nối Admin Chat…'):linkedAdmin()?this.t('Connect admin chat','Kết nối Admin Chat'):webAdmin()?this.t('Connect community account','Kết nối tài khoản cộng đồng'):this.t('Sign in to join the chat','Đăng nhập để trò chuyện');
      const button=makeButton(label,'cr-primary cr-guest-join',()=>this.requestLogin());button.disabled=this.adminConnecting;
      this.composer.replaceChildren(node('small','cr-public-notice',this.t('Live public chat · Read without an account','Chat công khai · Xem không cần tài khoản')),button);
      if(this.bridgeError)this.composer.append(node('small','cr-public-notice',this.bridgeError));
    }
    schedule(){
      clearTimeout(this.scheduled);
      if((!this.name&&!this.guest)||!this.live()||!this.visible)return;
      this.scheduled=setTimeout(async()=>{if(!this.live()||(!this.name&&!this.guest)||!this.visible)return;if(!document.hidden)await this.refresh();this.schedule()},this.guest?6000:3000);
    }
    async refresh(){
      if(!this.live()||(!this.name&&!this.guest))return;
      if(this.refreshing)return this.refreshing;
      const person=this.name, wasGuest=this.guest;
      this.refreshing=(async()=>{
        try {
          const messages=await api(wasGuest?'public-messages':'messages',undefined,this.controller.signal);
          if(!this.live()||this.name!==person||this.guest!==wasGuest)return;
          if(!Array.isArray(messages))throw new Error('Unexpected chat response.');
          this.messages=messages;this.setConnection(true);
          const next=JSON.stringify(messages);
          // Don't replace selected text or an open message menu while the learner is using it.
          const selection=window.getSelection();
          if(next!==this.snapshot&&!this.menu&&!(selection&&!selection.isCollapsed&&this.feed.contains(selection.anchorNode))){
            this.snapshot=next;this.renderFeed();this.renderAccount();this.renderRanks();
          }
        } catch(e) {
          if(!this.live()||this.name!==person||this.guest!==wasGuest)return;
          if(e.status===401&&!wasGuest){this.expire();return}
          this.setConnection(false);if(!this.messages.length)this.renderFeed();
        } finally {this.refreshing=null}
      })();
      return this.refreshing;
    }
    async afterWrite(){
      if(this.refreshing)await this.refreshing;
      if(this.live()&&this.name)await this.refresh();
    }
    setConnection(online,loading=false){
      this.connected=online;
      this.connection.replaceChildren(node('i',online?'cr-dot is-on':'cr-dot'),node('span','',online?this.t('Connected','Đã kết nối'):loading?this.t('Connecting…','Đang kết nối…'):this.t('Reconnecting…','Đang kết nối lại…')));
      this.updateSend();
    }
    expire(){
      storeReset();if(publicMode())this.start(null);else this.showAuth(this.t('Your community session expired. Please sign in again.','Phiên đăng nhập cộng đồng đã hết hạn. Vui lòng đăng nhập lại.'));
      if(linkedAdmin())this.connectAdmin();
      if(window.SpeakyAuth?.role()==='member')window.SpeakyAuth.changed();
    }
    renderAccount(){
      if(!this.account)return;
      if(this.guest){this.account.replaceChildren(node('span','cr-guest-label',this.t('Guest','Khách')));return}
      const mine=[...this.messages].reverse().find(m=>m.name===this.name);
      const rank=rankFor(mine?.points);
      const plate=nameplate(rank,this.name,{admin:mine?.isAdmin===true,action:()=>this.openRanks({name:this.name,own:true}),label:this.t('View my community rank','Xem cấp bậc của tôi')});
      const menu=makeButton('⌄','cr-account-btn cr-account-more',e=>{
        this.openMenu(e.currentTarget,[
          [this.t('My rank','Cấp bậc của tôi'),()=>this.openRanks({name:this.name,own:true})],
          [this.t('Sign out of Chat Room','Đăng xuất Chat Room'),()=>this.logout()]
        ]);
      });
      menu.setAttribute('aria-label',this.t('Community account menu','Menu tài khoản cộng đồng'));
      this.account.replaceChildren(plate,menu);this.syncMotion();
    }
    aiDisclosureText(){
      return this.t('Alex, Mia and Leo are AI companions · nameplates are decorative, no CP','Alex, Mia và Leo là bot AI · bảng tên trang trí, không tích CP');
    }
    memberNameplate(m){
      if(m.isAI===true){
        const name=m.name.replace(/\s*\[AI\]$/,'');
        const plate=name==='Leo'
          ?nameplate(ranks.find(r=>r[2]==='Ambassador'),name)
          :node('span','cr-ai-nameplate',name);
        plate.classList.add('cr-ai-decorative');
        plate.title=this.t('AI companion · no contribution rank','Bot AI · không tính điểm CP');
        plate.setAttribute('aria-label',name+' · '+plate.title);
        return plate;
      }
      if(this.guest)return nameplate(rankFor(m.points),m.name,{admin:m.isAdmin===true});
      return nameplate(rankFor(m.points),m.name,{
        admin:m.isAdmin===true,action:()=>this.openRanks({name:m.name,id:m.id,own:m.name===this.name}),
        label:this.t('View rank and points for ','Xem hạng và điểm của ')+(m.isAdmin===true?'Admin':m.name)
      });
    }
    renderFeed(forceBottom=false){
      if(!this.feed)return;
      if(this.aiDisclosure)this.aiDisclosure.hidden=!this.messages.some(m=>m.isAI===true);
      const bottom=forceBottom||this.feed.scrollTop+this.feed.clientHeight>=this.feed.scrollHeight-80;
      const priorTop=this.feed.scrollTop;
      this.feed.replaceChildren();
      if(!this.messages.length){
        const empty=node('div','cr-empty');
        empty.append(node('span','cr-empty-icon','💬'),node('strong','',this.connected?this.t('No messages yet','Chưa có tin nhắn'):this.t('Waiting for the community server','Đang chờ máy chủ cộng đồng')));
        empty.append(node('p','',this.connected?(this.guest?this.t('New public messages will appear here automatically.','Tin nhắn công khai mới sẽ tự động xuất hiện ở đây.'):this.t('Start a conversation in English.','Hãy bắt đầu một cuộc trò chuyện bằng tiếng Anh.')):this.t('Your messages will appear once connected.','Tin nhắn sẽ xuất hiện khi kết nối thành công.')));
        if(!this.connected)empty.append(makeButton(this.t('Retry connection','Thử kết nối lại'),'cr-outline',()=>this.refresh()));
        this.feed.append(empty);this.syncMotion();return;
      }
      const label=node('div','cr-chat-divider',this.t('Chat','Trò chuyện'));
      this.feed.append(label);
      for(const m of this.messages)this.feed.append(this.message(m));
      if(bottom)this.feed.scrollTop=this.feed.scrollHeight;
      else this.feed.scrollTop=priorTop;
      this.syncMotion();
    }
    message(m){
      const own=m.name===this.name;const row=node('article','cr-message'+(own?' cr-own':''));
      const avatar=node('span','cr-avatar',Array.from(m.name.trim())[0]?.toUpperCase()||'?');
      avatar.setAttribute('aria-hidden','true');
      const colors=['#e4f0ed','#f2e9f8','#fff0dc','#e1edf9'];const inks=['#336d60','#825ca0','#946528','#367399'];
      const color=[...m.name].reduce((n,c)=>n+c.codePointAt(0),0)%colors.length;
      avatar.style.background=colors[color];avatar.style.color=inks[color];
      const body=node('div','cr-message-body');
      const meta=node('div','cr-meta');meta.append(this.memberNameplate(m));
      const bubbleLine=node('div','cr-bubble-line'),bubble=node('div','cr-bubble');
      if(m.replyTo)bubble.append(node('div','cr-reply-label','↪ '+this.t('Replying to ','Trả lời ')+(m.replyToAdmin===true?'Admin':m.replyTo.replace(/^(Alex|Mia|Leo) \[AI\]$/,'$1'))));
      const textNode=node('p','cr-message-text');
      // Only recognise our own published lesson links; everything else remains plain text.
      const lines=m.text.split('\n');lines.forEach((line,index)=>{
        if(index)textNode.append(document.createTextNode('\n'));
        try{const u=new URL(line);if(u.origin===location.origin&&u.pathname==='/'&&/^[a-f0-9]{32}$/.test(u.searchParams.get('lesson')||'')){
          const a=node('a','cr-lesson-link','Open shared lesson ↗');a.href=location.origin+'/?lesson='+u.searchParams.get('lesson');a.addEventListener('click',event=>{if(event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||!window.SpeakyCommunityHome?.openPublished)return;event.preventDefault();window.SpeakyCommunityHome.openPublished(u.searchParams.get('lesson'))});textNode.append(a);return;
        }}catch{}
        textNode.append(document.createTextNode(line));
      });bubble.append(textNode);
      const more=makeButton('···','cr-more',e=>this.openMessageMenu(e.currentTarget,m,own));
      more.setAttribute('aria-label',this.t('Message actions','Thao tác tin nhắn'));
      bubbleLine.append(bubble);if(!this.guest)bubbleLine.append(more);body.append(meta,bubbleLine);
      const actions=node('div','cr-actions');
      if(m.reactionCounts!==null){
        for(const [key,[emoji,label]] of Object.entries(reactions)){
          const count=m.reactionCounts?.[key]||0;
          if(!count)continue;
          const reaction=makeButton(emoji+' '+count,'cr-reaction'+(m.myReaction===key?' cr-selected':''),()=>this.mutate(m,'reactions',{reaction:m.myReaction===key?'':key}));
          reaction.setAttribute('aria-pressed',String(m.myReaction===key));reaction.setAttribute('aria-label',label+' '+count);
          actions.append(reaction);
        }
      }
      if(!own){
        const replyButton=makeButton(this.t('Reply','Trả lời'),'cr-action',()=>this.replyTo(m));replyButton.prepend(icon('reply'));actions.append(replyButton);
        if(m.isAI!==true&&m.markedHelpful!==null){
          const marked=m.markedHelpful||this.confirmed.has(m.id);
          const helpful=makeButton((marked?this.t('Marked helpful','Đã hữu ích'):this.t('Helpful','Hữu ích')),'cr-action cr-helpful'+(marked?' cr-marked':''),()=>this.mutate(m,'helpful'));
          helpful.prepend(icon('like'));helpful.disabled=marked;helpful.title=this.t('One helpful vote per message','Mỗi tin nhắn chỉ đánh dấu hữu ích một lần');
          actions.append(helpful);
        }
      }
      if(actions.childElementCount)body.append(actions);
      row.append(avatar,body);return row;
    }
    replyTo(m){
      if(this.guest){this.requestLogin();return}
      draft.reply={id:m.id,name:m.name,admin:m.isAdmin===true,ai:m.isAI===true};this.renderReply();this.field.focus();this.updateSend();
    }
    renderReply(){
      this.replyRow.replaceChildren();this.replyRow.hidden=!draft.reply;
      if(draft.reply)this.replyRow.append(node('span','','↪ '+this.t('Replying to ','Trả lời ')+ (draft.reply.admin?'Admin':draft.reply.name)+(draft.reply.ai?this.t(' · sent to AI',' · gửi nội dung cho AI'):'')),makeButton('×','cr-close',()=>{draft.reply=null;this.renderReply();this.updateSend()}));
    }
    resizeField(){
      if(!this.field)return;this.field.style.height='auto';this.field.style.height=Math.min(108,this.field.scrollHeight)+'px';
    }
    updateSend(){
      if(!this.field||!this.sendButton)return;
      const text=this.field.value.trim();
      this.sendButton.disabled=!this.connected||draft.sending||!text||text.length>2000;
      this.sendButton.textContent=draft.sending?this.t('Sending…','Đang gửi…'):this.t('Send ➤','Gửi ➤');
      this.field.readOnly=draft.sending;
    }
    showNotice(value='',isError=false){
      if(!this.notice)return;
      this.notice.textContent=value;this.notice.hidden=!value;this.notice.classList.toggle('cr-error',isError);
    }
    async send(){
      if(this.guest||!this.name||!this.connected||draft.sending||this.name!==draft.name)return;
      const text=this.field.value.trim(),replyTo=draft.reply?.name||null;
      if(!text||text.length>2000)return;
      const person=this.name;
      if(!draft.pending||draft.pending.text!==text||draft.pending.replyTo!==replyTo){
        // iOS retries with the same UUID; preserve it after a failed send.
        if(!globalThis.crypto?.randomUUID){this.showNotice('Secure browser context is required to send a message.',true);return}
        draft.pending={id:crypto.randomUUID().toUpperCase(),text,replyTo};
      }
      const payload=draft.pending;draft.sending=true;this.updateSend();this.showNotice();
      try{
        await api('messages',payload);
        if(draft.name===person&&draft.pending===payload){draft.text='';draft.reply=null;draft.pending=null}
        if(active?.name===person&&active.live()){active.field.value=draft.text;active.renderReply();active.resizeField();await active.afterWrite();if(active?.name===person&&active.feed)active.feed.scrollTop=active.feed.scrollHeight}
      }catch(e){
        if(active?.name===person&&active.live()){
          if(e.status===401)active.expire();else active.showNotice(active.t('Could not send. Your draft is still here. Try again.','Chưa gửi được. Bản nháp vẫn được giữ. Hãy thử lại.'),true);
        }
      }finally{
        if(draft.name===person)draft.sending=false;
        if(active?.name===person&&active.live())active.updateSend();
      }
    }
    async mutate(m,path,extra={}){
      if(this.guest){this.requestLogin();return}
      if(!this.name||!this.connected||this.pending.has(m.id)||(path==='helpful'&&(m.isAI===true||m.markedHelpful||this.confirmed.has(m.id)||m.name===this.name)))return;
      if((path==='blocks'||path==='reports')&&m.name===this.name)return;
      if(path==='blocks'&&!window.confirm(this.t('Block ','Chặn ')+(m.isAdmin===true?'Admin':m.name)+'?'))return;
      if(path==='reports'&&!window.confirm(this.t('Report this message?','Báo cáo tin nhắn này?')))return;
      this.pending.add(m.id);this.showNotice();
      try{
        await api(path,{id:m.id,...extra});
        if(!this.live())return;
        if(path==='helpful')this.confirmed.add(m.id);
        if(path==='blocks'){if(draft.reply?.id===m.id){draft.reply=null;this.renderReply()}this.messages=this.messages.filter(x=>x.id!==m.id);this.snapshot='';this.renderFeed();this.showNotice(this.t('User blocked.','Đã chặn người dùng.'))}
        if(path==='reports')this.showNotice(this.t('Report submitted.','Đã gửi báo cáo.'));
        await this.afterWrite();if(this.live()&&this.name&&path==='helpful')this.renderFeed();
      }catch(e){if(this.live()){if(e.status===401)this.expire();else this.showNotice(e.message,true)}}
      finally{this.pending.delete(m.id)}
    }
    async logout(){
      if(draft.sending||this.pending.size){this.showNotice(this.t('Please wait for the current chat action.','Vui lòng chờ thao tác hiện tại.'));return}
      const person=this.name;
      try{
        const response=await api('logout',{});
        if(draft.name===person)storeReset();
        if(active?.name===person&&active.live()&&publicMode())active.start(null);
        else if(active?.name===person&&active.live())active.showAuth(response.remoteLogout===false?this.t('Signed out on this Web browser. Server logout could not be confirmed.','Đã đăng xuất trên trình duyệt. Chưa xác nhận đăng xuất trên máy chủ.'):'');
        if(window.SpeakyAuth?.role()==='member')window.SpeakyAuth.changed();
      }catch(e){if(this.live())this.showNotice(e.message,true)}
    }
    closeMenu(restore=false){
      if(!this.menu)return;const anchor=this.menuAnchor;this.menu.remove();this.menu=null;this.menuAnchor=null;if(restore&&anchor?.isConnected)anchor.focus();
    }
    openMenu(anchor,items,reactionItems=[]){
      const wasOpen=this.menuAnchor===anchor;this.closeMenu();if(wasOpen)return;
      this.menuAnchor=anchor;this.menu=node('div','cr-menu');this.menu.setAttribute('role','group');
      if(reactionItems.length){
        const wrap=node('div','cr-menu-reactions');
        for(const [key,label,fn,selected] of reactionItems){
          const b=makeButton(key,'cr-menu-emoji'+(selected?' cr-selected':''),()=>{this.closeMenu();fn()});b.title=label;b.setAttribute('aria-label',label);wrap.append(b);
        }
        this.menu.append(wrap);
      }
      for(const [label,fn,danger] of items){
        this.menu.append(makeButton(label,'cr-menu-item'+(danger?' cr-danger':''),()=>{this.closeMenu();fn()}));
      }
      this.root.append(this.menu);
      const r=anchor.getBoundingClientRect(),m=this.menu.getBoundingClientRect();
      this.menu.style.left=Math.max(8,Math.min(r.left,window.innerWidth-m.width-8))+'px';
      this.menu.style.top=Math.max(8,Math.min(r.bottom+6,window.innerHeight-m.height-8))+'px';
      this.menu.querySelector('button')?.focus({preventScroll:true});
    }
    openMessageMenu(anchor,m,own){
      if(this.guest){this.requestLogin();return}
      const items=[
        [this.t('↪ Reply','↪ Trả lời'),()=>this.replyTo(m)],
        ['✦ Ask AI',()=>this.askAI(m)],
        [this.t('Share / copy','Chia sẻ / sao chép'),()=>this.share(m)],
      ];
      if(!own&&(m.isAI===true||m.markedHelpful!==null))items.push([this.t('Report message','Báo cáo tin nhắn'),()=>this.mutate(m,'reports'),true],[this.t('Block user','Chặn người dùng'),()=>this.mutate(m,'blocks'),true]);
      const emojis=m.reactionCounts===null?[]:Object.entries(reactions).map(([key,[emoji,label]])=>[emoji,label,()=>this.mutate(m,'reactions',{reaction:m.myReaction===key?'':key}),m.myReaction===key]);
      this.openMenu(anchor,items,emojis);
    }
    askAI(m){
      const panel=document.querySelector('#ask-ai-root .ask-panel'),launch=document.querySelector('#ask-ai-root .ask-launch'),input=panel?.querySelector('textarea');
      if(!panel||!launch||!input){this.showNotice('Ask AI is unavailable.',true);return}
      if(panel.hidden)launch.click();
      const includeContext=panel.querySelector('.ask-context input');if(includeContext)includeContext.checked=false;
      const question=this.t('Explain this message and its natural English expressions: ','Giải thích ý nghĩa và cách diễn đạt tiếng Anh tự nhiên trong tin nhắn này: ')+m.text;
      if(input.value.trim()&&!window.confirm(this.t('Replace your current Ask AI draft?','Thay thế bản nháp Ask AI hiện tại?')))return;
      input.value=question.slice(0,3000);input.focus();
      // No automatic AI request: learner controls Send and any associated cost.
    }
    async share(m){
      try{
        if(navigator.share){await navigator.share({text:m.text});return}
        await navigator.clipboard.writeText(m.text);this.showNotice(this.t('Message copied.','Đã sao chép tin nhắn.'));
      }catch(e){if(e.name!=='AbortError')this.showNotice(this.t('Could not share. You can select and copy the message.','Không thể chia sẻ. Bạn có thể chọn và sao chép tin nhắn.'),true)}
    }
    openComposerEmoji(anchor){
      const emojis=Object.values(reactions).map(([emoji,label])=>[emoji,label,()=>{
        const {selectionStart:a,selectionEnd:b,value}=this.field;
        if(value.length-(b-a)+emoji.length<=2000){this.field.setRangeText(emoji,a,b,'end');draft.text=this.field.value;this.resizeField();this.updateSend();this.field.focus()}
      },false]);
      this.openMenu(anchor,[],emojis);
    }
    openRanks(selection){
      if(!this.name)return;
      this.panelSelection=selection;this.layout.classList.add('cr-ranks-open');this.rankButton.setAttribute('aria-expanded','true');
      if(!this.panel){this.panel=node('aside','cr-ranks');this.panel.setAttribute('aria-label','Community ranks');this.layout.append(this.panel)}
      this.renderRanks();
    }
    closeRanks(){
      this.panelSelection=null;this.panel?.remove();this.panel=null;this.layout.classList.remove('cr-ranks-open');this.rankButton.setAttribute('aria-expanded','false');this.syncMotion();
    }
    renderRanks(){
      if(!this.panel||!this.panelSelection)return;
      const chosen=this.panelSelection;
      const m=chosen.id?this.messages.find(x=>x.id===chosen.id):[...this.messages].reverse().find(x=>x.name===chosen.name);
      const points=m?.points;
      const rank=rankFor(points),i=rank?ranks.indexOf(rank):-1,next=ranks[i+1];
      this.panel.replaceChildren();
      const head=node('div','cr-ranks-head');head.append(node('strong','','Rank details'),makeButton('×','cr-close',()=>this.closeRanks()));this.panel.append(head);
      const card=node('div','cr-rank-card');
      card.append(nameplate(rank,chosen.name||this.t('Member','Thành viên'),{size:'large',admin:m?.isAdmin===true}),node('h2','',rank?rank[0]:this.t('Rank unavailable','Chưa có thông tin cấp bậc')));
      if(m?.isAdmin===true)card.append(node('p','cr-admin-role',this.t('Community administrator','Quản trị viên cộng đồng')));
      if(rank){
        card.append(node('strong','cr-points',format(points)+' CP'));
        if(next){
          const labels=node('div','cr-progress-label');labels.append(node('span','',rank[0]),node('span','',next[0]));
          const progress=node('progress','cr-progress');progress.max=next[1]-rank[1];progress.value=points-rank[1];progress.setAttribute('aria-label','Progress toward '+next[0]);
          card.append(labels,progress,node('p','cr-progress-note',format(next[1]-points)+' CP '+this.t('to the next rank','đến cấp tiếp theo')));
        }else card.append(node('p','cr-progress-note',this.t('Highest rank','Cấp bậc cao nhất')))
      }else card.append(node('p','cr-progress-note',this.t('Points will appear when the server returns a message from this member.','Điểm sẽ hiển thị khi máy chủ trả về tin nhắn của thành viên này.')));
      this.panel.append(card);
      const list=node('div','cr-rank-list');list.append(node('h3','','Community Ranks'));
      ranks.forEach((item,idx)=>{
        const row=node('div','cr-rank-row'+(idx===i?' cr-current':''));row.append(nameplate(item,'Aa',{size:'mini'}),node('span','',item[0]));
        row.append(node('small','',format(item[1])+(ranks[idx+1]?'–'+format(ranks[idx+1][1]-1):'+')+' CP'));list.append(row);
      });
      this.panel.append(list);
      const motion=node('div','cr-motion-row');motion.append(node('span','',this.t('Nameplate motion','Chuyển động Nameplate')));
      const toggle=makeButton(this.motionPaused?this.t('Resume','Bật lại'):this.t('Pause','Tạm dừng'),'cr-motion-toggle',()=>this.toggleMotion(toggle));
      toggle.setAttribute('aria-pressed',String(this.motionPaused));toggle.setAttribute('aria-label',this.t('Pause nameplate motion','Tạm dừng chuyển động Nameplate'));
      motion.append(toggle);this.panel.append(motion);this.syncMotion();
    }
  }
  window.SpeakyChatRoom={
    mount(host,locale){if(active?.live()&&active.host===host){active.setLocale(locale);return}this.dispose();active=new View(host,locale)},
    discussionNameplate(points,name,admin){
      const plate=nameplate(rankFor(points),name,{admin:!!admin});
      const rank=rankFor(points);
      plate.title=(admin?"Admin":name)+(rank?" · "+rank[0]:"")+(Number.isInteger(points)?" · "+format(points)+" CP":"");
      if(readMotionPreference())plate.classList.add("cr-np-offscreen");
      return plate;
    },
    setVisible(visible){active?.setVisible(visible)},
    setLocale(locale){active?.setLocale(locale)},
    requestLogin(){active?.requestLogin()},
    prepareShare(text){
      if(!active?.live()||!active.name||!active.field||draft.sending)return false;
      const composed=[active.field.value.trim(),text].filter(Boolean).join('\n');
      if(composed.length>2000)return false;
      active.field.value=composed;draft.text=composed;draft.pending=null;
      active.resizeField();active.updateSend();active.field.focus();return true;
    },
    dispose(){if(active){active.dispose();active=null}}
  };
})();
