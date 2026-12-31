import {occupancyScope,benefitLines} from './care-occupancy.mjs';
import {programCards,bindProgramFilters} from './care-detail-programs.mjs';
export {programCards} from './care-detail-programs.mjs';
import {evaluationsFor} from './care-evaluation-history.mjs';
import {groupStaff,staffChart} from './care-detail-staff.mjs';
export {bindStaffCharts} from './care-detail-staff.mjs';
import {classify as classifyPhoto} from './care-photos-common.js';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const expectedVacancyTypes=new Set(['facility','daycare','short-stay','dementia']);
const safePhotoUrl=value=>{try{const u=new URL(value);return ['https:','http:'].includes(u.protocol)?u.href:''}catch{return ''}};
const detailKnown=value=>value!==null&&value!==undefined&&String(value).trim()!=='';
const detailNumber=value=>detailKnown(value)&&Number.isFinite(Number(value))?Number(value):null;
function expectedVacancy(capacity){
 const values=[capacity?.capacity,capacity?.current?.male,capacity?.current?.female];
 if(values.some(value=>!detailKnown(value)))return null;
 const [total,male,female]=values.map(detailNumber);
 if(total===null||male===null||female===null)return null;
 const current=male+female;
 return {total,current,value:Math.max(0,total-current),overCapacity:current>total};
}
const detailDate=value=>{if(!value)return'미확인';const date=new Date(value);return Number.isNaN(date.valueOf())?String(value):date.toLocaleDateString('ko-KR',{timeZone:'Asia/Seoul'});};
function detailField(label,value,{href='',note='',className=''}={}){
 if(!detailKnown(value))return'';
 const body=href?`<a href="${esc(href)}" ${/^https?:/.test(href)?'target="_blank" rel="noopener"':''}>${esc(value)}</a>`:esc(value);
 return `<div${className?` class="${esc(className)}"`:''}><dt>${esc(label)}</dt><dd>${body}${note?`<small>${esc(note)}</small>`:''}</dd></div>`;
}
const summaryContactIcons = {
        address: '<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
        phone: '<path d="m5 3 3-1 3 6-2 2a15 15 0 0 0 5 5l2-2 6 3-1 3c-.4 1.3-1.8 2-3.1 1.7C10.2 18.9 4.8 13.4 3.2 6.1 3 4.8 3.7 3.5 5 3Z"/>',
        hours: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
        email: '<rect x="2.5" y="4.5" width="19" height="15" rx="2"/><path d="m3.5 6 8.5 6 8.5-6"/>',
        website: '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
        parking: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M9.5 17V7.5H13a3 3 0 0 1 0 6H9.5"/>'
    };
function summaryContactIcon(key){return `<svg class="care-summary-contact-icon" viewBox="0 0 24 24" aria-hidden="true">${summaryContactIcons[key]||summaryContactIcons.address}</svg>`;}
function summaryContactField(key,label,value,options={}){return detailField(label,value,options).replace(`<dt>${esc(label)}</dt>`,`<dt>${summaryContactIcon(key)}${esc(label)}</dt>`);}
export function detailSection(id,title,description,body){const stamp=id==='staff'?body?.match(/<p class="care-staff-updated">[\s\S]*?<\/p>/)?.[0]||'':'';if(stamp)body=body.replace(stamp,'');return body?`<section class="hc-facility-detail-section" id="facility-detail-${id}" aria-labelledby="facility-detail-${id}-title"><div class="hc-facility-detail-heading"><div class="care-detail-heading-row"><h3 id="facility-detail-${id}-title">${esc(title)}</h3>${stamp}</div>${description?`<p>${esc(description)}</p>`:''}</div>${body}</section>`:'';}
function detailMetrics(items){const rows=items.filter(([,value])=>detailKnown(value));return rows.length?`<dl class="hc-facility-detail-metrics">${rows.map(([label,value,note,className])=>detailField(label,value,{note,className})).join('')}</dl>`:'';}
export function facilityServiceChoices(payload){
 const doc=payload?.document||{},registered=[...(doc.basic?.services||[]),...(doc.services||[])],choices=new Map();
 for(const item of registered){if(item.code)choices.set(String(item.code),{code:String(item.code),name:item.name||String(item.code)});}
 for(const code of Object.keys(doc.serviceDetails||{}))if(!choices.has(code))choices.set(code,{code,name:code});
 if(!choices.size&&doc.institutionTypeCode)choices.set(String(doc.institutionTypeCode),{code:String(doc.institutionTypeCode),name:String(doc.institutionTypeCode)});
 return [...choices.values()];
}
function facilityServiceDocument(payload,serviceCode){
 const document=payload?.document||{},code=serviceCode||payload?.detail?.serviceCode||document.institutionTypeCode;
 const detail=document.serviceDetails?.[code]||((!code||payload?.detail?.serviceCode===code||(!payload?.detail?.serviceCode&&!Object.keys(document.serviceDetails||{}).length))?payload?.detail:null)||{};
 const sections=detail.sections||{},primary=document.institutionTypeCode;
 const legacyAllowed=!code||code===primary||(!primary&&!Object.keys(document.serviceDetails||{}).length);
 const scoped=key=>sections[key]??(legacyAllowed?document[key]:undefined);
 return {...document,basic:{...(document.basic||{}),...(sections.general||{}),services:facilityServiceChoices(payload)},capacity:scoped('capacity'),staff:scoped('staff'),facility:sections.facilities??(legacyAllowed?document.facility:undefined),nonCovered:scoped('nonCovered'),programs:detail.officialPage?.tabs?.['17']?.programs??scoped('programs'),officialPage:detail.officialPage??(legacyAllowed?document.officialPage:undefined),cctv:scoped('cctv'),collectedAt:detail.collectedAt??document.collectedAt,serviceFallbackAllowed:legacyAllowed};
}
// Never substitute the institution's other benefits for an incomplete group.
function scopedCapacity(scope){
 const sum=(field,gender)=>{
  const values=scope.parts.map(p=>p.section?.[field]?.[gender]);
  return values.length&&values.every(n=>Number.isSafeInteger(n)&&n>=0)?values.reduce((a,b)=>a+b,0):null;
 };
 const pair=field=>({male:sum(field,'male'),female:sum(field,'female')});
 return {capacity:scope.total,current:scope.known?pair('current'):{},reserved:pair('reserved')};
}
export function originalTables(tables=[]){return tables.map(table=>`<div class="care-source-table-wrap"><table class="care-source-table"><caption>${esc(table.caption||'공개 상세자료')}</caption><tbody>${(table.rows||[]).map(row=>`<tr>${(row.cells||[]).map(cell=>{const tag=cell.header?'th':'td';return `<${tag} colspan="${Math.max(1,Math.min(30,Number(cell.colspan)||1))}" rowspan="${Math.max(1,Math.min(30,Number(cell.rowspan)||1))}">${esc(cell.text??'—')}</${tag}>`;}).join('')}</tr>`).join('')}</tbody></table></div>`).join('');}
export function tableGrid(table){
 const grid=[];
 for(const [y,row] of (table.rows||[]).entries()){grid[y]||=[];let x=0;for(const cell of row.cells||[]){while(grid[y][x])x++;for(let dy=0;dy<(Number(cell.rowspan)||1);dy++){grid[y+dy]||=[];for(let dx=0;dx<(Number(cell.colspan)||1);dx++)grid[y+dy][x+dx]=cell;}x+=Number(cell.colspan)||1;}}
 return grid;
}
export function staffCategories(tables=[]){
 const results=[];
 for(const table of tables.filter(t=>/인력/.test(t.caption||'')&&!/근속/.test(t.caption||''))){const grid=tableGrid(table),headerRows=grid.filter(r=>r.every(c=>c.header)),dataRows=grid.filter(r=>r.some(c=>!c.header));
 for(const row of dataRows){const items=[];let declaredTotal=null;for(let i=1;i<row.length;i++){const label=[...new Set(headerRows.map(r=>r[i]?.text).filter(Boolean))].join(' · '),raw=String(row[i]?.text||'').replace(/[,명\s]/g,''),value=/^\d+$/.test(raw)?Number(raw):null;if(/^(총인원|계|합계)$/.test(label))declaredTotal=value;else if(label)items.push({label,value});}if(items.length)results.push({service:row[0]?.text||'',items,declaredTotal});}}
 const groups=new Map();for(const item of results){if(!groups.has(item.service)||groups.get(item.service).items.length<item.items.length)groups.set(item.service,item);}return [...groups.values()];
}
export function detailBadges(payload,serviceCode){
 const doc=facilityServiceDocument(payload,serviceCode),fields=doc.officialPage?.tabs?.['11']?.fields||{},badges=[];
 for(const name of ['전문인배상책임보험','손해배상책임보험']){const value=String(fields[name]||'').trim();if(value)badges.push(`${name} ${value==='Y'?'':value==='N'?'미가입':value}`.trim());}
 if(/^(Y|제공|예)$/.test(String(fields['통합재가급여 제공']||'')))badges.push('통합재가급여'+(fields['통합재가급여 유형']?' · '+fields['통합재가급여 유형']:''));
 const names={'1':'인지·여가','2':'신체활동','3':'특화 프로그램'};
 for(const p of doc.programs||[])if(names[p.type])badges.push(names[p.type]);
 const tables=doc.officialPage?.tabs?.['19']?.tables||doc.cctv||[];
 if(Array.isArray(tables)&&tables.some(t=>(t.rows||[]).some(r=>r.cells?.[1]&&!r.cells[1].header&&parseInt(r.cells[1].text,10)>0)))badges.push('CCTV 설치');
 return [...new Set(badges)];
}
export function bindProgramSelect(host,payload,serviceCode){
 const root=host.querySelector('[data-program-browser]');if(!root)return;bindProgramFilters(root);
 const choices=facilityServiceChoices(payload);if(!choices.length)return;
 const select=document.createElement('select');select.setAttribute('aria-label','프로그램 급여종류');select.innerHTML=choices.map(item=>`<option value="${esc(item.code)}">${esc(item.name)}</option>`).join('');select.value=choices.some(item=>item.code===serviceCode)?serviceCode:choices[0].code;
 const wrapper=document.createElement('label');wrapper.className='care-program-select';wrapper.textContent='급여종류 ';wrapper.append(select);root.prepend(wrapper);
 select.onchange=()=>{root.querySelector('[data-program-cards]').innerHTML=programCards(facilityServiceDocument(payload,select.value).programs??[]);};
 select.onchange();
}
export function photoCategory(photo){
 const value=String(photo.category||photo.categoryContext||'').trim();
 if(value&&value!=='전체')return /시설.*(구조|전경)|시설전경/.test(value)?'시설구조·전경':value;
 const inferred=classifyPhoto(photo.title||photo.alt||'');
 return ['외관','생활공간'].includes(inferred)?'시설구조·전경':inferred==='기타'?'기타 사진':inferred;
}
function isExteriorPhoto(photo){
 const text=String(photo.title||photo.alt||'').replace(/\s+/g,'');
 return /외관|외부|건물전경|건물정면|외벽|시설전경|센터전경|건물전체|^건물$/.test(text)&&!/내부|실내/.test(text);
}
export function sortDetailPhotos(photos=[]){return [...photos].sort((a,b)=>{const x=photoCategory(a),y=photoCategory(b);return x===y?(x==='시설구조·전경'?Number(isExteriorPhoto(b))-Number(isExteriorPhoto(a)):0):x==='시설구조·전경'?-1:y==='시설구조·전경'?1:x.localeCompare(y,'ko');});}
export function combineDetailPhotos(official=[],direct=[]){
 const order=direct.some(photo=>photo.isInstitutionCover)?[...direct,...official]:[...official,...direct],seen=new Set();
 return order.filter(photo=>{const url=safePhotoUrl(photo.url||photo.thumbnailUrl);if(!url||seen.has(url))return false;seen.add(url);return true;});
}
export function registerUnifiedDetailPhotos(host,photos){
 host.dataset.photoUnified='';
 host.carePhotoCatalog=photos.filter(p=>safePhotoUrl(p.url||p.thumbnailUrl)).map(p=>({url:safePhotoUrl(p.url||p.thumbnailUrl),thumbnailUrl:safePhotoUrl(p.thumbnailUrl||p.url),title:p.title||p.alt||'기관 등록사진'}));
}
export function registerDetailPhotos(host,photos){host.carePhotoCatalog=sortDetailPhotos(photos).filter(p=>safePhotoUrl(p.url||p.thumbnailUrl)).map(p=>({url:safePhotoUrl(p.url||p.thumbnailUrl),thumbnailUrl:safePhotoUrl(p.thumbnailUrl||p.url),title:p.title||p.alt||'기관 등록사진'}));}
let photoTabsId=0;
export function mountPhotoCategories(host,photos,render){
 photos=sortDetailPhotos(photos);registerDetailPhotos(host,photos);
 const names=[...new Set(photos.map(photoCategory))].sort((a,b)=>(a==='시설구조·전경'?-1:b==='시설구조·전경'?1:a.localeCompare(b,'ko')));
 if(!names.length){host.innerHTML='<p>등록된 사진이 없습니다.</p>';return;}
 host.innerHTML='<div class="care-photo-category-tabs" role="tablist" aria-label="사진 카테고리"></div><div role="tabpanel" tabindex="0"></div>';
 const tabs=host.firstElementChild,panel=host.lastElementChild,uid='photo-tabs-'+(++photoTabsId);panel.id=uid+'-panel';
 const choose=name=>{for(const button of tabs.children){const active=button.dataset.category===name;button.setAttribute('aria-selected',String(active));button.tabIndex=active?0:-1;if(active)panel.setAttribute('aria-labelledby',button.id);}panel.innerHTML=render(photos.filter(p=>photoCategory(p)===name));};
 for(const name of names){const button=document.createElement('button');button.type='button';button.setAttribute('role','tab');button.id=uid+'-'+names.indexOf(name);button.setAttribute('aria-controls',panel.id);button.dataset.category=name;button.textContent=name+' '+photos.filter(p=>photoCategory(p)===name).length;button.onclick=()=>choose(name);button.onkeydown=e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const index=names.indexOf(name),next=e.key==='Home'?0:e.key==='End'?names.length-1:(index+(e.key==='ArrowRight'?1:-1)+names.length)%names.length;tabs.children[next].click();tabs.children[next].focus();};tabs.append(button);}choose(names[0]);
}
export function tenureDiagram(tables=[]){
 const table=tables.find(item=>/근속/.test(item.caption||''));if(!table)return '';
 const headings=table.rows?.[0]?.cells?.map(cell=>cell.text)||[],colors=['#b6dcd0','#7fc4b1','#49a58e','#287e68','#155540'];
 return `<section class="care-tenure"><h4>근속기간별 인력 분포</h4>${(table.rows||[]).slice(1).map(row=>{
 const cells=row.cells||[],values=cells.slice(2).map(cell=>/^\d+$/.test(String(cell.text).trim())?Number(cell.text):null),total=Number(cells[1]?.text);
 return `<div class="care-tenure-row"><header><strong>${esc(cells[0]?.text)}</strong><span>${Number.isFinite(total)?total+'명':'미확인'}</span></header><div class="care-tenure-track">${values.map((value,i)=>value>0?`<span style="flex:${value};background:${colors[i%colors.length]};color:${i>=2?'#fff':'#102f24'}">${esc(headings[i+2])}<b>${value}명</b></span>`:'').join('')||'<span class="care-tenure-empty">'+(values.some(v=>v!==null)?'0명':'미확인')+'</span>'}</div></div>`;}).join('')}</section>`;
}
export function facilityDetailHtml(row,payload,{sourceDate,serviceCode,type}={}){
 const scope=expectedVacancyTypes.has(type)&&row.i&&row.t?occupancyScope(row,{details:payload}):null;
 const document=facilityServiceDocument(payload,serviceCode),basic=document.basic||{},fields=document.officialPage?.tabs?.['11']?.fields||{},pick=(...keys)=>keys.map(key=>fields[key]).find(detailKnown);
 if(!document.serviceFallbackAllowed)row={...row,z:undefined};
 const other=payload?.detail?.sections?.other||payload?.document?.serviceDetails?.[serviceCode]?.sections?.other||{};
 const phone=pick('전화번호')||basic.phone||'',email=pick('이메일주소','이메일')||'',website=pick('홈페이지 주소','홈페이지')||other.homepage||'',operation=pick('운영시간')||'',transport=pick('교통편')||other.transport||'',parking=pick('주차시설')||other.parking||'';
 const websiteDisplay=String(website).replace(/^https?:\/\/(?=https?:\/\/)/i,''),homepage=safePhotoUrl(/^https?:/i.test(websiteDisplay)?websiteDisplay:'https://'+websiteDisplay),phoneHref=String(phone).replace(/[^0-9+]/g,'').length>=7?`tel:${String(phone).replace(/[^0-9+]/g,'')}`:'',emailHref=/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)?`mailto:${email}`:'';
 const contactFlat=`<dl class="hc-facility-detail-list">${detailField('전화번호',phone,{href:phoneHref})}${detailField('이메일',email,{href:emailHref})}${detailField('홈페이지',website,{href:homepage})}${detailField('운영시간',operation)}${detailField('제공서비스',pick('제공서비스')||row.tn)}${detailField('주소',basic.address||row.a)}${detailField('교통편',transport)}${detailField('주차시설',parking)}${detailField('지정일자',pick('지정일자')||basic.designationDate||row.d)}${detailField('설치신고일자',pick('설치신고일자')||basic.installationDate)}${detailField('전문인배상책임보험',pick('전문인배상책임보험')==='Y'?'가입':pick('전문인배상책임보험')==='N'?'미가입':'미확인')}${detailField('손해배상책임보험',pick('손해배상책임보험')==='Y'?'가입':pick('손해배상책임보험')==='N'?'미가입':'미확인')}</dl>`;
 const extraFields=Object.entries(fields).filter(([key])=>!['장기요양기관','통합재가급여 제공','통합재가급여 유형'].includes(key)&&!['전화번호','이메일','이메일주소','홈페이지','홈페이지 주소','운영시간','제공서비스','주소','교통편','주차시설','지정일자','설치신고일자','전문인배상책임보험','손해배상책임보험'].includes(key));
 const entries=[['연락·운영',['전화번호','이메일','홈페이지','운영시간']],['방문 안내',['주소','교통편','주차시설']],['등록·서비스',['제공서비스','지정일자','설치신고일자']],['안전·보험',[]]];
 const fieldsHtml=contactFlat.match(/<div(?: class="[^"]*")?><dt>[\s\S]*?<\/div>/g)||[];
 const contact='<div class="care-detail-info-groups">'+entries.map(([title,labels])=>{const fields=fieldsHtml.filter(html=>labels.some(label=>html.includes('<dt>'+label+'</dt>'))).join('');return fields?'<section class="care-detail-info-card"><h4>'+title+'</h4><dl class="hc-facility-detail-list">'+fields+'</dl></section>':''}).join('')+(extraFields.length?'<section class="care-detail-info-card"><h4>추가 기관정보</h4><dl class="hc-facility-detail-list">'+extraFields.map(([key,value])=>detailField(key,value==='Y'?'제공·가입':value==='N'?'미제공·미가입':value)).join('')+'</dl></section>':'')+'</div>';
 const summaryBody=`<section class="care-summary-contact"><h3>위치·연락처</h3><dl class="hc-facility-detail-list"><div class="care-summary-address"><dt>${summaryContactIcon('address')}주소</dt><dd>${esc(basic.address||row.a||'주소 미공개')}</dd><dd class="care-summary-actions"><a href="https://map.naver.com/p/search/${encodeURIComponent(basic.address||row.a||row.n||'')}" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 10 18-7-7 18-3-8-8-3Z"/></svg>길안내</a><button type="button" data-summary-copy-address ${basic.address||row.a?'':'disabled'}><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 8V3H3v13h5"/></svg>주소 복사</button><button type="button" data-summary-share><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.7 10.7 6.6-4.2M8.7 13.3l6.6 4.2"/></svg>공유</button></dd></div>${summaryContactField('phone','전화번호',phone,{href:phoneHref})}${summaryContactField('hours','운영시간',operation)}${summaryContactField('email','이메일',email,{href:emailHref})}${summaryContactField('website','홈페이지',websiteDisplay,{href:homepage})}${summaryContactField('parking','주차 안내',parking)}${summaryContactField('address','교통편',transport)}</dl></section><section class="care-summary-registration"><h3>이용·기관 정보</h3><dl class="hc-facility-detail-list">${detailField('이용정보',pick('제공서비스')||row.tn||basic.services?.find(s=>s.code===serviceCode)?.name||'미확인')}${detailField('지정일',pick('지정일자')||basic.designationDate||row.d||'미확인')}${detailField('기관기호',row.i||payload.document?.institutionId||'미확인')}</dl></section>`;
 const capacity=scope?scopedCapacity(scope):document.capacity||{},current=capacity.current||{},reserved=capacity.reserved||{};
 const currentTotal=[current.male,current.female].map(detailNumber).reduce((a,b)=>a===null||b===null?null:a+b,0);
 const reservedTotal=[reserved.male,reserved.female].map(detailNumber).filter(v=>v!==null).reduce((sum,value)=>sum+value,0);
 const total=scope?scope.total:capacity.capacity??row.z;
 const review=scope?Boolean(scope.review||scope.pending):total===0&&currentTotal>0;
 const vacancy=scope?(scope.places===null?null:{total,current:scope.known.value,value:scope.places,overCapacity:scope.known.value>total}):
  expectedVacancyTypes.has(type)&&!review?expectedVacancy(capacity):null;
 const breakdown=scope?.multiple||scope?.review?benefitLines(scope):[];
 const prefix=scope?.multiple?(scope.known?'급여 합산 · ':'합산 보류 · '):'';
 const unknown=review?'확인 필요':'미확인';
 /** SOFTM-VACANCY-PLACEMENT START 날짜:20261205 : 공석을 공개 정원 바로 아래에서 근거와 함께 읽도록 배치 */
 const vacancyMetric=vacancy?['남은자리',`${vacancy.value.toLocaleString()}명`,`공단 공개자료 · 정원 ${vacancy.total.toLocaleString()}명 − 현원 ${vacancy.current.toLocaleString()}명 · 이용 가능 여부는 기관 확인${vacancy.overCapacity?' · 공개 현원이 정원을 초과해 0명으로 표시':''}`,'hc-facility-vacancy']:null;
 const capacityMetrics=detailMetrics([['공개 정원',detailNumber(total)!==null?`${Number(total).toLocaleString()}명`:null,'공단 상세 스냅샷'],['현재 이용인원',currentTotal!==null?`${currentTotal.toLocaleString()}명`:unknown,'남성·여성 공개 현원 합계'],...(vacancyMetric?[vacancyMetric]:[]),['남성 현원',detailKnown(current.male)?`${Number(current.male).toLocaleString()}명`:null],['여성 현원',detailKnown(current.female)?`${Number(current.female).toLocaleString()}명`:null],['공개 대기인원',detailKnown(reserved.male)||detailKnown(reserved.female)?`${reservedTotal.toLocaleString()}명`:null,'실시간 대기와 다를 수 있음']]);
 /** SOFTM-VACANCY-PLACEMENT END */
 const capacityDate=scope?.multiple?null:document.officialPage?.tabs?.['13']?.lastModifiedDate;
 const people=value=>detailNumber(value)===null?'미확인':Number(value).toLocaleString()+'명';
 const genders=review?'':` (현원 남 ${people(current.male)} · 여 ${people(current.female)})`;
 const capacitySummary=`${prefix}정원 ${people(total)} · 현원 ${review?unknown:people(currentTotal)}${genders} / 남은자리 ${vacancy?vacancy.value+'명':unknown}`;
 const scopeNote=breakdown.length?`<section class="care-benefit-breakdown"><h4>${esc(prefix)}정원·현원</h4><p>${esc(capacitySummary)}</p>${breakdown.map(text=>`<p>${esc(text)}</p>`).join('')}</section>`:'';
 let capacityBody=scopeNote+`<p class="care-source-stamp">정원 자료 기준일 ${esc(sourceDate||'미공개')}${capacityDate?' · 최종변경일 '+esc(capacityDate):''}${scope?.known?' · 현원 수집일 '+esc(scope.known.day):''}</p>`+(vacancy?`<div class="care-occupancy-diagram" aria-label="정원 ${vacancy.total}명 중 현원 ${vacancy.current}명"><div><strong>현재 이용 ${vacancy.current}명</strong><span>남은자리 ${vacancy.value}명</span></div><div class="care-occupancy-track"><i style="width:${vacancy.total?Math.min(100,vacancy.current/vacancy.total*100):0}%"></i></div><small>공개 정원 ${vacancy.total}명 · 실제 이용 가능 여부는 기관 확인</small></div>`:'')+capacityMetrics;
 const staff=document.staff||{},staffLabels={equipmentLong:'시설장',director:'사무국장',socialWorker:'사회복지사',doctor:'의사',contractDoctor:'촉탁의',nurse:'간호사',nursingAssistant:'간호조무사',dentalHygienist:'치과위생사',physicalTherapist:'물리치료사',occupationalTherapist:'작업치료사',careWorker:'요양보호사',careWorkerSecondary:'요양보호사(2급)',careWorkerDeferred:'요양보호사(유예)',dietitian:'영양사',cook:'조리원',hygieneWorker:'위생원',officeWorker:'사무원',manager:'관리인',supportWorker:'보조원',other:'기타'};
 const staffTables=document.officialPage?.tabs?.['14']?.tables||[];
 const categories=staffCategories(staffTables),fallback=Object.entries(staffLabels).flatMap(([key,label])=>{const value=detailNumber(staff[key]);return [{label,value}];});
 const serviceName=basic.services?.find(s=>s.code===serviceCode)?.name||row.tn||'';
 const normalize=s=>String(s).replace(/[\s·ㆍ]/g,'');
 const matching=categories.filter(c=>normalize(c.service)===normalize(serviceName));
 const selectedCategories=matching.length?matching:categories.length===1?categories:[{service:serviceName||'선택 급여',items:fallback}];
 const staffDate=document.officialPage?.tabs?.['14']?.lastModifiedDate;
 const staffBody=`<p class="care-staff-updated">최종변경일 ${esc(staffDate||'미공개')}</p>`+selectedCategories.map(staffChart).join('')+tenureDiagram(staffTables);
 const main=groupStaff(selectedCategories[0]).mainCount;
 const ratioMale=detailNumber(document.capacity?.current?.male),ratioFemale=detailNumber(document.capacity?.current?.female);
 const ratioPopulation=!review&&ratioMale!==null&&ratioFemale!==null?ratioMale+ratioFemale:null;
 const staffRatio=main>0&&ratioPopulation!==null?(ratioPopulation/main).toFixed(1)+'명당 1명':'산출 불가';
 capacityBody+=detailMetrics([['주요 돌봄인력',main===null?'미확인':main+'명','요양보호사·사회복지사·간호인력·물리/작업치료사 등록 합계'],['이용 현원(남+여) ÷ 주요 돌봄인력',staffRatio,'이용 현원·등록 인력 기준 · 남녀 현원 모두 확인된 경우 계산 · 실제 동시 근무인원 비율과 다름']]);
 const evaluation=evaluationsFor(row,type,payload.evaluations||[])[0]||{grade:row.g,score:row.es,year:row.ey},score=detailNumber(evaluation.score),grade=/^[A-E]$/.test(evaluation.grade)?evaluation.grade:evaluation.grade==='N'?'신설':'미확인';
 const caregiverItems=selectedCategories[0].items.filter(i=>/요양보호사/.test(i.label)),caregiverKnown=caregiverItems.length>0&&caregiverItems.every(i=>i.value!==null),caregiverCount=caregiverKnown?caregiverItems.reduce((sum,i)=>sum+i.value,0):null;
 const summaryCost=globalThis.CareCostPreview?.build(type,{...row,t:serviceCode||row.t});
 const staffRatioValue=main>0&&ratioPopulation!==null?(ratioPopulation/main).toFixed(1):null;
 const staffRatioCard=`<article class="care-summary-staff-ratio"><span>${scope?.multiple?esc(serviceCode||scope.parts[0]?.code)+' 급여 · ':''}돌봄인력</span><strong class="care-staff-ratio-value">${staffRatioValue!==null?`<span class="care-staff-ratio-person">어르신 <b>${esc(staffRatioValue)}명</b></span><span class="care-staff-ratio-basis">돌봄인력 1명당</span>`:'산출 불가'}</strong><small class="care-staff-ratio-source">이용 현원·등록 인력 기준</small><details class="care-summary-ratio-details"><summary>산정 기준</summary><p>이용 현원(남+여) ÷ 주요 돌봄인력<br>요양보호사·사회복지사·간호인력·물리/작업치료사 등록 합계<br>요양보호사 ${caregiverCount===null?'미확인':caregiverCount+'명'}<br>남녀 현원 모두 확인된 경우 계산<br>실제 동시 근무인원 비율과 다름</p></details></article>`;

 const capacityNote=breakdown.length?[capacitySummary,...breakdown].map(esc).join('<br>'):
  scope?.known?esc(capacitySummary+' · 현원 수집 '+scope.known.day):`현원 남 ${people(current.male)} · 여 ${people(current.female)}`;
 const capacityTop=`<div class="care-capacity-top care-summary-grid"><article class="care-top-evaluation"><span>공단 평가</span><strong>${esc(grade)}${score!==null?` <em>${score.toFixed(2)}점</em>`:''}</strong><small>${esc(evaluation.evaluation||(evaluation.year?evaluation.year+'년 평가':'평가연도 미확인'))}</small></article><article class="${vacancy?'care-capacity-top-vacancy':''}"><span>${prefix}${vacancy?'남은자리':review?'정원·현원':'등록 정원'}</span><strong>${review?unknown:vacancy?`${vacancy.value}<em> / 정원 ${people(total)}</em>`:people(total)}</strong><small>${capacityNote}</small></article>${staffRatioCard}${summaryCost?`<div class="care-summary-cost">${globalThis.CareCostPreview.renderCell(summaryCost)}</div>`:'<article class="care-summary-cost"><span>월 예상 비용</span><strong>미확인</strong></article>'}</div>`;


 const facility=document.facility||{},facilityLabels={singleRooms:'1인실',doubleRooms:'2인실',tripleRooms:'3인실',fourPlusRooms:'4인 이상실',specialBathRooms:'특수목욕실',offices:'사무실',medicalRooms:'의료·간호실',trainingRooms:'기능훈련실',programRooms:'프로그램실',cafeterias:'식당',bathRooms:'욕실',washRooms:'세면장',washBasins:'세면대'};
 const facilityItems=Object.entries(facilityLabels).flatMap(([key,label])=>{const value=detailNumber(facility[key]);return value!==null?[[label,`${value.toLocaleString()}실`]]:[];});
 const allFacilityZero=facilityItems.length>0&&facilityItems.every(([,value])=>parseInt(value,10)===0);
 const facilityMetrics=allFacilityZero?'':detailMetrics(facilityItems)||'<p class="hc-facility-detail-empty">공개된 시설 수량이 없습니다. 생활공간은 사진과 방문으로 확인해 주세요.</p>';
 const cctvTables=document.officialPage?.tabs?.['19']?.tables||[];
 const facilityBody=allFacilityZero?'':facilityMetrics+(cctvTables.length?`<details class="care-source-tables"><summary>CCTV 공개 현황 보기</summary>${originalTables(cctvTables)}</details>`:'');
 const nonCovered=Array.isArray(document.nonCovered)?document.nonCovered:[],nonCoveredLabels={'1':'식재료비','2':'상급침실 이용료','3':'이미용비','4':'기타 비급여'};
 const nonCoveredBody=nonCovered.length?`<div class="hc-facility-detail-table-wrap care-fees-table-wrap"><table class="hc-facility-detail-table care-fees-table"><thead><tr><th>항목</th><th>산정기준</th><th>금액</th><th>변경일</th></tr></thead><tbody>${nonCovered.map(item=>`<tr><th>${esc(nonCoveredLabels[item.kind]||item.kind||'비급여')}</th><td>${esc(item.basis||'미확인')}</td><td>${item.amount===null||item.amount===undefined?'기관 확인':`${Number(item.amount).toLocaleString()}원`}</td><td>${esc(item.updatedDate||'미확인')}</td></tr>`).join('')}</tbody></table></div>`:'<p class="hc-facility-detail-empty">공개된 비급여 금액이 없습니다. 미공개는 무료를 뜻하지 않습니다.</p>';
 const programBody=`<div data-program-browser><div data-program-cards>${programCards(document.programs||[])}</div></div>`;
 const collected=document.collectedAt||document.fetchedAt||sourceDate;
 return {scope,review,contact,summaryBody,summaryAddress:basic.address||row.a||'',hideFacility:allFacilityZero,capacityTop,capacitySummary,capacityBody,staffBody,facilityBody,nonCoveredBody,programBody,vacancy,staff,phone,phoneHref,collected};
}
