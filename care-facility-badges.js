/** SOFTM-FACILITY-BADGES START 날짜:20261205 : 전체 상세 상단에 실제 돌봄 유형과 공공자료로 확인된 특성을 한 뱃지 그룹으로 표시 */
(function (root) {
    'use strict';

    const TYPE_FALLBACKS = Object.freeze({
        facility: '요양원', daycare: '주·야간보호', 'home-care': '방문요양',
        'home-nursing': '방문간호', 'home-bath': '방문목욕', 'short-stay': '단기보호',
        'welfare-equipment': '복지용구', dementia: '치매전담형', 'nursing-hospital': '요양병원'
    });
    const FEATURE_LABELS = Object.freeze({
        dementia: '치매전담형', cognitive: '인지활동형 프로그램',
        first: '최초 치매수급자 방문간호', respite: '가족휴가제 급여 제공',
        integrated: '통합재가서비스 제공', pilot: '단기보호 시범사업'
    });
    const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
    const normalizedName = row => String(row?.tn || '').replace(/[\s·ㆍ]/g, '');

    function typeLabel(row, type) {
        const name = normalizedName(row);
        if (/공동생활가정/.test(name)) return '공동생활가정';
        if (/주.?야간보호/.test(name)) return '주·야간보호';
        if (/방문요양/.test(name)) return '방문요양';
        if (/방문간호/.test(name)) return '방문간호';
        if (/방문목욕/.test(name)) return '방문목욕';
        if (/단기보호/.test(name)) return '단기보호';
        if (/복지용구/.test(name)) return '복지용구';
        if (/요양병원/.test(name)) return '요양병원';
        if (/노인요양시설|요양시설/.test(name)) return '요양원';
        return TYPE_FALLBACKS[type] || '돌봄기관';
    }

    function featureLabel(item = {}) {
        return FEATURE_LABELS[item.id] || String(item.label || '').replace(/\s*제공기관$/, ' 제공').replace(/\s*장기요양기관$/, '');
    }

    function characteristics(row, type, confirmedItems = []) {
        const items = confirmedItems.map(item => ({ key: `service-${item.id}`, label: featureLabel(item) }));
        const name = normalizedName(row);
        if (/치매전담/.test(name)) items.unshift({ key: 'service-dementia', label: '치매전담형' });
        const residential = type === 'facility' || type === 'dementia' && !/주.?야간보호/.test(name);
        if (residential) {
            const capacity = Number(row?.z);
            if (capacity > 0) {
                const size = capacity <= 30 ? '소규모' : capacity < 100 ? '중규모' : '대규모';
                items.push({ key: 'capacity-size', label: `${size} · 정원 ${capacity.toLocaleString()}명` });
            }
            if (!row?.staffMissing && Number(row?.rn || 0) + Number(row?.na || 0) > 0) items.push({ key: 'staff-nursing', label: '간호인력 배치' });
            if (!row?.staffMissing && Number(row?.pt || 0) + Number(row?.ot || 0) > 0) items.push({ key: 'staff-rehab', label: '재활인력 배치' });
        }
        return [...new Map(items.filter(item => item.label).map(item => [item.key, item])).values()].slice(0, 6);
    }

    function compactCharacteristics(items = []) {
        let result=[...new Map(items.map(item=>[item.label,item])).values()];
        const insurance=['전문인배상책임보험','손해배상책임보험'];
        if(insurance.every(label=>result.some(item=>item.label===label))){
            result=result.filter(item=>!insurance.includes(item.label));
            result.push({key:'insurance-combined',label:'배상책임보험 2종',description:insurance.join(' · ')});
        }
        const cognitive=result.some(item=>item.label==='인지활동형 프로그램');
        result=result.filter(item=>item.label!=='특화 프로그램'&&!(cognitive&&item.label==='인지·여가'));
        return result;
    }

    function render(host, row, type, items, sourceDate) {
        items=compactCharacteristics(items);
        const label = typeLabel(row, type);
        const sourceType = row?.tn || label;
        const datedSource = sourceDate ? ` · 기준 ${sourceDate}` : '';
        const traitTitle = value => `${value} · 국민건강보험공단 공개자료${datedSource} · 현재 운영·근무·이용 가능 여부는 기관 확인 필요`;
        host.innerHTML = `<section class="hc-facility-badges" tabindex="0" aria-label="기관 돌봄 유형과 확인된 특성, 좌우로 스크롤"><span class="hc-facility-badge hc-facility-badge-type" title="공단 공개 급여종류: ${escape(sourceType)}">${escape(label)}</span>${items.map(item => `<span class="hc-facility-badge hc-facility-badge-trait" data-trait="${/보험/.test(item.label)?'insurance':/CCTV/.test(item.label)?'safety':/프로그램|인지|신체/.test(item.label)?'program':'service'}" title="${escape(traitTitle(item.description||item.label))}">${escape(item.label)}</span>`).join('')}</section>`;
        if(host.closest('#detailSheet,.hc-family-detail')){const strip=host.querySelector('.hc-facility-badges');strip.removeAttribute('tabindex');strip.setAttribute('aria-label','기관 돌봄 유형과 확인된 특성');}
    }

    async function mount({ host, row, type, sourceDate = '', serviceCode = '' }) {
        if (!host) return;
        const selected=root.CareFacilityState?.serviceChoices(row)?.find(item=>item.code===serviceCode);
        if(selected?.label)row={...row,tn:selected.label};
        render(host, row, type, characteristics(row, type), sourceDate);
        if (type === 'nursing-hospital') return;
        const [confirmed,payload,module]=await Promise.all([
            root.CareAdvancedSearch?.loadIndex().then(index=>root.CareAdvancedSearch.confirmedFeatures(row,type,index)).catch(()=>null),
            root.NhisStaticData?.detail(row.i,serviceCode).catch(()=>null),
            import('./care-detail-content.mjs').catch(()=>null)
        ]);
        if(!host.isConnected)return;
        const extra=payload&&module?module.detailBadges(payload,serviceCode).map((label,index)=>({key:'detail-'+index,label})):[];
        let items=characteristics(row,type,confirmed?.items||[]);
        if(extra.some(item=>item.label.startsWith('통합재가급여')))items=items.filter(item=>item.key!=='service-integrated');
        render(host,row,type,[...new Map([...items,...extra].map(item=>[item.label,item])).values()],confirmed?.sourceDate||sourceDate);
    }

    root.CareFacilityBadges = Object.freeze({ typeLabel, featureLabel, characteristics, compactCharacteristics, mount });
})(globalThis);
/** SOFTM-FACILITY-BADGES END */
