import {registrationDetailUrl} from './care-registration-link.mjs';
import {mountFactsEditor} from './care-service-facts-editor.mjs'; // SOFTM-KEY 날짜:20261121 : 승인된 기관 관리에 항목별 운영정보 연결
import { previewPage, api as memberApi, refreshSession, currentSession, logout as memberLogout } from './care-member-api.mjs'; // SOFTM-MEMBERS 날짜:20261120 : 기관 관리의 인증을 전용 회원 서비스로 연결
/** SOFTM-INSTITUTION-PORTAL START 날짜:20261118 : 공통 계정의 단기 PKCE 세션으로 승인된 기관만 운영정보·사진·집계를 관리 */
export const INSTITUTION_API_BASE = 'https://softm-homecare-pilot.softm.workers.dev';
export const ACCOUNT_API_BASE = 'https://softm-hannun-account.softm.workers.dev';
export const PILOT_AGREEMENT_VERSION = 'homecare-pilot-20261118-v1';
export const MAX_PHOTOS = 10;
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const SITE_ID = 'homecare';
const PROOF = /^[A-Za-z0-9_-]{43}$/;
const INSTITUTION_ID = /^(?:\d{11}|(?:hira|manual):[A-Za-z0-9_-]{1,360})$/;
const ALLOWED_PHOTO_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

function text(value, max = 2000) {
    return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function email(value) {
    const normalized = text(value, 254);
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized) ? normalized : '';
}

function phone(value) {
    const normalized = text(value, 40);
    return normalized.replace(/\D/g, '').length >= 8 ? normalized : '';
}

function httpsUrl(value) {
    if (!text(value)) return '';
    try {
        const url = new URL(value);
        return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
    } catch {
        return '';
    }
}

export function validateClaim(value) {
    const claim = {
        institutionId: String(value?.institutionId || '').trim(),
        institutionName: text(value?.institutionName, 120),
        contactName: text(value?.contactName, 80),
        contactEmail: email(value?.contactEmail),
        contactPhone: phone(value?.contactPhone),
        note: text(value?.note, 500),
        truthful: value?.truthful === true,
    };
    if (!INSTITUTION_ID.test(claim.institutionId)) throw new Error('기관기호 11자리를 확인해 주세요.');
    if (!claim.institutionName || !claim.contactName) throw new Error('기관명과 담당자명을 입력해 주세요.');
    if (!claim.contactEmail) throw new Error('업무 이메일 주소를 확인해 주세요.');
    if (!claim.contactPhone) throw new Error('업무 연락처를 확인해 주세요.');
    if (!claim.truthful) throw new Error('기관 담당자 확인 동의가 필요합니다.');
    return claim;
}

export function validateProfile(value) {
    const websiteInput = text(value?.website, 500);
    const optionalCount = (input, label) => {
        if (input === '' || input === null || input === undefined) return null;
        const count = Number(input);
        if (!Number.isSafeInteger(count) || count < 0 || count > 100000) throw new Error(`${label}은 0 이상의 숫자로 입력해 주세요.`);
        return count;
    };
    const profile = {
        displayName: text(value?.displayName, 120),
        summary: text(value?.summary, 2000),
        phone: text(value?.phone, 40),
        email: text(value?.email, 254),
        website: websiteInput ? httpsUrl(websiteInput) : '',
        address: text(value?.address, 300),
        operatingHours: { note: text(value?.operatingHours?.note ?? value?.operatingHours, 200) },
        transportation: text(value?.transportation, 500),
        capacity: optionalCount(value?.capacity, '정원'),
        availableSlots: optionalCount(value?.availableSlots, '기관 확인 가능 인원'),
        availableSlotsMale: optionalCount(value?.availableSlotsMale, '남성 이용 가능 인원'),
        availableSlotsFemale: optionalCount(value?.availableSlotsFemale, '여성 이용 가능 인원'),
        programs: Array.isArray(value?.programs) ? value.programs.flatMap(item => {
            const title = text(item?.title || item?.name, 120);
            if (!title) return [];
            return [{ id: text(item?.id, 100), title, description: text(item?.description, 500), schedule: text(item?.schedule, 120), sortOrder: Number(item?.sortOrder) || 0, active: item?.active !== false }];
        }).slice(0, 10) : [],
    };
    if (websiteInput && !profile.website) throw new Error('홈페이지는 로그인 정보가 없는 HTTPS 주소로 입력해 주세요.');
    if (profile.email && !email(profile.email)) throw new Error('업무 이메일 주소를 확인해 주세요.');
    if (profile.phone && !phone(profile.phone)) throw new Error('대표 전화번호를 확인해 주세요.');
    const knownTotal=(profile.availableSlotsMale??0)+(profile.availableSlotsFemale??0);
    if(knownTotal>100000||(profile.capacity!==null&&knownTotal>profile.capacity))throw Error('남녀 확인 가능 인원 합계는 정원을 초과할 수 없습니다.');
    if(profile.availableSlotsMale!==null||profile.availableSlotsFemale!==null)profile.availableSlots=profile.availableSlotsMale!==null&&profile.availableSlotsFemale!==null?knownTotal:null;
    if (profile.capacity !== null && profile.availableSlots !== null && profile.availableSlots > profile.capacity) throw new Error('기관 확인 가능 인원은 정원을 초과할 수 없습니다.');
    if (!profile.displayName || (!profile.summary && !profile.operatingHours.note && !profile.phone && !profile.programs.length))
        throw new Error('공개할 운영정보를 한 항목 이상 입력해 주세요.');
    return profile;
}

export function validatePhotoFiles(files, currentCount = 0) {
    const selected = [...(files || [])];
    if (!selected.length) throw new Error('올릴 사진을 선택해 주세요.');
    if (currentCount + selected.length > MAX_PHOTOS) throw new Error(`사진은 최대 ${MAX_PHOTOS}장까지 등록할 수 있습니다.`);
    for (const file of selected) {
        if (!ALLOWED_PHOTO_TYPES.has(file.type)) throw new Error('JPG·PNG·WebP 사진만 등록할 수 있습니다.');
        if (!Number.isFinite(file.size) || file.size <= 0 || file.size > MAX_PHOTO_BYTES) throw new Error('사진은 파일당 5MB 이하여야 합니다.');
    }
    return selected;
}

export function validateAgreement(value) {
    if (value?.freePilot !== true || value?.noPayment !== true || value?.contentAuthority !== true)
        throw new Error('무료 시범운영·결제 약정 없음·콘텐츠 공개 권한을 모두 확인해 주세요.');
    return { version: PILOT_AGREEMENT_VERSION, freePilot: true, noPayment: true, contentAuthority: true, accepted: true };
}

export function hasCurrentPilotAgreement(value) {
    const agreement = value?.pilotAgreement || value;
    return agreement?.status === 'accepted'
        && agreement?.version === PILOT_AGREEMENT_VERSION
        && agreement?.confirmations?.freePilot === true
        && agreement?.confirmations?.noPayment === true
        && agreement?.confirmations?.contentAuthority === true;
}

export function institutionAccess(role, status) {
    const canManage = ['owner', 'editor'].includes(text(role, 30).toLowerCase());
    return { canManage, canEdit: canManage && text(status, 30).toLowerCase() !== 'suspended' };
}

// SOFTM-INSTITUTION-REVISION 날짜:20261118 : 기관 콘텐츠 변경은 서버 revision과 정확히 일치할 때만 허용
export function contentRevision(value) {
    const revision = value && typeof value === 'object' ? value.contentRevision : value;
    return typeof revision === 'number' && Number.isSafeInteger(revision) && revision >= 1 ? revision : null;
}

export function contentIfMatch(value) {
    const revision = contentRevision(value);
    if (revision === null) throw new Error('기관 정보 변경 기준을 확인할 수 없습니다. 서버 최신 내용을 새로 불러와 주세요.');
    return `"${revision}"`;
}

export function isContentConflict(error) {
    return error?.status === 409 && error?.code === 'content_conflict';
}

export function photoUploadFailurePlan(uploaded, error) {
    const completed = Number.isSafeInteger(uploaded) && uploaded > 0;
    const conflict = isContentConflict(error);
    return { conflict, completed, refreshPhotoManager: completed && !conflict };
}

function base64url(bytes) {
    let chars = '';
    for (let offset = 0; offset < bytes.length; offset += 8192) chars += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
    return btoa(chars).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function sha256(value) {
    return base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))));
}

function randomProof() {
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    return base64url(bytes);
}

export function createAccountClient({ accountBase = ACCOUNT_API_BASE, institutionBase = INSTITUTION_API_BASE, siteId = SITE_ID } = {}) {
    const account = new URL(accountBase);
    const institution = new URL(institutionBase);
    if (account.protocol !== 'https:' || institution.protocol !== 'https:' || account.pathname !== '/' || institution.pathname !== '/' || account.search || institution.search || account.hash || institution.hash) throw new Error('잘못된 계정 또는 기관 API 설정입니다.');
    const storageKey = `softm-cloudflare:${siteId}:${account.hostname}`;
    let auth = null;
    try {
        const saved = JSON.parse(sessionStorage.getItem(storageKey) || 'null');
        if (saved && PROOF.test(saved.token) && typeof saved.uid === 'string' && saved.uid.length > 0 && saved.uid.length <= 128 && Number.isFinite(saved.expiresAt) && saved.expiresAt > Date.now()) auth = saved;
        else sessionStorage.removeItem(storageKey);
    } catch {
        try { sessionStorage.removeItem(storageKey); } catch {}
    }
    function currentUser() {
        return auth && auth.expiresAt > Date.now() ? { uid: auth.uid, displayName: auth.displayName || '', photoURL: auth.photoURL || '' } : null;
    }
    function clearSession() {
        auth = null;
        try { sessionStorage.removeItem(storageKey); } catch {}
    }
    function requireAuth() {
        if (!currentUser()) throw new Error('로그인을 다시 해 주세요.');
        return auth.token;
    }
    async function request(path, { method = 'GET', body, headers = {} } = {}) {
        let url;
        try { url = new URL(path, institution); }
        catch { throw new Error('잘못된 기관 API 경로입니다.'); }
        if (url.origin !== institution.origin || !url.pathname.startsWith('/api/institutions/') || url.username || url.password || url.hash) throw new Error('잘못된 기관 API 경로입니다.');
        const requestHeaders = { ...headers, Authorization: `Bearer ${requireAuth()}` };
        let requestBody = body;
        if (body !== undefined && !(body instanceof FormData)) {
            requestHeaders['Content-Type'] = 'application/json';
            requestBody = JSON.stringify(body);
        }
        const response = await fetch(url, { method, mode: 'cors', credentials: 'omit', headers: requestHeaders, body: requestBody, cache: 'no-store' });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            if (response.status === 401) {
                clearSession();
            }
            const error = new Error(data?.error?.message || data?.message || `요청을 처리하지 못했습니다. (${response.status})`);
            error.status = response.status;
            error.code = data?.error?.code || data?.code || '';
            throw error;
        }
        return data?.data ?? data;
    }
    async function fetchBlob(path) {
        const rawPath = typeof path === 'string' ? path.trim() : '';
        let url;
        try { url = new URL(rawPath || '/', institution); }
        catch { throw new Error('잘못된 사진 미리보기 경로입니다.'); }
        if (!/^\/api\/institutions\/[^/]+\/photos\/[^/]+\/content$/.test(url.pathname) || url.origin !== institution.origin || url.username || url.password || url.search || url.hash) throw new Error('잘못된 사진 미리보기 경로입니다.');
        const response = await fetch(url, { method: 'GET', mode: 'cors', credentials: 'omit', headers: { Authorization: `Bearer ${requireAuth()}`, Accept: 'image/jpeg,image/png,image/webp' }, cache: 'no-store' });
        if (!response.ok) {
            if (response.status === 401) clearSession();
            const data = await response.json().catch(() => ({}));
            const error = new Error(data?.error?.message || data?.message || `사진을 불러오지 못했습니다. (${response.status})`);
            error.status = response.status;
            error.code = data?.error?.code || data?.code || '';
            throw error;
        }
        const contentType = (response.headers.get('Content-Type') || '').split(';', 1)[0].trim().toLowerCase();
        if (!ALLOWED_PHOTO_TYPES.has(contentType)) throw new Error('사진 미리보기 형식을 확인할 수 없습니다.');
        const declaredSize = Number(response.headers.get('Content-Length'));
        if (Number.isFinite(declaredSize) && declaredSize > MAX_PHOTO_BYTES) throw new Error('사진 미리보기 크기가 허용 범위를 초과했습니다.');
        const blob = await response.blob();
        if (!blob.size || blob.size > MAX_PHOTO_BYTES) throw new Error('사진 미리보기 크기가 허용 범위를 초과했습니다.');
        return blob;
    }
    async function login() {
        const popup = window.open('about:blank', '_blank', 'popup,width=500,height=780');
        if (!popup) throw new Error('로그인 팝업을 허용해 주세요.');
        const verifier = randomProof(), challenge = await sha256(verifier), requestId = randomProof();
        if (![verifier, challenge, requestId].every(value => PROOF.test(value))) throw new Error('보안 난수를 만들지 못했습니다.');
        const url = new URL('/connect', account);
        url.searchParams.set('site', siteId);
        url.searchParams.set('origin', location.origin);
        url.searchParams.set('challenge', challenge);
        url.searchParams.set('request', requestId);
        return new Promise((resolve, reject) => {
            let timer, watch, settled = false;
            const cleanup = () => { window.removeEventListener('message', receive); clearTimeout(timer); clearInterval(watch); };
            const stop = error => { if (settled) return; settled = true; cleanup(); try { popup.close(); } catch {} reject(error); };
            const receive = async event => {
                if (settled || event.source !== popup || event.origin !== account.origin || event.data?.type !== 'softm:authorization' || event.data?.requestId !== requestId) return;
                const code = event.data.code;
                if (!PROOF.test(code)) return stop(new Error('잘못된 로그인 응답입니다.'));
                settled = true; cleanup();
                try {
                    const response = await fetch(new URL('/api/connect/exchange', account), { method: 'POST', mode: 'cors', credentials: 'omit', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ site: siteId, origin: location.origin, code, verifier }), cache: 'no-store' });
                    const data = await response.json();
                    if (!response.ok) throw new Error(data.message || '로그인을 완료하지 못했습니다.');
                    if (!PROOF.test(data.accessToken) || typeof data.uid !== 'string' || !data.uid || data.uid.length > 128 || !Number.isFinite(data.expiresIn) || data.expiresIn <= 0 || data.expiresIn > 3600) throw new Error('계정 서버가 올바른 세션을 반환하지 않았습니다.');
                    auth = { token: data.accessToken, uid: data.uid, expiresAt: Date.now() + data.expiresIn * 1000, displayName: text(data.displayName, 120), photoURL: httpsUrl(data.photoURL) };
                    try { sessionStorage.setItem(storageKey, JSON.stringify(auth)); } catch {}
                    try { popup.close(); } catch {}
                    resolve(currentUser());
                } catch (error) { try { popup.close(); } catch {} reject(error); }
            };
            window.addEventListener('message', receive);
            timer = setTimeout(() => stop(new Error('로그인 시간이 만료됐습니다. 다시 시도해 주세요.')), 300000);
            watch = setInterval(() => { if (popup.closed) stop(new Error('로그인 창이 닫혔습니다.')); }, 700);
            popup.location.assign(url.href);
        });
    }
    async function logout() {
        try {
            if (currentUser()) await fetch(new URL(`/api/apps/${siteId}/logout`, account), { method: 'POST', mode: 'cors', credentials: 'omit', headers: { Authorization: `Bearer ${auth.token}`, 'Content-Type': 'application/json' }, body: '{}', cache: 'no-store' });
        } finally {
            clearSession();
        }
    }
    return Object.freeze({ login, logout, request, fetchBlob, get currentUser() { return currentUser(); } });
}

const browser = typeof window !== 'undefined' && typeof document !== 'undefined';
if (browser) void mountPortal();

async function mountPortal() {
    const $ = id => document.getElementById(id);
    const params=new URLSearchParams(location.search),operator=params.has('manageInstitution'),operatorId=params.get('manageInstitution')||'',operatorPath='/api/admin/institution-content/'+encodeURIComponent(operatorId);
    const selectedId=operator?null:params.get('institutionId');
    const myInstitutionsPath=id=>'/api/institutions/me'+(id===null?'':'?institutionId='+encodeURIComponent(id));
    const operatorRequest=(path,options)=>{
        if(!operator)return memberApi(path,options);
        const match=path.match(/^\/api\/institutions\/([^/]+)(.*)$/);
        if(!match||decodeURIComponent(match[1])!==operatorId)throw new Error('선택한 기관만 관리할 수 있습니다.');
        return memberApi(operatorPath+match[2],options);
    };
    const client = {
        get currentUser(){const session=currentSession(),user=session?.user;return operator?(session?.isAdmin&&user?.id?{uid:user.id}:null):user?.kind==='institution'&&user.onboarding==='complete'?{uid:user.id}:null;},
        request:operatorRequest,fetchBlob:path=>operatorRequest(path,{blob:true}),
        login:async()=>{location.href=operator?'care-account.html?admin=1&kind=admin&return='+encodeURIComponent(location.pathname+location.search):'care-account.html?kind=institution&return='+encodeURIComponent(location.pathname+location.search);},
        logout:memberLogout
    };
    try { await refreshSession(); } catch { /* 로그인 화면에서 연결 오류를 다시 안내합니다. */ }
    const panels = ['authPanel', 'claimPanel', 'claimPendingPanel', 'agreementPanel', 'workspace'];
    const state = { membership: null, institution: null, profile: null, photos: [], statsLoaded: false, publishStatus: 'draft', contentRevision: null, conflict: false, canManage: false, canEdit: false, photoRenderToken: 0, photoObjectUrls: new Map(), photoBusy: false, profileBusy: false, savedPhotos: new Map(), photoDirty: false };
    const setGlobal = (message, kind = '') => { $('globalStatus').textContent = message; $('globalStatus').dataset.state = kind; };
    const formStatus = (id, message = '', kind = '') => { const element = $(id); element.textContent = message; element.dataset.state = kind; };
    const busy = (button, value) => { if (button) button.disabled = value; };
    function updateContentRevision(data) {
        const revision = contentRevision(data);
        if (revision === null) throw new Error('기관 정보 변경 기준을 확인할 수 없습니다. 서버 최신 내용을 새로 불러와 주세요.');
        state.contentRevision = revision;
        return revision;
    }
    async function mutate(path, options = {}) {
        const headers = { ...(options.headers || {}), 'If-Match': contentIfMatch(state.contentRevision) };
        const data = await client.request(path, { ...options, headers });
        updateContentRevision(data);
        return data;
    }
    function clearContentConflict() {
        state.conflict = false;
        $('revisionConflict').hidden = true;
    }
    function handleContentConflict(error, statusId = '') {
        if (!isContentConflict(error)) return false;
        state.conflict = true;
        $('revisionConflict').hidden = false;
        applyAccessMode();
        const message = '다른 담당자가 기관 정보를 변경했습니다. 현재 입력 내용은 유지됩니다. 서버 최신 내용을 새로 불러온 뒤 다시 확인해 주세요.';
        setGlobal(message, 'error');
        if (statusId) formStatus(statusId, message, 'error');
        $('reloadWorkspaceButton').focus();
        return true;
    }
    function show(name) { for (const id of panels) $(id).hidden = id !== name; }
    function showAuth() {
        show('authPanel'); $('logoutButton').hidden = true; setGlobal('기관 담당자 계정으로 로그인해 주세요.');
    }
    function loginState() { $('logoutButton').hidden = !client.currentUser; }
    function acceptedAgreement(institution) {
        return hasCurrentPilotAgreement(institution);
    }
    const picker=$('portalInstitution');
    let savedProfile='', pickerRevision=0;
    function profileSnapshot(){
        return JSON.stringify([...new FormData($('profileForm'))]);
    }
    function hasDraft(){
        return state.conflict || state.photoDirty || $('photoFiles').files.length>0 ||
            (state.canEdit && savedProfile && savedProfile!==profileSnapshot()) ||
            Boolean($('serviceFactsEditor').querySelector('form[data-edited], [data-confirm-key]:checked')) ||
            (!$('agreementPanel').hidden && Boolean($('agreementForm').querySelector('input:checked')));
    }
    $('serviceFactsEditor').addEventListener('input',event=>{
        const form=event.target.closest('form');
        if(form && !event.target.matches('[data-confirm-key]'))form.dataset.edited='true';
    });
    picker.onchange=()=>{
        const next=picker.value;
        const previous=state.institution?.id || selectedId;
        picker.value=Array.from(picker.options).some(option=>option.value===previous)?previous:'';
        if(operator || !INSTITUTION_ID.test(next) || next===picker.value)return;
        if(state.profileBusy || state.photoBusy || $('reloadWorkspaceButton').disabled ||
           $('agreementForm').querySelector('button[type=submit]').disabled ||
           $('serviceFactsEditor').querySelector('button:disabled:not([data-reload])')?.form?.dataset.saving){
            setGlobal('처리가 끝난 뒤 기관을 변경해 주세요.','error');return;
        }
        if(hasDraft()&&!window.confirm('저장하지 않은 변경사항이 사라집니다. 다른 기관으로 이동하시겠습니까?'))return;
        const url=new URL(previewPage('institution-portal.html'));
        url.searchParams.set('institutionId',next);
        window.removeEventListener('beforeunload',warnUnsavedPhotos);
        // A fresh document keeps outstanding requests and edits bound to the old institution.
        location.replace(url.href);
    };
    async function loadPicker(available){
        const revision=++pickerRevision;
        const uid=client.currentUser?.uid;
        picker.disabled=true;
        try{
            const rows=available??await memberApi('/api/institution-inbox');
            if(revision!==pickerRevision||!uid||client.currentUser?.uid!==uid)return;
            const options=rows.filter(row=>INSTITUTION_ID.test(row.id)&&row.status!=='suspended');
            const placeholder=new Option(options.length?'기관을 선택해 주세요':'승인된 기관이 없습니다','');
            placeholder.disabled=true;
            picker.replaceChildren(placeholder);
            for(const row of options){
                const label=row.name||row.institutionName||'기관';
                picker.add(new Option(/^\d{11}$/.test(row.id)?label+' · '+row.id:label,row.id));
            }
            const active=selectedId??(options.length===1?options[0].id:'');
            picker.value=options.some(row=>row.id===active)?active:'';
            picker.disabled=!options.length;
        }catch{
            if(revision===pickerRevision)picker.replaceChildren(new Option('기관 목록을 불러오지 못했습니다. 새로고침해 주세요.',''));
        }
    }
    function selectionRequired(message) {
        show('claimPendingPanel');
        $('claimPendingTitle').textContent='관리할 기관을 선택해 주세요';
        $('claimPendingText').textContent=message;
        setGlobal(message,'error');
    }
    async function loadMe() {
        if (!client.currentUser) { showAuth(); return; }
        loginState(); setGlobal('연결된 기관과 시범운영 상태를 확인하고 있습니다.');
        try {
            if(operator){
                if(!INSTITUTION_ID.test(operatorId))throw new Error('기관 목록에서 올바른 기관을 선택해 주세요.');
                let institution;
                try{institution=await memberApi(operatorPath);}catch(error){
                    if(error.status!==404)throw error;
                    institution=await memberApi(operatorPath,{method:'POST',body:{name:params.get('name')||''}});
                }
                state.institution=institution;state.membership={role:'editor'};
                show('workspace');await loadWorkspace(institution);return;
            }
            const back=$('chooseInstitution');
            $('institutionSwitcher').hidden=false;
            if(selectedId!==null)void loadPicker();
            back.href=previewPage('care-mypage.html?tab=inbox');
            if(selectedId!==null&&!INSTITUTION_ID.test(selectedId))return selectionRequired('올바른 기관을 선택해 주세요.');
            const data=await client.request(myInstitutionsPath(selectedId));
            const approved=(data?.institutions||[]).filter(row=>INSTITUTION_ID.test(row.id)&&row.status!=='suspended');
            if(selectedId===null){
                await loadPicker(approved);
                if(approved.length>1){
                    show(null);
                    setGlobal('위 목록에서 관리할 기관을 선택해 주세요.');
                    return;
                }
            }
            const institution=selectedId===null?approved[0]:approved.find(row=>row.id===selectedId);
            if(selectedId!==null&&!institution)return selectionRequired('선택한 기관의 승인 상태를 확인해 주세요.');
            if (!institution) {
                const pending = Array.isArray(data?.pendingClaims) ? data.pendingClaims[0] : null;
                if (!pending) { location.href='institution-signup.html'; return; }
                show('claimPendingPanel');
                $('claimPendingText').textContent = `${text(pending.institutionName, 120) || '신청 기관'}의 담당자 정보를 운영자가 확인한 뒤 관리 권한을 연결합니다.`;
                setGlobal('기관 연결 신청을 확인하고 있습니다.');
                return;
            }
            try{sessionStorage.setItem('careInstitution:'+client.currentUser.uid,institution.id);}catch{}
            back.href=previewPage('care-mypage.html?tab=inbox&institutionId='+encodeURIComponent(institution.id));
            document.querySelector('.portal-header-actions a').href=back.href;
            $('agreementTitle').textContent=institution.name+' · 무료 시범운영 범위를 확인해 주세요';
            state.membership = institution.membership || null;
            state.institution = institution;
            const access = institutionAccess(state.membership?.role, institution.status);
            if (!acceptedAgreement(institution) && access.canEdit) { show('agreementPanel'); setGlobal('무료 시범운영 범위를 확인하면 기관 정보 관리를 시작할 수 있습니다.'); return; }
            show('workspace');
            await loadWorkspace(institution);
        } catch (error) {
            if (error.status === 401) { showAuth(); setGlobal('로그인이 만료됐습니다. 다시 로그인해 주세요.', 'error'); return; }
            if (!operator&&selectedId!==null&&[403,404].includes(error.status))return selectionRequired('선택한 기관의 관리 권한이 없습니다. 위 목록에서 다른 기관을 선택해 주세요.');
            if (!operator&&(error.status === 404 || error.code === 'claim_required')) { location.href='institution-signup.html'; return; }
            showAuth(); setGlobal(error.message, 'error');
        }
    }
    async function setWorkspaceDetailLink(institutionId) {
        const link=$('workspaceDetailLink');
        link.hidden=true;
        link.removeAttribute('href');
        let url='';
        if(operator){
            const source=institutionId.startsWith('hira:')?'hira':/^\d{11}$/.test(institutionId)?'nhis':'';
            const institutionType=params.get('type')||(source==='hira'?'nursing-hospital':'');
            url=registrationDetailUrl({institution_id:institutionId,institution_type:institutionType,source});
        }else{
            try{
                const registrations=await memberApi('/api/registrations');
                const row=Array.isArray(registrations)?registrations.find(item=>item.status==='approved'&&String(item.institution_id)===institutionId):null;
                if(row)url=registrationDetailUrl(row);
            }catch{ /* 상세 링크 실패가 기관 관리 자체를 막지 않도록 한다. */ }
        }
        if(state.institution?.id!==institutionId||!url)return;
        link.href=url;
        link.hidden=false;
    }
    async function loadWorkspace(initial = {}) {
        const institutionId = state.institution?.id;
        if (!INSTITUTION_ID.test(institutionId)) throw new Error('연결된 기관기호를 확인할 수 없습니다.');
        $('workspaceInstitution').textContent = state.institution.name || state.institution.institutionName || `기관기호 ${institutionId}`;
        void setWorkspaceDetailLink(institutionId);
        const access = institutionAccess(state.membership?.role, initial.status);
        $('workspaceMeta').textContent = `기관기호 ${institutionId} · ${operator?'운영자 직접 관리':'무료 시범운영'}${access.canEdit ? '' : ' · 조회 전용'}`;
        const data = initial;
        updateContentRevision(data);
        clearContentConflict();
        state.profile = { ...(data.profile || {}), programs: Array.isArray(data.programs) ? data.programs : [] };
        state.photos = Array.isArray(data.photos) ? data.photos.slice(0, MAX_PHOTOS) : [];
        state.savedPhotos = new Map(state.photos.map((photo,index)=>{const normalized=normalizePhoto(photo,index);return [normalized.id,photoMetadata(normalized)];}));
        fillProfile(state.profile);
        setPublishStatus(data.status || 'draft');
        applyAccessMode();
        savedProfile=profileSnapshot();
        renderPhotos();
        updatePhotoDraftStatus();
        formStatus('photoSaveStatus');
        if(!operator||/^\d{11}$/.test(institutionId))void mountFactsEditor($('serviceFactsEditor'),institutionId,{operator,readOnly:!state.canEdit});else $('serviceFactsEditor').textContent='이 기관 유형은 주간 이용정보 편집을 지원하지 않습니다.'; // SOFTM-KEY 날짜:20261121 : 소개글과 분리한 확인일 관리
        setGlobal(state.canEdit ? (operator?'운영자 권한으로 가입·심사 승인 없이 기관 정보를 관리하고 공개할 수 있습니다.':'기관 관리 화면을 불러왔습니다.') : data.status === 'suspended' ? '운영 중지 상태로 조회만 할 수 있습니다.' : '조회 전용 권한으로 기관 정보를 불러왔습니다.', 'success');
    }
    function setPublishStatus(statusValue) {
        const status = text(statusValue, 30).toLowerCase() || 'draft';
        const label = status === 'published' ? '공개 중' : status === 'pending' ? '공개 처리 중' : status === 'rejected' ? '수정 필요' : status === 'suspended' ? '운영 중지' : '임시 저장';
        state.publishStatus = status;
        $('publishStatus').textContent = label; $('publishStatus').dataset.status = status;
    }
    function applyAccessMode() {
        const access = institutionAccess(state.membership?.role, state.publishStatus);
        state.canManage = access.canManage;
        state.canEdit = access.canEdit && !state.conflict;
        for (const control of $('profileForm').querySelectorAll('input,textarea,button')) control.disabled = !state.canEdit;
        $('profileForm').querySelector('.form-actions').hidden = !state.canEdit;
        $('photoUploadForm').hidden = !state.canEdit;
        updatePhotoActionButtons();
        for (const card of $('photoManager').querySelectorAll('.managed-photo')) {
            const input = card.querySelector('input'); if (input) input.disabled = !state.canEdit;
            const actions = card.querySelector('.managed-photo-actions'); if (actions) actions.hidden = !state.canEdit;
            const order = card.querySelector('.managed-photo-order'); if (order) order.hidden = !state.canEdit;
            const grip = card.querySelector('.photo-drag-handle'); if(grip){grip.hidden=!state.canEdit;grip.disabled=!state.canEdit;}
        }
        if (!state.canEdit) formStatus('profileStatus', state.conflict ? '다른 담당자의 변경이 확인되어 수정을 잠시 멈췄습니다. 현재 입력을 검토한 뒤 서버 최신 내용을 명시적으로 새로 불러와 주세요.' : state.publishStatus === 'suspended' ? '운영 중지 상태에서는 정보를 수정하거나 게시할 수 없습니다.' : '조회 전용 권한입니다. 운영정보와 통계는 확인할 수 있지만 수정·게시할 수 없습니다.');
    }
    function values(form) { return Object.fromEntries(new FormData(form).entries()); }
    function countTextareas() {
        for (const name of ['summary']) {
            const input = $('profileForm').elements[name], counter = document.querySelector(`[data-count-for="${name}"]`);
            counter.textContent = input.value.length.toLocaleString('ko-KR');
        }
    }
    function operatingHoursNote(value) {
        if (typeof value === 'string') return text(value, 200);
        if (!value || typeof value !== 'object' || Array.isArray(value)) return '';
        const summary = text(value.note || value.summary || value.text, 200);
        if (summary) return summary;
        const labels = { monday: '월', tuesday: '화', wednesday: '수', thursday: '목', friday: '금', saturday: '토', sunday: '일', holiday: '공휴일' };
        return Object.entries(value).flatMap(([key, item]) => {
            const hours = text(item, 80);
            return hours ? [`${labels[key] || text(key, 20)} ${hours}`] : [];
        }).slice(0, 8).join(' · ').slice(0, 200);
    }
    function addProgram(program = {}) {
        if ($('programList').children.length >= 10) { formStatus('profileStatus', '프로그램은 최대 10개까지 등록할 수 있습니다.', 'error'); return; }
        const row = document.createElement('div'); row.className = 'program-row'; row.dataset.programId = text(program.id, 100);
        for (const [name, placeholder, max] of [['title', '프로그램명', 120], ['schedule', '운영 일정', 120], ['description', '대상·내용 안내', 500]]) {
            const input = document.createElement('input'); input.name = `program-${name}`; input.placeholder = placeholder; input.maxLength = max; input.value = text(program[name], max); input.setAttribute('aria-label', placeholder); row.append(input);
        }
        const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'program-remove'; remove.textContent = '삭제'; remove.setAttribute('aria-label', `${text(program.title, 120) || '프로그램'} 삭제`); remove.onclick = () => row.remove(); row.append(remove); $('programList').append(row);
    }
    function programs() {
        return [...$('programList').children].map((row, index) => ({ id: row.dataset.programId, title: row.querySelector('[name="program-title"]').value, schedule: row.querySelector('[name="program-schedule"]').value, description: row.querySelector('[name="program-description"]').value, sortOrder: index, active: true }));
    }
    function fillProfile(profile = {}) {
        const form = $('profileForm');
        for (const name of ['displayName', 'summary', 'phone', 'email', 'website', 'address', 'transportation']) form.elements[name].value = text(profile[name], name === 'summary' ? 2000 : 500);
        form.elements.operatingHours.value = operatingHoursNote(profile.operatingHours);
        form.elements.operatingHours.dataset.initialValue = form.elements.operatingHours.value;
        form.elements.capacity.value = profile.capacity !== null && profile.capacity !== undefined && profile.capacity !== '' && Number.isSafeInteger(Number(profile.capacity)) && Number(profile.capacity) >= 0 ? String(profile.capacity) : '';
        for(const key of ['availableSlotsMale','availableSlotsFemale'])form.elements[key].value=profile[key] == null?'':String(profile[key]);
        const legacy=$('legacyAvailableSlots'),oldTotal=profile.availableSlotsMale==null&&profile.availableSlotsFemale==null&&profile.availableSlots!=null;
        legacy.hidden=!oldTotal;legacy.textContent=oldTotal?`기존 확인 가능 인원: ${profile.availableSlots}명 (남녀 미구분). 남녀 인원을 입력하면 새 정보로 변경됩니다.`:'';
        $('programList').replaceChildren();
        for (const program of Array.isArray(profile.programs) ? profile.programs.slice(0, 10) : []) addProgram(program);
        countTextareas();
    }
    function collectProfile() {
        const form = $('profileForm'), raw = values(form); raw.programs = programs();if(raw.availableSlotsMale===''&&raw.availableSlotsFemale===''&&state.profile?.availableSlotsMale==null&&state.profile?.availableSlotsFemale==null)raw.availableSlots=state.profile?.availableSlots??null;
        const profile = validateProfile(raw), originalHours = state.profile?.operatingHours;
        if (raw.operatingHours === form.elements.operatingHours.dataset.initialValue && originalHours && typeof originalHours === 'object' && !Array.isArray(originalHours)) profile.operatingHours = originalHours;
        return profile;
    }
    async function saveProfile({ announce = true } = {}) {
        const payload = collectProfile();
        const submittedProfile=profileSnapshot();
        const data = await mutate(`/api/institutions/${state.institution.id}/profile`, { method: 'PUT', body: payload });
        state.profile = { ...(data.profile || payload), programs: Array.isArray(data.programs) ? data.programs : payload.programs };
        savedProfile=submittedProfile;
        // 운영정보 저장 응답의 사진 목록으로 사진 탭의 미저장 편집 내용을 덮어쓰지 않는다.
        setPublishStatus(data.status || 'draft');
        if (announce) formStatus('profileStatus', '운영정보를 임시 저장했습니다.', 'success');
        return data;
    }
    async function publishSavedInstitution() {
        if(operator&&!window.confirm('공개할 권한이 있는 기관 정보·사진인지 확인하셨습니까? 운영자 제공 정보로 공개됩니다.'))throw new Error('공개를 취소했습니다. 변경된 내용은 임시 저장되어 있습니다.');
        const data = await mutate(`/api/institutions/${state.institution.id}/submit`, { method: 'POST', body: operator ? {operatorPublicationConfirmed:true} : {} });
        setPublishStatus(data.status || 'published');
        return data;
    }
    function institutionAssetUrl(value) {
        try {
            const url = new URL(String(value || ''), INSTITUTION_API_BASE);
            return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
        } catch {
            return '';
        }
    }
    function institutionPreviewPath(value) {
        const rawPath = typeof value === 'string' ? value.trim() : '';
        if (!rawPath.startsWith('/api/institutions/')) return '';
        try {
            const url = new URL(rawPath, INSTITUTION_API_BASE);
            return url.origin === new URL(INSTITUTION_API_BASE).origin && !url.search && !url.hash ? url.pathname : '';
        } catch {
            return '';
        }
    }
    function normalizePhoto(photo, index) {
        return { id: text(photo?.id, 100), previewPath: institutionPreviewPath(photo?.previewPath), url: institutionAssetUrl(photo?.url || photo?.publicUrl), altText: text(photo?.altText, 300), isCover: photo?.isCover === true, published: photo?.published !== false, sortOrder: Number(photo?.sortOrder ?? index) };
    }
    function photoActionButton(label, action, className = '') {
        const button = document.createElement('button'); button.type = 'button'; button.textContent = label; button.dataset.action = action; if (className) button.className = className; return button;
    }
    function revokePhotoObjectUrls() {
        state.photoRenderToken++;
        for (const url of state.photoObjectUrls.values()) URL.revokeObjectURL(url);
        state.photoObjectUrls.clear();
    }
    async function setManagedPhotoSource(image, visual, photo, token) {
        visual.classList.add('is-loading');
        if (!photo.previewPath) {
            if (photo.url && state.publishStatus === 'published') image.src = photo.url;
            else { visual.classList.remove('is-loading'); visual.classList.add('is-error'); }
            return;
        }
        try {
            const blob = await client.fetchBlob(photo.previewPath);
            const objectUrl = URL.createObjectURL(blob);
            if (state.photoRenderToken !== token || !image.isConnected) { URL.revokeObjectURL(objectUrl); return; }
            state.photoObjectUrls.set(photo.id, objectUrl);
            image.src = objectUrl;
        } catch (error) {
            if (state.photoRenderToken === token && visual.isConnected) {
                visual.classList.remove('is-loading');
                visual.classList.add('is-error');
                visual.title = error.message;
            }
        }
    }
    function movePhotoOrder(sourceId, targetIndex) {
        if (!state.canEdit || state.photoBusy || state.profileBusy) return;
        const from = state.photos.findIndex(photo => photo.id === sourceId);
        if (from < 0 || state.photos[from].isCover || targetIndex < 0 || targetIndex >= state.photos.length || state.photos[targetIndex].isCover || from === targetIndex) return;
        const ordered = [...state.photos];
        const [photo] = ordered.splice(from, 1);
        ordered.splice(targetIndex, 0, photo);
        stagePhotoOrder(ordered);
    }
    function updatePhotoActionButtons() {
        $('photoFormActions').hidden = !state.canEdit;
        const disabled = !state.canEdit || state.photoBusy || state.profileBusy;
        $('savePhotosButton').disabled = $('publishPhotosButton').disabled = disabled;
    }
    function setPhotoBusy(value) {
        state.photoBusy = value;
        updatePhotoActionButtons();
        $('photoManager').setAttribute('aria-busy', String(value));
        $('photoUploadForm').querySelector('button[type=submit]').disabled = value || !state.canEdit;
        for (const control of $('photoManager').querySelectorAll('button,input')) control.disabled = value || !state.canEdit || control.dataset.orderLocked === 'true';
    }
    function photoMetadata(photo) {
        return { altText: text(photo.altText,300), sortOrder: Number(photo.sortOrder)||0, isCover: photo.isCover===true, published: photo.published!==false };
    }
    function changedPhotoFields(photo) {
        const saved=state.savedPhotos.get(photo.id),desired=photoMetadata(photo);
        return Object.fromEntries(Object.entries(desired).filter(([key,value])=>!saved||saved[key]!==value));
    }
    function warnUnsavedPhotos(event) {
        event.preventDefault();event.returnValue='';
    }
    function updatePhotoDraftStatus() {
        const dirty=state.photos.some(photo=>Object.keys(changedPhotoFields(photo)).length>0);
        if(dirty!==state.photoDirty){
            state.photoDirty=dirty;
            if(dirty)window.addEventListener('beforeunload',warnUnsavedPhotos);
            else window.removeEventListener('beforeunload',warnUnsavedPhotos);
        }
        if(dirty)formStatus('photoSaveStatus','저장되지 않은 변경사항이 있습니다. 임시 저장 또는 공개하기를 눌러 주세요.');
        else if($('photoSaveStatus').textContent.startsWith('저장되지 않은 변경사항'))formStatus('photoSaveStatus');
        return dirty;
    }
    function stagePhotoOrder(ordered) {
        state.photos=ordered.map((photo,index)=>({...photo,sortOrder:index}));
        renderPhotos();updatePhotoDraftStatus();
    }
    function stagePhotoCover(id) {
        const selected=state.photos.find(photo=>photo.id===id);
        if(!selected||selected.isCover)return;
        stagePhotoOrder([selected,...state.photos.filter(photo=>photo.id!==id)].map(photo=>({...photo,isCover:photo.id===id})));
    }
    // 담은기관과 같은 그립·이동 미리보기·놓을 위치를 제공하고 대표사진은 경계로 고정한다.
    function installPhotoDrag(host) {
        let drag = null, frame = 0;
        const items = () => [...host.querySelectorAll('.managed-photo')];
        const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
        function updateTarget() {
            if (!drag) return;
            const target = document.elementFromPoint(drag.x, drag.y)?.closest('.managed-photo');
            if (!target || !host.contains(target) || target === drag.source || target.dataset.photoCover === 'true') return;
            const ordered = items(), from = ordered.indexOf(drag.source), to = ordered.indexOf(target);
            const rect = target.getBoundingClientRect(), sourceRect = drag.source.getBoundingClientRect();
            const sameRow = Math.abs(rect.top-sourceRect.top) < Math.min(rect.height,sourceRect.height)/2;
            const after = from < to, crossed = sameRow ? drag.x > rect.left+rect.width/2 : drag.y > rect.top+rect.height/2;
            if (after !== crossed) return;
            ordered.forEach(item=>item.getAnimations?.().forEach(animation=>animation.cancel()));
            const before = new Map(ordered.map(item=>[item,item.getBoundingClientRect()]));
            host.insertBefore(drag.source,after?target.nextSibling:target);
            const position = items().indexOf(drag.source)+1;
            drag.source.dataset.dropLabel = `${position}번째에 놓기`;
            drag.preview.querySelector('.photo-drag-position').textContent = `${position}번째로 이동`;
            if (!reducedMotion.matches) items().forEach(item=>{
                if (item === drag.source) return;
                const old=before.get(item), now=item.getBoundingClientRect();
                if(old&&(old.left!==now.left||old.top!==now.top)) item.animate?.([{transform:`translate(${old.left-now.left}px,${old.top-now.top}px)`},{transform:'none'}],{duration:170,easing:'ease-out'});
            });
        }
        function paint() {
            if (!drag) return;
            const {x,y,width,height,offsetX,offsetY,preview}=drag;
            const left=Math.max(8,Math.min(window.innerWidth-width-8,x-offsetX));
            const top=Math.max(8,Math.min(window.innerHeight-height-8,y-offsetY));
            preview.style.transform=`translate3d(${left}px,${top}px,0)${reducedMotion.matches?'':' rotate(-1deg) scale(1.02)'}`;
            const rect=host.getBoundingClientRect();
            if(x>=rect.left&&x<=rect.right) {
                const step=y<60?-10:y>window.innerHeight-60?10:0;
                if(step) window.scrollBy({top:step,behavior:'instant'});
            }
            updateTarget();
            frame=requestAnimationFrame(paint);
        }
        function finish(commit=false) {
            if(!drag)return;
            const current=drag,rect=host.getBoundingClientRect(),next=items().indexOf(current.source);
            const inside=current.x>=rect.left&&current.x<=rect.right&&current.y>=Math.max(0,rect.top)&&current.y<=Math.min(window.innerHeight,rect.bottom);
            drag=null;cancelAnimationFrame(frame);current.preview.remove();
            current.source.classList.remove('is-photo-placeholder');delete current.source.dataset.dropLabel;
            document.body.classList.remove('is-photo-sorting');
            items().forEach(item=>item.getAnimations?.().forEach(animation=>animation.cancel()));
            if(host.hasPointerCapture(current.pointerId))host.releasePointerCapture(current.pointerId);
            // 복구 후 기존 저장 함수로 이동: 취소 시 순서 및 입력값을 그대로 유지한다.
            const byId=new Map(items().map(item=>[item.dataset.photoId,item]));
            current.originalIds.forEach(id=>{const item=byId.get(id);if(item)host.append(item);});
            if(commit&&inside&&next!==current.originalIndex)movePhotoOrder(current.id,next);
            else current.handle.focus({preventScroll:true});
        }
        host.addEventListener('pointerdown',event=>{
            const handle=event.target.closest('.photo-drag-handle');
            if(!handle||!state.canEdit||state.photoBusy||state.profileBusy||drag||event.button!==0)return;
            const source=handle.closest('.managed-photo'),id=source?.dataset.photoId;
            const originalIds=items().map(item=>item.dataset.photoId),originalIndex=originalIds.indexOf(id);
            if(!source||source.dataset.photoCover==='true'||originalIndex<0||state.photos.filter(photo=>!photo.isCover).length<2)return;
            event.preventDefault();handle.focus({preventScroll:true});
            const rect=source.getBoundingClientRect(),preview=document.createElement('div');
            preview.className='photo-drag-preview';preview.setAttribute('aria-hidden','true');preview.inert=true;
            preview.style.width=`${Math.min(rect.width,window.innerWidth-16)}px`;
            const grip=document.createElement('span');grip.className='photo-drag-grip';grip.textContent='⠿';
            const img=source.querySelector('img');if(img?.src){const thumbnail=document.createElement('img');thumbnail.src=img.src;thumbnail.alt='';preview.append(grip,thumbnail);}else preview.append(grip);
            const info=document.createElement('span'),label=document.createElement('strong'),position=document.createElement('small');
            label.textContent=source.querySelector('[name=altText]').value||`기관 등록사진 ${originalIndex+1}`;position.className='photo-drag-position';position.textContent=`${originalIndex+1}번째로 이동`;info.append(label,position);preview.append(info);document.body.append(preview);
            const previewRect=preview.getBoundingClientRect();
            drag={id,source,handle,preview,originalIds,originalIndex,pointerId:event.pointerId,x:event.clientX,y:event.clientY,offsetX:Math.min(event.clientX-rect.left,previewRect.width-8),offsetY:Math.min(event.clientY-rect.top,previewRect.height-8),width:previewRect.width,height:previewRect.height};
            source.classList.add('is-photo-placeholder');source.dataset.dropLabel=`${originalIndex+1}번째에 놓기`;document.body.classList.add('is-photo-sorting');
            host.setPointerCapture(event.pointerId);paint();
        });
        host.addEventListener('pointermove',event=>{if(drag&&event.pointerId===drag.pointerId){drag.x=event.clientX;drag.y=event.clientY;}});
        host.addEventListener('pointerup',event=>{if(drag&&event.pointerId===drag.pointerId){drag.x=event.clientX;drag.y=event.clientY;updateTarget();finish(true);}});
        host.addEventListener('pointercancel',event=>{if(drag&&event.pointerId===drag.pointerId)finish();});
        host.addEventListener('lostpointercapture',event=>{if(drag&&event.pointerId===drag.pointerId)finish();});
        window.addEventListener('blur',()=>finish());
        document.addEventListener('keydown',event=>{if(drag&&event.key==='Escape'){event.preventDefault();finish();}});
        host.addEventListener('keydown',event=>{
            const handle=event.target.closest('.photo-drag-handle');
            if(!handle||drag||!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.key))return;
            event.preventDefault(); const id=handle.closest('.managed-photo').dataset.photoId;
            movePhotoOrder(id,state.photos.findIndex(photo=>photo.id===id)+(['ArrowUp','ArrowLeft'].includes(event.key)?-1:1));
        });
    }
    function renderPhotos() {
        revokePhotoObjectUrls();
        const renderToken = state.photoRenderToken;
        const host = $('photoManager'); host.replaceChildren();
        state.photos = state.photos.map(normalizePhoto).filter(photo => photo.id && (photo.previewPath || photo.url)).sort((a, b) => Number(b.isCover) - Number(a.isCover) || a.sortOrder - b.sortOrder).slice(0, MAX_PHOTOS);
        $('photoTabCount').textContent = String(state.photos.length);
        if (!state.photos.length) { const empty = document.createElement('p'); empty.className = 'empty-manager'; empty.textContent = '등록한 사진이 없습니다. 기관의 공간과 프로그램을 잘 보여 주는 사진을 올려 주세요.'; host.append(empty); return; }
        state.photos.forEach((photo, index) => {
            const card = document.createElement('article'); card.className = 'managed-photo'; card.dataset.photoId = photo.id; card.dataset.photoCover = String(photo.isCover);
            const visual = document.createElement('div'); visual.className = 'managed-photo-image';
            const image = document.createElement('img'); image.alt = photo.altText || `기관 등록사진 ${index + 1}`; image.loading = 'lazy'; image.addEventListener('load', () => visual.classList.remove('is-loading'), { once: true }); image.addEventListener('error', () => { visual.classList.remove('is-loading'); visual.classList.add('is-error'); }, { once: true }); visual.append(image); void setManagedPhotoSource(image, visual, photo, renderToken);
            if (photo.isCover || !photo.published) { const badge = document.createElement('span'); badge.textContent = photo.isCover ? '대표사진' : '비공개'; visual.append(badge); }
            const fields = document.createElement('div'); fields.className = 'managed-photo-fields';
            const wrapper = document.createElement('label'); wrapper.textContent = '대체 설명'; const input = document.createElement('input'); input.name = 'altText'; input.maxLength = 300; input.value = photo.altText; input.disabled = !state.canEdit; input.addEventListener('input',()=>{photo.altText=input.value;image.alt=text(input.value,300)||`기관 등록사진 ${index+1}`;updatePhotoDraftStatus();}); wrapper.append(input); fields.append(wrapper);
            const order = document.createElement('div'); order.className = 'managed-photo-order'; order.hidden = !state.canEdit;
            const position = document.createElement('span'); position.className = 'managed-photo-position'; position.textContent = photo.isCover ? '대표사진 · 첫 번째 고정' : `${index+1}번째`; order.append(position);
            if (!photo.isCover) {
                
                const up = photoActionButton('↑ 위', 'up'), down = photoActionButton('↓ 아래', 'down');
                up.setAttribute('aria-label', `${index+1}번째 사진 위로 이동`); down.setAttribute('aria-label', `${index+1}번째 사진 아래로 이동`);
                up.dataset.orderLocked = String(index === 0 || state.photos[index-1]?.isCover === true);
                down.dataset.orderLocked = String(index === state.photos.length-1 || state.photos[index+1]?.isCover === true);
                up.disabled = up.dataset.orderLocked === 'true'; down.disabled = down.dataset.orderLocked === 'true';
                order.append(up,down);
            }
            fields.append(order);
            const actions = document.createElement('div'); actions.className = 'managed-photo-actions';
            const coverButton=photoActionButton(photo.isCover ? '대표사진' : '대표로 지정','cover');
            coverButton.disabled=photo.isCover;coverButton.dataset.orderLocked=String(photo.isCover);
            actions.append(coverButton,photoActionButton(photo.published ? '비공개로 전환' : '공개로 전환', 'published'),photoActionButton('삭제','delete','danger'));
            actions.hidden = !state.canEdit;
            fields.append(actions);
            const grip = photo.isCover ? document.createElement('span') : photoActionButton('⠿','drag','photo-drag-handle');
            if(photo.isCover){grip.className='photo-drag-spacer';grip.setAttribute('aria-hidden','true');}
            else{grip.setAttribute('aria-label',`${index+1}번째 사진 순서 끌어서 이동`);grip.setAttribute('aria-keyshortcuts','ArrowUp ArrowDown ArrowLeft ArrowRight');grip.title='누른 채 원하는 위치로 이동';grip.disabled=!state.canEdit;grip.hidden=!state.canEdit;}
            card.append(grip,visual,fields); host.append(card);
        });
    }
    window.addEventListener('pagehide', revokePhotoObjectUrls);
    window.addEventListener('pageshow', event => { if (event.persisted && state.institution && !state.conflict) renderPhotos(); });
    async function savePhotosFromTab(publish = false) {
        if (!state.canEdit || state.photoBusy || state.profileBusy) return;
        // 업로드 버튼으로 전송하지 않은 파일은 공개 대상이 아니므로 먼저 알려 준다.
        if ($('photoFiles').files.length) {
            formStatus('photoSaveStatus', '선택한 사진을 먼저 올려 주세요.', 'error');
            $('photoFiles').focus();
            return;
        }
        setPhotoBusy(true);
        formStatus('photoSaveStatus', publish ? '사진을 저장하고 공개 상태를 처리하고 있습니다.' : '사진 정보를 저장하고 있습니다.');
        try {
            // 새 대표사진을 먼저 저장하면 서버가 이전 대표사진 표시를 자동 해제한다.
            for (const photo of state.photos) {
                const changes=changedPhotoFields(photo);
                if (!Object.keys(changes).length) continue;
                await mutate(`/api/institutions/${state.institution.id}/photos/${encodeURIComponent(photo.id)}`, { method: 'PATCH', body: changes });
                if(changes.isCover===true)for(const [id,saved] of state.savedPhotos)if(id!==photo.id)saved.isCover=false;
                state.savedPhotos.set(photo.id,photoMetadata(photo));
                setPublishStatus('draft');
            }
            updatePhotoDraftStatus();
            if (publish) {
                // 사진 전용 공개 API가 아니라 현재 저장된 기관 운영정보 및 사진을 함께 공개한다.
                const data = state.publishStatus === 'published' ? { status: 'published' } : await publishSavedInstitution();
                formStatus('photoSaveStatus', data.status === 'pending' ? '공개 처리를 확인하고 있습니다.' : '사진과 저장된 기관 운영정보를 공개했습니다.', 'success');
            } else {
                formStatus('photoSaveStatus', state.publishStatus === 'published' ? '사진 정보가 저장되어 공개 중입니다.' : '사진 정보를 임시 저장했습니다.', 'success');
            }
        } catch (error) {
            updatePhotoDraftStatus();
            if (!handleContentConflict(error, 'photoSaveStatus')) formStatus('photoSaveStatus', '사진 변경을 모두 저장하지 못했습니다. '+error.message, 'error');
        } finally {
            // 입력 중이던 다른 탭의 운영정보 및 사진 설명은 다시 렌더링하지 않는다.
            setPhotoBusy(false);
        }
    }
    function statNumber(value) { return Number.isFinite(Number(value)) && Number(value) >= 0 ? Number(value) : 0; }
    function statRows(data) {
        const rows = data?.daily || [];
        return Array.isArray(rows) ? rows.map(row => ({ date: text(row.day, 10), detailViews: statNumber(row.detail_view), phoneClicks: statNumber(row.phone_click), inquiryClicks: statNumber(row.inquiry_click), directionsClicks: statNumber(row.directions_click) })).filter(row => /^\d{4}-\d{2}-\d{2}$/.test(row.date)).slice(0, 31) : [];
    }
    function renderStats(data) {
        const rows = statRows(data);
        const totals = { detailViews: statNumber(data?.totals?.detail_view), phoneClicks: statNumber(data?.totals?.phone_click), inquiryClicks: statNumber(data?.totals?.inquiry_click), directionsClicks: statNumber(data?.totals?.directions_click) };
        const labels = [['detailViews', '상세 조회'], ['phoneClicks', '전화 선택'], ['inquiryClicks', '문의 선택'], ['directionsClicks', '길찾기']];
        $('statsSummary').replaceChildren(...labels.map(([key, label]) => { const box = document.createElement('div'); box.className = 'stat-box'; const name = document.createElement('span'); name.textContent = label; const value = document.createElement('strong'); value.textContent = totals[key].toLocaleString('ko-KR'); box.append(name, value); return box; }));
        $('statsBody').replaceChildren(...rows.map(row => { const tr = document.createElement('tr'); for (const value of [row.date, row.detailViews, row.phoneClicks, row.inquiryClicks, row.directionsClicks]) { const td = document.createElement('td'); td.textContent = typeof value === 'number' ? value.toLocaleString('ko-KR') : value; tr.append(td); } return tr; }));
        if (!rows.length) { const tr = document.createElement('tr'), td = document.createElement('td'); td.colSpan = 5; td.textContent = '아직 집계된 조회 현황이 없습니다.'; tr.append(td); $('statsBody').append(tr); }
        formStatus('statsStatus', `최근 30일 중 ${rows.length}일의 집계를 확인했습니다.`, 'success');
    }
    async function loadStats() {
        busy($('refreshStatsButton'), true); formStatus('statsStatus', '조회 현황을 불러오고 있습니다.');
        try { renderStats(await client.request(`/api/institutions/${state.institution.id}/stats?days=30`)); state.statsLoaded = true; }
        catch (error) { formStatus('statsStatus', error.message, 'error'); }
        finally { busy($('refreshStatsButton'), false); }
    }

    $('loginButton').onclick = async () => { busy($('loginButton'), true); setGlobal('로그인 창에서 사용할 계정을 선택해 주세요.'); try { await client.login(); await loadMe(); } catch (error) { setGlobal(error.message, 'error'); } finally { busy($('loginButton'), false); } };
    if(operator){$('logoutButton').textContent='기관 목록으로 돌아가기';document.querySelector('.portal-header-actions a[href="institution-inbox.html"]')?.remove();document.querySelector('.portal-header-actions a[href="./"]')?.remove();}
    $('logoutButton').onclick = async () => { if(operator){window.close();if(!window.closed)location.replace('care-mypage.html?tab=institutions');return;} busy($('logoutButton'), true); try { await client.logout(); location.reload(); } catch (error) { setGlobal(error.message, 'error'); busy($('logoutButton'), false); } };
    $('claimForm').onsubmit = async event => { event.preventDefault(); const button = event.submitter; busy(button, true); formStatus('claimStatus', '기관 연결 신청을 보내고 있습니다.'); try { const raw = values(event.currentTarget); raw.truthful = event.currentTarget.elements.truthful.checked; await client.request('/api/institutions/claim', { method: 'POST', body: validateClaim(raw) }); show('claimPendingPanel'); setGlobal('기관 연결 신청을 접수했습니다.', 'success'); } catch (error) { formStatus('claimStatus', error.message, 'error'); } finally { busy(button, false); } };
    $('agreementForm').onsubmit = async event => { event.preventDefault(); const button = event.submitter; busy(button, true); formStatus('agreementStatus', '확인 내용을 기록하고 있습니다.'); try { const payload = validateAgreement({ freePilot: event.currentTarget.elements.freePilot.checked, noPayment: event.currentTarget.elements.noPayment.checked, contentAuthority: event.currentTarget.elements.contentAuthority.checked }); await client.request(`/api/institutions/${state.institution.id}/pilot-agreement`, { method: 'POST', body: payload }); await loadMe(); } catch (error) { formStatus('agreementStatus', error.message, 'error'); } finally { busy(button, false); } };
    $('reloadWorkspaceButton').onclick = async () => {
        if (!confirm('서버 최신 내용을 불러오면 현재 화면에서 작성 중인 내용은 사라집니다. 계속할까요?')) return;
        const button = $('reloadWorkspaceButton'); busy(button, true); setGlobal('서버 최신 기관 정보를 다시 확인하고 있습니다.');
        try {
            const institutionId = state.institution?.id;
            const data = operator?await memberApi(operatorPath):await client.request(myInstitutionsPath(institutionId));
            const institution = operator?data:(Array.isArray(data?.institutions) ? data.institutions : []).find(item => String(item?.id || '') === institutionId);
            if (!institution || contentRevision(institution) === null) throw new Error('최신 기관 정보 또는 관리 권한을 확인할 수 없습니다.');
            const access = institutionAccess(institution.membership?.role, institution.status);
            state.membership = operator?{role:'editor'}:institution.membership || null;
            state.institution = institution;
            if (!operator&&!acceptedAgreement(institution) && access.canEdit) { show('agreementPanel'); setGlobal('변경된 무료 시범운영 범위를 다시 확인해 주세요.'); return; }
            show('workspace');
            await loadWorkspace(institution);
        } catch (error) {
            if (error.status === 401) { showAuth(); setGlobal('로그인이 만료됐습니다. 다시 로그인해 주세요.', 'error'); }
            else setGlobal(`최신 내용을 불러오지 못했습니다. 현재 입력 내용은 유지됩니다. ${error.message}`, 'error');
        }
        finally { busy(button, false); }
    };
    $('profileForm').addEventListener('input', countTextareas);
    $('profileForm').onsubmit = async event => { event.preventDefault(); if(state.photoBusy||state.profileBusy||!state.canEdit)return; state.profileBusy=true; updatePhotoActionButtons(); busy(event.submitter, true); formStatus('profileStatus', '운영정보를 저장하고 있습니다.'); try { await saveProfile(); } catch (error) { if (!handleContentConflict(error, 'profileStatus')) formStatus('profileStatus', error.message, 'error'); } finally { state.profileBusy=false; updatePhotoActionButtons(); busy(event.submitter, false); } };
    $('submitProfileButton').onclick = async () => { if(state.photoBusy||state.profileBusy||!state.canEdit)return; if(state.photoDirty){formStatus('profileStatus','사진 탭의 변경사항을 임시 저장한 뒤 공개해 주세요.','error');return;} state.profileBusy=true; updatePhotoActionButtons(); busy($('submitProfileButton'), true); formStatus('profileStatus', '운영정보를 저장하고 공개 상태를 처리하고 있습니다.'); try { await saveProfile({ announce: false }); const data = await publishSavedInstitution(); formStatus('profileStatus', data.status === 'pending' ? '공개 처리를 확인하고 있습니다.' : '기관 운영정보를 공개했습니다.', 'success'); } catch (error) { if (!handleContentConflict(error, 'profileStatus')) formStatus('profileStatus', error.message, 'error'); } finally { state.profileBusy=false; updatePhotoActionButtons(); busy($('submitProfileButton'), false); } };
    $('addProgramButton').onclick = () => addProgram();
    $('photoUploadForm').onsubmit = async event => {
        event.preventDefault();
        const button = event.submitter;
        if(!state.canEdit || state.photoBusy || state.profileBusy) return;
        let uploaded = 0;
        setPhotoBusy(true);
        try {
            const files = validatePhotoFiles($('photoFiles').files, state.photos.length);
            for (let index = 0; index < files.length; index++) {
                formStatus('photoUploadStatus', `${files.length}장 중 ${index + 1}번째 사진을 올리고 있습니다.`);
                const body = new FormData();
                body.append('photo', files[index], files[index].name);
                body.append('altText', text(files[index].name.replace(/\.[^.]+$/, ''), 300));
                body.append('published', 'true');
                body.append('sortOrder', String(Math.min(10000,Math.max(-1,...state.photos.map(photo=>Number(photo.sortOrder)||0),...Array.from(state.savedPhotos.values(),photo=>photo.sortOrder))+1)));
                if (!state.photos.length) body.append('isCover', 'true');
                const data = await mutate(`/api/institutions/${state.institution.id}/photos`, { method: 'POST', body });
                if (data?.id) { state.photos.push(data);state.savedPhotos.set(data.id,photoMetadata(normalizePhoto(data,state.photos.length-1))); uploaded++; }
            }
            $('photoFiles').value = '';
            setPublishStatus('draft');
            renderPhotos();updatePhotoDraftStatus();
            formStatus('photoUploadStatus', '선택한 사진을 등록했습니다. 설명과 대표사진을 확인한 뒤 사진 탭의 공개하기 버튼으로 다시 공개해 주세요.', 'success');
        } catch (error) {
            const recovery = photoUploadFailurePlan(uploaded, error);
            const conflict = handleContentConflict(error, 'photoUploadStatus');
            if (recovery.completed) setPublishStatus('draft');
            if (recovery.refreshPhotoManager) { $('photoFiles').value = ''; renderPhotos(); applyAccessMode(); updatePhotoDraftStatus(); }
            if (!conflict) formStatus('photoUploadStatus', uploaded ? `${uploaded}장은 등록됐습니다. 나머지 사진: ${error.message}` : error.message, 'error');
        } finally {
            setPhotoBusy(false);
        }
    };
    $('savePhotosButton').onclick = () => void savePhotosFromTab();
    $('publishPhotosButton').onclick = () => void savePhotosFromTab(true);
    installPhotoDrag($('photoManager'));
    $('photoManager').onclick = async event => { const button = event.target.closest('button[data-action]'), card = button?.closest('.managed-photo'); if (!button || !card || !state.canEdit || state.photoBusy || state.profileBusy) return;
        const action=button.dataset.action;
        if(action==='drag') return;
        if(action==='up'||action==='down'){movePhotoOrder(card.dataset.photoId,state.photos.findIndex(photo=>photo.id===card.dataset.photoId)+(action==='up'?-1:1));return;}
        const photo=state.photos.find(item=>item.id===card.dataset.photoId);
        if(!photo)return;
        if(action==='cover'){stagePhotoCover(photo.id);return;}
        if(action==='published'){photo.published=!photo.published;renderPhotos();updatePhotoDraftStatus();return;}
        if(action!=='delete'||!confirm('이 사진을 삭제할까요? 삭제한 사진은 복구할 수 없습니다.'))return;
        setPhotoBusy(true);
        try {
            await mutate(`/api/institutions/${state.institution.id}/photos/${encodeURIComponent(photo.id)}`,{method:'DELETE'});
            state.savedPhotos.delete(photo.id);state.photos=state.photos.filter(item=>item.id!==photo.id);
            setPublishStatus('draft');renderPhotos();updatePhotoDraftStatus();
            formStatus('photoUploadStatus','사진을 삭제했습니다. 사진 탭의 공개하기 버튼으로 다시 공개해 주세요.','success');
        } catch(error){if(!handleContentConflict(error,'photoUploadStatus'))formStatus('photoUploadStatus',error.message,'error');}
        finally{setPhotoBusy(false);}
    };
    const tabButtons = [...document.querySelectorAll('[data-tab]')];
    function selectTab(button, focus = false) {
        const selected = button.dataset.tab;
        tabButtons.forEach(item => { const active = item === button; item.setAttribute('aria-selected', String(active)); item.tabIndex = active ? 0 : -1; });
        document.querySelectorAll('[data-panel]').forEach(panel => { panel.hidden = panel.dataset.panel !== selected; });
        if (focus) button.focus();
        if (selected === 'stats' && !state.statsLoaded) void loadStats();
    }
    tabButtons.forEach((button, index) => {
        button.onclick = () => selectTab(button);
        button.onkeydown = event => {
            if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
            event.preventDefault();
            const target = event.key === 'Home' ? 0 : event.key === 'End' ? tabButtons.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + tabButtons.length) % tabButtons.length;
            selectTab(tabButtons[target], true);
        };
    });
    $('refreshStatsButton').onclick = loadStats;
    loginState(); await loadMe();
}
/** SOFTM-INSTITUTION-PORTAL END */
