import test from 'node:test';
import assert from 'node:assert/strict';
import { listSummaryHtml, compactListAmount } from '../care-list-summary.mjs';
import { facilityDetailHtml } from '../care-detail-content.mjs';
import '../care-decision-summary.js';

test('list and detail use identical service-specific summary, including zero vacancies', () => {
  const row = { i: '24119001185', n: '기관', t: 'B03', g: 'A', es: 97.35, ey: 2023 };
  const payload = { document: { institutionId: row.i, institutionTypeCode: 'B03', serviceDetails: {
    B03: { serviceCode: 'B03', collectedAt: '2026-12-30T00:00:00Z', sections: { capacity: { capacity: 24, current: { male: 10, female: 16 } }, staff: { careWorker: 6 } } },
    H31: { serviceCode: 'H31', collectedAt: '2026-12-30T00:00:00Z', sections: { capacity: { capacity: 12, current: { male: 2, female: 3 } }, staff: { careWorker: 3 } } }
  } } };
  const html = listSummaryHtml(row, 'daycare', payload, 'B03');
  assert.equal(html, facilityDetailHtml(row, payload, { type: 'daycare', serviceCode: 'B03' }).capacityTop);
  assert.match(html, /남은자리<\/span><strong>0/);
  assert.match(listSummaryHtml(row, 'daycare', payload, 'H31'), /남은자리<\/span><strong>0/);
  assert.match(listSummaryHtml({ ...row, t: 'H31' }, 'dementia', payload, 'H31'), /남은자리<\/span><strong>7/);
  delete payload.document.serviceDetails.B03.sections.capacity.current.female;
  assert.doesNotMatch(listSummaryHtml(row, 'daycare', payload, 'B03'), /남은자리<\/span><strong>0/);
});
test('visiting services and hospitals do not get residential vacancy or staff ratios', () => {
  for (const type of ['home-care', 'home-nursing', 'home-bath', 'welfare-equipment', 'nursing-hospital']) assert.equal(listSummaryHtml({}, type, {}, ''), null);
});
test('list mount escapes institution data and retains a summary when detail loading fails', () => {
  const html = globalThis.CareDecisionSummary.renderList({ i: '24119001185', n: '"><script>x</script>', g: 'A', es: 80, ey: 2023, z: 10 }, 'daycare');
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /data-list-summary=/);
  assert.match(html, /data-list-metrics/);
  assert.match(html, /80.00점/);
});

// Exact values stay in the expanded breakdown; only the closed list label is rounded.
test('compact cost labels retain units, ranges, zero and unknown values', () => {
  assert.equal(compactListAmount('339,812원~449,812원'), '약 34~45만원');
  assert.equal(compactListAmount('373,109원~483,109원'), '약 37.3~48.3만원');
  assert.equal(compactListAmount('196,812원'), '약 19.7만원');
  assert.equal(compactListAmount('0원'), '0원');
  assert.equal(compactListAmount('0원~12,000원'), '0원~12,000원');
  assert.equal(compactListAmount('미확인'), '미확인');
});
