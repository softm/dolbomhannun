import {saveOrigin} from './care-analysis-origin.js?v=20260911-binding1';
/** SOFTM-MATCH-LINK START 날짜:20261221 : 맞춤찾기 팝업을 주소 링크로 바로 열고 닫을 때 주소를 정리 */
export function matchLinkRequested(search, hash) {
    return new URLSearchParams(search || '').get('match') === '1' || String(hash || '') === '#match';
}
export function matchLinkUrl(href, open, needs = false) {
    const url = new URL(href);
    if (open) url.searchParams.set('match', '1');
    else url.searchParams.delete('match');
    if (open && needs) url.searchParams.set('entry', 'needs');
    else if (url.searchParams.get('entry') === 'needs') url.searchParams.delete('entry');
    if (url.hash === '#match') url.hash = '';
    return url;
}
/** SOFTM-MATCH-LINK END */

// 지도와 기관 목록이 준비되기 전에도 링크로 연 팝업과 입력 상태를 유지한다.
let controller;
export function matchDialog(type) {
    if (controller) return controller;
    const dialog = document.createElement('dialog'); dialog.id = 'careMatchDialog'; dialog.className = 'care-match-dialog'; dialog.setAttribute('aria-labelledby', 'careMatchTitle');
    dialog.innerHTML = '<header><div><p class="care-match-step"></p><h2 id="careMatchTitle">내 조건에 맞는 기관 찾기</h2></div><button type="button" data-match-close aria-label="질문 닫기">×</button></header><div class="care-match-dialog-body"></div><p class="care-match-status" role="status"></p><footer><button type="button" data-match-back>이전</button><button type="button" data-match-next>다음</button></footer>';
    document.body.append(dialog);
    const body = dialog.querySelector('.care-match-dialog-body');
    let opener;
    function syncMatchLink(open, needs) {
        try {
            const href = globalThis.location?.href;
            if (!href) return;
            const next = matchLinkUrl(href, open, needs);
            if (next.href !== href) globalThis.history.replaceState(globalThis.history.state, '', next);
        } catch {}
    }
    // SOFTM-MATCH-UNIFIED 날짜:20261211 : 지도 팝업과 전체 화면이 같은 한 화면 입력·분석 기능을 사용
    function open(entry = new URLSearchParams(location.search).get('entry')) {
        if (dialog.open) return;
        const needs = entry === 'needs';
        opener = document.activeElement;
        syncMatchLink(true, needs);
        dialog.querySelector('#careMatchTitle').textContent = needs ? '부모님 상태로 찾기' : '맞춤찾기';
        dialog.classList.add('care-match-unified');dialog.querySelector('footer').hidden=true;dialog.querySelector('.care-match-step').hidden=true;dialog.querySelector('.care-match-status').hidden=true;
        body.replaceChildren();const frame=document.createElement('iframe');frame.title='맞춤찾기 주소와 거리 조건';frame.src=`care-analysis.html?type=${encodeURIComponent(type)}&embedded=1${needs ? '&entry=needs' : ''}`;frame.allow='geolocation';
        try{
            const scope=window.CarePhotoMapScope?.(),center=scope?.ready&&scope.map?.getCenter();
            const params=new URLSearchParams(location.search);
            if(center&&!['p','c','address','region'].some(k=>params.get(k))){
                const token=saveOrigin(globalThis.CareGuestStorage?.storage||sessionStorage,{type,point:{lat:center.lat(),lng:center.lng()}});
                if(token)frame.src+='&origin='+encodeURIComponent(token);
            }
        }catch{}
        frame.addEventListener('care:exit-match',close);
        body.append(frame);dialog.showModal();
    }
    function close() {
        const doc=body.querySelector('iframe')?.contentDocument;
        const modal=doc?.querySelector('dialog.family-safe[open],dialog.gm-record[open]')||
            doc?.querySelector('#analysisFacilityDialog[open]')||doc?.querySelector('#analysisComparisonDialog[open]');
        if(modal){
            const nested=modal.querySelector('iframe')?.contentDocument?.querySelector('dialog[open]');
            (nested||modal).close();
            return;
        }
        syncMatchLink(false);
        dialog.close();
        body.replaceChildren();
        window.dispatchEvent(new Event('pageshow'));
    }
    dialog.querySelector('[data-match-close]').addEventListener('click', close);
    dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
    dialog.addEventListener('keydown', event => { if (event.key === 'Escape') event.stopPropagation(); });
    dialog.addEventListener('close', () => {
        if(dialog.open)return;
        syncMatchLink(false);
        const fallback=document.querySelector('#hcPrimaryNav a[href^="care-analysis"],.care-match-start');
        (opener?.isConnected&&opener!==document.body?opener:fallback)?.focus({preventScroll:true});
    });
    controller = { dialog, open, close };
    if (matchLinkRequested(globalThis.location?.search, globalThis.location?.hash)) open();
    return controller;
}
