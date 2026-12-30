/* Mobile search controls reuse the existing search/filter state. */
(()=>{
 const media=matchMedia('(max-width:1000px)');
 const $=s=>document.querySelector(s);
 function init(){
  if(!$('.care-type-toggle')||!$('.care-mode-toggle')||!$('.care-mobile-filter-toggle'))return false;
  const bar=document.createElement('nav');bar.className='care-compact-search';bar.setAttribute('aria-label','기관 검색 조건');
  bar.innerHTML=[['type','돌봄유형'],['vacancy','남은자리'],['search','검색'],['filter','필터'],['region','지역'],['grade','평가'],['sort','정렬']].map(([key,label])=>`<button type="button" data-sheet="${key}" ${key==='vacancy'?'aria-pressed="false"':'aria-haspopup="dialog" aria-expanded="false"'}><span>${label}</span><b class="care-condition-badge" hidden></b></button>`).join('');
  for(const [key,glyph] of [['search','<circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/>'],['filter','<path d="M4 6h16M4 12h16M4 18h16M8 3v6m8 0v6m-6 0v6"/>']]){
   const control=bar.querySelector('[data-sheet='+key+']');
   control.insertAdjacentHTML('afterbegin','<svg aria-hidden="true" viewBox="0 0 24 24" width="21" height="21" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round">'+glyph+'</svg>');
  }
  $('.care-type-header').after(bar);
  if($('#excellentOnly')&&window.ExcellentScope?.mobileSwitches){
   const tools=document.createElement('div');tools.className='care-compact-tools';
   tools.append(...bar.children);
   bar.append(tools);
   window.ExcellentScope.mobileSwitches(bar);
  }
  const dialog=document.createElement('dialog');dialog.className='care-search-sheet';dialog.innerHTML='<header><h2 id="careSearchSheetTitle"></h2><button aria-label="닫기" type="button">×</button></header><div class="care-search-sheet-body"></div><footer><button type="button">적용</button></footer>';dialog.setAttribute('aria-labelledby','careSearchSheetTitle');document.body.append(dialog);
  let apply=()=>{},opener,voiceSession;
  function fitSheet(){
   if(!dialog.open)return;
   const viewport=window.visualViewport;
   if(viewport&&viewport.scale!==1)return;
   const layout=document.documentElement.clientHeight||innerHeight;
   const covered=Math.max(0,layout-(viewport?.height??layout)-(viewport?.offsetTop??0));
   dialog.style.setProperty('--care-sheet-offset','max('+Math.ceil(covered)+'px,var(--care-browser-inset,0px))');
   dialog.style.setProperty('--care-sheet-height','calc('+Math.floor(layout-(viewport?.offsetTop??0))+'px - var(--care-sheet-offset) - 10px)');
  }
  window.addEventListener('resize',fitSheet);
  window.visualViewport?.addEventListener('resize',fitSheet);
  window.visualViewport?.addEventListener('scroll',fitSheet);
  const close=()=>{voiceSession?.cancel();voiceSession=null;dialog.close()};dialog.querySelector('header button').onclick=close;dialog.addEventListener('click',e=>{if(e.target===dialog)close()});dialog.addEventListener('close',()=>{voiceSession?.cancel();voiceSession=null;syncState();opener?.focus()});dialog.querySelector('footer button').onclick=()=>{apply();close()};
  function open(kind,trigger){
   opener=trigger;if(kind==='vacancy'){$('#vacancyOnly').click();syncState();return}if(kind==='type'){$('.care-type-toggle').click();syncState();return}const content=dialog.querySelector('.care-search-sheet-body');content.replaceChildren();apply=()=>{};
   dialog.querySelector('h2').textContent={search:'기관 검색',region:'지역 선택',grade:'평가등급',filter:'검색 조건',sort:'정렬'}[kind];
   if(kind==='search'||kind==='region'){
    let input;
    {
     const field=document.createElement('div');field.className='care-sheet-query';
     input=document.createElement('input');input.type='search';input.placeholder='읍·면·동, 기관명, 주소, 기관기호';input.setAttribute('aria-label','검색어');input.value=$('#q').value;
     const voice=document.createElement('button');voice.type='button';voice.className='care-sheet-voice';voice.setAttribute('aria-label','음성검색');voice.setAttribute('aria-pressed','false');voice.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M8 22h8"/></svg>';
     const status=document.createElement('p');status.className='care-sheet-voice-status';status.setAttribute('role','status');status.hidden=true;
     voiceSession=CareVoiceSearch.createSession(window.SpeechRecognition||window.webkitSpeechRecognition,result=>{
      if(!dialog.open)return;if(result.text!==undefined)input.value=result.text;
      status.hidden=false;status.textContent=result.message;
      const busy=['starting','listening','stopping'].includes(result.state);voice.setAttribute('aria-pressed',String(busy));voice.setAttribute('aria-label',busy?'음성 인식 중지':'음성검색');voice.disabled=result.state==='stopping';
     });
     voice.onclick=()=>{if(voice.getAttribute('aria-pressed')==='true')voiceSession.stop();else voiceSession.start()};
     input.addEventListener('input',()=>{voiceSession?.cancel();voice.setAttribute('aria-pressed','false');voice.setAttribute('aria-label','음성검색');voice.disabled=false;status.hidden=true});
     input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();apply();close()}};
     field.append(input,voice);content.append(field,status);
    }
    const province=$('#province').cloneNode(true),city=$('#city').cloneNode(true);province.removeAttribute('id');city.removeAttribute('id');city.disabled=false;province.value=$('#province').value;city.value=$('#city').value;
    province.onchange=()=>{const original=$('#province'),old=original.value,oldCity=$('#city').value;try{original.value=province.value;updateCities();city.innerHTML=$('#city').innerHTML}finally{original.value=old;updateCities();$('#city').value=oldCity}};
    const regions=document.createElement('div');regions.className='care-sheet-regions';regions.append(province,city);
    const locate=document.createElement('button');locate.type='button';locate.textContent='내 위치로 찾기';locate.onclick=()=>{if(input){$('#q').value=input.value;$('#q').dispatchEvent(new Event('input',{bubbles:true}))}close();(document.body.dataset.careMode==='list'?$('[data-list-locate]'):$('#locateBtn'))?.click()};content.prepend(regions);content.append(locate);
    apply=()=>{if(input)$('#q').value=input.value;$('#province').value=province.value;updateCities();$('#city').value=city.value;$('#searchBtn').click()};
   }else if(kind==='sort'){
    const source=$('#sort');let selected=source.value;
    for(const option of source.options){const button=document.createElement('button');button.type='button';button.textContent=option.textContent;button.dataset.sortChoice=option.value;button.disabled=option.disabled;button.setAttribute('aria-pressed',String(option.value===selected));button.onclick=()=>{selected=option.value;content.querySelectorAll('[data-sort-choice]').forEach(node=>node.setAttribute('aria-pressed',String(node.dataset.sortChoice===selected)))};content.append(button)}
    apply=()=>{source.value=selected;source.dispatchEvent(new Event('change',{bubbles:true}))};
   }else if(kind==='grade'){
    const sources=[...document.querySelectorAll('[data-filter="grade"]')];const chosen=new Set(sources.filter(b=>b.classList.contains('active')).map(b=>b.dataset.value));
    for(const source of sources){const b=document.createElement('button');b.type='button';b.textContent=source.textContent;b.dataset.value=source.dataset.value;b.setAttribute('aria-pressed',String(chosen.has(b.dataset.value)));b.onclick=()=>{const v=b.dataset.value;if(v==='all'){chosen.clear();chosen.add('all')}else{chosen.delete('all');chosen.has(v)?chosen.delete(v):chosen.add(v);if(!chosen.size)chosen.add('all')}content.querySelectorAll('button').forEach(n=>n.setAttribute('aria-pressed',String(chosen.has(n.dataset.value))))};content.append(b)}
    apply=()=>{sources.find(b=>b.dataset.value==='all')?.click();for(const b of sources)if(b.dataset.value!=='all'&&chosen.has(b.dataset.value))b.click()};
   }else{$('.care-mobile-filter-toggle').click();syncState();return}
   dialog.querySelector('footer button').textContent=kind==='search'||kind==='region'?'조회':'적용';
   dialog.showModal();fitSheet();content.scrollTop=0;syncState();
   if(kind==='search')content.querySelector('input')?.focus({preventScroll:true});
   if(kind==='region')content.querySelector('select')?.focus({preventScroll:true});
  }
  // Keep the original action and its registered listeners on desktop and mobile.
  const submit=$('#searchBtn'),grid=submit?.closest('.filter-grid'),panel=grid?.closest('.filters');
  if(panel){
   const home=document.createComment('care search action');
   submit.before(home);
   const footer=document.createElement('div');footer.className='care-conditions-footer';
   const reset=document.createElement('button');
   reset.type='button';reset.textContent='초기화';footer.append(reset);
   const stage=detail=>$('#advancedSearch')?.dispatchEvent(new CustomEvent('care-filter-stage',{detail}));
   const trigger=$('.care-mobile-filter-toggle');
   let detach=null,draft=null;
   const module=import('./required-filter-0.4.64.js');
   const groups=['grade','score','confidence'];
   const paint=()=>panel.querySelectorAll('[data-filter]').forEach(b=>{
    const set=draft[b.dataset.filter];
    if(!set)return;
    const active=b.dataset.value==='all'?!set.size:set.has(b.dataset.value);
    b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));
   });
   reset.onclick=()=>{
    if(!draft)return;
    for(const set of Object.values(draft))set.clear();
    paint();stage('reset');
   };
   panel.addEventListener('click',e=>{
    if(!draft)return;
    const button=e.target.closest('[data-filter]');
    if(button&&draft[button.dataset.filter]){
     e.preventDefault();e.stopImmediatePropagation();
     const set=draft[button.dataset.filter],v=button.dataset.value;
     if(v==='all')set.clear();else if(!set.delete(v))set.add(v);
     paint();return;
    }
    if(!submit.contains(e.target))return;
    e.preventDefault();e.stopImmediatePropagation();
    for(const key of groups){
     const values=multiFilterSet(key);
     values.clear();for(const value of draft[key])values.add(value);
    }
    if(!draft.grade.size||[...draft.grade].some(v=>ExcellentScope.historyModes.includes(v))){
     pausedHistory=[];CareAdvancedSearch.updateFilterUrl({awardHistory:''});
    }
    CareAdvancedSearch.updateFilterUrl({grades:[...draft.grade].sort().join(','),scores:[...draft.score].sort().join(','),conf:[...draft.confidence].sort().join(',')});
    stage('apply');draft=null;
    $('.care-filter-panel-close').click();
    void refreshAfterFilterClick();
   },true);
   const restore=()=>{
    const showing=document.body.classList.contains('care-mobile-filters-open');
    if(showing){
     if(footer.parentNode!==panel)panel.append(footer);
     if(submit.parentNode!==footer)footer.append(submit);
     if(!draft){
      draft=Object.fromEntries(groups.map(key=>[key,new Set(multiFilterSet(key))]));
      stage('open');panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');
      panel.setAttribute('aria-label','상세 필터');panel.scrollTop=0;
      module.then(({attachFilterShell})=>{
       if(!draft||detach)return;
       detach=attachFilterShell({panel,header:panel.querySelector('.care-filter-panel-head'),footer,submit,
        triggers:[trigger,bar.querySelector('[data-sheet=filter]'),$('[data-mobile-focus=filter]')]});
      });
      panel.querySelector('.care-filter-panel-close')?.focus({preventScroll:true});
     }
    }else if(footer.isConnected){
     if(draft){stage('cancel');draft=null}
     for(const key of groups)syncMultiFilterButtons(key);
     detach?.();detach=null;trigger.setAttribute('aria-expanded','false');
     panel.removeAttribute('role');panel.removeAttribute('aria-modal');panel.removeAttribute('aria-label');
     home.after(submit);footer.remove();
    }
   };
   new MutationObserver(restore).observe(document.body,{attributes:true,attributeFilter:['class']});
   media.addEventListener('change',restore);restore();
  }
  window.CareSearchSheet=Object.freeze({open(kind,trigger){
   if(!media.matches||!['search','region'].includes(kind))return false;
   if(!dialog.open)open(kind,trigger);
   return true;
  }});
  bar.onclick=e=>{const b=e.target.closest('[data-sheet]');if(b)open(b.dataset.sheet,b)};
  function syncState(){
   const viewTools=$('[data-list-tools-toggle]');if(viewTools)viewTools.textContent=media.matches&&document.body.dataset.careWorkspace==='search'?'보기':'보기·정렬';
   const selectedType=$('.care-type-value')?.textContent.trim();
   const grades=[...document.querySelectorAll('[data-filter="grade"].active:not([data-value="all"])')];
   const input=$('#vacancyOnly');
   const values={sort:$('#sort').selectedOptions[0]?.textContent||'',type:selectedType&&selectedType!=='유형 선택'?selectedType:'',vacancy:input.checked?'켜짐':'',search:$('#q').value.trim()?'1':'',region:$('#city').value||($('#province').value?$('#province').selectedOptions[0]?.text:''),grade:grades.length?String(grades.length):'',filter:Number($('.care-mobile-filter-toggle').dataset.filterCount)>0?$('.care-mobile-filter-toggle').dataset.filterCount:''};
   for(const button of bar.querySelectorAll('[data-sheet]')){
    const key=button.dataset.sheet,badge=button.querySelector('b');const expanded=key==='type'?!!$('#careTypePanel')?.open:key==='filter'?document.body.classList.contains('care-mobile-filters-open'):dialog.open&&opener===button;
    badge.textContent=key==='vacancy'?'':values[key];badge.hidden=key==='vacancy'||!values[key];button.classList.toggle('has-condition',!!values[key]);button.classList.toggle('is-open',expanded);
    if(key==='vacancy'){button.setAttribute('aria-pressed',String(input.checked));button.disabled=input.disabled;button.hidden=input.closest('label').hidden||$('#vacancyTools').hidden}else button.setAttribute('aria-expanded',String(expanded));
   }
  }
  const observer=new MutationObserver(syncState);
  observer.observe(document.body,{attributes:true,attributeFilter:['class']});
  observer.observe($('#filterLines'),{subtree:true,attributes:true,attributeFilter:['class']});
  observer.observe($('.care-mobile-filter-toggle'),{attributes:true,attributeFilter:['data-filter-count']});
  observer.observe($('#vacancyOnly'),{attributes:true,attributeFilter:['disabled']});
  observer.observe($('#vacancyOnly').closest('label'),{attributes:true,attributeFilter:['hidden']});
  observer.observe($('#vacancyTools'),{attributes:true,attributeFilter:['hidden']});
  observer.observe($('#careTypePanel'),{attributes:true,attributeFilter:['open']});
  $('#careTypePanel').addEventListener('close',()=>{if(opener?.dataset.sheet==='type')opener.focus()});
  document.addEventListener('change',syncState);document.addEventListener('input',syncState);document.addEventListener('click',()=>queueMicrotask(syncState));
  media.addEventListener('change',()=>{if(dialog.open)close()});document.body.classList.add('care-compact-ready');syncState();
  return true;
 }
 const timer=setInterval(()=>{if(init())clearInterval(timer)},100);setTimeout(()=>clearInterval(timer),30000);
})();
