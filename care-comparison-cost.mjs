import {loadFoodCosts,foodCosts,foodDescription} from './care-meal-costs.mjs';
/** SOFTM-PERSONAL-COST START 날짜:20261121 : 같은 이용 조건과 공식 수가로 비교하며 미확인 비급여·계정 변경을 구분 */
import './care-cost-rates.js?v=20261121-personal-cost1';
import './care-cost-engine.js?v=20260904-1';
import {CARE_GRADES,CARE_BURDENS} from './care-recipient-model.mjs';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const won=value=>`${value.toLocaleString('ko-KR')}원`;
const supported=new Set(['facility','daycare','home-care']);
const states=new Map(),mounted=new Set();
let owner,epoch=0;
const initial=type=>({grade:'3',burden:'general',...globalThis.CareGuestStorage?.readCost(),quantity:type==='facility'?30:22,daycareBand:'8-10',minutes:180,facilityEligible:true,exception:false,extras:{},touched:false,profileLoaded:false});
const choices=(values,current)=>Object.entries(values).map(([key,label])=>`<option value="${key}" ${String(current)===key?'selected':''}>${esc(label)}</option>`).join('');
const bands={'3-6':'3시간 이상 ~ 6시간 미만','6-8':'6시간 이상 ~ 8시간 미만','8-10':'8시간 이상 ~ 10시간 미만','10-13':'10시간 이상 ~ 13시간 이하','13-plus':'13시간 초과'};

export function estimate(type,row,state){
    const fail=(value,note)=>({value,note,tone:'verify'});
    if(!supported.has(type))return fail('별도 견적 필요',type==='nursing-hospital'?'요양병원은 건강보험 진료비·간병비로 계산합니다.':'이 유형은 별도 급여 기준·이용 조건 확인이 필요합니다.');
    const context=globalThis.CareCostEngine.resolveInstitutionContext({service:type,serviceCodes:row.t||[]});
    if(!context.availableCodes.length)return fail('급여 유형 확인 필요','일반 수가를 적용할 수 없는 치매전담형 등은 기관에 확인해 주세요.');
    if(type==='facility'&&context.availableCodes.includes('A04')&&context.availableCodes.some(code=>code!=='A04'))return fail('시설 유형 확인 필요','공동생활가정과 요양원 중 실제 이용할 급여를 확인해 주세요.');
    if(!state.grade)return fail('등급 입력 후 계산','위에서 대상자의 장기요양등급을 선택해 주세요.');
    if(!state.burden)return fail('본인부담 유형 선택','일반·감경·면제 여부를 선택해 주세요.');
    const result=globalThis.CareCostEngine.calculate({...state,service:type,facilityKind:context.facilityKind,quantity:Number(state.quantity),specialCare:state.exception});
    if(!result.low)return fail('이용 조건 확인 필요',result.issues.join(' '));
    const manual=state.extras?.[row.i],provided=foodCosts(state.foodCosts?.[row.i],Number(state.quantity),type),auto=manual===undefined||manual==='';
    const raw=auto?provided.total:manual,hasExtra=raw!==''&&raw!==undefined&&raw!==null;
    const extra=hasExtra?Number(raw):0;
    if(hasExtra&&(!Number.isSafeInteger(extra)||extra<0||extra>100000000))return fail('비급여 금액 확인','월 비급여는 0~100,000,000원의 정수로 입력해 주세요.');
    const low=result.low.total+(auto?(provided.low??extra):extra),high=result.high.total+(auto?(provided.high??extra):extra);
    const range=(a,b)=>a===b?won(a):`${won(a)} ~ ${won(b)}`;
    const description=[`${CARE_GRADES[state.grade]} · 본인부담 ${result.percent}% · 월 ${state.quantity}일`,type==='daycare'?`하루 ${bands[state.daycareBand]}`:type==='home-care'?`1일 1회 · 회당 ${state.minutes}분`:'',`급여 본인부담 ${range(result.low.copay,result.high.copay)}`,result.low.excess?`한도 초과 전액부담 ${won(result.low.excess)}`:'',hasExtra?`${auto?(provided.estimated?'예상':'공개자료'):'입력한'} 월 비급여 ${auto&&provided.estimated?range(provided.low,provided.high):won(extra)} 포함${auto?' · '+foodDescription(provided):''}`:`식비 등 비급여 미포함 · ${provided.reason||'추가 확인 필요'}`,...result.notes].filter(Boolean);
    const calculation=globalThis.CareCostEngine.calculationTable({result,food:provided,quantity:Number(state.quantity),conditions:description.slice(0,2).filter(Boolean).join(' · '),low,high,manual:auto?null:extra});
    return {value:range(low,high),note:description.join(' / '),tone:hasExtra&&(!auto||provided.complete)?'confirmed':'verify',result,low,high,hasExtra,calculation};
}

function panel(type,state){
    return `<section class="care-compare-cost" aria-label="월 예상 본인부담금 계산 조건"><header class="care-cost-dialog-heading"><div><small>${CareCostRates.year} 장기요양 수가 기준</small><h2>월 예상비용 계산</h2></div><button type="button" data-cost-dialog-close aria-label="비용 조건 닫기">×</button></header><p class="care-cost-profile" role="status"></p><div class="care-compare-cost-fields"><label><span>대상자 장기요양등급</span><select name="grade">${choices(CARE_GRADES,state.grade)}</select></label><label><span>본인부담 유형</span><select name="burden">${choices(CARE_BURDENS,state.burden)}</select></label><label><span>월 이용 일수</span><input name="quantity" type="number" min="1" max="31" step="1" value="${state.quantity}" inputmode="numeric"></label>${type==='daycare'?`<label><span>하루 이용시간</span><select name="daycareBand">${choices(bands,state.daycareBand)}</select></label>`:type==='home-care'?`<label><span>1회 이용시간</span><select name="minutes">${choices(Object.fromEntries(Object.keys(CareCostRates.homeCare).map(n=>[n,`${n}분`])),state.minutes)}</select></label>`:''}</div><a class="care-cost-save-profile" href="care-account.html#careRecipient">등급을 내 정보에 저장 →</a>${type==='facility'? `<label class="care-cost-check" data-facility-eligibility><input name="facilityEligible" type="checkbox" ${state.facilityEligible?'checked':''}><span>장기요양인정서에 <strong>시설급여 이용 가능</strong>이 표시되어 있어요. (3~5등급)</span></label>`:''}<div class="care-cost-dialog-result"><span>현재 조건의 월 예상 비용</span><strong data-cost-dialog-total></strong></div><button type="button" class="care-cost-dialog-done" data-cost-dialog-close>확인했어요</button><p class="care-cost-announcement" aria-live="polite"></p></section>`;
}

export async function mount(host,{type,rows}){
    const workspace=host.querySelector('.care-compare-workspace');
    if(!workspace||!rows.length)return;
    for(const item of mounted)if(!item.workspace.isConnected||item.workspace===workspace)mounted.delete(item);
    let state=states.get(type);if(!state){state=initial(type);Object.assign(state,globalThis.CareGuestStorage?.readCost());states.set(type,state);}
    workspace.querySelector('[data-cost-controls]')?.remove();
    const container=document.createElement('dialog');container.className='care-cost-settings-dialog';container.dataset.costControls='';container.setAttribute('aria-label','월 예상비용 계산 조건');const costRow=workspace.querySelector('[data-compare-metric="cost"]');(costRow||workspace.querySelector('.care-compare-layout')).before(container); // 비용 조건을 해당 계산표 바로 위에 배치
    const cells=[...workspace.querySelectorAll('[data-cost-index]')];
    let status='로그인한 보호자의 저장 정보를 확인하고 있어요.',timer;
    const update=()=>{
        cells.forEach((cell,index)=>{
            const row=rows[index];if(!row)return;
            const value=estimate(type,row,state);cell.dataset.tone=value.tone;const input=cell.querySelector('.care-cost-extra input');if(input)input.placeholder=foodCosts(state.foodCosts?.[row.i],Number(state.quantity),type).estimated?'예산 추정 자동 적용':'공개 비급여 자동 적용';
            cell.querySelector('strong').textContent=value.value;const note=cell.querySelector(':scope > span');if(note){note.textContent=value.calculation?'':value.note;note.hidden=!!value.calculation;}cell.querySelector('.care-cost-calculation')?.remove();if(value.calculation)cell.querySelector(':scope > strong').insertAdjacentHTML('afterend',value.calculation);
        });
        const total=container.querySelector('[data-cost-dialog-total]');if(total)total.textContent=estimate(type,rows[0],state).value;
        const eligible=container.querySelector('[data-facility-eligibility]');if(eligible)eligible.hidden=!['3','4','5'].includes(state.grade);
        const message=container.querySelector('.care-cost-profile');if(message)message.textContent=status;
    };
    const draw=()=>{
        container.innerHTML=supported.has(type)?panel(type,state):'';
        cells.forEach((cell,index)=>{
            cell.querySelector('[data-cost-settings-open]')?.remove();if(!supported.has(type))return;const edit=document.createElement('button');edit.type='button';edit.className='care-cost-settings-open';edit.dataset.costSettingsOpen='';edit.textContent='내 등급 정보 변경';edit.onclick=()=>{if(!container.open)container.showModal();};cell.prepend(edit);
            cell.querySelector('.care-cost-extra')?.remove();
            if(!supported.has(type))return;
            const label=document.createElement('label');label.className='care-cost-extra';label.innerHTML=`직접 확인한 월 비급여 (선택)<input type="number" inputmode="numeric" min="0" max="100000000" step="1" placeholder="미확인" aria-label="${esc(rows[index].n)} 월 비급여 금액" value="${esc(state.extras[rows[index].i]??'')}"><small>월 합계 · 원 / 입력하면 기관 제공 금액 대신 적용</small>`;cell.append(label);
            label.querySelector('input').addEventListener('input',event=>{state.touched=true;state.extras[rows[index].i]=event.target.value;update();globalThis.dispatchEvent(new CustomEvent('care:cost-conditions',{detail:{type,state:{...state}}}));announce();});
        });
        container.querySelectorAll('[data-cost-dialog-close]').forEach(button=>button.onclick=()=>container.close());
        container.addEventListener('input',onInput,{signal:controller.signal});
        container.addEventListener('change',onInput,{signal:controller.signal});
        update();
    };
    const announce=()=>{clearTimeout(timer);timer=setTimeout(()=>{const target=container.querySelector('.care-cost-announcement');if(target)target.textContent='입력한 조건으로 아래 비교표의 예상 금액을 갱신했습니다.';},350);};
    const onInput=event=>{
        const input=event.target;if(!['grade','burden','quantity','minutes','daycareBand','facilityEligible','exception'].includes(input.name))return;
        state[input.name]=input.type==='checkbox'?input.checked:input.value;state.touched=true;
        if(['grade','burden'].includes(input.name))globalThis.CareGuestStorage?.saveCost(state);
        status='';update();globalThis.dispatchEvent(new CustomEvent('care:cost-conditions',{detail:{type,state:{...state}}}));announce();
    };
    container.addEventListener('click',event=>{if(event.target===container)container.close();});
    const controller=new AbortController();
    const reset=()=>{state={...initial(type),foodCosts:state.foodCosts};states.set(type,state);status='계정이 변경되어 이전 계산 조건을 지웠어요. 등급을 선택해 주세요.';draw();};
    const item={workspace,type,applyConditions(next){Object.assign(state,next);for(const name of ['grade','burden','quantity','daycareBand','minutes']){const field=container.querySelector('[name='+name+']');if(field)field.value=state[name];}update();},reset,syncGuest(){if(!supported.has(type))return;Object.assign(state,globalThis.CareGuestStorage?.readCost());container.querySelector('[name=grade]').value=state.grade;container.querySelector('[name=burden]').value=state.burden;update();}};mounted.add(item);draw();
    // SOFTM-KEY 날짜:20261121 : 비급여 조회 실패는 급여 계산과 기존 수동 입력을 막지 않음
    if(['daycare','facility'].includes(type)){const currentEpoch=epoch;await Promise.all(rows.map(row=>loadFoodCosts(row.i,type,row.t))).then(data=>{if(!workspace.isConnected||currentEpoch!==epoch)return;state.foodCosts=Object.fromEntries(rows.map((row,i)=>[row.i,data[i]]));update();});}
    if(!supported.has(type))return;
    try{
        const {recipientContext}=await import('./care-recipient.mjs');
        const version=epoch,data=await recipientContext();
        if(!workspace.isConnected||epoch!==version)return;
        if(!state.touched&&data?.profile){state.grade=data.profile.grade||state.grade;state.burden=data.profile.burden||state.burden;state.profileLoaded=true;status='내 정보의 등급·본인부담 유형을 불러왔어요. 이용 일수·시간은 아래 기본값을 확인해 주세요.';draw();}
        else if(!state.touched){status=data?'저장한 등급이 없으면 3등급·일반 본인부담 예시를 사용합니다.':'기본값은 3등급·일반 본인부담 예시입니다. 실제 등급과 이용 조건으로 변경할 수 있어요.';update();}
    }catch{if(!state.touched){status='';update();}}
}

globalThis.addEventListener?.('care:session',event=>{
    const id=event.detail?.user?.id||null;
    if(owner!==undefined&&owner!==id){epoch++;states.clear();for(const item of mounted){if(item.workspace.isConnected)item.reset();else mounted.delete(item);}}
    owner=id;
});
globalThis.addEventListener?.('pageshow',event=>{if(event.persisted){epoch++;states.clear();for(const item of mounted)if(item.workspace.isConnected)item.reset();}});
globalThis.addEventListener?.('care:recipient-changed',()=>{epoch++;states.clear();for(const item of mounted)if(item.workspace.isConnected)item.reset();});
/** SOFTM-PERSONAL-COST END */

globalThis.addEventListener?.('care:guest-cost',()=>{for(const item of mounted)if(item.workspace.isConnected)item.syncGuest();});

globalThis.addEventListener?.('care:cost-conditions',event=>{for(const item of mounted)if(item.workspace.isConnected&&item.type===event.detail.type)item.applyConditions(event.detail.state);});
