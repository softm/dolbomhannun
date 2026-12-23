/** SOFTM-MOBILE-FOCUS START 날짜:20261003 : 전체 지도에서 검색·목록·담은기관을 재생성하지 않고 떠 있는 조작부로 연결 */
(function (root) {
    'use strict';
    function canCollapseToolbar({enabled, mode, collapsed, immersive, overlayOpen, filtersOpen, typeOpen}) {
        return enabled && mode === 'map' && !collapsed && !immersive && !overlayOpen && !filtersOpen && !typeOpen;
    }
    function mount({ card, config, enter: enterFocus, leave }) {
        const media = root.matchMedia('(max-width:1000px)');
        const body = document.body;
        const ui = document.createElement('div');
        ui.className = 'care-mobile-focus';
        ui.hidden = true;
        const icons = {
            /* SOFTM-MAP-STYLE START 날짜:20261005 : 기능을 글자뿐 아니라 색상 아이콘으로 구분 */
            type: '<path d="M12 20s-8-5-8-11a4 4 0 0 1 8-2 4 4 0 0 1 8 2c0 6-8 11-8 11Z"/><path d="M9 11h6M12 8v6"/>',
            filter: '<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="8" cy="6" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="10" cy="18" r="2"/>',
            /* SOFTM-MAP-STYLE END */
            back: '<path d="m15 5-7 7 7 7"/>', search: '<circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/>',
            menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
            voice: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M8 22h8"/>',
            share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.7 10.7 6.6-4.2M8.7 13.3l6.6 4.2"/>', // SOFTM-MAP-SHARE 날짜:20261007 : 현재 지도의 공유 행동을 아이콘으로 구분
            fullscreen: '<path d="M8 3H3v5M16 3h5v5M3 16v5h5M21 16v5h-5"/><path d="M9 9 3 3M15 9l6-6M9 15l-6 6M15 15l6 6"/>',
            minimize: '<path d="M9 3v6H3M15 3v6h6M9 21v-6H3M15 21v-6h6"/><path d="M3 9l6-6M21 9l-6-6M3 15l6 6M21 15l-6 6"/>',
            layers: '<path d="m3 8 9-5 9 5-9 5-9-5Zm0 5 9 5 9-5M3 18l9 5 9-5"/>',
            list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h1M3 12h1M3 18h1"/>',
            saved: '<path d="M6 3h12v18l-6-4-6 4Z"/>', more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>'
        };
        const svg = name => `<svg viewBox="0 0 24 24" aria-hidden="true">${icons[name]}</svg>`;
        /** SOFTM-MOBILE-SEARCH-MENU START 날짜:20261027 : 검색창과 도구를 접어도 입력한 검색어의 존재와 복귀 경로를 잃지 않음 */
        ui.innerHTML = `<div class="care-mobile-focus-top" id="careMobileFocusTools">
            <div class="care-mobile-focus-chips" role="toolbar" aria-label="지도 검색 도구">
                <button type="button" data-mobile-focus="type" aria-haspopup="dialog" aria-controls="careTypePanel">${svg('type')}<span data-focus-type>유형 선택</span></button><!-- SOFTM-TYPE-SELECTOR 날짜:20261121 : 유형명과 별도의 펼침 화살표를 사용하여 긴 이름도 확인 가능 -->
                <button type="button" data-mobile-focus="filter" aria-expanded="false">${svg('filter')}<span data-focus-filter>필터</span></button>
                <button type="button" data-mobile-focus="search" aria-expanded="false" aria-controls="careMobileFocusSearch">${svg('search')}<span data-focus-search>검색</span></button>
                <div class="care-mobile-account-dock" data-mobile-account-dock="expanded"></div>
            </div>
            <form id="careMobileFocusSearch" class="care-mobile-focus-search" role="search" aria-label="전체 지도 검색" aria-hidden="true" hidden>
                <button type="button" data-mobile-focus="exit" aria-label="검색창 닫기">${svg('back')}</button>
                <input type="search" aria-label="지도에서 지역·기관 검색" placeholder="지역·기관명 검색" autocomplete="off">
                <button type="button" data-mobile-focus="voice" aria-label="음성검색">${svg('voice')}</button>
                <button type="submit" aria-label="검색">${svg('search')}</button>
            </form>
        </div>
        <button type="button" class="care-mobile-focus-menu" data-mobile-focus="menu" aria-controls="careMobileFocusTools" aria-expanded="false" aria-label="지도 메뉴 열기" title="지도 메뉴 열기" hidden>${svg('menu')}</button>
        <div class="care-mobile-account-dock care-mobile-account-dock--collapsed" data-mobile-account-dock="collapsed"></div>
        <button type="button" class="care-mobile-focus-query-status" data-mobile-focus="query-status" aria-controls="careMobileFocusSearch" hidden>${svg('search')}<span data-focus-query-status></span></button>
        <div class="care-mobile-focus-side"><button type="button" data-mobile-focus="share" aria-label="현재 지도 공유" title="현재 지도 공유">${svg('share')}</button><button type="button" data-mobile-focus="layers" aria-label="기본지도로 전환" aria-pressed="true">${svg('layers')}</button></div><nav class="care-mobile-focus-dock" aria-label="전체 지도 도구"><button type="button" data-mobile-focus="list" aria-expanded="false">${svg('list')}<span>목록 <b data-focus-count>0</b></span></button><button type="button" data-mobile-focus="saved" aria-expanded="false">${svg('saved')}<span>담은기관 <b data-focus-saved>0</b></span></button><button type="button" data-mobile-focus="more" aria-haspopup="dialog">${svg('more')}<span>더보기</span></button></nav>`;
        /** SOFTM-MOBILE-SEARCH-MENU END */
        const searchTools = document.createElement('div');
        searchTools.className = 'care-mobile-focus-search-tools';
        const filterTool = ui.querySelector('[data-mobile-focus="filter"]');
        filterTool.before(searchTools);
        searchTools.append(filterTool, ui.querySelector('[data-mobile-focus="search"]'));
        document.body.append(ui); // SOFTM-DOCK-OVERLAY 날짜:20261005 : 지도 겹침 영역 밖에 두어 메뉴가 목록 위에 실제로 떠 있게 함
        const searchForm = ui.querySelector('.care-mobile-focus-search');
        const searchToggle = ui.querySelector('[data-mobile-focus="search"]');
        const menuButton = ui.querySelector('[data-mobile-focus="menu"]');
        const queryStatus = ui.querySelector('[data-mobile-focus="query-status"]'); // SOFTM-MOBILE-QUERY-STATE 날짜:20261027 : 전체 도구가 접혀도 검색어 상태를 지도 위에 남김
        const input = searchForm.querySelector('input');
        const original = document.getElementById('q');
        const results = document.querySelector('.results');
        const saved = document.getElementById('careSavedPanel');
        const savedClose = document.createElement('button');
        savedClose.type = 'button'; savedClose.className = 'care-focus-saved-close'; savedClose.textContent = '지도 계속 보기 ↓';
        saved.prepend(savedClose);
        // Saved actions remain directly available in the heading on every viewport.
        function arrangeSaved(active) {
            savedClose.textContent = active ? '← 지도' : '지도 계속 보기 ↓';
        }
        let enabled = false, drag = null, filterWasOpen = false, voiceFromMobileSearch = false;
        /** SOFTM-MOBILE-SEARCH-MENU START 날짜:20261026 : 검색 포커스와 전체 도구 접힘을 서로 독립된 명시 상태로 관리 */
        function setSearchOpen(active, { focus = false, returnFocus = false } = {}) {
            const open = Boolean(active) && enabled && !body.classList.contains('care-mobile-map-menu-collapsed');
            searchForm.hidden = !open;
            searchForm.setAttribute('aria-hidden', String(!open));
            searchToggle.setAttribute('aria-expanded', String(open));
            body.classList.toggle('care-mobile-search-open', open);
            if (open) input.value = original.value;
            if (open && focus) root.setTimeout(() => input.focus({ preventScroll:true }), 0);
            else if (!open && returnFocus && enabled) root.setTimeout(() => searchToggle.focus({ preventScroll:true }), 0);
        }
        function setMenuCollapsed(active) {
            const collapsed = Boolean(active) && enabled;
            setSearchOpen(false);
            body.classList.toggle('care-mobile-map-menu-collapsed', collapsed);
            menuButton.hidden = !collapsed;
            update(); // SOFTM-MOBILE-QUERY-STATE 날짜:20261027 : 접힘 전환 즉시 검색어 표식의 노출 상태를 동기화
            root.setTimeout(() => {
                config.resize();
                (collapsed ? menuButton : ui.querySelector('[data-mobile-focus="type"]')).focus({ preventScroll:true });
            }, 0);
        }
        // A background tap only folds the toolbar; keep the map, list, saved workspace and query intact.
        function collapseMenu() {
            if (!canCollapseToolbar({
                enabled, mode:body.dataset.careMode,
                collapsed:body.classList.contains('care-mobile-map-menu-collapsed'),
                immersive:body.classList.contains('care-mobile-map-immersive'),
                overlayOpen:config.overlayOpen(),
                filtersOpen:body.classList.contains('care-mobile-filters-open'),
                typeOpen:body.classList.contains('care-type-open')
            })) return false;
            setMenuCollapsed(true);
            return true;
        }
        searchForm.addEventListener('focusout', event => {
            if (event.relatedTarget && searchForm.contains(event.relatedTarget)) return;
            root.setTimeout(() => {
                if (!searchForm.hidden && !searchForm.contains(document.activeElement) && !document.querySelector('.care-voice-dialog[open]')) setSearchOpen(false);
            }, 0);
        });
        searchForm.addEventListener('keydown', event => {
            if (event.key !== 'Escape') return;
            event.preventDefault();event.stopPropagation();
            setSearchOpen(false, { returnFocus:true });
        });
        document.addEventListener('pointerdown', event => {
            if (enabled && !searchForm.hidden && !searchForm.contains(event.target) && !searchToggle.contains(event.target)) setSearchOpen(false);
        }, true);
        /** SOFTM-MOBILE-SEARCH-MENU END */
        function closeSheet() {
            /** SOFTM-ROUTE-MAP START 날짜:20261007 : Esc도 완료 경로를 지우지 않고 먼저 경로 목록으로 복귀 */
            if (body.dataset.careWorkspace === 'saved' && body.dataset.carePanel === 'route' && body.dataset.careView === 'map') {
                document.querySelector('.care-view-switch [data-care-view="list"]').click();
                return;
            }
            /** SOFTM-ROUTE-MAP END */
            const wasSaved = body.dataset.careWorkspace === 'saved';
            if (wasSaved) config.results();
            body.classList.remove('care-focus-list', 'care-focus-saved');
            update();
        }
        /** SOFTM-ROUTE-MAP START 날짜:20261007 : 완료된 경로를 지우지 않고 지도와 경로 편집 목록을 왕복 */
        const routeNav = document.createElement('nav');
        routeNav.className = 'care-mobile-route-nav';
        routeNav.setAttribute('aria-label', '경로 지도 도구');
        routeNav.innerHTML = '<button type="button" data-care-view="list">← 담은기관</button><strong>방문 경로</strong><button type="button" data-saved-fit>전체 경로</button>';
        document.body.append(routeNav);
        // Route-map actions reuse the saved-panel handlers and their availability.
        const routeActions = document.createElement('nav');
        routeActions.className = 'care-mobile-route-actions';
        routeActions.setAttribute('aria-label', '방문 경로 주요 행동');
        const routeActionDefs = [
            ['compare','비교하기','.care-route-actions [data-basket-open]','<path d="M3 4h7v16H3zM14 4h7v16h-7z"/>'],
            ['route','경로탐색','[data-route-run]','<path d="M4 5h10a5 5 0 0 1 0 10H8m4-4-4 4 4 4"/>'],
            ['report','보고서','[data-route-report]','<path d="M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h7"/>']
        ];
        routeActions.innerHTML = routeActionDefs.map(([key,label,,path])=>`<button type="button" data-mobile-route-action="${key}" disabled><svg viewBox="0 0 24 24" aria-hidden="true">${path}</svg><span>${label}</span></button>`).join('');
        document.body.append(routeActions);
        function syncRouteActions() {
            const count = root.CareMapExperience?.rows().length || 0;
            for (const [key,label,selector] of routeActionDefs) {
                const source=saved.querySelector(selector),button=routeActions.querySelector(`[data-mobile-route-action="${key}"]`);
                button.disabled=!source || source.disabled || count < (key==='compare'?2:1);
                const busy=source?.getAttribute('aria-busy')==='true';
                button.setAttribute('aria-busy',String(busy));
                const text=button.querySelector('span'),value=busy?'탐색 중…':label;
                if(text.textContent!==value)text.textContent=value;
            }
        }
        routeActions.addEventListener('click',event=>{
            const button=event.target.closest('[data-mobile-route-action]');
            if(!button)return;
            syncRouteActions();
            if(button.disabled)return;
            const definition=routeActionDefs.find(([key])=>key===button.dataset.mobileRouteAction);
            saved.querySelector(definition[2])?.click();
        });
        new MutationObserver(syncRouteActions).observe(saved,{subtree:true,childList:true,attributes:true,attributeFilter:['disabled','aria-busy']});
        syncRouteActions();

        savedClose.onclick = () => {
            if (body.dataset.carePanel === 'route' && document.querySelector('.care-route-output')?.dataset.phase === 'success') {
                document.querySelector('.care-view-switch [data-care-view="map"]').click();
            } else closeSheet();
        };
        /** SOFTM-ROUTE-MAP END */
        let previousRoutePanel = false; // SOFTM-ROUTE-MAP 날짜:20261007 : 경로 편집 첫 진입에서 출발지 입력을 즉시 노출
        function update() {
            if (!enabled) return;
            syncRouteActions();
            const isSaved = body.dataset.careWorkspace === 'saved';
            if (body.classList.contains('care-focus-saved') !== isSaved) body.classList.toggle('care-focus-saved', isSaved);
            if (isSaved) { if (body.classList.contains('care-focus-list')) body.classList.remove('care-focus-list'); saved.inert = false; }
            /** SOFTM-ROUTE-MAP START 날짜:20261007 : 지도 보기 상태를 전체 목록 가림과 구분하고 경로 복귀 행동을 명시 */
            const editingRoute = isSaved && body.dataset.carePanel === 'route';
            if (editingRoute && !previousRoutePanel) saved.scrollTop = 0;
            previousRoutePanel = editingRoute;
            const routeMap = isSaved && body.dataset.carePanel === 'route' && body.dataset.careView === 'map';
            saved.inert = routeMap || !isSaved;
            const closeLabel = editingRoute ? '경로지도' : '← 지도';
            if (savedClose.dataset.label !== closeLabel) {
                savedClose.dataset.label=closeLabel;
                savedClose.innerHTML=editingRoute?'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2V5Zm6-2v16M15 5v16"/></svg><span>경로지도</span>':closeLabel;
            }
            /** SOFTM-ROUTE-MAP END */
            const listOpen = body.classList.contains('care-focus-list');
            ui.querySelector('[data-mobile-focus="list"]').setAttribute('aria-expanded', String(listOpen));
            ui.querySelector('[data-mobile-focus="saved"]').setAttribute('aria-expanded', String(isSaved));
            const loading = body.classList.contains('care-map-loading'); // SOFTM-INITIAL-LOADING 날짜:20261026 : 첫 조회의 0건을 확정 결과처럼 표시하지 않음
            const count = loading ? '확인 중' : document.querySelector('#areaCount,#filteredCount')?.textContent.trim() || '0곳'; // SOFTM-INITIAL-LOADING 날짜:20261026 : 지도 진행 표시와 하단 목록 상태를 같은 시점에 전환
            const setText = (selector, value) => { const node = ui.querySelector(selector); if (node.textContent !== value) node.textContent = value; };
            /** SOFTM-MOBILE-QUERY-STATE START 날짜:20261027 : 닫힌 검색 버튼과 전체 도구 접힘 상태에서도 현재 입력어를 명시 */
            const query = original.value.trim();
            const hasQuery = Boolean(query);
            const collapsed = body.classList.contains('care-mobile-map-menu-collapsed');
            searchToggle.classList.toggle('has-active-query', hasQuery);
            setText('[data-focus-search]', hasQuery ? '검색 중' : '검색');
            const searchLabel = hasQuery ? `검색어 ${query} 입력됨. 검색창 열기` : '검색창 열기';
            searchToggle.setAttribute('aria-label', searchLabel);
            searchToggle.title = searchLabel;
            menuButton.classList.toggle('has-active-query', hasQuery);
            menuButton.setAttribute('aria-label', hasQuery ? '지도 메뉴 열기, 검색어 입력됨' : '지도 메뉴 열기');
            menuButton.title = menuButton.getAttribute('aria-label');
            menuButton.setAttribute('aria-expanded', String(!collapsed));
            queryStatus.hidden = !(hasQuery && collapsed);
            if (hasQuery) {
                setText('[data-focus-query-status]', `검색어 · ${query}`);
                queryStatus.setAttribute('aria-label', `검색어 ${query}. 검색창 열기`);
                queryStatus.title = `검색어 ${query}`;
            }
            /** SOFTM-MOBILE-QUERY-STATE END */
            setText('[data-focus-count]', loading ? count : count.replace(/\s*곳$/, '')); // SOFTM-INITIAL-LOADING 날짜:20261026 : 조회 중에는 숫자 대신 명확한 진행 문구를 유지
            ui.querySelector('[data-mobile-focus="list"]').setAttribute('aria-label', loading ? '검색 결과 확인 중' : `검색 결과 ${count} 목록`); // SOFTM-INITIAL-LOADING 날짜:20261026 : 보조기기에도 미완료 상태를 0건과 구분
            setText('[data-focus-saved]', String(root.CareMapExperience?.rows().length || 0));
            /* SOFTM-MAP-STYLE START 날짜:20261005 : 조건 갱신으로 아이콘이 사라지지 않도록 문구만 변경 */
            /** SOFTM-TYPE-SELECTOR START 날짜:20261121 : 모바일 지도에서도 현재 유형과 변경 동작을 함께 안내 */
            const selectedType = document.querySelector('.care-type-menu-item[aria-current="true"]')?.textContent;
            setText('[data-focus-type]', selectedType || '유형 선택');
            ui.querySelector('[data-mobile-focus="type"]').setAttribute('aria-label', selectedType ? `현재 ${selectedType} · 기관 유형 변경` : '기관 유형 선택');
            /** SOFTM-TYPE-SELECTOR END */
            const filtered = document.querySelector('.care-mobile-filter-toggle')?.classList.contains('has-active-filters');
            const filterCount = document.querySelector('.care-mobile-filter-toggle')?.dataset.filterCount;
            ui.querySelector('[data-mobile-focus="filter"]').classList.toggle('has-active-filters', Boolean(filtered));
            ui.querySelector('[data-mobile-focus="filter"]').setAttribute('aria-label', filtered ? `필터 ${filterCount}개 적용됨` : '필터 열기');
            setText('[data-focus-filter]', filtered ? `필터 · ${filterCount || '설정됨'}` : '필터'); // SOFTM-MOBILE-CHIPS 날짜:20261010 : 모바일 칩 문구를 짧게 줄여 지도 가림을 줄임
            /* SOFTM-MAP-STYLE END */
            const filterOpen = body.classList.contains('care-mobile-filters-open');
            ui.querySelector('[data-mobile-focus="filter"]').setAttribute('aria-expanded', String(filterOpen));
            if (filterWasOpen && !filterOpen) { input.value = original.value; ui.querySelector('[data-mobile-focus="filter"]').focus({ preventScroll:true }); }
            filterWasOpen = filterOpen;
        }
        input.addEventListener('input', () => { original.value = input.value; original.dispatchEvent(new Event('input', { bubbles: true })); });
        const syncQuery = () => { if (enabled && document.activeElement !== input) input.value = original.value; update(); }; // SOFTM-MOBILE-QUERY-STATE 날짜:20261027 : 입력·삭제 즉시 닫힌 상태의 검색어 표식도 갱신
        original.addEventListener('input', syncQuery);
        document.getElementById('careNavigationMenu')?.addEventListener('close', () => { if (enabled && !document.querySelector('dialog[open]')) ui.querySelector('[data-mobile-focus="more"]').focus({ preventScroll:true }); });
        document.querySelector('.care-voice-dialog')?.addEventListener('close', () => {
            syncQuery();
            if (voiceFromMobileSearch && enabled) setSearchOpen(true, { focus:true });
            voiceFromMobileSearch = false;
        }); // SOFTM-MOBILE-SEARCH-MENU 날짜:20261026 : 음성검색을 마친 경우에만 접었던 모바일 검색창으로 복귀
        searchForm.onsubmit = event => {
            event.preventDefault(); original.value = input.value; input.blur(); setSearchOpen(false);
            if (body.dataset.careWorkspace === 'saved') closeSheet();
            config.search(input.value, document.getElementById('province').value, document.getElementById('city').value);
        };
        ui.addEventListener('click', event => {
            const button = event.target.closest('[data-mobile-focus]');
            if (!button) return;
            const action = button.dataset.mobileFocus;
            if (action === 'exit') setSearchOpen(false, { returnFocus:true });
            else if (action === 'search') setSearchOpen(searchForm.hidden, { focus:searchForm.hidden, returnFocus:!searchForm.hidden });
            else if (action === 'menu') setMenuCollapsed(!body.classList.contains('care-mobile-map-menu-collapsed'));
            else if (action === 'query-status') { setMenuCollapsed(false); setSearchOpen(true, { focus:true }); } // SOFTM-MOBILE-QUERY-STATE 날짜:20261027 : 접힌 검색어 표식에서 바로 입력창으로 복귀
            else if (action === 'list') { if (body.classList.contains('care-focus-list')) closeSheet(); else { config.results(); body.classList.add('care-focus-list'); update(); } }
            else if (action === 'saved') { if (body.dataset.careWorkspace === 'saved') closeSheet(); else { config.saved(); update(); } }
            else if (action === 'voice') { voiceFromMobileSearch = true; document.querySelector('.care-voice-trigger')?.click(); }
            else if (action === 'share') document.getElementById('shareBtn')?.click(); // SOFTM-MAP-SHARE 날짜:20261007 : 기존 위치·배율·조건 공유 처리를 재사용
            else if (action === 'more') document.querySelector('.care-menu-trigger')?.click();
            else if (action === 'filter') {
                if (body.dataset.careWorkspace === 'saved') closeSheet();
                document.querySelector('.care-mobile-filter-toggle')?.click();
                document.querySelector('.care-filter-panel-close')?.focus({ preventScroll:true });
            } else if (action === 'layers') {
                const satellite = config.layers(); button.setAttribute('aria-pressed', String(satellite));
                button.setAttribute('aria-label', satellite ? '기본지도로 전환' : '실사지도로 전환');
            } else if (action === 'type') {
                config.openType(button); // SOFTM-TYPE-GRID 날짜:20261129 : 첫 실행·목록과 동일한 원래 지도 유형창을 열고 닫으면 이 버튼으로 복귀
            }
        });
        // 아래로 끌어내리면 지도에 목록 헤더를 남기지 않고 완전히 닫는다.
        const handle = document.querySelector('.care-sheet-handle');
        handle.addEventListener('pointerdown', event => { if (enabled && event.button === 0) drag = { id:event.pointerId, y:event.clientY, height:results.getBoundingClientRect().height }; });
        handle.addEventListener('pointermove', event => {
            if (!drag || event.pointerId !== drag.id) return;
            const bottom = parseFloat(getComputedStyle(results).bottom) || 0;
            results.style.setProperty('--care-focus-drag-size', `${Math.max(64, Math.min(root.innerHeight - bottom - 130, drag.height - event.clientY + drag.y))}px`);
        });
        handle.addEventListener('pointerup', event => {
            const current = drag; drag = null; results.style.removeProperty('--care-focus-drag-size');
            if (current && current.id === event.pointerId && event.clientY - current.y >= 45) closeSheet();
        });
        for (const name of ['pointercancel','lostpointercapture']) handle.addEventListener(name, () => { drag = null; results.style.removeProperty('--care-focus-drag-size'); });
        new MutationObserver(update).observe(body, { attributes:true, attributeFilter:['data-care-workspace','data-care-view','data-care-panel','class','data-care-sheet'] });
        for (const node of [document.querySelector('#areaCount,#filteredCount'), document.querySelector('#careSavedTab [data-saved-count]'), document.querySelector('.care-filter-state-badge')]) {
            if (node) new MutationObserver(update).observe(node, { childList:true, characterData:true, subtree:true, attributes:true });
        }
        function enter() {
            enabled = media.matches;
            ui.hidden = !enabled;
            body.classList.toggle('care-mobile-focus-active', enabled);
            root.CareListAds?.setFocus(enabled);
            arrangeSaved(enabled);
            if (enabled) {
                const collapsed = Boolean(document.querySelector('.care-type-menu-item[aria-current="true"]')) && body.dataset.careWorkspace !== 'saved';
                body.classList.toggle('care-mobile-map-menu-collapsed', collapsed);
                menuButton.hidden = !collapsed;
                if (collapsed) closeSheet();
                setSearchOpen(false);
                input.value = original.value; update();
                (collapsed ? menuButton : ui.querySelector('[data-mobile-focus="type"]')).focus({ preventScroll:true });
            } // SOFTM-MOBILE-SEARCH-MENU 날짜:20261026 : 지도 진입은 검색창을 접은 도구 한 행에서 시작
        }
        function exit() {
            arrangeSaved(false);
            enabled = false; filterWasOpen = false; voiceFromMobileSearch = false; ui.hidden = true;
            searchForm.hidden = true; searchForm.setAttribute('aria-hidden', 'true'); searchToggle.setAttribute('aria-expanded', 'false'); menuButton.hidden = true;
            body.classList.remove('care-mobile-focus-active','care-focus-saved','care-mobile-map-immersive','care-mobile-search-open','care-mobile-map-menu-collapsed'); // SOFTM-MOBILE-SEARCH-MENU 날짜:20261026 : 전체지도 종료 뒤 접힘 상태가 다음 진입에 남지 않도록 초기화
            root.CareListAds?.setFocus(false);
            document.querySelector('.care-mobile-filters-open .care-filter-panel-close')?.click();
        }
        media.addEventListener('change', () => { if (body.classList.contains('care-map-focus')) { exit(); enter(); config.resize(); } });
        try {
            const pending = JSON.parse(root.sessionStorage.getItem('careMobileFocus:resume:v1') || 'null');
            root.sessionStorage.removeItem('careMobileFocus:resume:v1');
            if (media.matches && pending?.type === new URL(root.location.href).searchParams.get('type') && Date.now() - pending.time < 60000) root.setTimeout(enterFocus, 0);
        } catch {}
        return { enter, exit, active:() => enabled, closeSheet, collapseMenu };
    }
    root.CareMobileFocus = { mount, canCollapseToolbar };
})(globalThis);
/** SOFTM-MOBILE-FOCUS END */
