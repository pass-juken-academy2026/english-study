'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');

const source = fs.readFileSync('index.html', 'utf8');

function extractArray(marker) {
  const at = source.indexOf(marker);
  assert.ok(at >= 0, 'missing array marker: ' + marker);
  const open = source.indexOf('[', at + marker.length);
  assert.ok(open >= 0, 'missing array after marker: ' + marker);
  let depth = 0, quote = '', escaped = false;
  for (let i = open; i < source.length; i++) {
    const ch = source[i];
    if (quote) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === quote) quote = '';
      continue;
    }
    if (ch === '"' || ch === "'") { quote = ch; continue; }
    if (ch === '[' || ch === '{') depth++;
    else if (ch === ']' || ch === '}') {
      depth--;
      if (depth === 0) {
        const raw = source.slice(open, i + 1)
          .replace(/([{,]\s*)([A-Za-z_$][\w$]*)\s*:/g, '$1"$2":')
          .replace(/,\s*([}\]])/g, '$1');
        return JSON.parse(raw);
      }
    }
  }
  throw new Error('unclosed array: ' + marker);
}

const short = extractArray('const short=');
const reading = extractArray('const reading=');
assert.equal(short.length, 30, 'short translation bank count must remain 30');
assert.equal(reading.length, 10, 'reading passage bank count must remain 10');

const expectedShortLevels = {
  s01:45,s02:45,s03:50,s04:60,s05:50,s06:50,s07:50,s08:55,s09:55,s10:60,
  s11:45,s12:45,s13:45,s14:50,s15:45,s16:50,s17:50,s18:50,s19:50,s20:55,
  s21:45,s22:50,s23:50,s24:45,s25:60,s26:55,s27:50,s28:50,s29:50,s30:70
};
const expectedReadingLevels = {r01:45,r02:50,r03:65,r04:45,r05:45,r06:50,r07:65,r08:70,r09:70,r10:70};

function checkBank(bank, expected, label) {
  const ids = new Set();
  for (const [i, q] of bank.entries()) {
    assert.ok(q.id && !ids.has(q.id), label + ' duplicate/missing ID at ' + i);
    ids.add(q.id);
    assert.equal(q.level, expected[q.id], label + ' difficulty calibration: ' + q.id);
    assert.ok(Number.isInteger(q.level) && q.level >= 40 && q.level <= 85, label + ' invalid level: ' + q.id);
  }
  assert.deepEqual([...ids].sort(), Object.keys(expected).sort(), label + ' IDs differ from reviewed bank');
}
checkBank(short, expectedShortLevels, 'short');
checkBank(reading, expectedReadingLevels, 'reading');

for (const q of short) {
  assert.ok(String(q.jp || '').trim() && String(q.answer || '').trim(), 'short prompt/answer missing: ' + q.id);
  assert.ok(String(q.focus || '').trim(), 'short grammar focus missing: ' + q.id);
}
for (const q of reading) {
  assert.ok(String(q.passage || '').trim(), 'reading passage missing: ' + q.id);
  assert.ok(String(q.question || '').trim(), 'reading question missing: ' + q.id);
  assert.ok(Array.isArray(q.options) && q.options.length === 4 && new Set(q.options).size === 4, 'reading must have four distinct choices: ' + q.id);
  assert.ok(q.options.includes(q.answer), 'reading answer missing from options: ' + q.id);
  assert.ok(String(q.explain || '').trim(), 'reading explanation missing: ' + q.id);
}
assert.ok(!source.includes('const shortTemplates='), 'unused short generator should be removed');
assert.ok(!source.includes('const readingScenes='), 'unused reading generator should be removed');
assert.ok(!source.includes('for(let i=0;i<0;i++)'), 'disabled zero-iteration generator should not remain');
console.log('PASS English short/reading bank: 30 translations and 10 passages, reviewed difficulty levels, answer/explanation structure, no dead generators.');
