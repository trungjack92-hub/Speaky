/* One persistent chat instance; the legacy sidebar becomes the full page.
   Navigation never recreates the chat host or sends a message automatically. */
(()=>{
 'use strict';
 let open=null,active=false,installed=false;
 const chatKey='.hub-nav-item[data-hub-key="Chat Room"],.hub-nav-item[data-hub-key="Community Chat"]';
 function sync(visible){
  active=Boolean(visible);
  const sidebar=document.getElementById('communitySidebar');
  const host=document.getElementById('communityChatHost');
  const shell=document.getElementById('speakyShell');
  if(sidebar){
   sidebar.hidden=!active;
   sidebar.setAttribute('aria-label','English Community');
  }
  if(active&&host)host.hidden=false;
  if(shell)shell.classList.remove('speaky-chat-collapsed');
  window.SpeakyChatRoom?.setVisible(active);
  for(const item of document.querySelectorAll(chatKey)){
   item.classList.toggle('is-active',active);
   if(active)item.setAttribute('aria-current','page');
   else item.removeAttribute('aria-current');
  }
 }
 function bind(navigate){
  open=navigate;
  if(installed)return;installed=true;
  // Hub sidebar versions may route Chat Room to the old side panel.
  // Intercept only that single navigation control; other routes remain native.
  document.addEventListener('click',event=>{
   if(!event.target.closest?.(chatKey)||!open)return;
   event.preventDefault();event.stopImmediatePropagation();open();
  },true);
 }
 function notice(message){
  const host=document.getElementById('communityChatHost');
  if(!host||!active)return;
  let status=host.querySelector('.dedicated-chat-notice');
  if(!status){status=document.createElement('p');status.className='dedicated-chat-notice';status.setAttribute('role','status');host.prepend(status);}
  status.textContent=message;
 }
 window.SpeakyDedicatedChat={sync,bind,notice};
})();
