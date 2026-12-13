import test from 'node:test';import assert from 'node:assert/strict';import {comparisonCandidates} from '../care-analysis-selection.mjs';
const entries=[{row:{i:'a',es:90},distance:5},{row:{i:'b',es:95},distance:4},{row:{i:'c',es:95},distance:2},{row:{i:'d'},distance:1},{row:{i:'e',es:0},distance:3}];
test('nearest comparison sorts distance without mutating filtered candidates',()=>{assert.deepEqual(comparisonCandidates(entries).map(x=>x.row.i),['d','c','e']);assert.equal(entries[0].row.i,'a');});
test('highest-score comparison excludes unknown scores and breaks ties by distance',()=>{assert.deepEqual(comparisonCandidates(entries,'score').map(x=>x.row.i),['c','b','a']);assert.deepEqual(comparisonCandidates(entries.slice(3),'score').map(x=>x.row.i),['e']);});
