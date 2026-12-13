// Keep bulk comparison inside the currently filtered candidates.
export function comparisonCandidates(entries, order = 'distance') {
 const score = entry => Number.isFinite(entry.row.es) && entry.row.es >= 0 && entry.row.es <= 100 ? entry.row.es : null;
 const distance = entry => Number.isFinite(entry.distance) ? entry.distance : Infinity;
 const rows = order === 'score' ? entries.filter(entry => score(entry) !== null) : [...entries];
 return rows.sort((a,b) => (order === 'score' ? score(b)-score(a) : 0) || distance(a)-distance(b) || String(a.row.i).localeCompare(String(b.row.i))).slice(0,3);
}
