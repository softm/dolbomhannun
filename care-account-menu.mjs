// Shared Hannun menu, using Dolbom's existing cookie session and member routes.
import {mountSiteAccount} from './assets/account/account-menu.mjs';
import {currentSession,refreshSession,logout,isAdminPreviewWindow,previewPage} from './care-member-api.mjs';
export function memberIdentity(session){
 const user=session?.user;if(!user?.id)return null;
 return {uid:String(user.id),displayName:user.name||user.username||'회원',photoURL:user.photoURL||user.photoUrl||'',isAnonymous:false};
}
export function mountCareAccountMenu(){
 const previous=document.querySelector('[data-hc-account]');if(!previous||document.getElementById('hcCommonAccountSlot'))return;
 const slot=document.createElement('span');slot.id='hcCommonAccountSlot';slot.className=previous.className;
 slot.style.cssText='padding:0;border:0;width:44px;min-width:44px;height:44px;--softm-account-accent:#087f69;--softm-account-border:#a8e7d8';previous.replaceWith(slot);
 const account={
  externalBrowser:true,
  manageLabel:'회원정보',
  myPageUrl:previewPage('care-mypage.html'),
  accountPageUrl:previewPage('care-account.html'),
  manageSameTab:isAdminPreviewWindow(),
  get currentUser(){return memberIdentity(currentSession())},
  ready:refreshSession,
  subscribe(callback){const listener=event=>callback(memberIdentity(event.detail));addEventListener('care:session',listener);callback(this.currentUser);return()=>removeEventListener('care:session',listener)},
  login(){const url=new URL('care-account.html',location.href);url.searchParams.set('return',globalThis.careLoginReturnPath?.()||(location.pathname+location.search));location.assign(url.href);return new Promise(()=>{})},
  async logout(){
   let saveView;
   try{if(!isAdminPreviewWindow())saveView=globalThis.careLogoutViewport?.();}catch{}
   await logout();
   const destination=saveView?.();
   if(destination)location.replace(destination);
   else location.reload();
  }
 };
 const menu=mountSiteAccount({siteId:'homecare',name:'돌봄한눈',accountTarget:'#hcCommonAccountSlot',account});
 // Keep the same authenticated account component; only dock its slot on the mobile map toolbar.
 if(slot.classList.contains('hc-map-account')){
  const originalParent=slot.parentElement;
  const media=matchMedia('(max-width:1000px)');
  const syncDock=()=>{
   const body=document.body;
   const collapsed=body.classList.contains('care-mobile-map-menu-collapsed');
   const dock=media.matches&&body.classList.contains('care-mobile-focus-active')&&body.dataset.careMode==='map'
    ?document.querySelector(collapsed?'[data-mobile-account-dock="collapsed"]':'[data-mobile-account-dock="expanded"]'):null;
   const parent=dock||originalParent;
   if(slot.parentElement!==parent){menu.close();parent.append(slot);}
  };
  const observer=new MutationObserver(syncDock);
  observer.observe(document.body,{attributes:true,attributeFilter:['class','data-care-mode']});
  media.addEventListener('change',syncDock);
  syncDock();
 }
 return menu;
}
