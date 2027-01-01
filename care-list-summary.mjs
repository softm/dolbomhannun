import { facilityDetailHtml } from './care-detail-content.mjs';

const capacityTypes = new Set(['facility', 'daycare', 'short-stay', 'dementia']);
export function listSummaryHtml(row, type, payload, serviceCode) {
  if (!capacityTypes.has(type)) return null;
  // Use exactly the same calculations and cost context as both detail views.
  return facilityDetailHtml(row, payload, { type, serviceCode }).capacityTop;
}

// Only the list presentation changes; values still come from the shared detail/cost renderers.
export function compactListAmount(value) {
  const parts = String(value).trim().split(/\s*~\s*/);
  if (parts.length > 2 || !parts.every(part => /^[\d,]+원$/.test(part))) return String(value);
  const amounts = parts.map(part => Number(part.replace(/[,원]/g, '')));
  if (amounts.some(amount => !Number.isFinite(amount) || amount < 10000)) return String(value);
  const compact = [...new Set(amounts.map(amount => String(Math.round(amount / 1000) / 10)))];
  return `약 ${compact.join('~')}만원`;
}

// Icons decorate the existing labels; grades and quantities remain explicit text.
const metricIcons = {
  capacity: '<path d="M5 11V7a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v4M5 17v3m14-3v3M5 11a2 2 0 0 0-2 2v4h18v-4a2 2 0 0 0-4 0v1H7v-1a2 2 0 0 0-2-2Z"/>',
  staff: '<circle cx="9" cy="7" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3m1-17a3 3 0 0 1 0 6m2 4a5 5 0 0 1 3 4v3"/>',
  cost: '<path d="M20 8V5H5a2 2 0 0 0 0 4h16v11H5a2 2 0 0 1-2-2V7m18 6h-5v3h5"/>'
};
function metricIcon(label, kind) {
  if (!label || label.dataset.listIcon || !metricIcons[kind]) return;
  label.dataset.listIcon = kind;
  const icon = document.createElement('span');
  icon.className = 'care-list-metric-icon';
  icon.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${metricIcons[kind]}</svg>`;
  label.prepend(icon);
}
function emphasizeMetrics(host) {
  for (const cell of host.querySelectorAll('[data-list-position]')) {
    const label = cell.querySelector(':scope>span,:scope>dt,:scope>details>summary>span,.care-list-cost summary>span');
    const value = cell.querySelector(':scope>strong,:scope>dd,:scope>details>summary>strong');
    const name = label?.textContent || '';
    const kind = /공단 평가|평가 ·/.test(name) ? 'evaluation' : /정원|남은자리/.test(name) ? 'capacity' : /인력|요양보호사/.test(name) ? 'staff' : /비용|부담|월 예상/.test(name) || cell.matches('.care-summary-cost,.care-list-cost') ? 'cost' : 'other';
    cell.dataset.listMetric = kind;
    metricIcon(label, kind);
    if (kind === 'evaluation' && value && !cell.dataset.listEmphasis) {
      cell.dataset.listEmphasis = 'true';
      const text = value.textContent.trim(), grade = text.match(/^([A-E])(?:등급|\s|$)/)?.[1];
      const score = text.match(/\d+(?:\.\d+)?점/)?.[0];
      const context = cell.querySelector('.care-decision-context');
      const year = (label.textContent + ' ' + (context?.textContent || '')).match(/20\d{2}/)?.[0];
      label.textContent = year ? `공단 평가 · ${year}` : '공단 평가';
      const badge = document.createElement('b');badge.className = 'care-list-grade-badge';
      badge.dataset.grade = grade || 'unknown';badge.textContent = grade || (text.startsWith('신설') ? '신설' : '—');
      badge.setAttribute('aria-label', grade ? `${grade}등급` : text.startsWith('신설') ? '신설 기관' : '평가등급 미확인');
      const scoreNode = document.createElement('span');scoreNode.className = 'care-list-grade-score';
      scoreNode.textContent = score ? score.replace(/점$/, '') : '총점 미공개';
      if (score) { const unit = document.createElement('small'); unit.textContent = '점'; scoreNode.append(unit); }
      value.replaceChildren(badge, scoreNode);
      if (context) context.hidden = true;
    }
    if (kind === 'capacity' && value && !cell.dataset.listEmphasis) {
      cell.dataset.listEmphasis = 'true';
      const vacancy = cell.classList.contains('care-capacity-top-vacancy');
      const values = value.textContent.replaceAll(',', '').match(/\d+/g)?.map(Number);
      if (vacancy && values?.length >= 2 && values[1] > 0) {
        const [remaining, total] = values;
        const meter = document.createElement('div');meter.className = 'care-list-vacancy-meter';
        meter.setAttribute('role', 'meter');meter.setAttribute('aria-label', '공개 정원 대비 남은자리');
        meter.setAttribute('aria-valuemin', '0');meter.setAttribute('aria-valuemax', String(total));
        meter.setAttribute('aria-valuenow', String(Math.min(remaining, total)));
        meter.setAttribute('aria-valuetext', `정원 ${total}명 중 남은자리 ${remaining}명. 실제 이용 가능 여부는 기관 확인`);
        const bar = document.createElement('i');bar.style.width = `${Math.min(100, remaining / total * 100)}%`;meter.append(bar);
        value.after(meter);
      }
    }
  }
}

// Compact display labels reuse the original values; the detail/calculation content stays intact.
function compactCardLabels(host) {
  for (const value of host.querySelectorAll('.care-staff-ratio-value:not([data-list-ratio])')) {
    value.dataset.listRatio = 'true';
    const count = value.querySelector('.care-staff-ratio-person b')?.textContent.match(/[\d.]+/)?.[0];
    const full = document.createElement('span'); full.className = 'care-list-staff-full';
    full.append(...value.childNodes);
    const compact = document.createElement('span'); compact.className = 'care-list-staff-compact';
    compact.textContent = count ? `${count}명당 1명` : full.textContent;
    value.replaceChildren(full, compact);
  }
  for (const label of host.querySelectorAll('.care-cost-part-short')) {
    if (label.textContent === '비급여 추정') label.textContent = '비급여';
  }
  for (const note of host.querySelectorAll('.care-cost-composition-note')) {
    if (note.textContent === '사선: 변동폭') note.dataset.listRangeNote = 'true';
  }
}

// Reuse the member area's common native dialog. Keep every source <details> closed,
// so opening a calculation never changes the list's row height or scroll anchor.
const metricDetailsSelector = '.care-list-metric-details,.care-summary-ratio-details,.care-cost-details';
let metricDialog, activeMetric = null;
function metricSourceChanged(details, summary) {
  return [...details.childNodes].some(node => node !== summary);
}
function closeMetricDialog() {
  if (!activeMetric) return;
  const { details, summary, nodes } = activeMetric;
  activeMetric = null;
  if (details.isConnected && !metricSourceChanged(details, summary)) details.append(...nodes);
  summary.removeAttribute('aria-controls');
  if (metricDialog.open) metricDialog.close();
  metricDialog.querySelector('[data-metric-content]').replaceChildren();
  if (summary.isConnected) summary.focus({ preventScroll: true });
}
function getMetricDialog() {
  if (metricDialog) return metricDialog;
  metricDialog = document.createElement('dialog');
  metricDialog.className = 'hc-dialog care-list-metric-dialog';
  metricDialog.id = 'careListMetricDialog';
  metricDialog.setAttribute('aria-labelledby', 'careListMetricTitle');
  metricDialog.innerHTML = `<header class="care-list-metric-header"><div><h2 id="careListMetricTitle"></h2><p data-metric-institution></p></div><button type="button" data-metric-close aria-label="닫기" autofocus>×</button></header><div class="care-list-metric-body"><p data-metric-value></p><div data-metric-content></div></div>`;
  metricDialog.querySelector('[data-metric-close]').addEventListener('click', closeMetricDialog);
  metricDialog.addEventListener('cancel', event => { event.preventDefault(); closeMetricDialog(); });
  metricDialog.addEventListener('close', () => { if (!metricDialog.open) closeMetricDialog(); });
  metricDialog.addEventListener('click', event => {
    if (event.target !== metricDialog) return;
    const rect = metricDialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) closeMetricDialog();
  });
  document.body.append(metricDialog);
  return metricDialog;
}
function openMetricDialog(host, details) {
  if (!details.matches(metricDetailsSelector)) return;
  const summary = details.querySelector('summary');
  if (!summary) return;
  // The native click is intercepted before it changes the layout.
  details.open = false;
  if (activeMetric?.details === details) return;
  closeMetricDialog();
  const dialog = getMetricDialog();
  const labelNode = summary.querySelector(':scope > span');
  const label = labelNode?.title || labelNode?.textContent.trim() || summary.textContent.trim();
  const value = summary.querySelector(':scope > strong')?.textContent.trim() || '';
  let institution = '';
  try { institution = JSON.parse(host.dataset.listSummary).row.n || ''; } catch {}
  dialog.querySelector('#careListMetricTitle').textContent = label + ' 상세';
  dialog.querySelector('[data-metric-institution]').textContent = institution;
  const valueNode = dialog.querySelector('[data-metric-value]');
  valueNode.textContent = value; valueNode.hidden = !value;
  const nodes = [...details.childNodes].filter(node => node !== summary);
  // Move the original calculation/notes, not a separately computed or cloned value.
  dialog.querySelector('[data-metric-content]').replaceChildren(...nodes);
  activeMetric = { host, details, summary, nodes };
  summary.setAttribute('aria-controls', dialog.id);
  dialog.showModal();
  dialog.querySelector('[data-metric-close]').focus({ preventScroll: true });
}
function cleanListDetails() {
  if (activeMetric && (!activeMetric.host.isConnected || !activeMetric.details.isConnected || metricSourceChanged(activeMetric.details, activeMetric.summary))) closeMetricDialog();
}

function compactMetrics(host) {
  const card = host.closest('.row,.analysis-standard-card');
  card?.classList.add('care-list-photo-card');
  if (card?.matches('.row,.analysis-standard-card') && !card.querySelector('.care-list-distance')) {
    const { row } = JSON.parse(host.dataset.listSummary);
    const distance = document.createElement('span');
    distance.className = 'care-list-distance';
    distance.textContent = Number.isFinite(row._distance) ? row._distance.toFixed(1) + 'km' : '미확인';
    distance.setAttribute('aria-label', '기준지 거리 ' + distance.textContent);
    const region = document.createElement('span');
    region.className = 'care-list-region';
    region.textContent = [row.p, row.c].filter(Boolean).join(' ') || row.a || '미확인';
    region.title = row.a || region.textContent;
    card.append(region, distance);
    const list = card.closest('#list,#careSavedItems,#analysisCards');
    if (list && !list.previousElementSibling?.classList.contains('care-list-columns')) {
      const header = document.createElement('div');
      header.className = 'care-list-columns';
      header.setAttribute('aria-hidden', 'true');
      for (const label of ['기관명', '지역', '공단 평가', '남은자리', '거리', '월 예상 비용', '담기']) {
        const cell = document.createElement('span'); cell.textContent = label; header.append(cell);
      }
      list.before(header);
    }
  }

  for (const grid of host.querySelectorAll('.care-summary-grid,.care-decision-grid')) {
    [...grid.children].forEach((cell, index) => { cell.dataset.listPosition = String(index); });
  }
  for (const cell of host.querySelectorAll('.care-summary-grid>article:not([data-list-compact])')) {
    cell.dataset.listCompact = 'true';
    const label = cell.querySelector(':scope>span'), value = cell.querySelector(':scope>strong'), context = cell.querySelector(':scope>small');
    if (!label || !value) continue;
    if (cell.classList.contains('care-top-evaluation')) {
      const year = context?.textContent.match(/\b(20\d{2})\b/)?.[1];
      if (year) { label.textContent = `평가 · ${year}`; label.setAttribute('aria-label', `공단 평가 · ${context.textContent}`); }
      if (context) { label.title = context.textContent; context.remove(); }
      continue;
    }
    let details = cell.querySelector('details');
    if (!details && context) {
      details = document.createElement('details');
      details.className = 'care-list-metric-details';
      details.append(document.createElement('summary'));
      cell.append(details);
    }
    if (!details) continue;
    const summary = details.querySelector('summary');
    summary.replaceChildren(label, value);
    if (context && cell.classList.contains('care-summary-staff-ratio')) cell.append(context);
    if (context && !cell.classList.contains('care-summary-staff-ratio')) { const paragraph = document.createElement('p'); paragraph.append(...context.childNodes); details.append(paragraph); context.remove(); }
  }
  // The shared cost module replaces this cell after food costs or guest conditions change.
  for (const cell of host.querySelectorAll('.care-list-cost:not([data-list-compact])')) {
    cell.dataset.listCompact = 'true';
    const label = cell.querySelector(':scope>dt'), amount = cell.querySelector(':scope>dd'), details = cell.querySelector('details');
    if (!label || !amount || !details?.querySelector('summary')) continue;
    const exact = amount.textContent.trim(), formatted = compactListAmount(exact);
    const display = document.createElement('strong');
    display.className = 'care-list-cost-value';
    display.setAttribute('aria-label', exact);
    if (formatted.startsWith('약 ') && formatted.endsWith('만원')) {
      const approx = document.createElement('span'); approx.className = 'care-list-cost-approx'; approx.textContent = '약 ';
      const number = document.createElement('span'); number.className = 'care-list-cost-number';
      formatted.slice(2, -2).split('~').forEach((part, index, parts) => {
        const segment = document.createElement('span'); segment.className = 'care-cost-amount-part';
        segment.textContent = part + (index < parts.length - 1 ? '~' : ''); number.append(segment);
        if (index < parts.length - 1) number.append(document.createElement('wbr'));
      });
      const unit = document.createElement('span'); unit.className = 'care-list-cost-unit'; unit.textContent = '만원';
      display.append(approx, number, document.createElement('wbr'), unit);
    } else {
      display.textContent = formatted;
    }
    const summary = details.querySelector('summary'), caption = document.createElement('span');
    caption.textContent = ({'월 예상 비용':'월 예상','월 예상 총액':'월 총액'})[label.textContent] || label.textContent; caption.title = label.textContent; summary.setAttribute('aria-label', `${label.textContent} ${exact}, 급여·비급여 상세 보기`);
    summary.replaceChildren(caption, display);
    const composition = cell.querySelector(':scope>.care-cost-composition');
    if (composition) summary.append(composition);
    const exactLine = document.createElement('p'); exactLine.className = 'care-list-cost-exact'; exactLine.textContent = `계산 금액 ${exact}`;
    summary.after(exactLine); label.remove(); amount.remove();
  }
  emphasizeMetrics(host);
  compactCardLabels(host);
  host.querySelectorAll(metricDetailsSelector).forEach(details => {
    details.querySelector('summary')?.setAttribute('aria-haspopup', 'dialog');
  });
}

let started = false;
let active = 0;
const queue = [];
const seen = new WeakSet();
let dependencies;
function prepare() {
  return dependencies ||= Promise.all([
    globalThis.CareFacilityBadges ? null : import('./care-facility-badges.js'),
    globalThis.CareFacilityState ? null : import('./care-facility-state.js'),
    globalThis.CareAdvancedSearch ? null : import('./advanced-search.js')
  ]);
}
async function hydrate(host) {
  const snapshot = host.dataset.listSummary;
  const { row, type } = JSON.parse(snapshot);
  const current = () => host.isConnected && host.dataset.listSummary === snapshot;
  await prepare();
  if (!current()) return;
  const serviceCode = String(row.t||'').split(',')[0]||globalThis.CareFacilityState.selectedService(row);
  const badgeHost = host.querySelector('[data-list-badges]');
  const badges = globalThis.CareFacilityBadges.mount({ host: badgeHost, row, type, serviceCode }).then(() => {
    const strip = badgeHost.querySelector('.hc-facility-badges');
    strip?.removeAttribute('tabindex');
    strip?.setAttribute('aria-label', '기관 돌봄 유형과 확인된 특성');
  });
  if (type === 'nursing-hospital') { await badges; return; }
  try {
    const [payload, evaluations] = await Promise.all([
      globalThis.NhisStaticData.detail(row.i, serviceCode),
      globalThis.NhisStaticData.evaluations(row.i).catch(() => [])
    ]);
    if (!current()) return;
    const html = listSummaryHtml(row, type, { ...payload, evaluations }, serviceCode);
    if (html) host.querySelector('[data-list-metrics]').innerHTML = html;
    compactMetrics(host);
    host.dataset.listState = 'ready';
  } catch {
    if (current()) host.dataset.listState = 'fallback';
  }
  await badges;
}
function drain() {
  while (active < 3 && queue.length) {
    const host = queue.shift();
    if (!host.isConnected) continue;
    active++;
    hydrate(host).catch(() => { if (host.isConnected) host.dataset.listState = 'fallback'; })
      .finally(() => { active--; drain(); });
  }
}
export function observeListSummaries() {
  if (started || typeof document === 'undefined') return;
  started = true;
  const enqueue = host => { queue.push(host); drain(); };
  const visibleHosts = new WeakMap();
  const observer = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(entries => {
    for (const entry of entries) if (entry.isIntersecting) { observer.unobserve(entry.target); enqueue(visibleHosts.get(entry.target) || entry.target); }
  }, { rootMargin: '180px' });
  const visit = node => {
    if (seen.has(node)) return;
    seen.add(node);
    compactMetrics(node);
    // The metric is an independent trigger, not a click on the surrounding institution.
    node.addEventListener('click', event => {
      const summary = event.target.closest('summary');
      const details = summary?.parentElement;
      if (!details?.matches(metricDetailsSelector)) return;
      event.preventDefault();
      event.stopPropagation();
      openMetricDialog(node, details);
    });
    // Keep native summary keyboard activation (which dispatches a click) without
    // letting Enter/Space activate the parent institution card.
    node.addEventListener('keydown', event => {
      if (event.target.closest('details')) event.stopPropagation();
    });
    // A programmatic/native toggle is also routed to the same popup.
    node.addEventListener('toggle', event => {
      if (event.target.tagName === 'DETAILS' && event.target.open && event.target.matches(metricDetailsSelector)) openMetricDialog(node, event.target);
    }, true);
    if (observer) {
      const target = node.closest('.row,.analysis-standard-card') || node;
      visibleHosts.set(target, node); observer.observe(target);
    } else enqueue(node);
  };
  const scan = root => {
    const host = root.closest?.('[data-list-summary]');
    if (host) compactMetrics(host);
    if (root.matches?.('[data-list-summary]')) visit(root);
    root.querySelectorAll?.('[data-list-summary]').forEach(visit);
  };
  scan(document);
  new MutationObserver(records => {
    cleanListDetails();
    for (const record of records) for (const node of record.addedNodes) scan(node);
  }).observe(document.body, { childList: true, subtree: true });

}
