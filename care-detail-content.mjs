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
export function detailSection(id,title,description,body){return body?`<section class="hc-facility-detail-section" id="facility-detail-${id}" aria-labelledby="facility-detail-${id}-title"><div class="hc-facility-detail-heading"><h3 id="facility-detail-${id}-title">${esc(title)}</h3>${description?`<p>${esc(description)}</p>`:''}</div>${body}</section>`:'';}
function detailMetrics(items){const rows=items.filter(([,value])=>detailKnown(value));return rows.length?`<dl class="hc-facility-detail-metrics">${rows.map(([label,value,note,className])=>detailField(label,value,{note,className})).join('')}</dl>`:'';}
function facilityServiceDocument(payload,serviceCode){
 const document=payload?.document||{},detail=payload?.detail||document.serviceDetails?.[serviceCode]||{},sections=detail.sections||{};
 return {...document,basic:{...(document.basic||{}),...(sections.general||{}),services:document.basic?.services||[]},capacity:sections.capacity??document.capacity,staff:sections.staff??document.staff,facility:sections.facilities??document.facility,nonCovered:sections.nonCovered??document.nonCovered,programs:sections.programs??document.programs,officialPage:detail.officialPage??document.officialPage,collectedAt:detail.collectedAt??document.collectedAt};
}
export function originalTables(tables=[]){return tables.map(table=>`<div class="care-source-table-wrap"><table class="care-source-table"><caption>${esc(table.caption||'공개 상세자료')}</caption><tbody>${(table.rows||[]).map(row=>`<tr>${(row.cells||[]).map(cell=>{const tag=cell.header?'th':'td';return `<${tag} colspan="${Math.max(1,Math.min(30,Number(cell.colspan)||1))}" rowspan="${Math.max(1,Math.min(30,Number(cell.rowspan)||1))}">${esc(cell.text??'—')}</${tag}>`;}).join('')}</tr>`).join('')}</tbody></table></div>`).join('');}
export function tenureDiagram(tables=[]){
 const table=tables.find(item=>/근속/.test(item.caption||''));if(!table)return '';
 const headings=table.rows?.[0]?.cells?.map(cell=>cell.text)||[],colors=['#b6dcd0','#7fc4b1','#49a58e','#287e68','#155540'];
 return `<section class="care-tenure"><h4>근속기간별 인력 분포</h4>${(table.rows||[]).slice(1).map(row=>{
 const cells=row.cells||[],values=cells.slice(2).map(cell=>/^\d+$/.test(String(cell.text).trim())?Number(cell.text):null),total=Number(cells[1]?.text),sum=values.reduce((n,v)=>n+(v||0),0);
 return `<div class="care-tenure-row"><header><strong>${esc(cells[0]?.text)}</strong><span>${Number.isFinite(total)?total+'명':'미확인'}</span></header><div class="care-tenure-track" aria-hidden="true">${values.map((value,i)=>`<i style="width:${sum?(value||0)/sum*100:0}%;background:${colors[i%colors.length]}"></i>`).join('')}</div><div class="care-tenure-legend">${values.map((value,i)=>`<span style="--segment:${colors[i%colors.length]}">${esc(headings[i+2])} <b>${value===null?'미확인':value+'명'}</b></span>`).join('')}</div></div>`;}).join('')}</section>`;
}
export function facilityDetailHtml(row,payload,{sourceDate,serviceCode,type}={}){
 const document=facilityServiceDocument(payload,serviceCode),basic=document.basic||{},fields=document.officialPage?.tabs?.['11']?.fields||{},pick=(...keys)=>keys.map(key=>fields[key]).find(detailKnown);
 const other=payload?.detail?.sections?.other||payload?.document?.serviceDetails?.[serviceCode]?.sections?.other||{};
 const phone=pick('전화번호')||basic.phone||'',email=pick('이메일주소','이메일')||'',website=pick('홈페이지 주소','홈페이지')||other.homepage||'',operation=pick('운영시간')||'',transport=pick('교통편')||other.transport||'',parking=pick('주차시설')||other.parking||'';
 const homepage=safePhotoUrl(website),phoneHref=String(phone).replace(/[^0-9+]/g,'').length>=7?`tel:${String(phone).replace(/[^0-9+]/g,'')}`:'',emailHref=/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)?`mailto:${email}`:'';
 const contactFlat=`<dl class="hc-facility-detail-list">${detailField('전화번호',phone,{href:phoneHref})}${detailField('이메일',email,{href:emailHref})}${detailField('홈페이지',website,{href:homepage})}${detailField('운영시간',operation)}${detailField('제공서비스',pick('제공서비스')||row.tn)}${detailField('주소',basic.address||row.a)}${detailField('교통편',transport)}${detailField('주차시설',parking)}${detailField('지정일자',pick('지정일자')||basic.designationDate||row.d)}${detailField('설치신고일자',pick('설치신고일자')||basic.installationDate)}${detailField('전문인배상책임보험',pick('전문인배상책임보험')==='Y'?'가입':pick('전문인배상책임보험')==='N'?'미가입':'미확인')}${detailField('손해배상책임보험',pick('손해배상책임보험')==='Y'?'가입':pick('손해배상책임보험')==='N'?'미가입':'미확인')}</dl>`;
 const extraFields=Object.entries(fields).filter(([key])=>!['전화번호','이메일','이메일주소','홈페이지','홈페이지 주소','운영시간','제공서비스','주소','교통편','주차시설','지정일자','설치신고일자','전문인배상책임보험','손해배상책임보험'].includes(key));
 const entries=[['연락·운영',['전화번호','이메일','홈페이지','운영시간']],['방문 안내',['주소','교통편','주차시설']],['등록·서비스',['제공서비스','지정일자','설치신고일자']],['안전·보험',['전문인배상책임보험','손해배상책임보험']]];
 const fieldsHtml=contactFlat.match(/<div(?: class="[^"]*")?><dt>[\s\S]*?<\/div>/g)||[];
 const contact='<div class="care-detail-info-groups">'+entries.map(([title,labels])=>{const fields=fieldsHtml.filter(html=>labels.some(label=>html.includes('<dt>'+label+'</dt>'))).join('');return fields?'<section class="care-detail-info-card"><h4>'+title+'</h4><dl class="hc-facility-detail-list">'+fields+'</dl></section>':''}).join('')+(extraFields.length?'<section class="care-detail-info-card"><h4>추가 기관정보</h4><dl class="hc-facility-detail-list">'+extraFields.map(([key,value])=>detailField(key,value==='Y'?'제공·가입':value==='N'?'미제공·미가입':value)).join('')+'</dl></section>':'')+'</div>';
 const capacity=document.capacity||{},current=capacity.current||{},reserved=capacity.reserved||{},currentTotal=[current.male,current.female].map(detailNumber).filter(v=>v!==null).reduce((sum,value)=>sum+value,0),reservedTotal=[reserved.male,reserved.female].map(detailNumber).filter(v=>v!==null).reduce((sum,value)=>sum+value,0),vacancy=expectedVacancyTypes.has(type)?expectedVacancy(capacity):null;
 /** SOFTM-VACANCY-PLACEMENT START 날짜:20261205 : 공석을 공개 정원 바로 아래에서 근거와 함께 읽도록 배치 */
 const vacancyMetric=vacancy?['남은자리',`${vacancy.value.toLocaleString()}명`,`공단 공개자료 · 정원 ${vacancy.total.toLocaleString()}명 − 현원 ${vacancy.current.toLocaleString()}명 · 이용 가능 여부는 기관 확인${vacancy.overCapacity?' · 공개 현원이 정원을 초과해 0명으로 표시':''}`,'hc-facility-vacancy']:null;
 const capacityMetrics=detailMetrics([['공개 정원',detailNumber(capacity.capacity??row.z)!==null?`${Number(capacity.capacity??row.z).toLocaleString()}명`:null,'공단 상세 스냅샷'],['현재 이용인원',detailKnown(current.male)||detailKnown(current.female)?`${currentTotal.toLocaleString()}명`:null,'남성·여성 공개 현원 합계'],...(vacancyMetric?[vacancyMetric]:[]),['남성 현원',detailKnown(current.male)?`${Number(current.male).toLocaleString()}명`:null],['여성 현원',detailKnown(current.female)?`${Number(current.female).toLocaleString()}명`:null],['공개 대기인원',detailKnown(reserved.male)||detailKnown(reserved.female)?`${reservedTotal.toLocaleString()}명`:null,'실시간 대기와 다를 수 있음']]);
 /** SOFTM-VACANCY-PLACEMENT END */
 const capacityBody=(vacancy?`<div class="care-occupancy-diagram" aria-label="정원 ${vacancy.total}명 중 현원 ${vacancy.current}명"><div><strong>현재 이용 ${vacancy.current}명</strong><span>남은자리 ${vacancy.value}명</span></div><div class="care-occupancy-track"><i style="width:${vacancy.total?Math.min(100,vacancy.current/vacancy.total*100):0}%"></i></div><small>공개 정원 ${vacancy.total}명 · 실제 이용 가능 여부는 기관 확인</small></div>`:'')+capacityMetrics;
 const staff=document.staff||{},staffLabels={equipmentLong:'시설장',director:'사무국장',socialWorker:'사회복지사',doctor:'의사',contractDoctor:'촉탁의',nurse:'간호사',nursingAssistant:'간호조무사',dentalHygienist:'치과위생사',physicalTherapist:'물리치료사',occupationalTherapist:'작업치료사',careWorker:'요양보호사',careWorkerSecondary:'요양보호사(2급)',careWorkerDeferred:'요양보호사(유예)',dietitian:'영양사',cook:'조리원',hygieneWorker:'위생원',officeWorker:'사무원',manager:'관리인',supportWorker:'보조원',other:'기타'};
 const staffTotal=Object.values(staff).map(detailNumber).filter(value=>value!==null).reduce((sum,value)=>sum+value,0),staffItems=[...(staffTotal>0?[['종사자 수',`${staffTotal.toLocaleString()}명`,'공단 인력현황 종사자 합계']]:[]),...Object.entries(staffLabels).flatMap(([key,label])=>{const value=detailNumber(staff[key]);return value!==null?[[label,`${value.toLocaleString()}명`]]:[];})]; // SOFTM-STAFF-COUNT 날짜:20261206 : 이용 현원과 구분되도록 직원 합계 표시명을 종사자 수로 통일
 const staffCards=detailMetrics(staffItems)||'<p class="hc-facility-detail-empty">공개된 인력 상세가 없습니다. 실제 근무시간과 이용 시간대 배치는 기관에 확인해 주세요.</p>';
 const staffTables=document.officialPage?.tabs?.['14']?.tables||[],staffStamp=document.officialPage?.tabs?.['14']?.collectedAt||document.collectedAt;
 const staffBars='<div class="care-staff-bars">'+Object.entries(staffLabels).flatMap(([key,label])=>{const value=detailNumber(staff[key]);return value!==null&&value>0?[`<div><span>${esc(label)}</span><span class="care-eval-track"><i style="width:${staffTotal?value/staffTotal*100:0}%"></i></span><b>${value}명</b></div>`]:[]}).join('')+'</div>';
 const staffBody=staffBars+staffCards+tenureDiagram(staffTables)+(staffTables.length?`<details class="care-source-tables"><summary>인력·근속 공개 원자료 보기</summary>${originalTables(staffTables)}</details><p class="care-source-stamp">근속·원자료: 공단 화면 수집 ${esc(detailDate(staffStamp))} · 위 인력 요약과 수집 시점·급여 범위가 다를 수 있습니다.</p>`:'');
 const facility=document.facility||{},facilityLabels={singleRooms:'1인실',doubleRooms:'2인실',tripleRooms:'3인실',fourPlusRooms:'4인 이상실',specialBathRooms:'특수목욕실',offices:'사무실',medicalRooms:'의료·간호실',trainingRooms:'기능훈련실',programRooms:'프로그램실',cafeterias:'식당',bathRooms:'욕실',washRooms:'세면장',washBasins:'세면대'};
 const facilityItems=Object.entries(facilityLabels).flatMap(([key,label])=>{const value=detailNumber(facility[key]);return value!==null?[[label,`${value.toLocaleString()}실`]]:[];});
 const facilityMetrics=detailMetrics(facilityItems)||'<p class="hc-facility-detail-empty">공개된 시설 수량이 없습니다. 생활공간은 사진과 방문으로 확인해 주세요.</p>';
 const cctvTables=document.officialPage?.tabs?.['19']?.tables||[];
 const facilityBody=facilityMetrics+(cctvTables.length?`<details class="care-source-tables"><summary>CCTV 공개 현황 보기</summary>${originalTables(cctvTables)}</details>`:'');
 const nonCovered=Array.isArray(document.nonCovered)?document.nonCovered:[],nonCoveredLabels={'1':'식재료비','2':'상급침실 이용료','3':'이미용비','4':'기타 비급여'};
 const nonCoveredBody=nonCovered.length?`<div class="hc-facility-detail-table-wrap"><table class="hc-facility-detail-table"><thead><tr><th>항목</th><th>산정기준</th><th>금액</th><th>변경일</th></tr></thead><tbody>${nonCovered.map(item=>`<tr><th>${esc(nonCoveredLabels[item.kind]||item.kind||'비급여')}</th><td>${esc(item.basis||'미확인')}</td><td>${item.amount===null||item.amount===undefined?'기관 확인':`${Number(item.amount).toLocaleString()}원`}</td><td>${esc(item.updatedDate||'미확인')}</td></tr>`).join('')}</tbody></table></div>`:'<p class="hc-facility-detail-empty">공개된 비급여 금액이 없습니다. 미공개는 무료를 뜻하지 않습니다.</p>';
 const programs=Array.isArray(document.programs)?document.programs:[],programTypes={'1':'인지·여가','2':'신체활동','3':'특화 프로그램'};
 const programBody=programs.length?`<div class="hc-facility-programs">${programs.map(program=>`<article><span>${esc(programTypes[program.type]||'프로그램')}</span><h4>${esc(program.name||'프로그램명 미확인')}</h4><p>${[detailKnown(program.targetCount)?`대상 ${Number(program.targetCount).toLocaleString()}명`:'',detailKnown(program.cycle)?`주기 ${program.cycle}`:'',program.place?`장소 ${program.place}`:''].filter(Boolean).map(esc).join(' · ')}</p></article>`).join('')}</div>`:'<p class="hc-facility-detail-empty">공개된 프로그램 목록이 없습니다. 실제 운영 프로그램은 기관에 확인해 주세요.</p>';
 const collected=document.collectedAt||document.fetchedAt||sourceDate;
 return {contact,capacityBody,staffBody,facilityBody,nonCoveredBody,programBody,vacancy,staff,phone,phoneHref,collected};
}
