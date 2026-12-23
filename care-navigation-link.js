/** Shared Naver navigation links for the map and full detail screens. */
(function(root) {
    const validPoint = point => point && Number.isFinite(Number(point.lat)) && Number.isFinite(Number(point.lng))
        && point.lat >= 31.43 && point.lat <= 44.35 && point.lng >= 122.37 && point.lng <= 132;
    function links(c, point, ua = navigator.userAgent) {
        const name = String(c.n || c.a || '').trim();
        const address = String(c.a || '').trim() || name;
        if (!validPoint(point)) {
            const web = `https://map.naver.com/p/search/${encodeURIComponent(address)}`;
            return {href:web, web, label:'주소로 지도 검색'};
        }
        const lat = Number(point.lat), lng = Number(point.lng);
        // Naver web directions use Web Mercator metres; the native scheme uses WGS84.
        const radius = 6378137, x = radius * lng * Math.PI / 180;
        const y = radius * Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360));
        const web = `https://map.naver.com/p/directions/-/${x},${y},${encodeURIComponent(name)},,ADDRESS_POI/-/car`;
        const query = new URLSearchParams({dlat:lat,dlng:lng,dname:name,appname:'https://dolbomhannun.kr'}).toString();
        if (/Android/i.test(ua)) return {href:`intent://navigation?${query}#Intent;scheme=nmap;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;package=com.nhn.android.nmap;S.browser_fallback_url=${encodeURIComponent(web)};end`,web,label:'네이버 내비 길안내'};
        if (/iPhone|iPad|iPod/i.test(ua)) return {href:`nmap://navigation?${query}`,web,label:'네이버 내비 길안내'};
        return {href:web,web,label:'네이버지도 길찾기'};
    }
    // Safari cannot inspect installed apps; fall back only if the page is still visible.
    document.addEventListener('click', event => {
        const link = event.target.closest?.('a[data-web-fallback]');
        if (!link || !link.getAttribute('href')?.startsWith('nmap:') || !link.dataset.webFallback) return;
        const fallback = link.dataset.webFallback;
        let timer;
        const cancel = () => {
            clearTimeout(timer);
            document.removeEventListener('visibilitychange', visibility);
            root.removeEventListener('pagehide', cancel);
        };
        const visibility = () => { if (document.hidden) cancel(); };
        document.addEventListener('visibilitychange', visibility);
        root.addEventListener('pagehide', cancel, {once:true});
        timer = setTimeout(() => { cancel(); if (!document.hidden) root.location.href = fallback; }, 2200);
    }, true);
    root.CareNavigationLink = Object.freeze({links});
})(window);
