import {EXT_CONSENT,MATCH_CONSENT,RELATIONSHIPS,SEXES,matchingFields,validateRecipient} from './care-recipient-model.mjs';
import {fields,fromProfile,describe} from './care-recommendation.mjs';
import {api,currentSession} from './care-member-api.mjs';
import {recipientContext} from './care-recipient.mjs';

// Compare against the destination service, not the controls hidden by switching.
export function matchingChanges(profile,draft){
    const old=fromProfile(profile);
    if(old.preferredServiceType&&draft.preferredServiceType!==old.preferredServiceType){
        const saved=profile.servicePreferences?.[draft.preferredServiceType];
        old.preferredDays=saved?.preferredDays||[];
        old.transportNeeds=[...(saved?.transportNeeds||[]),...(old.transportNeeds||[]).filter(x=>x==='boarding')];
    }
    const patch=Object.fromEntries(Object.entries(draft).filter(([k])=>Object.hasOwn(fields,k)&&describe(old,k)!==describe(draft,k)));
    const clear=old.nightPlan&&old.careTimeSlots?.some(t=>['night','all'].includes(t))&&
        patch.careTimeSlots&&!patch.careTimeSlots.some(t=>['night','all'].includes(t));
    delete patch.gradeStatus;
    const rows=Object.keys(patch);
    if(clear){
        delete patch.nightPlan;
        patch.clearMatchingKeys=['nightPlan'];
        if(!rows.includes('nightPlan'))rows.push('nightPlan');
    }
    for(const key of rows){
        if(draft[key]!==''||key==='rehab')continue;
        if(key==='mobility'){patch.mobility='unspecified';continue;}
        if(key==='grade'){(patch.clearMatchingKeys??=[]).push('gradeStatus');continue;}
        delete patch[key];
        (patch.clearMatchingKeys??=[]).push(key);
    }
    if(Object.hasOwn(patch,'rehab')){
        const needs=new Set(profile?.careNeeds||[]);
        if(patch.rehab)needs.add('rehabilitation');else needs.delete('rehabilitation');
        patch.careNeeds=[...needs];delete patch.rehab;
    }
    return {old,patch,rows};
}
export function savePanel(context,draft){
    if(!context)return '<p>저장하려면 보호자 계정으로 로그인해 주세요. 지금은 저장 없이 검색할 수 있어요.</p><a href="care-account.html" target="_top">로그인하기</a>';
    if(!context.capabilities?.includes(EXT_CONSENT)||context.matchingVersion!==MATCH_CONSENT)return '<p>지금은 확장 정보를 저장할 수 없어요. 이번 검색에만 적용됩니다.</p>';
    const {old,rows}=matchingChanges(context.profile,draft);
    const options=items=>Object.entries(items).map(([id,label])=>`<option value="${id}">${label}</option>`).join('');
    if(!rows.length)return '<p>변경된 항목이 없습니다.</p>';
    return `<p>아래 항목만 내 돌봄정보에 반영합니다. 나머지는 그대로 유지해요.</p>
      <ul>${rows.map(key=>`<li><strong>${fields[key][0]}</strong><br>${describe(old,key)} → ${describe(draft,key)}</li>`).join('')}</ul>
      ${context.profile?'<p>저장 대상 · '+RELATIONSHIPS[context.profile.relationship]+'</p>':`<label>관계 <select id="geRelation">${options(RELATIONSHIPS)}</select></label>
      <label>성별 <select id="geSex">${options({unspecified:'미선택',female:SEXES.female,male:SEXES.male})}</select></label>`}
      <label>저장 권한 <select id="geAuthority"><option value="">선택하세요</option><option value="subject-consent">대상자의 동의를 받았습니다</option><option value="legal-representative">법정대리인입니다</option><option value="self">대상자 본인입니다</option></select></label>
      <label><input type="checkbox" id="geConsent"> 이동·건강 상태와 돌봄 환경을 내 계정에 저장하고 맞춤찾기와 상담 준비에 이용하는 데 동의합니다. 동의하지 않아도 검색할 수 있습니다.</label>
      <p role="alert"></p><button type="button" class="ge-next" data-go="commit">변경 내용 저장하기</button>`;
}

export async function saveMatching(host,context,draft){
    const userId=context.guardian.userId;
    if(context.matchingVersion!==MATCH_CONSENT||userId!==currentSession()?.user?.id)throw Error('계정을 다시 확인해 주세요.');
    const base=context.profile||{relationship:host.querySelector('#geRelation').value,sex:host.querySelector('#geSex').value,mobility:'unspecified',careNeeds:[]};
    // SOFTM-GUARDIAN6 START 날짜:20261224 : 원본에 직접 확인한 차이만 덧씌움
    if(!context.capabilities?.includes(EXT_CONSENT))throw Error('저장 기능을 다시 확인해 주세요.');
    const {patch}=matchingChanges(context.profile,draft);
    if(!Object.keys(patch).length)throw Error('변경한 정보가 없습니다.');
    const {relationship,sex,mobility,careNeeds,grade,burden}=base;
    const body={relationship,sex,mobility,careNeeds,grade,burden,...patch,detailConsent:EXT_CONSENT,authority:host.querySelector('#geAuthority').value,healthConsent:host.querySelector('#geConsent').checked,matchingConsent:MATCH_CONSENT};
    if(['pending','unknown'].includes(body.grade)){body.gradeStatus=body.grade;body.grade='';}
    if(body.grade||draft.grade==='')delete body.gradeStatus;
    validateRecipient(body);
    matchingFields(body);
    const result=await api('/api/me/care-recipient?matching=v6',{method:'PUT',body,headers:{'If-Match':String(context.revision)}}).catch(async error=>{
        if(error.status!==409)throw error;
        const fresh=await recipientContext();
        if(fresh?.guardian.userId!==userId)throw Error('로그인 상태를 확인해 주세요.');
        return {conflict:true,fresh};
    });
    if(currentSession()?.user?.id!==userId)throw Error('계정이 변경되었습니다.');
    return result;
    // SOFTM-GUARDIAN6 END
}
