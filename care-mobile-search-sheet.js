/* Mobile search controls reuse the existing search/filter state. */
(()=>{
 const media=matchMedia('(max-width:1000px)');
 const $=s=>document.querySelector(s);
 function init(){
  if(!$('.care-type-toggle')||!$('.care-mode-toggle')||!$('.care-mobile-filter-toggle'))return false;
  const bar=document.createElement('nav');bar.className='care-compact-search';bar.setAttribute('aria-label','기관 검색 조건');
  bar.innerHTML=[['type','돌봄유형'],['vacancy','남은자리'],['search','검색'],['region','지역'],['grade','평가'],['filter','필터']].map(([key,label])=>`<button type="button" data-sheet="${key}" ${key==='vacancy'?'aria-pressed="false"':'aria-haspopup="dialog" aria-expanded="false"'}><span>${label}</span><b class="care-condition-badge" hidden></b></button>`).join('');
  $('.care-type-header').after(bar);
  const dialog=document.createElement('dialog');dialog.className='care-search-sheet';dialog.innerHTML='<header><h2 id="careSearchSheetTitle"></h2><button aria-label="닫기" type="button">×</button></header><div class="care-search-sheet-body"></div><footer><button type="button">적용</button></footer>';dialog.setAttribute('aria-labelledby','careSearchSheetTitle');document.body.append(dialog);
  let apply=()=>{},opener;
  const close=()=>dialog.close();dialog.querySelector('header button').onclick=close;dialog.addEventListener('click',e=>{if(e.target===dialog)close()});dialog.addEventListener('close',()=>{syncState();opener?.focus()});dialog.querySelector('footer button').onclick=()=>{apply();close()};
  function open(kind,trigger){
   opener=trigger;if(kind==='vacancy'){$('#vacancyOnly').click();syncState();return}if(kind==='type'){$('.care-type-toggle').click();syncState();return}const content=dialog.querySelector('.care-search-sheet-body');content.replaceChildren();apply=()=>{};
   dialog.querySelector('h2').textContent={search:'기관 검색',region:'지역 선택',grade:'평가등급',filter:'검색 조건'}[kind];
   if(kind==='search'){
    const input=document.createElement('input');input.type='search';input.placeholder='기관명, 주소, 기관기호';input.setAttribute('aria-label','검색어');input.value=$('#q').value;content.append(input);apply=()=>{$('#q').value=input.value;$('#searchBtn').click()};input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();apply();close()}};
   }else if(kind==='region'){
    const province=$('#province').cloneNode(true),city=$('#city').cloneNode(true);province.removeAttribute('id');city.removeAttribute('id');province.value=$('#province').value;city.value=$('#city').value;
    province.onchange=()=>{const original=$('#province'),old=original.value,oldCity=$('#city').value;original.value=province.value;updateCities();city.innerHTML=$('#city').innerHTML;original.value=old;updateCities();$('#city').value=oldCity};
    const locate=document.createElement('button');locate.textContent='내 위치로 찾기';locate.onclick=()=>{close();$('#locateBtn').click()};content.append(province,city,locate);
    apply=()=>{$('#province').value=province.value;updateCities();$('#city').value=city.value;$('#searchBtn').click()};
   }else if(kind==='grade'){
    const sources=[...document.querySelectorAll('[data-filter="grade"]')];const chosen=new Set(sources.filter(b=>b.classList.contains('active')).map(b=>b.dataset.value));
    for(const source of sources){const b=document.createElement('button');b.type='button';b.textContent=source.textContent;b.dataset.value=source.dataset.value;b.setAttribute('aria-pressed',String(chosen.has(b.dataset.value)));b.onclick=()=>{const v=b.dataset.value;if(v==='all'){chosen.clear();chosen.add('all')}else{chosen.delete('all');chosen.has(v)?chosen.delete(v):chosen.add(v);if(!chosen.size)chosen.add('all')}content.querySelectorAll('button').forEach(n=>n.setAttribute('aria-pressed',String(chosen.has(n.dataset.value))))};content.append(b)}
    apply=()=>{sources.find(b=>b.dataset.value==='all')?.click();for(const b of sources)if(b.dataset.value!=='all'&&chosen.has(b.dataset.value))b.click()};
   }else{$('.care-mobile-filter-toggle').click();syncState();return}
   dialog.showModal();syncState();
  }
  bar.onclick=e=>{const b=e.target.closest('[data-sheet]');if(b)open(b.dataset.sheet,b)};
  function syncState(){
   const selectedType=$('.care-type-value')?.textContent.trim();
   const grades=[...document.querySelectorAll('[data-filter="grade"].active:not([data-value="all"])')];
   const input=$('#vacancyOnly');
   const values={type:selectedType&&selectedType!=='유형 선택'?selectedType:'',vacancy:input.checked?'켜짐':'',search:$('#q').value.trim()?'1':'',region:$('#city').value||$('#province').value||'',grade:grades.length?String(grades.length):'',filter:Number($('.care-mobile-filter-toggle').dataset.filterCount)>0?$('.care-mobile-filter-toggle').dataset.filterCount:''};
   for(const button of bar.querySelectorAll('[data-sheet]')){
    const key=button.dataset.sheet,badge=button.querySelector('b');const expanded=key==='type'?!!$('#careTypePanel')?.open:key==='filter'?document.body.classList.contains('care-mobile-filters-open'):dialog.open&&opener===button;
    badge.textContent=key==='vacancy'?'':values[key];badge.hidden=key==='vacancy'||!values[key];button.classList.toggle('has-condition',!!values[key]);button.classList.toggle('is-open',expanded);
    if(key==='vacancy'){button.setAttribute('aria-pressed',String(input.checked));button.disabled=input.disabled;button.hidden=$('#vacancyTools').hidden}else button.setAttribute('aria-expanded',String(expanded));
   }
  }
  const observer=new MutationObserver(syncState);
  observer.observe(document.body,{attributes:true,attributeFilter:['class']});
  observer.observe($('#filterLines'),{subtree:true,attributes:true,attributeFilter:['class']});
  observer.observe($('.care-mobile-filter-toggle'),{attributes:true,attributeFilter:['data-filter-count']});
  observer.observe($('#vacancyOnly'),{attributes:true,attributeFilter:['disabled']});
  observer.observe($('#vacancyTools'),{attributes:true,attributeFilter:['hidden']});
  observer.observe($('#careTypePanel'),{attributes:true,attributeFilter:['open']});
  $('#careTypePanel').addEventListener('close',()=>{if(opener?.dataset.sheet==='type')opener.focus()});
  document.addEventListener('change',syncState);document.addEventListener('input',syncState);document.addEventListener('click',()=>queueMicrotask(syncState));
  media.addEventListener('change',()=>{if(dialog.open)close()});document.body.classList.add('care-compact-ready');syncState();
  return true;
 }
 const timer=setInterval(()=>{if(init())clearInterval(timer)},100);setTimeout(()=>clearInterval(timer),30000);
})();
