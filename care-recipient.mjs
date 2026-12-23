// SOFTM-PERSONAL-COST 날짜:20261121 : 별도 동의한 등급·감경 조건을 선택 입력하고 저장·삭제 뒤 계산 상태 갱신
/** SOFTM-GUARDIAN START 날짜:20261120 : 간편가입 후 보호자 연락처와 별도 동의한 대상자 정보를 연결 */
import {api,refreshSession,currentSession} from './care-member-api.mjs';
import {RELATIONSHIPS,SEXES,MOBILITY,CARE_NEEDS,CARE_GRADES,CARE_BURDENS,recipientSummary,MATCH_FIELDS,MATCH_CONSENT,EXT_CONSENT,matchingFields} from './care-recipient-model.mjs';
import {escapeHtml as esc} from './care-photos-common.js';
export async function recipientContext() {
    const session=await refreshSession();
    if(!session?.user || session.user.kind!=='personal' || session.user.onboarding!=='complete')return null;
    const data=await api('/api/me/care-recipient?matching=v6');
    if(currentSession()?.user?.id!==session.user.id || data.guardian.userId!==session.user.id)return null;
    return data;
}
const options=(values,selected)=>Object.entries(values).map(([key,label])=>`<option value="${key}" ${selected===key?'selected':''}>${label}</option>`).join('');
export async function mountRecipientEditor(host) {
    if(!host)return;
    host.innerHTML='<h2>돌봄 대상자 정보</h2><p role="status">저장한 정보를 확인하고 있어요.</p>';
    let data;
    try{data=await recipientContext();}catch(e){host.innerHTML=`<h2>돌봄 대상자 정보</h2><p role="alert">${esc(e.message)}</p><button type="button">다시 불러오기</button>`;host.querySelector('button').onclick=()=>mountRecipientEditor(host);return;}
    if(!data){host.hidden=true;return;}
    const profile=data.profile||{},guardian=data.guardian;
    host.innerHTML=`<span class="hc-pill">보호자와 돌봄 대상자를 따로 관리해요</span><h2 style="margin-top:12px">누구에게 돌봄이 필요한가요?</h2><p>관계·성별·돌봄 상태를 바탕으로 시설에서 확인할 조건과 질문을 준비합니다.</p><div class="hc-note"><strong>연락받을 보호자: ${esc(guardian.name||'이름 미입력')}</strong><p>${esc(guardian.phone||'휴대폰 번호 미입력')}</p><a href="#profileForm">보호자 이름·휴대폰 수정</a><p class="hc-help">상담 회신·이용 안내의 연락 대상은 가입한 회원입니다. 대상자의 전화번호는 받지 않습니다.</p></div><form class="hc-form" style="margin-top:20px" id="careRecipientForm"><div class="hc-two"><label>대상자는 회원님과 어떤 관계인가요?<select name="relationship" required><option value="">관계 선택</option>${options(RELATIONSHIPS,profile.relationship)}</select></label><label>대상자 성별<select name="sex">${options(SEXES,profile.sex||'unspecified')}</select></label></div><fieldset class="hc-note"><legend>월 예상 본인부담금 계산 (선택)</legend><div class="hc-two"><label>대상자의 장기요양등급<select name="grade">${options(CARE_GRADES,profile.grade||'')}</select></label><label>본인부담 유형<select name="burden">${options(CARE_BURDENS,profile.burden||'')}</select></label></div><p class="hc-help">장기요양인정서와 본인부담금 감경 안내를 확인해 주세요. 기관 평가 A·B등급과 다릅니다. 비교표에서 이용 일수·시간을 더하면 예상 금액을 계산합니다. 모르는 항목은 그대로 두셔도 됩니다.</p></fieldset><label>대상자의 이동 상태<select name="mobility">${options(MOBILITY,profile.mobility||'unspecified')}</select></label><fieldset class="hc-note hc-care-needs"><legend>필요한 돌봄 (복수 선택)</legend>${Object.entries(CARE_NEEDS).map(([key,label])=>`<label class="check"><input type="checkbox" name="careNeeds" value="${key}" ${profile.careNeeds?.includes(key)?'checked':''}>${label}</label>`).join('')}</fieldset><label>대상자 정보 입력 동의 확인<select name="authority" required></select></label><div class="hc-note"><strong>돌봄 상태 수집·이용 안내</strong><p class="hc-help">수집 항목: 관계·성별·이동 상태·필요한 돌봄·장기요양등급·본인부담 유형·동의 확인. 목적: 맞춤 조건·상담 질문 준비와 예상 본인부담금 계산. 대상자 정보 삭제 또는 회원 탈퇴 시까지 보관합니다. 동의하지 않아도 가입과 일반 검색을 이용할 수 있습니다.</p><label class="check"><input type="checkbox" name="healthConsent" required><span>대상자 본인 또는 법정대리인의 동의를 확인했으며, 돌봄 상태·등급·본인부담 유형의 수집·이용에 별도로 동의합니다.</span></label><p class="hc-help">가족이라는 이유만으로 법정대리 권한이 생기지는 않습니다. 가족 공유와 기관에 이 정보를 자동 제공하지 않습니다. <a href="privacy.html#care-recipient">자세한 안내</a></p></div><p role="status" class="hc-status"></p><div class="hc-actions"><button>대상자 정보 저장</button><a href="care-analysis.html">맞춤 찾기로 이동 →</a></div></form>`;
    // SOFTM-GUARDIAN6 START 날짜:20261224 : 저장된 선택값과 달라진 키만 반영
    const form=host.querySelector('form'),status=form.querySelector('[role=status]');
    const extended=data.capabilities?.includes(EXT_CONSENT);
    if(extended){
        const render=key=>{
            const [title,items,kind]=MATCH_FIELDS[key];
            const current=profile[key];
            const input=kind==='single'
                ? `<select data-extra="${key}"><option value="">미입력</option>${options(items,current)}</select>`
                : Object.entries(items).map(([id,label])=>`<label class="check"><input data-extra="${key}" type="checkbox" value="${id}" ${current?.includes(key==='preferredDays'?Number(id):id)?'checked':''}>${label}</label>`).join('');
            return `<fieldset><legend>${title}</legend>${input}</fieldset>`;
        };
        const groups=[['일상생활에 필요한 도움',['mobilitySupport','mealSupport','sensoryNeeds','behaviorNeeds','gradeStatus','eligibleBenefits']],['가족 돌봄 환경',['careTimeSlots','preferredSetting','outing','livingArrangement','longTermGap','nightPlan']],['이용 희망 조건',['transportNeeds','preferredDays','preferredServiceType']]];
        form.elements.authority.closest('label').insertAdjacentHTML('beforebegin',groups.map(([title,keys])=>`<details><summary>${title} 〉</summary>${keys.map(render).join('')}</details>`).join('')+
            '<label class="check"><input type="checkbox" id="recipientExtraConsent">추가 정보를 변경할 때 이동·건강 상태, 가족 돌봄 환경과 이용 희망 조건을 저장하고 맞춤찾기와 상담 준비에 사용하는 데 동의합니다.</label>');
    }
    form.addEventListener('change',({target})=>{
        if(!target.matches('[data-extra="careTimeSlots"]')||!target.checked)return;
        const t=target.value, day=['weekday','saturday','sunday'];
        for(const box of form.querySelectorAll('[data-extra="careTimeSlots"]')){
            if(box===target)continue;
            const x=box.value;
            if(t==='unknown'||x==='unknown'||(t.startsWith('temporary')&&x.startsWith('temporary'))||
               (t==='all'&&[...day,'day','night'].includes(x))||(x==='all'&&[...day,'day','night'].includes(t))||
               (t==='day'&&day.includes(x))||(x==='day'&&day.includes(t)))box.checked=false;
        }
    });
    function changes(){
        const patch={},clear=[];
        for(const key of Object.keys(MATCH_FIELDS)){
            const nodes=Array.from(form.querySelectorAll('[data-extra="'+key+'"]'));
            if(!nodes.length)continue;
            const single=nodes[0].tagName==='SELECT';
            const value=single?nodes[0].value:nodes.filter(n=>n.checked).map(n=>key==='preferredDays'?Number(n.value):n.value);
            const before=profile[key]??(single?'':[]);
            if(single?before===value:before.length===value.length&&before.every(v=>value.includes(v)))continue;
            if(single&&!value)clear.push(key);else patch[key]=value;
        }
        if(clear.length)patch.clearMatchingKeys=clear;
        if(!Object.keys(patch).length)return {};
        if(!form.querySelector('#recipientExtraConsent').checked)throw Error('추가 정보 저장에 동의해 주세요.');
        if(form.elements.grade.value&&patch.gradeStatus)throw Error('등급과 신청 상태 중 하나만 선택해 주세요.');
        matchingFields(patch);
        return {...patch,matchingConsent:MATCH_CONSENT,detailConsent:EXT_CONSENT};
    }
    // SOFTM-GUARDIAN6 END
    const updateAuthority=()=>{const self=form.elements.relationship.value==='self';form.elements.authority.innerHTML=`<option value="">동의 확인 방법 선택</option>`+options(self?{self:'대상자 본인입니다'}:{'subject-consent':'대상자 본인의 동의를 받았습니다','legal-representative':'대상자의 법정대리인입니다'},profile.authority);};
    form.elements.relationship.onchange=updateAuthority;updateAuthority();
    // SOFTM-GUARDIAN6 START 날짜:20261224 : 기본값과 추가 선택을 함께 비교하여 무변경 요청 차단
    function recipientBody(){
        const values=new FormData(form);
        const extra=changes();
        const body={...Object.fromEntries(values),...extra,careNeeds:values.getAll('careNeeds'),healthConsent:values.get('healthConsent')==='on'};
        if(data.profile&&!Object.keys(extra).length&&['relationship','sex','grade','burden','mobility','authority'].every(k=>body[k]===(profile[k]??''))&&
           body.careNeeds.length===profile.careNeeds.length&&body.careNeeds.every(k=>profile.careNeeds.includes(k)))return null;
        return body;
    }
    // SOFTM-GUARDIAN6 END
    form.onsubmit=async event=>{event.preventDefault();const button=event.submitter;button.disabled=true;status.textContent='저장하고 있어요.';status.dataset.error='false';try{const body=recipientBody();if(!body){status.textContent='변경된 항목이 없습니다.';return;}data=await api('/api/me/care-recipient?matching=v6',{method:'PUT',headers:{'If-Match':String(data.revision)},body});globalThis.dispatchEvent(new Event('care:recipient-changed'));await mountRecipientEditor(host);host.querySelector('[role=status]').textContent='저장했습니다. 맞춤 찾기와 비교표의 예상 본인부담금 계산에 활용할 수 있어요.';}catch(e){status.textContent=e.message;status.dataset.error='true';}finally{button.disabled=false;}};
}
export async function mountGuardianContact(host) {
    if(!host)return;
    try{const context=await recipientContext();if(!context){host.hidden=true;return;}const guardian=context.guardian;host.innerHTML=`<h2>연락받을 보호자</h2><strong>${esc(guardian.name||'이름을 입력해 주세요')}</strong><p>${esc(guardian.phone||'휴대폰 번호를 입력해 주세요')}</p><p class="hc-help">상담 회신과 이용 안내의 연락 대상입니다. 이 화면에서 기관에 메시지가 발송되지는 않습니다.</p><a href="care-account.html#profileForm">보호자 연락처 관리 →</a>`;}catch(e){host.innerHTML=`<h2>보호자 연락처</h2><p role="status">${esc(e.message)}</p><a href="care-account.html">내 정보에서 확인 →</a>`;}
}
export {recipientSummary};
/** SOFTM-GUARDIAN END */
