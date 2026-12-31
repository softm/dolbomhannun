/** SOFTM-FACILITY-STATE START 날짜:20261205 : 지도 팝업과 독립 상세의 기관·급여·섹션·사진 상태를 같은 URL 계약으로 유지 */
(() => {
    const sections = ['top','summary-content','care','facility','programs','cost','location','public','photos'];
    const clean = value => String(value ?? '').trim();
    const section = value => { const raw=clean(value).replace(/^#/,'').replace(/^facility-/,'');const normalized=raw==='program-cost'?'programs':raw;return sections.includes(normalized)?normalized:'summary-content'; };
    const photo = value => Math.max(0, Number.parseInt(value,10) || 0);
    const serviceCatalog = new Map();
    function registerServices(row, payload) {
        const document=payload?.document||payload;
        const services=document?.basic?.services||document?.services;
        if(Array.isArray(services)&&services.length)serviceCatalog.set(String(row.i),services.filter(item=>item.code).map(item=>({code:String(item.code),label:item.name||String(item.code)})));
    }
    function serviceChoices(row = {}) {
        if(serviceCatalog.has(String(row.i)))return serviceCatalog.get(String(row.i));
        const codes = clean(row.t).split(',').map(clean).filter(Boolean);
        const labels = clean(row.tn).split(' · ').map(clean);
        return codes.map((code,index) => ({code,label:labels[index] || code}));
    }
    function selectedService(row, requested) {
        const choices = serviceChoices(row);
        const primary = clean(row.t).split(',')[0];
        return choices.some(item => item.code === requested) ? requested :
            choices.find(item => item.code === primary)?.code || choices[0]?.code || '';
    }
    function read(input = location.href) {
        const url = input instanceof URL ? new URL(input) : new URL(input, location.href);
        return {
            type: clean(url.searchParams.get('type')),
            id: clean(url.searchParams.get('id') || url.searchParams.get('institution')),
            service: clean(url.searchParams.get('service')),
            section: section(url.searchParams.get('section') || url.hash),
            photoIndex: photo(url.searchParams.get('photo'))
        };
    }
    function detailUrl({base='care-facility.html',type,id,service='',section:sectionName='summary-content',photoIndex=0} = {}) {
        const url = new URL(base, location.href);
        url.search = '';
        url.hash = '';
        if (type) url.searchParams.set('type',type);
        if (id) url.searchParams.set('id',id);
        if (service) url.searchParams.set('service',service);
        const normalized = section(sectionName);
        if (normalized !== 'summary-content') url.searchParams.set('section',normalized);
        if (photo(photoIndex)) url.searchParams.set('photo',String(photo(photoIndex)));
        url.hash = normalized === 'top' ? '' : `facility-${normalized}`;
        return url;
    }
    function replace(next = {}) {
        const current = read(location.href);
        const url = detailUrl({...current,...next,base:location.href});
        history.replaceState(history.state,'',url);
        return url;
    }
    globalThis.CareFacilityState = Object.freeze({sections,section,photo,registerServices,serviceChoices,selectedService,read,detailUrl,replace});
})();
/** SOFTM-FACILITY-STATE END */
