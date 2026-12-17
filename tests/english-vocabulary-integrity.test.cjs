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
          .replace(/([{,]\\s*)([A-Za-z_$][\\w$]*)\\s*:/g, '$1"$2":')
          .replace(/,\\s*([}\\]])/g, '$1');
        return JSON.parse(raw);
      }
    }
  }
  throw new Error('unclosed array: ' + marker);
}

const base = extractArray('const vocab=');
const extraWords = extractArray('const EXTRA_WORDS =');
const extraIdioms = extractArray('const EXTRA_IDIOMS =');
const wordOptions = extraWords.filter(Boolean).map(x => x[1]);
const idiomOptions = extraIdioms.filter(Boolean).map(x => x[1]);

function chooseDistractors(pool, index, answer, fallback) {
  const out = [], key = String(answer).toLowerCase();
  if (!pool.length) return fallback;
  const start = (index * 3) % pool.length;
  for (let step = 1; out.length < 3 && step <= pool.length; step++) {
    const candidate = pool[(start + step) % pool.length];
    const normalized = String(candidate).toLowerCase();
    if (normalized === key || out.some(x => String(x).toLowerCase() === normalized)) continue;
    out.push(candidate);
  }
  return out.length === 3 ? out : fallback;
}

const active = [];
const known = new Map();
function normalizeEnglish(value) {
  return String(value || '').normalize('NFKC').trim().toLowerCase().replace(/\\s+/g, ' ');
}
function mergeJapaneseGloss(existing, incoming) {
  const parts = [];
  for (const raw of [existing, incoming]) {
    for (const part of String(raw || '').split(/[、,，／/;；]+/).map(x => x.trim()).filter(Boolean)) {
      const key = part.normalize('NFKC').toLowerCase().replace(/\\s+/g, ' ');
      if (key && !parts.some(x => x.normalize('NFKC').toLowerCase().replace(/\\s+/g, ' ') === key)) parts.push(part);
    }
  }
  return parts.join('、');
}
function addActive(item) {
  const key = normalizeEnglish(item.en);
  if (!key) return;
  const existing = known.get(key);
  if (existing) {
    existing.jp = mergeJapaneseGloss(existing.jp, item.jp);
    return;
  }
  active.push(item);
  known.set(key, item);
}
base.forEach(item => addActive({ ...item }));
extraWords.forEach((x, i) => {
  if (!Array.isArray(x) || x.length < 3) return;
  addActive({
    id: 'xw' + String(i + 1).padStart(3, '0'),
    jp: x[0], en: x[1], level: x[2],
    distractors: chooseDistractors(wordOptions, i, x[1], ['make', 'take', 'give'])
  });
});
extraIdioms.forEach((x, i) => {
  if (!Array.isArray(x) || x.length < 3) return;
  addActive({
    id: 'xi' + String(i + 1).padStart(3, '0'),
    jp: x[0], en: x[1], level: x[2],
    distractors: chooseDistractors(idiomOptions, i, x[1], ['at first', 'in fact', 'at last'])
  });
});

assert.equal(base.length, 115, 'base vocabulary count changed');
assert.equal(extraWords.length, 5521, 'supplemental word source count changed');
assert.equal(extraIdioms.length, 991, 'supplemental idiom source count changed');
assert.equal(active.length, 6565, 'active vocabulary count changed unexpectedly');
const allRaw = [
  ...base.map(x => ({ en: x.en, jp: x.jp })),
  ...extraWords.map(x => ({ en: x[1], jp: x[0] })),
  ...extraIdioms.map(x => ({ en: x[1], jp: x[0] }))
];
const exactMeaningKeys = allRaw.map(x =>
  String(x.en).normalize('NFKC').trim().toLowerCase() + '\\u0000' +
  String(x.jp).normalize('NFKC').trim()
);
assert.equal(new Set(exactMeaningKeys).size, exactMeaningKeys.length,
  'duplicate source entry with the same English expression and Japanese meaning');
const byEnglish = new Map();
for (const item of allRaw) {
  const key = normalizeEnglish(item.en);
  if (!byEnglish.has(key)) byEnglish.set(key, []);
  byEnglish.get(key).push(item);
}
const duplicateGroups = [...byEnglish.entries()].filter(([, items]) => items.length > 1);
assert.equal(duplicateGroups.length, 62, 'source duplicate-English group count changed');
assert.ok(duplicateGroups.every(([, items]) => items.length === 2),
  'unexpected source English expression appears more than twice');
const activeByEnglish = new Map(active.map(item => [normalizeEnglish(item.en), item]));
for (const [key, items] of duplicateGroups) {
  const merged = activeByEnglish.get(key);
  assert.ok(merged, 'missing merged active entry for ' + key);
  const glosses = items.flatMap(item => String(item.jp).split(/[、,，／/;；]+/).map(x => x.trim()).filter(Boolean));
  for (const gloss of glosses) {
    assert.ok(String(merged.jp).includes(gloss),
      'merged Japanese meanings lost for ' + key + ': ' + gloss);
  }
}



const ids = new Set();
const english = new Set();
for (const [i, item] of active.entries()) {
  const label = item.id || 'base item ' + i;
  assert.ok(item.id && !ids.has(item.id), 'duplicate/missing vocabulary id: ' + label);
  ids.add(item.id);
  const key = String(item.en || '').trim().toLowerCase();
  assert.ok(key, 'missing English entry: ' + label);
  assert.ok(!english.has(key), 'duplicate active English entry: ' + key);
  english.add(key);
  assert.ok(String(item.jp || '').trim(), 'missing Japanese meaning: ' + label);
  assert.ok(Number.isFinite(Number(item.level)) && Number(item.level) >= 0 && Number(item.level) <= 100, 'invalid difficulty level: ' + label);
  assert.ok(Array.isArray(item.distractors) && item.distractors.length === 3, 'must have three distractors: ' + label);
  const options = [item.en, ...item.distractors].map(x => String(x).toLowerCase());
  assert.equal(new Set(options).size, 4, 'answer and distractors must be distinct: ' + label);
}
console.log('PASS English vocabulary integrity: 6,565 unique active entries with Japanese meanings, difficulty values and three distinct distractors.');
