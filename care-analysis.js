import {matchResults} from './care-match-results.mjs';
import {comparisonCandidates} from './care-analysis-selection.mjs';
import {listPilot,trackPilot} from './care-service-facts.mjs?v=20261121-facts1'; // SOFTM-KEY 날짜:20261121 : 확인한 시범기관 필터·최신 정보 공용화
/** SOFTM-CARE-ANALYSIS START 날짜:20260911 : 주소 한 번 입력으로 생활권 전체의 선택 근거와 상담 질문을 묶고 입력 변경·취소 후 늦은 응답을 차단 */
import { analyzeInstitutions, radiusBounds } from './care-analysis-engine.js?v=20260911-1';
import { resolveCoordinates } from './care-analysis-data.js?v=20260911-1';
import { readOrigin, createOriginBinding } from './care-analysis-origin.js?v=20260911-binding1'; // SOFTM-ANALYSIS-ORIGIN 날짜:20260911 : 지도 위치와 현재 위치를 같은 취소 가능한 기본값으로 연결
import { escapeHtml as esc, readJson, mapUrl, thumbnail, openComparison } from './care-photos-common.js?v=20260910-1';
/** SOFTM-CANDIDATE-FACTS START 날짜:20261121 : 지도 목록과 맞춤 후보의 지표·비용 계산을 공유해 같은 기관의 값이 달라지지 않도록 연결 */
import './care-decision-summary.js?v=20261223-metric-popup1'; // SOFTM-VACANCY-CAPACITY 날짜:20261205 : 공통 판단 요약 최신 자산을 후보 분석에도 사용
import './care-cost-rates.js?v=20261121-personal-cost1';
import './care-cost-engine.js?v=20260904-1';
import './care-cost-preview.js?v=20261223-metric-popup1';
/** SOFTM-CANDIDATE-FACTS END */

import { conditions as sharedConditions, saveConditions, ensureRecord, records as consultationRecords, saveRecord, questionId } from './care-workspace.mjs'; // SOFTM-MEMBERS 날짜:20261120 : 기존 조건·체크를 회원 작업공간과 연결
import './care-shell.mjs';
import {recipientContext,recipientSummary,mountGuardianContact} from './care-recipient.mjs'; // SOFTM-GUARDIAN 날짜:20261120 : 대상자 조건과 보호자 연락처를 같은 상담 흐름에 연결
import {recipientMatching} from './care-recipient-model.mjs';

import {mountGuardianEntry} from './guardian-entry.mjs';
const $ = id => document.getElementById(id);
const labels = { daycare: '주·야간보호센터', facility: '요양원·공동생활가정', 'home-care': '방문요양센터', 'home-nursing': '방문간호센터', 'home-bath': '방문목욕기관', 'short-stay': '단기보호센터', 'welfare-equipment': '복지용구사업소', dementia: '치매전담형 기관', 'nursing-hospital': '요양병원' };
const facilityUrl = (type, row) => `care-facility.html?${new URLSearchParams({ type, id: row.i })}`; // SOFTM-INDEPENDENT-DETAIL 날짜:20261122 : 맞춤 후보에서 지도를 거치지 않고 독립 상세화면을 열기 위함
/** SOFTM-ANALYSIS-TYPES START 날짜:20261121 : 이름만으로 판단하기 어려운 돌봄 유형을 이용 상황과 함께 선택 */
const typeDescriptions = {daycare:'낮 동안 센터에서 돌봄',facility:'시설에 입소해 생활하며 돌봄','home-care':'집으로 방문해 일상생활 도움','home-nursing':'집으로 방문하는 간호','home-bath':'집에서 받는 목욕 지원','short-stay':'일정 기간만 시설에서 돌봄','welfare-equipment':'보행기·휠체어 등 보조용품',dementia:'치매전담 서비스를 제공하는 기관','nursing-hospital':'입원하며 진료와 치료'};
function syncTypeChoices() {
    $('analysisTypeChoices').querySelectorAll('input').forEach(input => { input.checked = input.value === $('analysisType').value; });
}
 const typeIcons={
  type: '<path d="M12 20s-8-5-8-11a4 4 0 0 1 8-2 4 4 0 0 1 8 2c0 6-8 11-8 11Z"/><path d="M9 11h6M12 8v6"/>',
  facility: '<path d="m3 10 9-7 9 7M5 9v12h14V9M9 21v-7h6v7"/>',
  daycare: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>',
  bath: '<path d="M12 2s-7 8-7 13a7 7 0 0 0 14 0c0-5-7-13-7-13Z"/>',
  bed: '<path d="M3 5v16M3 16h18v5M3 9h6v7M9 10h10a2 2 0 0 1 2 2v4"/>',
  equipment: '<circle cx="10" cy="4" r="2"/><path d="M10 7v7h7l3 6M10 10h6M7 10a6 6 0 1 0 7 9"/>',
  medical: '<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6Z"/>',
 };
 const iconForType={facility:'facility',daycare:'daycare','home-care':'type','home-nursing':'medical','home-bath':'bath','short-stay':'bed','welfare-equipment':'equipment',dementia:'type','nursing-hospital':'medical'};

// SOFTM-GUARDIAN6 START 날짜:20261224 : 기존 선택·추천에 같은 아이콘 사용
const typeIcon=type=>`<span class="analysis-type-icon" data-type="${type}"><svg viewBox="0 0 24 24" aria-hidden="true">${typeIcons[iconForType[type]]}</svg></span>`;
// SOFTM-GUARDIAN6 END
function renderTypeChoices() {
    $('analysisTypeChoices').innerHTML = Object.entries(labels).map(([type,label]) => `<label class="analysis-type-choice"><input type="radio" name="careTypeChoice" value="${type}" aria-describedby="analysis-type-${type}">${typeIcon(type)}<span><strong>${label}</strong><small id="analysis-type-${type}">${typeDescriptions[type]}</small></span></label>`).join('');
    syncTypeChoices();
    $('analysisTypeChoices').addEventListener('input', event => {
        const input = event.target.closest('input[name="careTypeChoice"]'); if (!input) return;
        $('analysisType').value = input.value;
        $('analysisType').dispatchEvent(new Event('change', {bubbles:true}));
    });
}
/** SOFTM-ANALYSIS-TYPES END */
const supportedGroups = new Set(['dementia', 'cognitive', 'first', 'respite', 'integrated', 'pilot']);
const validPoint = p => p && Number.isFinite(p.lat) && Number.isFinite(p.lng) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180;
const memory = new Map();
let generation = 0, sdkTask, current = null, limit = 12, view = 'nearby', busy = false, currentStep = 'conditions', comparisonSelection; // SOFTM-GUIDED-COMPARE 날짜:20261119 : 분석 결과를 후보·세 곳 비교·상담 준비 단계로 나누어 같은 세션에서 이동
let storage; try { storage = globalThis.CareGuestStorage?.storage || sessionStorage; } catch {}
let originController; // SOFTM-ANALYSIS-ORIGIN 날짜:20260911 : 주소를 직접 고치면 자동 위치 응답을 폐기

/** SOFTM-GUARDIAN START 날짜:20261120 : 대상자 원문은 현재 화면에만 두고 명시적으로 적용한 공개 조건과 일반 질문을 연결 */
let recipientProfile=null,recipientApplied=false,recipientOwner=null,recipientGeneration=0;
function renderRecipient() {
    const host=$('analysisRecipient');
    if(!recipientProfile){host.innerHTML='<div><span class="analysis-optional">선택 사항</span><strong>저장한 대상자 정보로 더 쉽게 찾아요</strong><p>관계·성별·돌봄 상태를 조건과 상담 질문에 적용해요. 입력 없이도 찾을 수 있어요.</p></div><a class="analysis-recipient-button" href="care-account.html?return=care-account.html%23careRecipient#careRecipient">돌봄 대상자 정보 입력 <span aria-hidden="true">→</span></a>';host.classList.remove('active');return;} // SOFTM-ANALYSIS-GUIDE 날짜:20261121 : 선택 입력을 분명히 알리고 실제 대상자 편집으로 이어지는 버튼 강조
    const matching=recipientMatching(guardian.effectiveProfile(recipientProfile),$('analysisType').value),available=criteriaFor($('analysisType').value);
    const applied=available.filter(item=>matching.criteria.includes(item.id));
    host.classList.toggle('active',recipientApplied);
    host.innerHTML=`<strong>저장한 돌봄 대상자</strong><p>${esc(recipientSummary(recipientProfile))}</p><p>공개 조건: ${esc(applied.map(item=>item.label).join(' · ')||'현재 유형에서 자동 적용할 공개 조건이 없어요.')}</p><p>이동·재활·간호 지원과 성별별 이용 가능 여부는 상담 질문으로 확인합니다.</p><div class="hc-actions"><button type="button" id="applyRecipient" class="analysis-recipient-button" aria-pressed="${recipientApplied}">${recipientApplied?'대상자 조건 적용 중 · 해제':'대상자 조건 적용'}</button><a class="analysis-recipient-button secondary" href="care-account.html#careRecipient">대상자 정보 수정 →</a></div><p class="hc-help">대상자 원문과 보호자 연락처는 가족 공유 링크에 포함하지 않습니다. 상담 기록에 저장한 일반 질문은 공유 항목에 포함될 수 있습니다.</p>`; // SOFTM-ANALYSIS-GUIDE 날짜:20261121 : 저장된 대상자의 적용·수정도 명확한 버튼으로 제공
    $('applyRecipient').onclick=()=>{recipientApplied=!recipientApplied;if(!recipientApplied)guardian.detach();else guardian.restore();invalidate(recipientApplied?'대상자 조건을 적용했습니다. 추천 후보 보기를 눌러 주세요.':'대상자 조건 적용을 해제했습니다.');renderRecipient();updateConditionSummary();};
}
async function loadRecipient() {
    const generation=++recipientGeneration;
    try{const context=await recipientContext();if(generation!==recipientGeneration)return;if(recipientApplied&&JSON.stringify(recipientProfile)!==JSON.stringify(context?.profile||null)){recipientApplied=false;guardian.detach();invalidate('대상자 정보가 변경되었습니다. 다시 적용해 주세요.');}recipientProfile=context?.profile||null;recipientOwner=context?.guardian.userId||null;
        if(guardian.prefill(context))recipientApplied=true;
        renderRecipient();updateConditionSummary();}
    catch(error){if(generation!==recipientGeneration)return;if(recipientApplied){recipientApplied=false;guardian.detach();invalidate('대상자 정보를 다시 확인한 뒤 적용해 주세요.');}recipientProfile=null;guardian.prefill(null,error);updateConditionSummary();$('analysisRecipient').innerHTML=`<strong>대상자 정보를 불러오지 못했어요</strong><p>${esc(error.message)}</p><button type="button" id="retryRecipient">다시 불러오기</button>`;$('retryRecipient').onclick=()=>void loadRecipient();}
}
function accountChanged(event){
    const owner=event.detail?.user?.id;
    if(!recipientOwner||recipientOwner===owner)return;
    recipientGeneration++;
    document.querySelectorAll('dialog.family-safe[open],.gm-record[open],#analysisFacilityDialog[open]').forEach(el=>el.close());
    recipientProfile=null;
    recipientOwner=null;
    recipientApplied=false;
    guardian.reset(true);
    invalidate('계정이 변경되었습니다. 조건을 다시 확인해 주세요.');
    renderRecipient();
}
window.addEventListener('care:session',accountChanged);

/** SOFTM-GUARDIAN END */

/** SOFTM-GUIDED-COMPARE START 날짜:20261119 : URL에 주소·돌봄 조건을 남기지 않고 브라우저 기록과 화면 초점만 단계별로 관리 */
const analysisSteps = ['conditions', 'candidates', 'compare', 'prepare'];
function basketRows() {
    if (!current) return [];
    return current.basket.ids().map(id => {
        const row = current.rowById.get(String(id)); if (!row) return null;
        const entry = current.report.nearby.find(item => String(item.row.i) === String(id));
        return { ...row, _distance: entry?.distance };
    }).filter(Boolean);
}
/** SOFTM-STRICT-COMPARE START 날짜:20261124 : 현재 후보 필터 밖의 이전 보관·비교 선택이 비교표에 다시 섞이지 않도록 제한 */
function comparisonRows() {
    if (!current) return [];
    return basketRows();
}
function activeRows() {
    if (!current || !comparisonSelection) return [];
    const rows = comparisonRows(), byId = new Map(rows.map(row => [String(row.i), row]));
    comparisonSelection.sync(rows, false);
    return comparisonSelection.ids().map(id => byId.get(String(id))).filter(Boolean);
}
/** SOFTM-STRICT-COMPARE END */
function setStep(next, { push = false, focus = true } = {}) {
    if (!analysisSteps.includes(next)) next = 'conditions';
    if (next !== 'conditions' && !current) next = 'conditions';
    const selected = activeRows();
    if (next === 'compare' && selected.length < 2) {
        $('analysisStatus').textContent = '비교할 시설을 2곳 이상 선택해 주세요.';
        next = current ? 'candidates' : 'conditions';
    }
    if (next === 'prepare' && !selected.length) {
        $('analysisStatus').textContent = '상담을 준비할 시설을 먼저 선택해 주세요.';
        next = current ? 'candidates' : 'conditions';
    }
    currentStep = next; document.body.dataset.analysisStep = next;
    // SOFTM-ANALYSIS-SIMPLE 날짜:20261206 : 단계 진행표 없이 실제 입력·후보·비교 화면만 전환
    document.querySelectorAll('[data-analysis-panel]').forEach(panel => { panel.hidden = panel.dataset.analysisPanel !== next && !(next==='compare'&&panel.dataset.analysisPanel==='candidates'); });
    if (next === 'compare') {renderComparison();if(!$('analysisComparisonDialog').open)$('analysisComparisonDialog').showModal();}else if($('analysisComparisonDialog')?.open)$('analysisComparisonDialog').close();
    if (next === 'prepare') renderConsultation();
    if (push && history.state?.analysisStep !== next) history.pushState({ ...history.state, analysisStep: next }, '', location.href);
    if (focus) requestAnimationFrame(() => (next === 'conditions' ? $('analysisConditionTitle') : document.querySelector(`[data-analysis-panel="${next}"] h2`))?.focus({ preventScroll: true })); // SOFTM-STEP-FOCUS 날짜:20261120 : 단계 이동 시 문서 앞쪽 조건 제목이 아니라 실제로 열린 단계 제목에 초점을 전달
}
function updateConditionSummary() {
    const type = $('analysisType').value, selected = [...$('analysisCriteria').querySelectorAll('input:checked')].map(input => input.nextElementSibling?.textContent || input.value);
    $('analysisPreferenceCount').textContent = type === 'nursing-hospital' ? '위치로 확인' : selected.length ? `${selected.length}개 선택` : '선택 안 함'; // SOFTM-ANALYSIS-GUIDE 날짜:20261121 : 저장 조건 복원 시에도 펼친 조건의 실제 선택 개수를 표시
    if(recipientApplied)selected.push(...criteriaFor(type).filter(item=>recipientMatching(guardian.effectiveProfile(recipientProfile),type).criteria.includes(item.id)).map(item=>`${item.label} (대상자)`)); // SOFTM-GUARDIAN 날짜:20261120 : 자동 연결된 조건도 요약에서 숨기지 않음
    $('analysisSummaryRegion').textContent = $('analysisAddress').value.trim() || '주소 확인 전';
    $('analysisSummaryType').textContent = labels[type] || '시설 유형 확인 전';
    $('analysisSummaryRadius').textContent = regionSelection().province ? '선택 지역 전체' : ($('analysisRadius').selectedOptions[0]?.textContent || '거리 확인 전');
    $('analysisSummaryCriteria').textContent = selected.length ? selected.join(' · ') : '선택 안 함';
    $('analysisSummaryCandidates').textContent = current?.input.type === type ? `${current.report.nearby.length.toLocaleString()}곳` : '분석 전';
}
/** SOFTM-GUIDED-COMPARE END */

function bounded(task, milliseconds = 20000) {
    let timer;
    return Promise.race([task, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('자료 확인 시간이 초과되었습니다.')), milliseconds); })]).finally(() => clearTimeout(timer));
}

function criteriaFor(type) {
    if (type === 'nursing-hospital') return [];
    return [{ id: 'evaluation-ab', kind: 'evaluation', label: '공단 평가 A·B등급' }, ...CareAdvancedSearch.groupsFor(type).filter(group => supportedGroups.has(group.id)).map(group => ({ id: `feature:${group.id}`, kind: 'feature', label: group.id === 'pilot' ? '주야간보호 내 단기보호 시범사업' : group.label, keys: group.options.map(option => option[0]) })), { id: 'photos', kind: 'photos', label: '등록사진 확인' }];
}
function renderCriteria() {
    const type = $('analysisType').value;
    $('analysisCriteria').innerHTML = '<legend class="analysis-sr">희망 조건</legend>' + criteriaFor(type).map(item => `<label><input type="checkbox" value="${esc(item.id)}"${item.id === 'evaluation-ab' ? ' checked' : ''}><span>${esc(item.label)}</span></label>`).join('');
    /** SOFTM-ANALYSIS-SIMPLE START 날짜:20261206 : 유형에 맞는 실제 조건만 즉시 갱신 */
    $('analysisCriteria').closest('details').open = true;
    syncTypeChoices();
    /** SOFTM-ANALYSIS-SIMPLE END */
    $('analysisPreferenceCount').textContent = type === 'nursing-hospital' ? '위치로 확인' : '1개 선택'; // SOFTM-ANALYSIS-GUIDE 날짜:20261121 : 추가 조건이 없는 유형의 상태를 구분
    $('analysisMap').href = `index.html?type=${encodeURIComponent(type)}`;
    updateConditionSummary(); // SOFTM-GUIDED-COMPARE 날짜:20261119 : 유형 변경 즉시 오른쪽 조건 요약을 같은 값으로 갱신
}
function setBusy(value) {
    busy = value; $('analysisRun').disabled = value || originController?.state().phase === 'loading'; $('analysisCancel').hidden = !value; // SOFTM-ANALYSIS-ORIGIN 날짜:20260911 : 위치 확인 중 빈 주소로 분석을 시작하지 않음
    $('analysisResults').setAttribute('aria-busy', String(value));
    if (!value) $('analysisProgress').hidden = true;
    if (!value) scheduleAnalysisMore(); // SOFTM-ANALYSIS-AUTOLOAD 날짜:20260911 : 분석이 끝난 뒤 화면에 드러난 목록 끝부터 추가 표시
}
/** SOFTM-ANALYSIS-AUTOLOAD START 날짜:20260911 : 목록 끝 접근 때만 다음 기관 사진을 붙이고 확대창·취소·중복 호출을 차단 */
let autoMoreObserver, autoMoreFrame = 0;
function scheduleAnalysisMore() {
    if (autoMoreFrame) return;
    autoMoreFrame = requestAnimationFrame(() => {
        autoMoreFrame = 0;
        const end = $('analysisMore');
        if (busy || !current || $('analysisResults').hidden || document.hidden || document.querySelector('dialog[open]') || !end || end.hidden) return;
        const rect = end.getBoundingClientRect();
        if (rect.top > innerHeight + 240 || rect.bottom < 0) return;
        showMoreCards();
    });
}
function observeAnalysisEnd() {
    autoMoreObserver?.disconnect();
    if ('IntersectionObserver' in window) {
        autoMoreObserver = new IntersectionObserver(entries => {
            if (entries.some(entry => entry.isIntersecting)) scheduleAnalysisMore();
        }, { rootMargin: '0px 0px 240px 0px' });
        autoMoreObserver.observe($('analysisMore'));
    }
}
function showMoreCards() {
    if (!current || busy || $('analysisMore')?.hidden) return;
    limit += 12; renderCards({ append: true });
}
document.addEventListener('visibilitychange', scheduleAnalysisMore);
document.addEventListener('close', scheduleAnalysisMore, true);
/** SOFTM-ANALYSIS-AUTOLOAD END */
function invalidate(message = '입력이 바뀌었습니다. 추천 후보 보기를 눌러 새 조건으로 확인해 주세요.') {
    generation++; setBusy(false); $('analysisAddressChoices').hidden = true;
    if (current || ! $('analysisResults').hidden) { current = null; $('analysisResults').hidden = true; }
    comparisonSelection = null; setStep('conditions', { focus: false }); updateConditionSummary(); // SOFTM-GUIDED-COMPARE 날짜:20261119 : 조건을 바꾸면 이전 후보 화면을 숨기고 입력 단계로 안전하게 복귀
    $('analysisStatus').textContent = message;
}
function loadSdk() {
    if (window.naver?.maps?.Service?.geocode) return Promise.resolve();
    if (sdkTask) return sdkTask;
    sdkTask = new Promise((resolve, reject) => {
        const script = document.createElement('script'); let poll;
        const finish = error => { clearTimeout(timer); clearInterval(poll); script.onload = script.onerror = null; if (error) { script.remove(); reject(error); } else resolve(); };
        const timer = setTimeout(() => finish(new Error('주소 검색 연결이 지연되고 있습니다. 잠시 후 다시 분석해 주세요.')), 12000);
        script.src = 'https://oapi.map.naver.com/openapi/v3/maps.js?ncpKeyId=etfcybk8vf&submodules=geocoder'; script.async = true;
        script.onerror = () => finish(new Error('주소 검색을 불러오지 못했습니다. 네트워크 연결을 확인하고 다시 분석해 주세요.'));
        script.onload = () => { poll = setInterval(() => { if (window.naver?.maps?.Service?.geocode) finish(); }, 100); };
        document.head.append(script);
    }).catch(error => { sdkTask = null; throw error; });
    return sdkTask;
}
function cachedCoord(row, type) {
    if (memory.has(String(row.i))) return memory.get(String(row.i));
    for (const key of type === 'daycare' ? [`daycareCoord:${row.i}`, `careCoord:${row.i}`] : [`careCoord:${row.i}`]) {
        try { const point = JSON.parse(localStorage.getItem(key) || 'null'); if (validPoint(point)) return point; } catch {}
    }
    return null;
}
function saveCoord(row, point, type) {
    memory.set(String(row.i), point);
    for (const key of type === 'daycare' ? [`daycareCoord:${row.i}`, `careCoord:${row.i}`] : [`careCoord:${row.i}`]) {
        try { localStorage.setItem(key, JSON.stringify(point)); } catch {}
    }
}
async function geocodeInstitution(row) {
    if (!row.a || row.addressMissing) return null;
    const addresses = await NaverGeocoder.searchAddresses(NaverGeocoder.simplifyAddress(row.a));
    // SOFTM-CARE-ANALYSIS 날짜:20260911 : 기관 주소가 여러 위치로 풀리면 임의 선택해 생활권에 넣지 않음
    return addresses.length === 1 ? addresses[0].point : null;
}
async function photoSummaries(type, rows) {
    if (type === 'nursing-hospital') return {};
    const manifest = await readJson(CareWebConfig.dataUrl('data/care-photos/manifest.json')), meta = manifest[type];
    if (!meta || !/^[\w-]+\.json\.gz$/.test(meta.file)) throw new Error('사진 자료 목록을 확인할 수 없습니다.');
    const summaries = await readJson(CareWebConfig.dataUrl(`data/care-photos/${meta.file}?v=${encodeURIComponent(meta.revision)}`));
    if (Object.keys(summaries).length !== meta.count || meta.count !== rows.length || rows.some(row => !Object.hasOwn(summaries, row.i))) throw new Error('사진 자료가 갱신 중입니다.');
    return summaries;
}
function draft() {
    const type = $('analysisType').value;
    /** SOFTM-GUARDIAN START 날짜:20261120 : 대상자에서 유도된 조건을 일반 검색 저장본에 자동 복제하지 않음 */
    const manualSelected = new Set([...$('analysisCriteria').querySelectorAll('input:checked')].map(input => input.value));
    const matching=recipientApplied?recipientMatching(guardian.effectiveProfile(recipientProfile),type):{criteria:[],questions:[]},criteria=criteriaFor(type);
    const selected=new Set([...manualSelected,...matching.criteria.filter(id=>criteria.some(item=>item.id===id))]);
    return { type, region:typeof regionSelection==='function'?regionSelection():null, radiusKm: Number($('analysisRadius').value), address: $('analysisAddress').value.trim(), criteria, selected,manualSelected,specialist:guardian.specialist(),priorities:guardian.priorities(),recipientQuestions:matching.questions };
    /** SOFTM-GUARDIAN END */
}
/** SOFTM-EMPTY-CONDITIONS START 날짜:20261121 : 유효한 검색 입력에서 조건이 비어 있을 때만 확인하고 취소하면 선택 위치로 복귀 */
let confirmingEmptyConditions = false;
function confirmWithoutConditions() {
    const dialog = $('analysisNoConditions');
    dialog.returnValue = 'edit';
    return new Promise(resolve => {
        dialog.addEventListener('close', () => {
            const proceed = dialog.returnValue === 'search';
            if (!proceed) {
                const criteria = $('analysisCriteria');
                criteria.closest('details').open = true;
                criteria.querySelector('input')?.focus({ preventScroll: true });
                criteria.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
            }
            resolve(proceed);
        }, { once: true });
        dialog.showModal();
    });
}
async function submit(event) {
    event?.preventDefault();
    if (busy || confirmingEmptyConditions || !$('analysisForm').reportValidity()) return;
    const input = draft(); if (!input.address) return;
    if (input.criteria.length && !input.selected.size) {
        confirmingEmptyConditions = true;
        try { if (!await confirmWithoutConditions()) return; }
        finally { confirmingEmptyConditions = false; }
    }
    originController?.cancel(); // SOFTM-EMPTY-CONDITIONS 날짜:20261121 : 검색 진행을 선택한 뒤에만 주소 처리를 확정
    /** SOFTM-EMPTY-CONDITIONS END */
    saveConditions({type:input.type,address:input.address,radius:input.radiusKm,preferences:[...input.manualSelected]});
    invalidate('기준 주소를 확인하고 있습니다.'); const token = generation; setBusy(true);
    try {
        await loadSdk(); if (token !== generation) return;
        if(input.region?.province){const rows=await CareData.category(input.type),point=rows.filter(row=>inSelectedRegion(row,input.region)).map(row=>cachedCoord(row,input.type)).find(Boolean);if(point){await run(input,{point,label:input.address},token);return;}}
        /** SOFTM-ANALYSIS-ORIGIN START 날짜:20260911 : 자동 연결한 좌표는 주소를 다시 검색하지 않고 그대로 분석 */
        const bound = originController.state();
        if (bound.point && input.address === bound.label) { await run(input, { point: bound.point, label: bound.label }, token); return; }
        /** SOFTM-ANALYSIS-ORIGIN END */
        const addresses = await NaverGeocoder.searchAddresses(input.address); if (token !== generation) return;
        if (!addresses.length) throw new Error('주소를 찾지 못했습니다. 시·군·구와 도로명·건물번호를 입력해 주세요.');
        if (addresses.length === 1) { await run(input, addresses[0], token); return; }
        $('analysisAddressOptions').replaceChildren();
        for (const address of addresses) {
            const button = document.createElement('button'); button.type = 'button'; button.textContent = address.label;
            button.onclick = () => { if (token === generation) { $('analysisAddressChoices').hidden = true; void run(input, address, token); } };
            $('analysisAddressOptions').append(button);
        }
        $('analysisAddressChoices').hidden = false; $('analysisStatus').textContent = '분석할 주소를 선택해 주세요.'; setBusy(false);
        $('analysisAddressOptions button').focus();
    } catch (error) { if (token === generation) { setBusy(false); $('analysisStatus').textContent = error.message || '주소를 확인하지 못했습니다. 다시 분석해 주세요.'; } }
}
async function run(input, address, token) {
    if (token !== generation) return; setBusy(true); $('analysisResults').hidden = true;
    $('analysisStatus').textContent = '기관의 공개정보와 생활권 범위를 확인하고 있습니다.';
    try {
        const [manifest, rows] = await bounded(Promise.all([CareData.manifest(), CareData.category(input.type)]));
        if (token !== generation) return;
        const candidates = input.region?.province?rows.filter(row=>inSelectedRegion(row,input.region)):MapViewportSearch.select(rows, radiusBounds(address.point, input.radiusKm), row => cachedCoord(row, input.type)).candidates;
        const auxiliary = Promise.allSettled([input.type === 'nursing-hospital' ? Promise.resolve(null) : bounded(CareAdvancedSearch.loadIndex()), bounded(photoSummaries(input.type, rows))]);
        const coordinates = await resolveCoordinates(candidates, {
            cachedCoord: row => cachedCoord(row, input.type), geocode: geocodeInstitution,
            saveCoord: (row, point) => saveCoord(row, point, input.type), isCurrent: () => token === generation,
            onProgress: ({ done, total, failed }) => { $('analysisProgress').hidden = false; $('analysisProgress').max = Math.max(total, 1); $('analysisProgress').value = done; $('analysisStatus').textContent = `생활권에 걸친 기관 위치 확인 ${done.toLocaleString()} / ${total.toLocaleString()}곳${failed ? ` · 위치 미확인 ${failed}곳` : ''}`; }
        });
        const [features, photos] = await auxiliary; if (token !== generation) return;
        const index = features.status === 'fulfilled' ? features.value : null;
        const summaries = photos.status === 'fulfilled' ? photos.value : null;
        const options = { withinRegion:!!input.region?.province, type: input.type, origin: address.point, radiusKm: input.radiusKm, coordFor: row => coordinates.get(String(row.i)), sourceDate: manifest[input.type]?.sourceDate, featureDate: index?.sourceDate, hasFeature: index ? CareAdvancedSearch.createMatcher(index, input.type).hasFeature : null, photoFor: row => summaries?.[row.i]?.count ?? null };
        const report = analyzeInstitutions(candidates, { ...options, criteria: input.criteria });
        const chosen = analyzeInstitutions(candidates, { ...options, criteria: input.criteria.filter(item => input.selected.has(item.id)) });
        const basket = CareMapExperience.createBasket(storage, input.type); basket.retain(new Set(rows.map(row => String(row.i))));
        current = { input, address, report, chosen, summaries, rows, rowById: new Map(rows.map(row => [String(row.i), row])), featureError: features.status === 'rejected', photoError: photos.status === 'rejected', basket };
        current.match=matchResults(current);
        view = 'nearby';
        comparisonSelection = CareComparisonWorkspace.createSelection(storage, input.type, 3); comparisonSelection.sync(comparisonRows(), true);
        limit = 12; render(); // SOFTM-STRICT-COMPARE 날짜:20261124 : 조건 검색 직후 이전 C등급·미확인 비교 선택을 조건 충족 후보로 교체
        $('analysisStatus').textContent = `분석 완료 · 반경 ${input.radiusKm}km 안 위치 확인 ${report.nearby.length.toLocaleString()}곳${report.unknownLocation.length ? ` · 위치 미확인 ${report.unknownLocation.length}곳은 별도 확인이 필요합니다.` : ''}`;
        $('analysisResults').hidden = false; updateConditionSummary(); setStep('candidates', { push: true, focus: false }); setBusy(false); $('analysisResults').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' }); // SOFTM-GUIDED-COMPARE 날짜:20261119 : 분석이 끝나면 주소를 URL에 남기지 않고 후보 검토 단계로 이동
    } catch (error) { if (token === generation) { current = null; $('analysisStatus').textContent = error.message || '분석을 완료하지 못했습니다. 다시 분석해 주세요.'; } }
    finally { if (token === generation && busy) setBusy(false); }
}
function evaluation(row, type) {
    if (type === 'nursing-hospital') return '심평원 개설현황 · 공단 평가 대상 아님';
    const grade = row.g || row.ev?.grade, year = row.ey || row.ev?.year;
    return /^[A-E]$/.test(grade || '') ? `공단 ${grade}등급 · ${year ? `${year}년 평가` : '평가연도 미확인'}` : '공단 평가 미확인';
}
function questions(entry) {
    const type = current.input.type;
    const selected = entry.conditions.filter(condition => current.input.selected.has(condition.id));
    const generic = type === 'welfare-equipment' ? ['필요한 제품의 대여·구매 가능 여부와 배송 지역은 어떻게 되나요?'] : type === 'nursing-hospital' ? ['필요한 진료와 입원이 가능한가요? 병실·간병 비용은 어떻게 되나요?'] : ['현재 이용 가능한 자리와 이용 시작일을 알려주실 수 있나요?', ['home-care', 'home-nursing', 'home-bath'].includes(type) ? '우리 집까지 방문이 가능한가요? 원하는 요일과 시간을 이용할 수 있나요?' : type === 'daycare' ? '우리 집까지 송영이 가능한가요? 이용시간과 실제 탑승시간은 어떻게 되나요?' : '입소·이용 조건과 가족 방문 시간은 어떻게 되나요?', '이용 조건에 따른 본인부담금과 식비 등 추가 비용은 얼마인가요?'];
    return [...new Set([...selected.filter(item => item.status !== 'confirmed').map(item => item.question), ...generic,...(current.input.recipientQuestions||[])])]; // SOFTM-GUARDIAN 날짜:20261120 : 개인 원문 대신 시설에 확인할 일반 질문만 상담 기록으로 전달
}
function gradeTable(entries) {
    const years = new Map();
    for (const { row } of entries) {
        const grade = row.g || row.ev?.grade, year = /^[A-E]$/.test(grade || '') ? String(row.ey || row.ev?.year || '연도 미확인') : '평가 미확인';
        if (!years.has(year)) years.set(year, { A: 0, B: 0, C: 0, D: 0, E: 0, unknown: 0 });
        years.get(year)[/^[A-E]$/.test(grade || '') ? grade : 'unknown']++;
    }
    return `<details><summary>평가연도별 분포 보기</summary><div class="analysis-table-wrap"><table class="analysis-table"><caption>평가연도를 나누어 살펴보세요</caption><thead><tr><th scope="col">평가연도</th>${['A', 'B', 'C', 'D', 'E', '미확인'].map(value => `<th scope="col">${value}</th>`).join('')}</tr></thead><tbody>${[...years].sort(([a], [b]) => b.localeCompare(a)).map(([year, counts]) => `<tr><th scope="row">${esc(year)}</th>${Object.values(counts).map(count => `<td>${count}곳</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>`;
}
/** SOFTM-GUIDED-COMPARE START 날짜:20261119 : 후보 카드에서 확인 근거와 기관 질문을 분리하고 같은 선택으로 비교·상담 화면을 생성 */
function mapBasketLink() {
    const region = current.report.nearby.find(entry => current.basket.has(entry.row.i))?.row || current.report.nearby[0]?.row;
    return `index.html?${new URLSearchParams({ type: current.input.type, p: region?.p || '', c: region?.c || '' })}#careSavedPanel`;
}
function render() {
    const { report, chosen, input, address, featureError, photoError } = current;
    const wider=input.region?.province?null:[1,3,5,10].find(k=>k>input.radiusKm);
    const size = report.nearby.length, selectedLabels = input.criteria.filter(item => input.selected.has(item.id)).map(item => item.label);
    $('analysisResults').innerHTML = `<section class="analysis-stage-panel" data-analysis-panel="candidates">
        <section class="analysis-summary"><div class="analysis-summary-main"><div class="analysis-selected-heading"><p class="analysis-selected-address">${esc(address.label)}</p><button type="button" data-analysis-go="conditions"><span aria-hidden="true">‹</span> 조건 수정</button></div><div class="analysis-selected-badges" aria-label="선택 조건"><span>${esc(labels[input.type])}</span><span>${input.region?.province?'선택 지역 전체':`직선 ${input.radiusKm}km`}</span>${selectedLabels.map(label=>`<span>${esc(label)}</span>`).join('')}</div></div></section>
        ${featureError || photoError ? `<div class="analysis-warning" role="status">${featureError ? '특화서비스' : ''}${featureError && photoError ? '·' : ''}${photoError ? '사진' : ''} 자료를 불러오지 못해 해당 항목을 미확인으로 표시했습니다. <button type="button" data-analysis-retry>자료 다시 확인</button></div>` : ''}
        ${!size ? `<div class="analysis-empty">선택한 범위에 위치가 확인된 기관이 없습니다.
        ${wider?`<button type="button" data-wider="${wider}">${wider}km로 넓혀 다시 찾기</button>`:'<button type="button" data-analysis-go="conditions">지역 변경하기</button>'}</div>` : ''}
        <section class="analysis-section"><div class="analysis-section-head"><div><h3>시설 후보</h3><p>${input.selected.size ? (chosen.allConfirmed.length ? '가까운 전체 후보입니다. 공개 조건과 개인별 지원 가능 여부는 따로 확인하세요.' : '조건 충족 기관이 없어 전체 후보를 표시합니다.') : '보관할 후보는 여러 곳, 한 번의 비교는 최대 3곳까지 선택합니다.'}</p></div><div class="analysis-filter"><span class="analysis-filter-label">☷ 결과 필터</span><div class="analysis-picks" role="group" aria-label="후보 결과 필터"><button type="button" data-analysis-view="nearby" aria-pressed="${String(view === 'nearby')}">전체 <span>${size}곳</span></button>${input.type==='daycare'?`<button type="button" data-analysis-view="recent" aria-pressed="${String(view === 'recent')}">최근 정보 확인</button>`:''}${input.selected.size ? `<button type="button" data-analysis-view="confirmed" ${chosen.allConfirmed.length ? '' : 'disabled'} aria-pressed="${String(view === 'confirmed')}">공개 조건 확인 <span>${chosen.allConfirmed.length}곳</span></button>` : ''}</div></div></div><!-- SOFTM-STRICT-CONDITION-FILTER 날짜:20261122 : 가까운 전체 후보를 기본으로 표시 -->
        <!-- SOFTM-BULK-CANDIDATES START 날짜:20261122 : 긴 후보 목록을 일일이 담지 않고 보관·비교하는 진입점 -->
        <section class="analysis-bulk-actions" aria-labelledby="analysisBulkTitle"><div class="analysis-bulk-copy"><strong id="analysisBulkTitle">후보를 한 번에 담고 비교하세요</strong><p id="analysisBulkDescription"></p></div><div class="analysis-bulk-buttons"><button type="button" data-analysis-save-all aria-describedby="analysisBulkDescription"></button><button type="button" class="analysis-primary" data-analysis-compare-nearest aria-describedby="analysisBulkDescription"></button><button type="button" data-analysis-compare-score>평가높은 3곳 담기</button></div><p id="analysisBulkStatus" class="analysis-bulk-status" role="status" aria-live="polite"></p></section>
        <!-- SOFTM-BULK-CANDIDATES END -->
        <div id="analysisListViewHost"></div><div id="analysisCards" class="analysis-cards"></div><button class="analysis-more" id="analysisMore" type="button" hidden>후보 12곳 더 보기</button></section>
        ${report.unknownLocation.length ? `<section class="analysis-section analysis-warning"><h3>위치 확인이 더 필요한 ${report.unknownLocation.length}곳</h3><p>선택한 반경에 걸친 행정지역의 후보이며 반경 안인지 아직 확인되지 않았습니다.</p><button type="button" data-analysis-retry>미확인 위치 다시 확인</button><details><summary>기관 목록과 주소 보기</summary><ul>${report.unknownLocation.map(row => `<li><a href="${esc(mapUrl(input.type, row))}" rel="nofollow">${esc(row.n)}</a> · ${esc(row.a || '주소 미확인')}</li>`).join('')}</ul></details></section>` : ''}
        <section class="analysis-source">${input.type !== 'nursing-hospital' && size ? gradeTable(report.nearby) : ''}<p>근거: ${input.type === 'nursing-hospital' ? '심평원 개설현황' : '국민건강보험공단 공개 수집 자료'} · 검색 자료 기준일 ${esc(report.sourceDate || '미확인')}${report.featureDate ? ` · 특화서비스 기준일 ${esc(report.featureDate)}` : ''}. 개별 항목의 변경일과 평가연도는 다를 수 있습니다.</p><p>직선거리는 실제 이동시간이나 방문·송영 범위를 뜻하지 않습니다. 공개 정원은 남은자리가 아니며 등록사진은 현재 시설 상태나 촬영일을 보장하지 않습니다.</p></section></section>
        <dialog id="analysisComparisonDialog" class="analysis-comparison-dialog" aria-labelledby="analysisComparisonTitle"><header class="analysis-comparison-head"><h2 id="analysisComparisonTitle">비교표</h2><button type="button" data-analysis-close-compare aria-label="비교표 닫기">×</button></header><section class="analysis-stage-panel analysis-compare-panel" data-analysis-panel="compare" hidden></section></dialog><section class="analysis-stage-panel" data-analysis-panel="prepare" hidden></section><aside class="analysis-compare-tray" id="analysisCompareTray" aria-label="보관한 비교 후보"></aside>`;
    $('analysisComparisonDialog').addEventListener('close',()=>{if(currentStep==='compare'){setStep('candidates',{focus:false});history.replaceState({...history.state,analysisStep:'candidates'},'',location.href);document.querySelector('[data-analysis-compare-nearest]')?.focus({preventScroll:true});}});
    renderCards(); renderTray(); observeAnalysisEnd(); globalThis.CareListView?.mount();
}
/** SOFTM-BULK-CANDIDATES START 날짜:20261122 : 필터·더보기와 같은 후보 전체 또는 거리·평가순 세 곳을 중복 없이 담기 */
function candidateEntries() {
    if (!current) return [];
    if (view === 'confirmed') return current.chosen.allConfirmed;
    if (view === 'recent') return current.report.nearby.filter(entry => current.recentIds?.has(String(entry.row.i)));
    return current.report.nearby;
}
function renderCandidateActions() {
    if (!current || !$('analysisBulkDescription')) return;
    const entries = candidateEntries(), count = entries.length;
    const saved = entries.filter(entry => current.basket.has(entry.row.i)).length;
    const save = document.querySelector('[data-analysis-save-all]'), compare = document.querySelector('[data-analysis-compare-nearest]');
    const filter = {nearby:'가까운 후보',confirmed:'조건을 모두 확인한 후보',recent:'최근 이용정보를 확인한 후보'}[view];
    $('analysisBulkDescription').textContent = count ? `${filter} ${count.toLocaleString()}곳 전체 · ${saved.toLocaleString()}곳 담김. ` : '현재 목록에 후보가 없습니다. 다른 목록을 선택하거나 조건을 수정해 주세요.';
    save.textContent = count && saved === count ? `후보 ${count.toLocaleString()}곳 모두 담김` : `후보 ${count.toLocaleString()}곳 한 번에 담기`;
    save.disabled = !count || saved === count;
    compare.textContent = count ? `가까운 ${Math.min(count, 3)}곳 담기` : '가까운 3곳 담기';
    compare.disabled = !count;
    const best=document.querySelector('[data-analysis-compare-score]'),rated=comparisonCandidates(entries,'score');best.hidden=current.input.type==='nursing-hospital';best.disabled=!rated.length;best.textContent=rated.length?`평가높은 ${rated.length}곳 담기`:'평가높은 3곳 담기';
}
function saveCandidates(topThree = false, order = 'distance') {
    const entries = candidateEntries();
    if (!entries.length) return;
    const ids = (topThree ? comparisonCandidates(entries,order) : entries).map(entry => String(entry.row.i));
    if (!ids.length) return;
    const added = ids.filter(id => !current.basket.has(id));
    current.basket.replace([...current.basket.ids(), ...ids]);
    comparisonSelection.sync([...comparisonSelection.ids(), ...ids], true);
    syncBasket();
    const message = topThree ? `${order==='score'?'평가높은':'가까운'} ${ids.length}곳을 담았습니다. 기존에 담아둔 기관도 그대로 보관됩니다.` : `${ids.length.toLocaleString()}곳 모두 담았습니다. 새로 담은 후보 ${added.length.toLocaleString()}곳 · 전체 보관 ${current.basket.ids().length.toLocaleString()}곳`;
    $('analysisBulkStatus').textContent = message;
    $('analysisStatus').textContent = message;
    if (added.length && current.input.type === 'daycare') {
        // 실제 시범기관의 새 담기만 집계해 일괄 담기 수만큼 불필요한 요청을 보내지 않음.
        void listPilot().then(rows => { for (const row of rows) if (added.includes(String(row.institutionId))) void trackPilot('save', row.institutionId); }).catch(() => {});
    }
}
/** SOFTM-BULK-CANDIDATES END */
/** SOFTM-CANDIDATE-FACTS START 날짜:20261121 : 비교할 수치를 일정한 위치에 크게 표시하고 긴 질문은 필요할 때 펼쳐 읽도록 분리 */
function candidateFacts(row, type, distance) {
    const cells = [...CareDecisionSummary.summary(row, type).cells];
    if (type === 'dementia' && !cells.some(cell => cell.label === '등록 정원')) {
        cells.splice(1, 0, { label: '등록 정원', value: '유형별 확인', detail: '입소·방문 유형에 따라 다름' });
    }
    cells.unshift({ label: '기준지 거리', value: `${distance.toFixed(1)}km`, detail: '직선거리 기준' });
    return `<dl class="analysis-key-facts" style="--analysis-fact-columns:${cells.length}">${cells.map(cell => `<div><dt>${esc(cell.label)}</dt><dd${cell.value === '미확인' ? ' class="is-unknown"' : ''}>${esc(cell.value)}</dd><small>${esc(cell.detail || (cell.label === '등록 정원' ? '현재 남은자리와 다름' : ''))}</small></div>`).join('')}</dl>`;
}
function candidateCost(row, type) {
    const cost = CareCostPreview.build(type, row);
    if (!cost) return '<section class="analysis-candidate-cost is-unavailable" aria-label="비용 안내"><div><strong>이용 비용</strong><p>이용 내용·기간에 따라 달라요. 기관 상담에서 확인해 주세요.</p></div><b>기관 확인 필요</b></section>';
    return `<section class="analysis-candidate-cost">${CareCostPreview.renderCell(cost)}</section>`;
}
// Show the full facility page without losing the candidate list or its scroll position.
function openFacilityDetail(row, opener) {
    if (!current || document.getElementById('analysisFacilityDialog')) return;
    const dialog = document.createElement('dialog');
    dialog.id = 'analysisFacilityDialog';
    dialog.className = 'analysis-facility-dialog';
    dialog.setAttribute('aria-labelledby', 'analysisFacilityTitle');
    dialog.innerHTML = `<header><h2 id="analysisFacilityTitle">${esc(row.n)}</h2><button type="button" aria-label="전체상세 닫기">×</button></header>`;
    const frame = document.createElement('iframe');
    frame.title = `${row.n} 전체상세`;
    frame.allow = 'geolocation';
    frame.src = facilityUrl(current.input.type, row) + '&section=top';
    frame.addEventListener('load', () => {
        const doc = frame.contentDocument;
        if (!doc) return;
        const style = doc.createElement('style');
        style.textContent = `
            .hc-header,.hc-nav,.hc-footer,.hannun-pwa-install,softm-site-account,softm-account-popover,[data-hc-account]{display:none!important}
            body.hc-page[data-page="care-facility"]{padding-top:0;padding-bottom:0}
            body.hc-page[data-page="care-facility"] .hc-main{margin-top:0;padding-top:0}
            .hc-family-tabs{top:0!important}
            .hc-family-action-dock{bottom:env(safe-area-inset-bottom)!important}
        `;
        doc.head.append(style);
        doc.addEventListener('keydown', event => {
            if (event.key === 'Escape' && !event.defaultPrevented && !doc.querySelector('dialog[open]')) {
                event.preventDefault(); dialog.close();
            }
        });
    });
    dialog.append(frame);
    dialog.querySelector('header button').onclick = () => dialog.close();
    dialog.addEventListener('close', () => {
        dialog.remove();
        document.documentElement.classList.remove('analysis-facility-open');
        window.dispatchEvent(new Event('pageshow'));
        opener?.focus({preventScroll:true});
    }, {once:true});
    document.body.append(dialog);
    document.documentElement.classList.add('analysis-facility-open');
    dialog.showModal();
}

function renderCards({ append = false } = {}) {
    const {input,summaries}=current,entries=candidateEntries(),host=$('analysisCards'),start=append?host.children.length:0;
    if(!append)host.replaceChildren();
    if(!entries.length)host.innerHTML='<p class="analysis-empty">조건에 맞는 기관이 없습니다. 결과 필터나 검색 조건을 변경해 주세요.</p>';
    for(const [index,entry] of entries.slice(start,limit).entries()){
        const {row,distance}=entry,photo=summaries?.[row.i],card=document.createElement('article');card.className='analysis-card analysis-standard-card';card.dataset.institutionId=row.i;
        const cost=CareCostPreview.build(input.type,row),grade=/^[A-E]$/.test(row.g||'')?row.g+'등급':'평가 미확인';
        card.innerHTML=`<div class="analysis-standard-heading"><span class="care-result-rank">${start+index+1}</span><h3><a data-analysis-detail="${esc(row.i)}" aria-haspopup="dialog" href="${esc(facilityUrl(input.type,row))}">${esc(row.n)}</a></h3></div><div class="analysis-standard-photo"></div>
        <p class="care-result-evaluation">${input.type==='nursing-hospital'?'심평원 의료기관':esc(grade)+' · '+(CareDecisionSummary.evaluationScore(row)||'총점 미공개')}</p>
        <p class="stitch-card-address">${esc(row.a||'주소 미확인')}${Number.isFinite(distance)?' · '+distance.toFixed(1)+'km':''}</p>
        <div class="care-result-summary"><span>${row.z?'정원 <b>'+esc(row.z)+'명</b> · ':''}${esc(row.tn||labels[input.type])}</span><span>${esc(evaluation(row,input.type))}</span></div>
        <div class="care-list-evidence">${CareDecisionSummary.renderList({...row,_distance:distance},input.type,{showNote:false,cost})}</div>
        ${input.type==='daycare'?`<div data-service-facts-id="${esc(row.i)}" data-service-facts-compact="true"></div>`:''}
        <section class="gm-evidence" data-match-card="${esc(row.i)}"></section>
        <button type="button" class="analysis-save-icon"  data-analysis-save="${esc(row.i)}" aria-label="${esc(row.n)} 담기" aria-pressed="false">+</button>`;
        if(photo?.representative&&photo.count>0){const figure=thumbnail(photo.representative),button=figure.querySelector('button');button.tabIndex=0;button.dataset.analysisPhotos=row.i;button.setAttribute('aria-label',row.n+' 사진 보기');card.querySelector('.analysis-standard-photo').append(figure);}
        current.match.card(card.querySelector('[data-match-card]'),String(row.i));
        host.append(card);
    }
    $('analysisMore').hidden=entries.length<=limit;syncBasket();scheduleAnalysisMore();
}
/** SOFTM-CANDIDATE-FACTS END */
function renderTray(message = '') {
    const host = $('analysisCompareTray'); if (!host || !current) return;
    const rows = basketRows(), active = new Set(activeRows().map(row => String(row.i)));
    const previousScroll=host.querySelector('.analysis-compare-tray-list')?.scrollLeft||0;
    host.innerHTML = `<div class="analysis-compare-tray-copy"><strong>비교 후보 ${rows.length}곳</strong><span role="status" aria-live="polite">${message?esc(message):rows.length ? `최대 3곳 선택 · 현재 ${active.size}곳` : '후보 카드에서 시설을 보관해 주세요.'}</span></div><div class="analysis-compare-tray-list">${rows.map(row => `<button type="button" data-analysis-active="${esc(row.i)}" aria-pressed="${active.has(String(row.i))}" aria-label="${esc(row.n)} 비교 ${active.has(String(row.i))?'선택 해제':'선택'}" title="${esc(row.n)}"><span class="analysis-tray-check" aria-hidden="true">${active.has(String(row.i))?'✓':'+'}</span><span class="analysis-tray-name">${esc(row.n)}</span></button>`).join('')}</div><button type="button" class="analysis-primary" data-analysis-go="compare" ${active.size < 2 ? 'disabled' : ''}>${active.size < 2 ? '2곳 이상 선택' : `${active.size}곳 비교하기`}</button>`;
    host.querySelector('.analysis-compare-tray-list').scrollLeft=previousScroll;
}
function renderFullDataTable(rows) {
    if (rows.length < 2) return '';
    return `<div class="analysis-table-wrap"><table class="analysis-table"><caption>선택한 시설의 공개자료 전체 보기</caption><thead><tr><th scope="col">시설명</th><th scope="col">기관 평가</th><th scope="col">정원</th><th scope="col">간호 인력</th><th scope="col">요양보호사</th><th scope="col">지정·개설일</th><th scope="col">주소</th></tr></thead><tbody>${rows.map(row => { const nursingKnown = [row.rn, row.na].some(value => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value))); return `<tr><th scope="row">${esc(row.n)}</th><td>${esc(evaluation(row, current.input.type))}</td><td>${Number(row.z) > 0 ? `${Number(row.z)}명` : '미확인'}</td><td>${row.staffMissing ? '일부 미확인' : nursingKnown ? `${(Number(row.rn) || 0) + (Number(row.na) || 0)}명` : '미확인'}</td><td>${row.staffMissing || row.cw === null || row.cw === undefined || row.cw === '' || !Number.isFinite(Number(row.cw)) ? '미확인' : `${Number(row.cw)}명`}</td><td>${esc(row.d || '미확인')}</td><td>${esc(row.a || '미확인')}</td></tr>`; }).join('')}</tbody></table></div>`; // SOFTM-STAFF-UNKNOWN 날짜:20261120 : 두 간호 인력 항목이 모두 비어 있으면 0명 대신 미확인으로 표시
}
function renderComparison() {
    const host = document.querySelector('[data-analysis-panel="compare"]'); if (!host || !current) return;
    const rows = activeRows(), allRows = comparisonRows(), selectedCriteria = current.input.criteria.filter(item => current.input.selected.has(item.id)).map(item => item.label);
    host.innerHTML = `<header class="analysis-stage-heading"><div><h2 tabindex="-1">선택한 시설을 같은 기준으로 비교합니다</h2></div><button type="button" data-analysis-go="candidates">후보 다시 보기</button></header><section class="gm-evidence" data-match-table></section>${CareComparisonWorkspace.render({ rows, allRows, activeIds: rows.map(row => row.i), type: current.input.type, source: current.input.type === 'nursing-hospital' ? 'hira' : 'nhis', sourceDate: current.report.sourceDate, selectedCriteria })}<details class="analysis-full-data" open><summary>전체비교표</summary><div>${renderFullDataTable(rows)}<p><a href="${esc(mapBasketLink())}" rel="nofollow">지도 비교함에서 정렬·엑셀 다운로드 이용</a></p></div></details><div class="analysis-compare-actions"><button type="button" data-analysis-go="candidates">후보 추가·교체</button><button type="button" data-analysis-family-share ${rows.length ? '' : 'disabled'}>가족에게 비교 공유</button><button type="button" class="analysis-primary" data-analysis-go="prepare" ${rows.length ? '' : 'disabled'}>상담 질문 준비</button></div>`;
    current.match.comparison(host.querySelector('[data-match-table]'),rows);
    void CareComparisonWorkspace.mountCosts(host,{type:current.input.type,rows});
 const consultationHost=host,consultationType=current.input.type,consultationMarker=document.createElement("span");consultationMarker.hidden=true;consultationHost.append(consultationMarker);void import("./care-consultation-comparison.mjs").then(m=>{if(consultationMarker.isConnected)m.mountPrivateConsultationComparison(consultationHost,consultationType,rows);}).catch(()=>{}); // SOFTM-PERSONAL-COST 날짜:20261121 : 맞춤 비교표에 공식 급여 계산과 개인 등급 연결
}
function consultationKey() { return `careConsultation:v1:${current.input.type}`; }
function readConsultation() { try { const value = JSON.parse(storage?.getItem(consultationKey()) || '{}'); return value && typeof value === 'object' && !Array.isArray(value) ? value : {}; } catch { return {}; } }
function writeConsultation(value) { try { storage?.setItem(consultationKey(), JSON.stringify(value)); } catch {} }
function analysisRecord(row,checked=readConsultation()){
    const entry = current.report.nearby.find(item => String(item.row.i) === String(row.i)) || { row, conditions: [] }, items = questions(entry);
    const previous = consultationRecords().find(record => record.key === `${current.input.type}:${row.i}`);
    const record = ensureRecord(current.input.type, row, items, {sourceDate:current.report.sourceDate});
    if (!previous && Array.isArray(checked[row.i])) {
        const legacy = new Set(checked[row.i].map(String));
        items.forEach((question, index) => { const saved = record.questions.find(q => q.id === questionId(question)); if (saved && (legacy.has(String(index)) || legacy.has(saved.id))) saved.checked = true; });
        saveRecord(record);
    }
    return {record,items};
}
function renderConsultation() {
    const host = document.querySelector('[data-analysis-panel="prepare"]'); if (!host || !current) return;
    const rows = activeRows(), checked = readConsultation();
    const cards = rows.map(row => {
        const {record,items}=analysisRecord(row,checked);
        const completed = new Set(record.questions.filter(question => question.checked).map(question => question.id));
        return `<article class="analysis-consultation-card"><header><h3>${esc(row.n)}</h3><span>${items.filter(question => completed.has(questionId(question))).length} / ${items.length} 확인</span></header><button type="button" class="gm-open" data-match-record="${esc(row.i)}">맞춤 질문과 답변 기록 〉</button><div class="analysis-question-list">${items.map((question, index) => `<label><input type="checkbox" data-consult-check="${esc(row.i)}" value="${esc(questionId(question))}" ${completed.has(questionId(question)) ? 'checked' : ''}><span>${esc(question)}</span></label>`).join('')}</div><a href="care-record.html?key=${encodeURIComponent(record.key)}">답변·방문 기록 이어가기 →</a></article>`;
    }).join('');
    host.innerHTML = `<header class="analysis-stage-heading"><div><h2 tabindex="-1">전화와 방문 전에 질문을 준비하세요</h2></div><button type="button" data-analysis-go="compare">비교표로 돌아가기</button></header><div class="analysis-consultation-layout"><div class="analysis-consultation-list">${cards || '<p class="analysis-empty">상담을 준비할 시설을 먼저 선택해 주세요.</p>'}</div><aside class="analysis-consultation-side"><section id="analysisGuardianContact"></section><section><h3>가족과 비교 공유</h3><p>공개 지표 비교와 선택한 상담 기록을 7일 읽기 전용 링크로 공유합니다. 주소·연락처·대상자 정보·예상비용은 제외됩니다.</p><button type="button" class="analysis-primary" data-analysis-family-share>가족 비교 미리보기</button></section><section><h3>후보 링크 빠르게 보내기</h3><p>로그인 없이 공개 기관기호만 담긴 후보 링크를 보냅니다.</p><button type="button" data-analysis-share>공개 후보 링크 복사</button><p id="analysisShareStatus" role="status" aria-live="polite"></p></section><section><h3>방문용 확인표</h3><p>주소와 개인 조건 없이 현재 질문표만 인쇄합니다.</p><button type="button" data-analysis-print>질문표 인쇄</button></section><section><h3>지도에서 이어보기</h3><p>보관한 전체 후보의 위치·상세정보·경로를 확인합니다.</p><a class="analysis-action" href="${esc(mapBasketLink())}" rel="nofollow">담은 기관 지도 보기</a></section><section class="analysis-session-note"><strong>다른 기기에서도 이어보기</strong><p>로그인하면 담은 기관과 상담 기록을 다른 기기에서도 이어볼 수 있습니다.</p><a class="analysis-action" href="care-records.html">상담 기록 열기</a></section></aside></div>`;
    void mountGuardianContact($('analysisGuardianContact')); // SOFTM-GUARDIAN 날짜:20261120 : 상담 회신을 받을 계정 소유자 표시

}
function syncBasket() {
    if (!current) return;
    comparisonSelection?.sync(comparisonRows(), false);
    document.querySelectorAll('[data-analysis-save]').forEach(button => { const saved = current.basket.has(button.dataset.analysisSave); button.setAttribute('aria-pressed', String(saved)); button.textContent = saved ? '✓' : '+';button.setAttribute('aria-label',(current.rowById.get(String(button.dataset.analysisSave))?.n||'기관')+(saved?' 빼기':' 담기'));button.title=saved?'빼기':'담기'; button.closest('.analysis-card')?.classList.toggle('is-saved', saved); }); // SOFTM-CANDIDATE-FACTS 날짜:20261121 : 담은 기관은 버튼과 카드 테두리에서 함께 구분
    renderCandidateActions(); renderTray(); setStep(currentStep, { focus: false }); // SOFTM-BULK-CANDIDATES 날짜:20261122 : 개별 담기·해제도 일괄 담기 개수와 버튼에 즉시 반영
}
async function shareComparison() {
    const status = $('analysisShareStatus'), ids = activeRows().map(row => String(row.i)); if (!status) return;
    if (!ids.length) { status.textContent = '공유할 시설을 먼저 선택해 주세요.'; return; }
    let url;
    try { url = CareBasketShare.createUrl(location.href, current.input.type, ids); }
    catch (error) { status.textContent = error.message; return; }
    if (navigator.share) {
        const result = await CareBasketShare.shareLink({ title: `돌봄한눈 · 비교 시설 ${ids.length}곳`, url });
        if (result === 'cancelled') return;
        if (result === 'shared') { status.textContent = '가족에게 공유했습니다.'; return; }
    }
    if (await CareBasketShare.copyLink(url)) { status.textContent = '비교 시설 공유 링크를 복사했습니다.'; return; }
    status.replaceChildren(); const link = document.createElement('a'); link.href = url; link.textContent = '공유 링크 열기'; link.rel = 'nofollow'; status.append('자동 복사가 제한됐습니다. ', link);
}
async function manageFamilyShare(){
    const rows=activeRows(),run=current;
    if(!rows.length||document.querySelector('dialog.family-safe[open]'))return;
    try{
        const {shareDialog}=await import('./care-records.mjs?v=20261224-guardian5');
        if(run!==current||document.querySelector('dialog.family-safe[open]'))return;
        await shareDialog(rows.map(row=>{
            const km=run.report.nearby.find(e=>String(e.row.i)===String(row.i))?.distance;
            return {...analysisRecord(row).record,distanceBand:!Number.isFinite(km)?undefined:km<=1?'1km 이내':km<=3?'1~3km':km<=5?'3~5km':'5km 초과'};
        }));
    }catch(error){$('analysisStatus').textContent=error.message;}
}

/** SOFTM-GUIDED-COMPARE END */
$('analysisType').innerHTML = Object.entries(labels).map(([type, label]) => `<option value="${type}">${label}</option>`).join('');
renderTypeChoices(); // SOFTM-ANALYSIS-TYPES 날짜:20261121 : 기존 URL·저장 조건 복원 전에 접근 가능한 9개 유형 카드 생성
const initialType = new URLSearchParams(location.search).get('type');
$('analysisType').value = Object.hasOwn(labels, initialType) ? initialType : 'daycare'; renderCriteria();
const savedConditions = sharedConditions();
if(savedConditions && (!initialType || savedConditions.type === initialType)) {
    $('analysisType').value = savedConditions.type; renderCriteria();
    $('analysisAddress').value = savedConditions.address || [savedConditions.province,savedConditions.city].filter(Boolean).join(' ');
    $('analysisRadius').value = savedConditions.radius || 3;
    $('analysisCriteria').querySelectorAll('input').forEach(input => input.checked = savedConditions.preferences?.includes(input.value));
    updateConditionSummary();
} // SOFTM-MEMBERS 날짜:20261120 : 재진입에서도 같은 조건을 사용

/** SOFTM-ANALYSIS-ORIGIN START 날짜:20260911 : 지도에서 온 위치를 우선하고 직접 진입은 현재 위치로 채우며 수동 입력을 보존 */
originController = createOriginBinding({
    locate: options => bounded(CareLocation.request(options), 36000),
    describe: async point => { await loadSdk(); const address = await bounded(NaverGeocoder.reverseGeocode(point.lat, point.lng), 10000); return address?.fullAddress || address?.address || ''; },
    changed: state => {
        $('analysisLocate').disabled = state.phase === 'loading';
        $('analysisRun').disabled = busy || state.phase === 'loading';
        if (state.phase === 'ready') {
            $('analysisAddress').value = state.label; updateConditionSummary(); // SOFTM-GUIDED-COMPARE 날짜:20261119 : 자동 위치 주소도 조건 요약에 즉시 반영
            $('analysisOriginStatus').textContent = `${state.source === 'map' ? '지도에서 보고 있던 위치' : '현재 위치'}가 기본 적용됐습니다. 다른 곳을 원하면 주소를 바꿔 주세요.`;
            if (!busy && !current) $('analysisStatus').textContent = '기준 위치가 준비됐습니다. 추천 후보 보기를 눌러 주세요.'; // SOFTM-ANALYSIS-ORIGIN 날짜:20260911 : 기본값이 채워진 뒤 주소 재입력을 요구하는 안내를 남기지 않음
        } else if (state.phase === 'loading') $('analysisOriginStatus').textContent = '기준 위치를 자동으로 확인하고 있습니다. 주소를 직접 입력해도 됩니다.';
        else if (state.phase === 'error') $('analysisOriginStatus').textContent = `${state.error} 주소를 직접 입력하거나 현재 위치를 다시 눌러 주세요.`;
        else $('analysisOriginStatus').textContent = '입력한 주소를 기준으로 분석합니다.';
    }
});
$('analysisAddress').addEventListener('input', () => { originController.clear(); updateConditionSummary(); });
$('analysisLocate').onclick = () => { clearRegionSelection(); invalidate('현재 위치를 기준으로 분석할 준비를 합니다.'); $('analysisAddress').value = ''; void originController.locate(); };
const savedPoint = readOrigin(storage, new URLSearchParams(location.search).get('origin'), $('analysisType').value);
if (savedPoint) {
    try{storage.removeItem('careAnalysisOrigin:v1:'+new URLSearchParams(location.search).get('origin'));}catch{}
    void originController.bind(savedPoint);
}
else if (!$('analysisAddress').value.trim()) void originController.locate();
/** SOFTM-ANALYSIS-ORIGIN END */
$('analysisForm').addEventListener('submit', submit);
$('analysisForm').addEventListener('input', () => { const input = draft(); saveConditions({type:input.type,address:input.address,radius:input.radiusKm,preferences:[...input.manualSelected]}); updateConditionSummary(); if (busy || current || !$('analysisAddressChoices').hidden) invalidate(); });
$('analysisType').addEventListener('change', () => { invalidate(); renderCriteria(); renderRecipient(); guardian.typeChanged(); });
$('analysisCriteria').addEventListener('change', () => { const count = $('analysisCriteria').querySelectorAll('input:checked').length; $('analysisPreferenceCount').textContent = count ? `${count}개 선택` : '선택 안 함'; updateConditionSummary(); });
$('analysisCancel').onclick = () => invalidate('분석을 취소했습니다. 입력한 조건은 유지됩니다.');
$('analysisRadius').addEventListener('change', updateConditionSummary); // SOFTM-GUIDED-COMPARE 날짜:20261119 : 거리 선택과 요약 카드 문구를 즉시 일치
function updateMatchViews(id){
    if(!current)return;
    for(const host of $('analysisCards').querySelectorAll('[data-match-card]')){
        if(host.dataset.matchCard===id)current.match.card(host,id);
    }
    if(currentStep==='compare'){
        const host=document.querySelector('[data-match-table]');
        if(host)current.match.comparison(host,activeRows());
    }
}
$('analysisResults').addEventListener('care:facts-loaded',event=>{
    const node=event.target,id=node.dataset.serviceFactsId;
    if(!current||!id||!node.isConnected)return;
    current.match.updateFacts(id,node._serviceFacts);
    updateMatchViews(id);
});
$('analysisResults').addEventListener('click', async event => {
    if (!current) return;
    const detailLink = event.target.closest('[data-analysis-detail]');
    const card = event.target.closest('.analysis-standard-card');
    if (detailLink || (card && !event.target.closest('button,a,input,select,textarea,label,summary,details'))) {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || window.getSelection()?.toString()) return;
        const row = current.rowById.get(String(detailLink?.dataset.analysisDetail || card.dataset.institutionId));
        if (row) { event.preventDefault(); openFacilityDetail(row, detailLink || card.querySelector('[data-analysis-detail]')); }
        return;
    }
    const button = event.target.closest('button'); if (!button || button.disabled) return;
    // SOFTM-GUARDIAN6 START 날짜:20261224 : 개인 메모와 답변을 제외한 질문 문구만 전달
    if(button.dataset.matchRequest){
        const context=current,row=context.rowById.get(button.dataset.matchRequest);
        if(!row)return;
        const {openConsultation}=await import('./care-consultation-request.mjs');
        if(current===context)openConsultation(row,context.input.type,context.input.priorities.map(q=>q.prompt).filter(Boolean));
        return;
    }
    // SOFTM-GUARDIAN6 END
    if(button.dataset.wider){
        const {input,address}=current;
        const radiusKm=Number(button.dataset.wider);
        $('analysisRadius').value=String(radiusKm);
        updateConditionSummary();
        invalidate('같은 위치에서 범위를 넓혀 찾고 있습니다.');
        void run({...input,radiusKm},address,generation);return;
    }
    if(button.dataset.matchRecord){
        const context=current,id=button.dataset.matchRecord,row=context.rowById.get(id);
        if(!row)return;
        context.match.open(row,analysisRecord(row).record,button.dataset.matchTopic,()=>{
            if(current!==context)return;
            if(currentStep==='compare')renderComparison();
            else if(currentStep==='prepare')renderConsultation();
            updateMatchViews(id);
            const target=currentStep==='compare'?'[data-match-table]':'#analysisResults';
            const topic=button.dataset.matchTopic;
            const selector='[data-match-record="'+CSS.escape(id)+'"]'+(topic?'[data-match-topic="'+CSS.escape(topic)+'"]':'');
            document.querySelector(target)?.querySelector(selector)?.focus({preventScroll:true});
        },facilityUrl(context.input.type,row)+'&section=top');
        return;
    }
    if(button.hasAttribute('data-analysis-close-compare')){$('analysisComparisonDialog').close();}
    else if (button.hasAttribute('data-analysis-retry')) { const { input, address } = current; invalidate('확인되지 않은 자료를 다시 확인합니다.'); void run(input, address, generation); }
    else if (button.dataset.analysisView) { if(button.dataset.analysisView==='recent'){const context=current;button.disabled=true;try{const rows=await listPilot();if(current!==context)return;current.recentIds=new Set(rows.filter(row=>row.recent).map(row=>String(row.institutionId)));}catch(error){$('analysisBulkStatus').textContent='최근 정보를 불러오지 못했습니다. 현재 후보는 유지됩니다. 잠시 후 다시 눌러 주세요.';return;}finally{button.disabled=false;}} view = button.dataset.analysisView; limit = 12; $('analysisBulkStatus').textContent = ''; document.querySelectorAll('[data-analysis-view]').forEach(item => item.setAttribute('aria-pressed', String(item.dataset.analysisView === view))); comparisonSelection.sync(comparisonRows(),false);renderCards();renderTray(); } // SOFTM-STRICT-COMPARE 날짜:20261124 : 후보 필터를 바꾸면 비교 선택도 현재 필터 안에서만 유지
    else if (button.hasAttribute('data-analysis-save-all')) saveCandidates(); // SOFTM-BULK-CANDIDATES 날짜:20261122 : 표시 제한 이후 후보까지 한 번에 담기
    else if (button.hasAttribute('data-analysis-compare-score')) saveCandidates(true,'score');
    else if (button.hasAttribute('data-analysis-compare-nearest')) saveCandidates(true); // SOFTM-BULK-CANDIDATES 날짜:20261122 : 현재 필터의 가까운 세 곳을 담고 목록 유지
    else if (button.id === 'analysisMore') showMoreCards(); // SOFTM-ANALYSIS-AUTOLOAD 날짜:20260911 : 자동 로드 미지원 환경의 수동 더보기도 같은 추가 방식으로 처리
    else if (button.dataset.analysisSave) {
        const id = button.dataset.analysisSave, wasSaved = current.basket.has(id); current.basket.toggle(id);
        const rows = comparisonRows(); comparisonSelection.sync(rows, false);
        if(!wasSaved&&current.input.type==='daycare')void trackPilot('save',id); // SOFTM-KEY 날짜:20261121 : 담기 집계는 전화·상담 완료와 분리
        if (!wasSaved && comparisonSelection.ids().length < 3) comparisonSelection.toggle(id, rows);
        syncBasket(); $('analysisStatus').textContent = wasSaved ? `비교 후보에서 뺐습니다. 현재 ${current.basket.ids().length}곳을 보관 중입니다.` : `비교 후보에 담았습니다. 현재 ${current.basket.ids().length}곳을 보관 중입니다.`;
    }
    else if (button.dataset.analysisActive || button.dataset.comparisonSelect) {
        const id = button.dataset.analysisActive || button.dataset.comparisonSelect, result = comparisonSelection.toggle(id, comparisonRows());
        const message=result.reason==='limit'?'최대 3곳까지 선택할 수 있습니다. 선택한 기관을 먼저 해제해 주세요.':`최대 3곳 선택 · 현재 ${result.ids.length}곳`;
        $('analysisStatus').textContent=message;
        renderTray(message); if (currentStep === 'compare') renderComparison(); setStep(currentStep, { focus: false });
        if(button.dataset.analysisActive) [...$('analysisCompareTray').querySelectorAll('[data-analysis-active]')].find(item=>item.dataset.analysisActive===id)?.focus({preventScroll:true});
    }
    else if (button.dataset.analysisGo) {
        const next=button.dataset.analysisGo;
        setStep(next, { push: true });
        /** SOFTM-MOBILE-COMPARE START 날짜:20261124 : 하단 비교 버튼을 누르면 단계만 바꾸지 않고 새 비교 내용의 시작점까지 이동 */
        if(next==='compare'||next==='prepare')requestAnimationFrame(()=>document.querySelector(`[data-analysis-panel="${next}"]`)?.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'}));
        /** SOFTM-MOBILE-COMPARE END */
    }
    else if (button.dataset.comparisonDetail) { const row = current.rowById.get(String(button.dataset.comparisonDetail)); if (row) openFacilityDetail(row, button); } // SOFTM-INDEPENDENT-DETAIL 날짜:20261122 : 비교표의 상세도 지도 팝업 대신 독립 화면으로 통일
    else if (button.hasAttribute('data-analysis-family-share')) manageFamilyShare();
    else if (button.hasAttribute('data-analysis-share')) void shareComparison();
    else if (button.hasAttribute('data-analysis-print')) window.print();
    else if (button.dataset.analysisPhotos) { const row = current.report.nearby.find(entry => String(entry.row.i) === button.dataset.analysisPhotos)?.row; if (row) openComparison({ rows: [row], type: current.input.type, opener: button, title: `${row.n} 등록사진` }); }
});
$('analysisResults').addEventListener('change', event => {
    const input = event.target.closest('[data-consult-check]'); if (!input || !current) return;
    const state = readConsultation(), id = input.dataset.consultCheck;
    state[id] = [...document.querySelectorAll(`[data-consult-check="${CSS.escape(id)}"]:checked`)].map(item => item.value); writeConsultation(state);
    const record = consultationRecords().find(record => record.key === `${current.input.type}:${id}`);
    if (record) { const question = record.questions.find(question => question.id === input.value); if (question) { question.checked = input.checked; saveRecord(record); } }
    const card = input.closest('.analysis-consultation-card'), total = card.querySelectorAll('[data-consult-check]').length, completed = card.querySelectorAll('[data-consult-check]:checked').length;
    card.querySelector('header span').textContent = `${completed} / ${total} 확인`;
});
window.addEventListener('pagehide', () => { generation++; originController.cancel(); if (busy) { setBusy(false); $('analysisStatus').textContent = '분석이 중단되었습니다. 입력 조건을 확인하고 다시 분석해 주세요.'; } }); // SOFTM-ANALYSIS-ORIGIN 날짜:20260911 : 화면 이탈 뒤 자동 위치 응답도 차단
window.addEventListener('pageshow', () => { if (current) { current.basket = CareMapExperience.createBasket(storage, current.input.type); current.basket.retain(new Set(current.rows.map(row => String(row.i)))); comparisonSelection = CareComparisonWorkspace.createSelection(storage, current.input.type, 3); comparisonSelection.sync(basketRows(), true); syncBasket(); } });
// Only a navigation marker enters browser history. The answers stay in this document.
const embeddedMatch=window.parent!==window&&new URLSearchParams(location.search).get('embedded')==='1';
function armQuestionBack(){
    if(history.state?.questionBack)return;
    history.pushState({...history.state,questionBack:true},'',location.href);
}
function closeInnerDialog(){
    const modal=document.querySelector('dialog.family-safe[open],dialog.gm-record[open]')||
        document.querySelector('#analysisFacilityDialog[open]')||document.querySelector('#analysisComparisonDialog[open]');
    if(!modal)return false;
    const inner=modal.querySelector('iframe')?.contentDocument?.querySelector('dialog[open]');
    (inner||modal).close();
    return true;
}
window.addEventListener('popstate',event=>{
    if(document.querySelector('dialog.family-safe[open],dialog.gm-record[open],#analysisFacilityDialog[open]')){
        closeInnerDialog();
        history.pushState({...history.state,questionBack:true,analysisStep:currentStep},'',location.href);
        return;
    }
    if(!event.state?.questionBack&&currentStep==='conditions'){
        if(guardian.previous()){armQuestionBack();return;}
        if(embeddedMatch)window.frameElement?.dispatchEvent(new Event('care:exit-match'));
        return;
    }
    setStep(event.state?.analysisStep || (current?'candidates':'conditions'),{focus:false});
});
document.addEventListener('keydown',event=>{
    if(!embeddedMatch||event.defaultPrevented||event.key!=='Escape'||document.querySelector('dialog[open]'))return;
    event.preventDefault();
    window.frameElement?.dispatchEvent(new Event('care:exit-match'));
});
history.replaceState({ ...history.state, analysisStep: 'conditions' }, '', location.href); updateConditionSummary(); // SOFTM-GUIDED-COMPARE 날짜:20261119 : 새로고침 주소에 돌봄 조건을 노출하지 않고 단계 기록만 브라우저 상태로 보존
/** SOFTM-CARE-ANALYSIS END */

const guardian = mountGuardianEntry({
    labels, typeIcon, select: $('analysisType'), stage: $('analysisConditionStage'),
    host: $('guardianEntry'), invalidate, syncTypeChoices,
    retry:loadRecipient,
    onReview(){renderRecipient();updateConditionSummary();},
    onSaved(context){
        recipientProfile=context.profile;
        recipientOwner=context.guardian.userId;
        recipientApplied=!!recipientProfile;
        renderRecipient();updateConditionSummary();
    },
    onClear(){recipientApplied=false;renderRecipient();updateConditionSummary();}
});
if(embeddedMatch){
    armQuestionBack();
    if(window.frameElement){
        window.parent.addEventListener('care:session',accountChanged);
        window.addEventListener('pagehide',()=>window.parent.removeEventListener('care:session',accountChanged),{once:true});
    }
}
document.addEventListener('click',event=>{
    if(event.target.closest('#guardianEntry [data-go],#guardianReview [data-go]'))armQuestionBack();
},true);
void loadRecipient(); // SOFTM-GUARDIAN 날짜:20261120 : 검색 UI를 막지 않고 개인 대상자 정보를 별도로 불러옴
window.addEventListener('pageshow',event=>{if(event.persisted)void loadRecipient();}); // SOFTM-GUARDIAN 날짜:20261120 : 뒤로가기로 복원한 대상자도 현재 계정과 저장 상태를 다시 확인
// SOFTM-REMAINING-SLOTS 날짜:20261206 : 공개자료의 남은자리 명칭과 최신 자산을 화면 전반에서 일치

// SOFTM-MATCH-UNIFIED 날짜:20261211 : 상세·상담 이동은 중첩 화면 없이 상위 창으로 연결
if(new URLSearchParams(location.search).get('embedded')==='1')document.addEventListener('click',event=>{const link=event.target.closest('a[href]');if(!event.defaultPrevented&&link&&new URL(link.href).origin===location.origin&&new URL(link.href).pathname!==location.pathname)link.target='_top';});

// Region choices are derived from the selected category's published addresses.
let regionRows=[],regionRevision=0;
const townOf=row=>String(row.a||'').match(/(?:^|[\s(,])([가-힣0-9·]+(?:읍|면|동))(?:[\s),]|$)/)?.[1]||'';
function regionSelection(){return {province:$('analysisProvince').value,city:$('analysisCity').value,town:$('analysisTown').value};}
const inSelectedRegion=(row,region)=>!region||(!region.province||row.p===region.province)&&(!region.city||row.c===region.city)&&(!region.town||townOf(row)===region.town);
function fillRegion(select,values,label){select.innerHTML='<option value="">'+label+'</option>'+[...new Set(values.filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ko')).map(v=>`<option value="${esc(v)}">${esc(v)}</option>`).join('');}
async function loadRegionChoices(){const revision=++regionRevision;try{const rows=await CareData.category($('analysisType').value);if(revision!==regionRevision)return;regionRows=rows;fillRegion($('analysisProvince'),rows.map(r=>r.p),'전체 시·도');fillRegion($('analysisCity'),[],'전체 시·군·구');fillRegion($('analysisTown'),[],'전체 읍·면·동');$('analysisCity').disabled=true;$('analysisTown').disabled=true;$('analysisRadius').disabled=false;updateConditionSummary();}catch{$('analysisStatus').textContent='지역 목록을 불러오지 못했습니다. 주소로 검색해 주세요.';}}
for(const id of ['analysisProvince','analysisCity','analysisTown'])$(id).addEventListener('change',()=>{
 const region=regionSelection();if(id==='analysisProvince'){fillRegion($('analysisCity'),regionRows.filter(r=>r.p===region.province).map(r=>r.c),'전체 시·군·구');$('analysisCity').disabled=!region.province;fillRegion($('analysisTown'),[],'전체 읍·면·동');$('analysisTown').disabled=true;}
 if(id==='analysisCity'){fillRegion($('analysisTown'),regionRows.filter(r=>r.p===region.province&&r.c===region.city).map(townOf),'전체 읍·면·동');$('analysisTown').disabled=!region.city;}
 const selected=regionSelection();$('analysisAddress').value=[selected.province,selected.city,selected.town].filter(Boolean).join(' ');$('analysisRadius').disabled=!!selected.province;invalidate();updateConditionSummary();
});
function clearRegionSelection(){$('analysisProvince').value='';$('analysisCity').value='';$('analysisTown').value='';$('analysisCity').disabled=true;$('analysisTown').disabled=true;$('analysisRadius').disabled=false;}
$('analysisAddress').addEventListener('input',()=>{clearRegionSelection();updateConditionSummary();});
$('analysisType').addEventListener('change',loadRegionChoices);void loadRegionChoices();
