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
      else if (ch === '\\\\') escaped = true;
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

const grammar = extractArray('const grammar=');
const grammarPatterns = extractArray('const grammarPatterns=');
const reading = extractArray('const reading=');

assert.equal(grammar.length, 67, 'base grammar bank should contain 67 authored questions');
assert.equal(grammarPatterns.length, 20, 'grammar generator should contain 20 checked patterns');
assert.ok(source.includes('for(let i=0;i<grammarPatterns.length;i++)'), 'all grammar patterns must be appended');
assert.ok(source.includes('grammar.push({id:"gx"'), 'generated grammar records must be appended');
assert.equal(grammar.length + grammarPatterns.length, 87, 'active grammar bank should contain 87 questions');

assert.equal(reading.length, 10, 'active reading bank should contain 10 passages');
assert.match(source, /<span class="tag">87題<\\/span><h3>② 文法/);
assert.match(source, /<span class="tag">10題<\\/span><h3>④ 長文読解/);

const ids = new Set();
for (const [i, q] of grammar.entries()) {
  assert.ok(q.id && !ids.has(q.id), 'duplicate/missing grammar id at ' + i);
  ids.add(q.id);
  assert.ok(Array.isArray(q.options) && q.options.length === 4 && new Set(q.options).size === 4, 'grammar options must be four distinct choices: ' + q.id);
  assert.ok(q.options.includes(q.answer), 'grammar answer missing from choices: ' + q.id);
  assert.ok(String(q.explain || '').trim(), 'grammar explanation missing: ' + q.id);
}
for (const [i, q] of grammarPatterns.entries()) {
  assert.ok(Number.isInteger(q.topic) && q.topic >= 0 && q.topic < 19, 'invalid grammar topic in pattern ' + i);
  assert.ok(Array.isArray(q.opts) && q.opts.length === 4, 'pattern must have four choices: ' + i);
  assert.ok(q.opts.includes(q.ans), 'pattern answer missing from choices: ' + i);
  assert.ok(String(q.exp || '').trim(), 'pattern explanation missing: ' + i);
}
for (const [i, q] of reading.entries()) {
  assert.ok(q.id && !ids.has(q.id), 'duplicate/missing reading id at ' + i);
  ids.add(q.id);
  assert.ok(String(q.passage || '').trim(), 'reading passage missing: ' + q.id);
  assert.ok(Array.isArray(q.options) && q.options.length === 4 && new Set(q.options).size === 4, 'reading options must be four distinct choices: ' + q.id);
  assert.ok(q.options.includes(q.answer), 'reading answer missing from choices: ' + q.id);
  assert.ok(String(q.explain || '').trim(), 'reading explanation missing: ' + q.id);
}
console.log('PASS English core bank counts and structure: 87 grammar questions (67 base + 20 generated), 10 reading passages.');
