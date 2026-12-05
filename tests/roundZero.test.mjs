import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRoundZero, linkedContextProviders, ROUND_ZERO_CONTEXT_TARGET_CHARS } from '../src/shared/roundZero.js';
import { DebateEngine } from '../src/background/debateEngine.js';

test('round zero quotes loaded conversations once per provider and preserves the new user note', () => {
  const content = 'User:\n原問題\n\nAI:\n  code  with spaces\n第二行';
  const result = buildRoundZero([
    { ok: true, provider: 'chatgpt', content, messageCount: 2 },
    { ok: true, provider: 'chatgpt', content: 'duplicate' },
    { ok: true, provider: 'gemini', content: 'AI:\n另一份背景', messageCount: 1 },
  ], '我的補充');
  assert.equal(result.question.split(content).length - 1, 1);
  assert.ok(result.question.endsWith('我的補充'));
  assert.ok(!result.question.includes('duplicate'));
  assert.equal(result.roundZero.sources.length, 2);
  assert.equal(result.roundZero.sources[0].content, content);
  assert.equal(result.roundZero.userText, '我的補充');

  const engine = new DebateEngine(['chatgpt', 'gemini']);
  const jobs = engine.start(result.question, { roundZero: result.roundZero });
  for (const job of jobs) assert.equal(job.prompt.split(content).length - 1, 1);
  result.roundZero.sources[0].content = 'mutated';
  assert.equal(engine.snapshot().roundZero.sources[0].content, content);
  assert.equal(DebateEngine.restore(engine.snapshot()).snapshot().roundZero.sources[0].content, content);
});

test('only explicitly chosen participating tabs supply context', () => {
  assert.deepEqual(linkedContextProviders(['chatgpt', 'gemini', 'chatgpt'], { chatgpt: 7, grok: 9 }), ['chatgpt']);
  assert.deepEqual(linkedContextProviders(['chatgpt'], {}), []);
  assert.deepEqual(linkedContextProviders(['chatgpt'], { chatgpt: null }), ['chatgpt'], 'invalid explicit choices must be rejected by the reader, never silently dropped');
});

test('empty new tabs preserve ordinary questions, and a loaded conversation can start without a new note', () => {
  assert.deepEqual(buildRoundZero([{ ok: true, provider: 'chatgpt', content: '', empty: true }], '這次問題'),
    { question: '這次問題', roundZero: null });
  assert.throws(() => buildRoundZero([], ''), /請輸入本次問題/);
  assert.ok(buildRoundZero([{ ok: true, provider: 'chatgpt', content: '舊對話' }], '').question.includes('舊對話'));
});

test('long raw source remains lossless while the prompt quote is bounded and the full new question survives', () => {
  const content = `AI:\n${'舊內容'.repeat(20000)}`;
  const userText = `這是完整的新問題 ${'問題'.repeat(40000)}`;
  const result = buildRoundZero([{ ok: true, provider: 'chatgpt', content, messageCount: 1 }], userText);

  assert.equal(result.roundZero.sources[0].content, content);
  assert.equal(result.roundZero.userText, userText);
  assert.ok(result.question.endsWith(userText));
  assert.ok(result.roundZero.sources[0].quote.length < content.length);
  assert.match(result.roundZero.sources[0].quote, /省略/);
});

test('round zero fairly budgets sources and keeps the latest complete messages with an omission marker', () => {
  const old = 'o'.repeat(13000);
  const recent = 'n'.repeat(13000);
  const result = buildRoundZero([
    { ok: true, provider: 'chatgpt', content: `User:\n${old}\n\nAI:\n${recent}`, messageCount: 2,
      messages: [{ role: 'User', text: old }, { role: 'AI', text: recent }] },
    { ok: true, provider: 'gemini', content: `User:\n${old}\n\nAI:\n${recent}`, messageCount: 2,
      messages: [{ role: 'User', text: old }, { role: 'AI', text: recent }] },
  ], '請接續');

  const [first, second] = result.roundZero.sources;
  assert.equal(first.content, `User:\n${old}\n\nAI:\n${recent}`);
  assert.ok(first.quote.includes('AI:\n' + recent));
  assert.ok(!first.quote.includes('User:\n' + old));
  assert.match(first.quote, /較舊或超限內容已省略/);
  assert.ok(first.quote.length <= 24000);
  assert.ok(second.quote.length <= 24000);
  assert.equal(first.omission.omittedMessages, 1);
  assert.equal(first.omission.omittedChars, old.length);
});

test('round zero reuses spare quote space from short conversations without changing provider order', () => {
  const long = `我${'🪸'.repeat(15500)}長來源尾端`;
  const short = '另一家只有這一段';
  const result = buildRoundZero([
    { ok: true, provider: 'chatgpt', content: long, messages: [{ role: 'AI', text: long }] },
    { ok: true, provider: 'gemini', content: short, messages: [{ role: 'AI', text: short }] },
  ], '繼續');

  const [first, second] = result.roundZero.sources;
  assert.deepEqual(result.roundZero.sources.map(source => source.provider), ['chatgpt', 'gemini']);
  assert.equal(first.omission, null);
  assert.ok(first.quote.endsWith(long));
  assert.ok(second.quote.endsWith(short));
  assert.ok(result.question.includes(long));
});

test('round zero reduces old quotes to make space for the full long user note', () => {
  const source = `${'舊'.repeat(75000)}歷史尾端`;
  const note = `${'新補充'.repeat(13000)}原話尾端`;
  const result = buildRoundZero([{ ok: true, provider: 'chatgpt', content: source }], note);

  assert.ok(result.question.length <= ROUND_ZERO_CONTEXT_TARGET_CHARS);
  assert.ok(result.question.endsWith(note));
  assert.match(result.question, /已省略[\s\S]*歷史尾端/);
  assert.equal(result.roundZero.sources[0].content, source);
});

test('source summary and references share the same prompt budget without losing raw capture metadata', () => {
  const latest = `${'歷史🪸'.repeat(15000)}來源尾端`;
  const sourceSummary = `${'總結'.repeat(45000)}長摘要原文末尾`;
  const initial = buildRoundZero([{ ok: true, provider: 'chatgpt', content: latest,
    omission: { omittedMessages: 2, omittedChars: 45, reason: 'capture-budget' } }], '補充最後要求');
  const asCapture = sources => sources.map(source => ({ ...source, ok: true, omission: source.captureOmission }));
  const updated = buildRoundZero(asCapture(initial.roundZero.sources),
    initial.roundZero.userText, { sourceSummary });

  const source = updated.roundZero.sources[0];
  assert.equal(source.content, latest);
  assert.deepEqual(source.captureOmission, { omittedMessages: 2, omittedChars: 45, reason: 'capture-budget' });
  assert.equal(source.omission.omittedMessages, 3);
  assert.ok(source.quote.isWellFormed());
  assert.ok(updated.question.length <= ROUND_ZERO_CONTEXT_TARGET_CHARS);
  assert.match(updated.question, /來源尾端[\s\S]*來源對話總結[\s\S]*已截斷[\s\S]*補充最後要求$/);
  const plain = buildRoundZero([], '', { sourceSummary });
  assert.equal(plain.roundZero, null);
  assert.ok(plain.question.length <= ROUND_ZERO_CONTEXT_TARGET_CHARS);
  assert.match(plain.question, /已截斷/);

  const noCaptureOmission = buildRoundZero([{ ok: true, provider: 'chatgpt', content: latest }], '補充');
  const recounted = buildRoundZero(asCapture(noCaptureOmission.roundZero.sources), '補充', { sourceSummary });
  assert.equal(recounted.roundZero.sources[0].captureOmission, undefined);
  assert.equal(recounted.roundZero.sources[0].omission.omittedMessages, 1);
});
