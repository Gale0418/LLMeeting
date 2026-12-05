import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { meeting, rawReply, fault, originalPrompt } from './fixtures.mjs';
import { uiText } from '../../src/shared/i18n.js';
import { prepareProviderProbe, verifyProviderTabs } from './providerTabs.mjs';
import { verifyExperience } from './experienceChecks.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { values } = parseArgs({ options: {
  'playwright-module': { type: 'string' }, 'browser-cache': { type: 'string' },
  'skip-native': { type: 'boolean', default: false },
} });
// Must be set before importing/starting Playwright. This is experimental.
process.env.PW_CHROMIUM_ATTACH_TO_OTHER = '1';
if (values['browser-cache']) process.env.PLAYWRIGHT_BROWSERS_PATH = path.resolve(values['browser-cache']);
const playwright = await import(values['playwright-module']
  ? pathToFileURL(path.resolve(values['playwright-module'])).href : 'playwright');
const { chromium } = playwright;
const out = path.join(root, 'output', 'browser-acceptance', new Date().toISOString().replace(/[:.]/g, '-'));
await fs.mkdir(out, { recursive: true });
const extension = path.join(out, 'extension');
await fs.mkdir(extension);
for (const name of ['src', 'assets', '_locales']) await fs.cp(path.join(root, name), path.join(extension, name), { recursive: true });
const harness = path.join(extension, 'test-harness');
await fs.mkdir(harness);
for (const name of ['fixtures.mjs', 'archive-fixture.mjs', 'fixture-worker.mjs', 'opener.html', 'opener.mjs']) {
  await fs.copyFile(new URL(name, import.meta.url), path.join(harness, name));
}
await prepareProviderProbe(root, harness);
const manifest = JSON.parse(await fs.readFile(path.join(root, 'manifest.json'), 'utf8'));
manifest.name = 'LLMeeting — isolated UI acceptance';
manifest.background = { service_worker: 'test-harness/fixture-worker.mjs', type: 'module' };
await fs.writeFile(path.join(extension, 'manifest.json'), JSON.stringify(manifest, null, 2));
const report = {
  startedAt: new Date().toISOString(), isolation: { profile: path.join(out, 'profile'),
    copiedFrom: ['manifest.json', 'src', 'assets', '_locales'], personalChromeAttached: false,
    backend: 'test-only MV3 service-worker fixture; production renderer and Chrome storage/events',
    realProvidersContacted: false },
  executable: chromium.executablePath(), standalone: { status: 'not-run' }, native: { status: 'not-run' },
  pageErrors: [], blockedNetwork: [],
};
let context;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function eventually(check, label, timeout = 8000) {
  const deadline = Date.now() + timeout;
  let last;
  while (Date.now() < deadline) {
    try { await check(); return; } catch (error) { last = error; }
    await sleep(80);
  }
  throw new Error(`${label}: ${last?.message || 'timed out'}`);
}
const lang = { en: 'en', ja: 'ja', zh_TW: 'zh-Hant-TW' };
async function switchLocale(settings, panel, locale) {
  await settings.selectOption('#languageSelect', locale);
  await panel.waitForFunction(expected => document.documentElement.lang === expected, lang[locale]);
}
async function inspectUi(panel, locale, scenario) {
  assert.equal(await panel.locator('.topbar').evaluate(el => el.classList.contains('is-fault-paused')), scenario === 'fault');
  const health = await panel.locator('#sessionHealth').innerText();
  assert.ok(health.includes(uiText('本場健康摘要', locale)));
  assert.ok(health.includes(uiText('已離席', locale)), 'departed provider remains visible');
  assert.ok(health.includes(uiText(scenario === 'fault' ? '已暫停，請先處理故障' : '討論進行中', locale)));
  const history = panel.locator('.health-history');
  if (!(await history.evaluate(el => el.open))) {
    await history.locator('summary').focus();
    await history.locator('summary').press('Enter');
  }
  assert.ok((await history.innerText()).includes(uiText('已手動補入', locale)));
  assert.ok((await history.innerText()).includes(uiText('已記錄故障', locale)));
  assert.ok((await history.innerText()).includes(uiText('已離席', locale)));
  if (locale === 'en') assert.doesNotMatch(await panel.locator('#sessionHealth').innerText(), /\p{Script=Han}/u);
  assert.equal(await panel.locator('.health-technical').getAttribute('open'), null);
  assert.ok(!(await history.innerText()).includes('Synthetic private raw fault'));
  assert.ok((await panel.locator('#diagnosticsOutput').textContent()).includes('Synthetic private raw fault'));
  assert.equal(await panel.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'page overflow');
  const result = await panel.evaluate(() => ({
    status: document.querySelector('#statusText').textContent,
    progress: document.querySelector('#progressContainer').getAttribute('aria-valuetext'),
    meta: [...document.querySelectorAll('.bubble-meta')].map(el => el.textContent),
    loading: [...document.querySelectorAll('.loading-dots')].map(el => el.textContent),
    notice: document.querySelector('#replyRecoveryNotice').textContent,
    transcript: document.querySelector('#chatTranscript').textContent,
  }));
  if (locale === 'en') {
    assert.doesNotMatch([result.status, result.progress, result.notice, ...result.meta, ...result.loading].join('\n'), /\p{Script=Han}/u);
    if (scenario === 'critique') {
      assert.ok(result.meta.some(text => text === 'ChatGPT is reviewing'));
      assert.ok(result.loading.some(text => text.startsWith('Writing peer reviews')));
    }
    if (scenario === 'fault') {
      const promptField = panel.locator('.original-prompt');
      assert.equal(await promptField.inputValue(), originalPrompt, 'raw original prompt changed with locale');
      const copyButton = panel.locator('[data-copy-prompt-provider="chatgpt"]');
      assert.equal(await copyButton.innerText(), uiText('複製原提示', locale));
      assert.ok(result.transcript.includes('Collecting AI Responses: provider readiness timeout'));
      assert.doesNotMatch(result.transcript, /這位裁判未能完成總結|收集 AI 回覆/);
    }
  } else if (locale === 'ja') {
    assert.doesNotMatch([...result.meta, ...result.loading, result.notice].join('\n'), /評析中|撰寫互評中|彙整精華中|總結未完成|流程已暫停/);
  }
  if (scenario !== 'first-round') assert.ok(result.transcript.includes(rawReply.split('\n')[0]), 'AI fixture text changed');
  return result;
}
async function verifyBreathingEndpoints(panel, fault) {
  await panel.bringToFront();
  const samples = await panel.evaluate(() => {
    const shell = document.querySelector('.shell');
    const original = shell.dataset.weekdayTheme;
    const reference = document.createElement('span');
    shell.appendChild(reference);
    const nodes = [...document.querySelectorAll('.brand-row :is(h1,.plan-badge,.version-badge), #statusText')];
    const animations = nodes.flatMap(node => node.getAnimations());
    const saved = animations.map(animation => ({animation, time:animation.currentTime, state:animation.playState}));
    try {
      animations.forEach(animation => animation.pause());
      return ['white','red','orange','yellow','green','blue','purple'].map(theme => {
        shell.dataset.weekdayTheme = theme;
        reference.style.color = 'var(--rain-color)';
        const rain = getComputedStyle(reference).color;
        const phases = [0, .5].map(progress => {
          animations.forEach(animation => {
            const timing = animation.effect.getTiming();
            // The badges have negative delays; sample the same effect phase explicitly.
            animation.currentTime = timing.delay + Number(timing.duration) * (1 + progress);
          });
          return nodes.map(node => {
            const style = getComputedStyle(node);
            return {text:style.textShadow, box:style.boxShadow, color:style.color,
              outline:style.webkitTextStrokeColor, border:style.borderTopColor, opacity:style.opacity};
          });
        });
        return {theme,rain,phases,header:getComputedStyle(document.querySelector('.topbar')).backgroundColor};
      });
    } finally {
      reference.remove();
      shell.dataset.weekdayTheme = original;
      for (const {animation,time,state} of saved) {
        animation.currentTime = time;
        if (state === 'running') animation.play();
      }
    }
  });
  for (const {theme,rain,phases,header} of samples) {
    const [dim,bright] = phases;
    for (let index=0; index<4; index++) {
      assert.notEqual(dim[index].text,bright[index].text, `actual text breathing/${fault}/${theme}/${index}`);
      assert.equal(dim[index].opacity,bright[index].opacity, 'text opacity must remain stable');
      assert.equal(dim[index].color,bright[index].color, 'text fill must remain stable');
      if (index<3) assert.equal(dim[index].outline,rain, 'outline must follow rain');
      if (index===1 || index===2) {
        assert.equal(dim[index].border,rain, 'badge border must follow rain');
        assert.notEqual(dim[index].box,bright[index].box, 'actual badge halo breathing');
      }
    }
    assert.equal(dim[3].color,rain, 'status must follow rain');
    if (fault) assert.equal(header,'rgb(100, 31, 41)', 'fault header must stay red');
  }
  return {scenario:`seven-palette-actual-breathing-${fault?'fault':'normal'}`,status:'pass',samples};
}
async function exercise(panel, settings, control, label) {
  const checks = [];
  checks.push(...await verifyExperience({panel, settings, control, eventually, uiText}));
  await panel.bringToFront();
  await panel.emulateMedia({ reducedMotion: 'no-preference' });
  await eventually(async () => assert.equal(await panel.locator('.brand-row h1').evaluate(el => getComputedStyle(el).animationName), 'brandBreath'), 'brand breathing light');
  const brandNames = await panel.locator('.brand-row :is(h1,.plan-badge,.version-badge)').evaluateAll(nodes => nodes.map(el => getComputedStyle(el).animationName));
  assert.deepEqual(brandNames, ['brandBreath','brandBreath, badgeBorderBreath','brandBreath, badgeBorderBreath']);
  assert.equal(await panel.locator('#statusText').evaluate(el => getComputedStyle(el).animationName), 'brandBreath');
  const brandPalettes = await panel.evaluate(() => {
    const shell = document.querySelector('.shell');
    const original = shell.dataset.weekdayTheme;
    const reference = document.createElement('span');
    shell.appendChild(reference);
    try {
      return ['white','red','orange','yellow','green','blue','purple'].map(theme => {
        shell.dataset.weekdayTheme = theme;
        reference.style.color = 'hsl(var(--circuit-hue) 85% 82%)';
        const expectedText = getComputedStyle(reference).color;
        reference.style.color = 'var(--rain-color)';
        const expectedBorder = getComputedStyle(reference).color;
        return {theme,expectedText,expectedBorder,
          labels:[...document.querySelectorAll('.brand-row :is(h1,.plan-badge,.version-badge)')].map(el => getComputedStyle(el).color),
          borders:[...document.querySelectorAll('.brand-row :is(.plan-badge,.version-badge)')].map(el => getComputedStyle(el).borderTopColor),
          outlines:[...document.querySelectorAll('.brand-row :is(h1,.plan-badge,.version-badge)')].map(el => getComputedStyle(el).webkitTextStrokeColor),
          status:getComputedStyle(document.querySelector('#statusText')).color};
      });
    } finally { reference.remove(); shell.dataset.weekdayTheme = original; }
  });
  for (const palette of brandPalettes) {
    assert.deepEqual(palette.labels, Array(3).fill(palette.expectedText), `brand text color/${palette.theme}`);
    assert.deepEqual(palette.borders, Array(2).fill(palette.expectedBorder), `brand border color/${palette.theme}`);
    assert.deepEqual(palette.outlines, Array(3).fill(palette.expectedBorder), `rain text outline/${palette.theme}`);
    assert.equal(palette.status, palette.expectedBorder, `rain status color/${palette.theme}`);
  }
  assert.equal(new Set(brandPalettes.map(palette => palette.labels[0])).size, 7);
  checks.push({scenario:'seven-brand-text-and-border-palettes',status:'pass'});
  checks.push(await verifyBreathingEndpoints(panel, false));
  await panel.emulateMedia({ reducedMotion: 'reduce' });
  assert.equal(await panel.locator('.brand-row h1').evaluate(el => getComputedStyle(el).animationName), 'none');
  assert.equal(await panel.locator('#statusText').evaluate(el => getComputedStyle(el).animationName), 'none');
  await panel.emulateMedia({ reducedMotion: 'no-preference' });
  await panel.locator('.topbar').screenshot({path:path.join(out,`${label}-brand-palette.png`)});
  checks.push({scenario:'brand-glow-and-reduced-motion',status:'pass'});
  if (label === 'standalone-480') {
    const longHistory = structuredClone(meeting('critique'));
    const historyProviders = ['chatgpt', 'gemini', 'grok'];
    longHistory.activeProviders = historyProviders;
    longHistory.departedProviders = [];
    longHistory.busy = false;
    longHistory.status = 'ready';
    longHistory.phase = 'waiting_for_user';
    longHistory.currentCritiqueRound = 18;
    longHistory.manualReplySlots = [];
    longHistory.transcript.answers = Object.fromEntries(historyProviders.map(provider => [
      provider, `Opening answer from ${provider}.`,
    ]));
    longHistory.transcript.critiqueRounds = Array.from({ length: 18 }, (_, index) =>
      Object.fromEntries(historyProviders.map(provider => [provider,
        `Round ${index + 1} from ${provider}: ${'A compact synthetic paragraph preserves realistic long-history markup. '.repeat(2)}`,
      ])));
    longHistory.transcript.originalQuestion = '[fixture:long-history] Compact multi-round regression';
    await control({ type: 'test:transcriptState', state: longHistory });
    await eventually(async () => assert.ok((await panel.locator('#chatTranscript').textContent()).includes('Round 18 from grok')),
      'long multi-round transcript rendered');
    await panel.locator('#chatTranscript').evaluate(async transcript => {
      await document.fonts.ready;
      await Promise.all(transcript.getAnimations({ subtree: true })
        .filter(animation => animation.animationName === 'bubbleAppear')
        .map(animation => animation.finished));
    });

    const before = await panel.evaluate(() => {
      const transcript = document.querySelector('#chatTranscript');
      const bubbles = transcript.querySelectorAll('.bubble-group');
      const anchor = bubbles[Math.min(8, bubbles.length - 1)];
      window.__longHistoryAnchor = anchor;
      const containerTop = transcript.getBoundingClientRect().top;
      transcript.scrollTop = Math.max(0, transcript.scrollTop + anchor.getBoundingClientRect().top - containerTop - 80);
      return { htmlLength: transcript.innerHTML.length,
        anchorTop: anchor.getBoundingClientRect().top - transcript.getBoundingClientRect().top };
    });
    await panel.evaluate(() => {
      const descriptor = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');
      window.__transcriptParseMeasure = { descriptor, codeUnits: 0, assignments: 0 };
      Object.defineProperty(Element.prototype, 'innerHTML', { ...descriptor,
        set(value) {
          if (this instanceof HTMLTemplateElement) {
            window.__transcriptParseMeasure.codeUnits += String(value).length;
            window.__transcriptParseMeasure.assignments += 1;
          }
          return descriptor.set.call(this, value);
        },
      });
    });
    const longSummary = `A deliberately long synthetic final summary. ${'This paragraph arrived after the completed multi-round discussion. '.repeat(80)}SUMMARY_EXACT_TAIL <script>must remain text</script>`;
    const completed = { ...longHistory, busy: false, status: 'done', phase: 'summary', summary: longSummary,
      summaries: { chatgpt: longSummary }, summaryProvider: 'chatgpt', currentCritiqueRound: 18 };
    try {
      await control({ type: 'test:transcriptState', state: completed });
      await eventually(async () => assert.ok((await panel.locator('#chatTranscript').textContent()).includes('SUMMARY_EXACT_TAIL')),
        'long summary appended');
      const after = await panel.evaluate(() => {
        const transcript = document.querySelector('#chatTranscript');
        const measure = { ...window.__transcriptParseMeasure };
        Object.defineProperty(Element.prototype, 'innerHTML', measure.descriptor);
        const summary = [...transcript.querySelectorAll('.bubble-group.summary .bubble-content')].at(-1);
        return { codeUnits: measure.codeUnits, assignments: measure.assignments,
          tail: transcript.textContent.includes('SUMMARY_EXACT_TAIL'), escapedScript: summary?.textContent.includes('<script>must remain text</script>'),
          parsedScript: Boolean(transcript.querySelector('script')), anchorPresent: transcript.contains(window.__longHistoryAnchor),
          anchorTop: window.__longHistoryAnchor.getBoundingClientRect().top - transcript.getBoundingClientRect().top };
      });
      assert.ok(after.tail, 'final summary tail is present');
      assert.equal(after.escapedScript, true, 'summary HTML-like text remains literal content');
      assert.equal(after.parsedScript, false, 'summary did not create a script element');
      assert.equal(after.anchorPresent, true, 'prior reading anchor DOM node was retained');
      assert.ok(after.codeUnits < before.htmlLength * 0.4,
        `summary transition parsed ${after.codeUnits} code units for ${before.htmlLength} existing HTML units`);
      assert.ok(Math.abs(after.anchorTop - before.anchorTop) <= 1,
        `reader position shifted from ${before.anchorTop} to ${after.anchorTop} within the transcript`);
      checks.push({ scenario: 'long-history-summary-incremental-render', status: 'pass',
        historyHtmlCodeUnits: before.htmlLength, parsedCodeUnits: after.codeUnits,
        templateAssignments: after.assignments, retainedReadingPosition: true });
    } finally {
      await panel.evaluate(() => {
        const measure = window.__transcriptParseMeasure;
        if (measure) Object.defineProperty(Element.prototype, 'innerHTML', measure.descriptor);
        delete window.__transcriptParseMeasure;
      });
    }
  }
  await control({ type: 'test:scenario', scenario: 'setup' });
  await panel.locator('[data-provider-toggle="meta"]').waitFor();
  const enabledIds = await panel.locator('[data-provider-toggle][aria-pressed="true"]').evaluateAll(nodes => nodes.map(n => n.dataset.providerToggle));
  for (const id of enabledIds) await panel.locator(`[data-provider-toggle="${id}"]`).click();
  const order = ['meta', 'grok', 'chatgpt', 'claude', 'gemini'];
  const personaDraft = 'Synthetic persona draft 保留';
  await panel.locator('.settings-panel').evaluate(el => { el.open = true; });
  await panel.locator('#theaterSettings').evaluate(el => { el.hidden = false; el.style.display = 'block'; });
  await panel.locator('#personaMeta').fill(personaDraft);
  for (const id of order) await panel.locator(`[data-provider-toggle="${id}"]`).click();
  const readOrder = () => panel.evaluate(() => ({
    cards: [...document.querySelectorAll('.provider-console .provider-row')].map(el => el.dataset.provider),
    hooks: [...document.querySelectorAll('.hook-stack select')].map(el => el.id.slice(4).toLowerCase()),
    personas: [...document.querySelectorAll('.persona-stack textarea')].map(el => el.id.slice(7).toLowerCase()),
    judges: [...document.querySelector('#summaryProviderSelect').options].map(el => el.value).filter(id => id !== 'random'),
  }));
  for (const ids of Object.values(await readOrder())) assert.deepEqual(ids, order);
  assert.equal(await panel.locator('#personaMeta').inputValue(), personaDraft);
  assert.equal(await panel.evaluate(() => document.activeElement.dataset.providerToggle), 'gemini');
  await eventually(async () => {
    const stored = await panel.evaluate(() => chrome.storage.local.get('aiDebate.providerSelection.v2'));
    assert.deepEqual(stored['aiDebate.providerSelection.v2'], order);
  }, 'saved activation order');
  await panel.reload();
  await eventually(async () => { for (const ids of Object.values(await readOrder())) assert.deepEqual(ids, order); }, 'reloaded activation order');
  await control({ type: 'test:scenario', scenario: 'critique', activeProviders: order });
  await eventually(async () => {
    const ids = await panel.locator('.bubble-group.assistant').evaluateAll(nodes => nodes.map(n =>
      ['meta','grok','chatgpt','claude','gemini'].find(id => n.classList.contains(id))));
    assert.deepEqual(ids.slice(0, 5), order);
    assert.deepEqual(ids.slice(5), order.filter(id => id !== 'claude'));
  }, 'discussion provider order');
  checks.push({scenario:'activation-order-cards-hooks-personas-focus-reload-discussion',status:'pass'});
  for (const scenario of ['first-round', 'critique', 'summary', 'fault']) {
    await control({ type: 'test:scenario', scenario });
    await panel.getByText(`[fixture:${scenario}] Public synthetic question`, { exact: true }).waitFor();
    if (scenario === 'fault') checks.push(await verifyBreathingEndpoints(panel, true));
    for (const locale of ['zh_TW', 'en', 'ja', 'zh_TW', 'ja', 'en']) {
      await switchLocale(settings, panel, locale);
      await eventually(() => inspectUi(panel, locale, scenario), `${label}/${scenario}/${locale}`);
      checks.push({ scenario, locale, status: 'pass' });
      if (locale === 'en' && ['critique', 'fault'].includes(scenario)) {
        const focus = panel.locator(scenario === 'critique' ? '.bubble-group.assistant.loading' : '.bubble-group.summary').last();
        await focus.scrollIntoViewIfNeeded();
        await panel.screenshot({ path: path.join(out, `${label}-${scenario}-en.png`) });
      }
    }
  }
  const repair = panel.locator('[data-repair-provider="chatgpt"][data-repair-phase="summary"]');
  await panel.reload();
  await panel.getByText('[fixture:fault] Public synthetic question', {exact:true}).waitFor();
  await panel.locator('[data-copy-prompt-provider="chatgpt"]').click();
  await eventually(async () => {
    const text = await panel.locator('[data-copy-prompt-status]').innerText();
    assert.equal(text, uiText('原提示已複製','en'));
  }, 'copy original success');
  // Windows clipboard exposes CRLF; verify text without treating OS newline conversion as data loss.
  assert.equal((await panel.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g,'\n'), originalPrompt);
  await panel.evaluate(() => {
    window.savedClipboardWrite = navigator.clipboard.writeText.bind(navigator.clipboard);
    navigator.clipboard.writeText = async () => { throw new Error('Synthetic clipboard denial'); };
  });
  await panel.locator('[data-copy-prompt-provider="chatgpt"]').click();
  await eventually(async () => assert.equal(await panel.locator('[data-copy-prompt-status]').innerText(), uiText('無法自動複製，請在下方選取原提示後手動複製。','en')), 'manual copy fallback');
  const promptText = panel.locator('.original-prompt');
  assert.equal(await promptText.inputValue(), originalPrompt);
  assert.deepEqual(await promptText.evaluate(el => [el.selectionStart, el.selectionEnd]), [0, originalPrompt.length]);
  for (const locale of ['ja','zh_TW','en']) {
    await switchLocale(settings,panel,locale);
    assert.equal(await promptText.inputValue(), originalPrompt);
    assert.equal(await panel.locator('.recovery-prompt details').evaluate(el => el.open), true);
  }
  await panel.evaluate(() => { navigator.clipboard.writeText = window.savedClipboardWrite; delete window.savedClipboardWrite; });
  checks.push({scenario:'original-prompt-copy-reload-fallback-locales',status:'pass'});
  await repair.click();
  const editor = panel.locator('#manualReplyEditor');
  const input = panel.locator('#manualReplyInput');
  await editor.waitFor({ state: 'visible' });
  await panel.locator('#saveManualReplyBtn').click();
  await eventually(async () => assert.match(await panel.locator('#manualReplyStatus').innerText(), /1.*250,000/), 'empty repair validation');
  const draft = 'Synthetic manual reply 保留草稿 <script>literal</script>';
  await input.fill(draft);
  for (const locale of ['ja', 'zh_TW', 'en']) {
    await switchLocale(settings, panel, locale);
    assert.equal(await input.inputValue(), draft);
    assert.equal(await editor.isVisible(), true);
    const title = await panel.locator('#manualReplyTarget').innerText();
    if (locale === 'en') assert.doesNotMatch(title, /總結|補回覆/);
    checks.push({ scenario: 'repair-draft-preservation', locale, status: 'pass' });
  }
  // Failure acknowledgement is synthetic. It must retain the user's draft.
  await control({ type: 'test:scenario', scenario: 'fault', rejectRepair: true });
  await panel.locator('#saveManualReplyBtn').click();
  await eventually(async () => assert.match(await panel.locator('#manualReplyStatus').innerText(), /kept|preserved|saved/i), 'repair failure acknowledgement');
  assert.equal(await input.inputValue(), draft);
  assert.equal(await editor.isVisible(), true);
  for (const locale of ['ja', 'zh_TW', 'en']) {
    await switchLocale(settings, panel, locale);
    const message = await panel.locator('#manualReplyStatus').innerText();
    assert.equal(message, `${uiText('補入失敗，貼上的內容已保留。', locale)} ${uiText('貼上的內容已保留。', locale)}`);
    if (locale === 'en') assert.doesNotMatch(message, /\p{Script=Han}/u);
    if (locale === 'ja') assert.doesNotMatch(message, /補入失敗|貼上的內容已保留/);
    assert.equal(await input.inputValue(), draft);
    checks.push({ scenario: 'repair-error-language-switch', locale, status: 'pass' });
  }
  await panel.locator('#cancelManualReplyBtn').click();
  await control({ type: 'test:scenario', scenario: 'fault' });
  await repair.click();
  await input.fill(draft);
  // The editor's target still has the original question; a saved/restored copy
  // may have shorter display text while retaining the same meeting and fault.
  await control({ type: 'test:compactQuestion' });
  assert.equal(await input.inputValue(), draft);
  await panel.locator('#saveManualReplyBtn').click();
  await editor.waitFor({ state: 'hidden' });
  assert.equal(await panel.locator('.topbar').evaluate(el => el.classList.contains('is-fault-paused')), false);
  const disclosure = panel.locator('details.reply-recovery').filter({ hasText: fault });
  await disclosure.locator('summary').click();
  assert.ok((await disclosure.innerText()).includes(fault), 'original fault was translated/changed');
  assert.ok((await panel.locator('#chatTranscript').innerText()).includes(draft));
  const saved = await control({ type: 'test:inspect' });
  assert.equal(saved.state.summary, draft);
  checks.push({ scenario: 'repair-after-question-compaction', status: 'pass' });
  checks.push({ scenario: 'repair-failure-success-and-original-disclosure', status: 'pass' });
  await disclosure.scrollIntoViewIfNeeded();
  await panel.screenshot({ path: path.join(out, `${label}-repair-en.png`), fullPage: false });
  await panel.locator('#sessionHealth').scrollIntoViewIfNeeded();
  await panel.evaluate(() => window.scrollBy(0, -document.querySelector('header').getBoundingClientRect().height - 12));
  await panel.screenshot({ path: path.join(out, `${label}-health-en.png`) });
  if (label === 'native') {
    await control({ type: 'test:scenario', scenario: 'live-actions' });
    await panel.getByText('[fixture:live-actions] Public synthetic question', { exact: true }).waitFor();
    const leave = panel.locator('[data-depart-provider="gemini"][data-depart-phase="first-round"]');
    assert.equal(await leave.isEnabled(), true);
    await leave.click();
    await leave.waitFor({ state: 'detached' });
    assert.equal(await panel.locator('.bubble-group.assistant.gemini.loading').count(), 0);
    const edit = panel.locator('[data-repair-provider="chatgpt"][data-repair-phase="first-round"]');
    await edit.click();
    await editor.waitFor({ state: 'visible' });
    assert.equal(await input.inputValue(), rawReply);
    const paragraph = '長回覆續段 🌊 '.repeat(40).trimEnd();
    const complete = `${rawReply}\n\n${`${paragraph}\n\n`.repeat(120)}The complete ending.`;
    assert.ok(complete.length > 12_000);
    // Inject the complete clipboard payload at once so the test exercise is
    // about the editor and storage, independent of Playwright's fill operation.
    await input.evaluate((element, content) => {
      element.value = content;
      element.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertFromPaste' }));
    }, complete);
    assert.equal(await input.inputValue(), complete);
    const saveEdit = panel.locator('#saveManualReplyBtn');
    await saveEdit.click();
    await panel.getByText(uiText('回覆已套用，尚未存入本機。你可以再按一次儲存。','en'), { exact: true }).waitFor();
    assert.equal(await input.inputValue(), complete);
    await saveEdit.click();
    await editor.waitFor({ state: 'hidden' });
    const updated = await control({ type: 'test:inspect' });
    assert.ok(updated.state.departedProviders.includes('gemini'));
    assert.equal(updated.state.transcript.answers.chatgpt, complete);
    assert.equal(updated.state.busy, true);
    await eventually(async () => assert.equal(await edit.isEnabled(), true), 'completed reply stays editable after saving');
    await edit.click();
    assert.equal(await input.inputValue(), complete);
    await panel.locator('#cancelManualReplyBtn').click();
    checks.push({ scenario: 'live-departure-and-completed-reply-edit', status: 'pass', manualReplyCodeUnits: complete.length });
  }
  if (label === 'standalone-480') {
    const archiveResult = await control({ type: 'test:archiveRegression' });
    assert.equal(archiveResult.ok, true, archiveResult.error);
    assert.equal(archiveResult.details.rounds, 18);
    assert.ok(archiveResult.details.persistedBytes > 120_000, 'synthetic archive exceeds 120 KB');
    assert.equal(archiveResult.details.reopened, true);
    assert.equal(archiveResult.details.switchClearedOldEvents, true);
    assert.equal(archiveResult.details.clearRemovedStateAndEvents, true);
    await eventually(async () => assert.equal(await panel.locator('#downloadMeetingButton').isDisabled(), false),
      'archive fixture enabled meeting export');
    assert.match(await panel.locator('#chatTranscript').innerText(), /Round 18 reply for grok/);
    const downloadPromise = panel.waitForEvent('download');
    await panel.locator('#downloadMeetingButton').click();
    const download = await downloadPromise;
    assert.match(download.suggestedFilename(), /^llmeeting-meeting-.*\.json$/);
    const downloadedPath = path.join(out, download.suggestedFilename());
    await download.saveAs(downloadedPath);
    const exported = JSON.parse(await fs.readFile(downloadedPath, 'utf8'));
    assert.equal(exported.transcript.sessionId, 'isolated-archive-18-rounds');
    assert.equal(exported.transcript.critiqueRounds.length, 18);
    assert.ok(Buffer.byteLength(JSON.stringify(exported.transcript)) > 120_000);
    assert.equal(exported.status, 'done');
    assert.equal(exported.mode, 'chat');
    assert.equal(exported.completeness.providerEventsComplete, true);
    assert.equal(exported.providerEvents.length, 18 * 5 * 2);
    assert.deepEqual(exported.providerEvents.map(event => event.sequence),
      Array.from({ length: 180 }, (_, index) => index + 1));
    for (const provider of ['chatgpt', 'gemini', 'grok', 'claude', 'meta']) {
      assert.ok(exported.providerEvents.some(event => event.provider === provider && event.stage === 'prepared'
        && event.prompt.includes(`Round 18 prompt for ${provider}`)));
      assert.ok(exported.providerEvents.some(event => event.provider === provider && event.stage === 'received'
        && event.response === exported.transcript.critiqueRounds[17][provider]));
      assert.ok(exported.transcript.answers[provider].includes(`Final response for ${provider}`));
    }
    assert.ok((await fs.readFile(downloadedPath)).includes(Buffer.from('合成提示')),
      'download JSON is UTF-8 encoded');
    checks.push({ scenario: 'indexeddb-18-round-reopen-switch-clear-and-sidebar-utf8-download',
      status: 'pass', persistedBytes: archiveResult.details.persistedBytes,
      events: exported.providerEvents.length, downloadedFile: download.suggestedFilename() });
  }
  return checks;
}
try {
  context = await chromium.launchPersistentContext(report.isolation.profile, {
    channel: 'chromium', headless: false, viewport: null,
    args: ['--window-size=1280,1000', `--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
  });
  report.browserVersion = context.browser()?.version();
  await context.route(/^https?:\/\//, route => {
    report.blockedNetwork.push(new URL(route.request().url()).origin);
    return route.abort('blockedbyclient');
  });
  context.on('page', page => page.on('pageerror', error => report.pageErrors.push(error.message)));
  const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
  const id = new URL(worker.url()).host;
  report.extensionId = id;
  const base = `chrome-extension://${id}`;
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const opener = await context.newPage();
  await opener.goto(`${base}/test-harness/opener.html`);
  const control = message => opener.evaluate(payload => chrome.runtime.sendMessage(payload), message);
  await control({ type: 'aiDebate:getState' });
  report.providerTabs = { status: 'pass', ...await verifyProviderTabs({ context, opener, base }) };
  const settings = await context.newPage();
  await settings.goto(`${base}/src/options/index.html`);
  const sunday = await context.newPage();
  await sunday.setViewportSize({width:480,height:900});
  await sunday.addInitScript(() => {
    const OriginalDate = Date;
    const originalRandom = Math.random;
    window.Date = class extends OriginalDate { getDay() { return 0; } };
    Math.random = () => window.fixtureRandomValue ?? originalRandom();
  });
  await sunday.goto(`${base}/src/sidepanel/index.html`);
  await sunday.bringToFront();
  await sunday.emulateMedia({ reducedMotion: 'no-preference' });
  await sunday.waitForFunction(() => document.querySelector('.shell')?.dataset.circuitMotion === 'on' && !document.hidden);
  const sundayColors = await sunday.evaluate(() => {
    const colors = [];
    try {
      for (let i = 0; i < 7; i++) {
        window.fixtureRandomValue = (i + .5) / 7;
        document.querySelector('.circuit-head').dispatchEvent(new AnimationEvent('animationend', {animationName:'circuitHead',bubbles:true}));
        colors.push(document.querySelector('.shell').dataset.weekdayTheme);
      }
      return colors;
    } finally { delete window.fixtureRandomValue; }
  });
  assert.deepEqual(sundayColors, ['white','red','orange','yellow','green','blue','purple']);
  report.sunday = {status:'pass',colors:sundayColors,method:'isolated page day override and actual production wave listeners'};
  await sunday.screenshot({path:path.join(out,'sunday-brand-rainbow.png')});
  await sunday.close();
  const page = await context.newPage();
  await page.goto(`${base}/src/sidepanel/index.html`);
  try {
    report.standalone = { status: 'running', kind: 'ordinary extension tab, not docked side panel', checks: [] };
    for (const width of [320, 480]) {
      await page.setViewportSize({ width, height: 900 });
      report.standalone.checks.push(...await exercise(page, settings, control, `standalone-${width}`));
    }
    report.standalone.status = 'pass';
  } catch (error) {
    report.standalone.status = 'fail'; report.standalone.error = error.stack;
    await page.screenshot({ path: path.join(out, 'standalone-failure.png') }).catch(() => {});
  }
  await page.close();
  if (!values['skip-native']) {
    report.native = { status: 'running', method: 'PW_CHROMIUM_ATTACH_TO_OTHER=1 + test-only user-gesture opener' };
    try {
      const windowSession = await context.newCDPSession(opener);
      const { windowId } = await windowSession.send('Browser.getWindowForTarget');
      await windowSession.send('Browser.setWindowBounds', { windowId, bounds: { width: 1280, height: 1000 } });
      await windowSession.detach();
      const attached = context.waitForEvent('page', { predicate: p => p.url().startsWith(`${base}/src/sidepanel/`), timeout: 12000 });
      // Mark rejection handled even if opening fails before the page appears.
      attached.catch(() => {});
      await opener.bringToFront();
      await opener.locator('#openPanel').click();
      await opener.locator('#result').filter({ hasText: 'ok' }).waitFor();
      const opened = JSON.parse(await opener.locator('#result').innerText());
      assert.equal(opened.ok, true, opened.error);
      const native = await attached;
      const nativeSession = await context.newCDPSession(native);
      await nativeSession.send('Emulation.clearDeviceMetricsOverride');
      const { targetInfo } = await nativeSession.send('Target.getTargetInfo');
      report.native.targetType = targetInfo.type;
      await nativeSession.detach();
      await native.waitForFunction(() => innerWidth >= 200 && innerHeight > 0, null, { timeout: 12000 });
      const tabs = await opener.evaluate(() => chrome.tabs.query({}));
      assert.equal(tabs.some(tab => tab.url === native.url()), false, 'side-panel URL appeared as an ordinary tab');
      report.native.ordinaryTab = false;
      report.native.viewport = await native.evaluate(() => ({ width: innerWidth, height: innerHeight }));
      assert.ok(report.native.viewport.width >= 200 && report.native.viewport.width <= 600,
        'native viewport is not a realistic docked-panel width');
      report.native.checks = await exercise(native, settings, control, 'native');
      await native.close();
      const reopenedPage = context.waitForEvent('page', { predicate: p => p.url().startsWith(`${base}/src/sidepanel/`), timeout: 12000 });
      reopenedPage.catch(() => {});
      await opener.bringToFront();
      await opener.locator('#openPanel').click();
      const reopened = await reopenedPage;
      const reopenedSession = await context.newCDPSession(reopened);
      await reopenedSession.send('Emulation.clearDeviceMetricsOverride');
      await reopenedSession.detach();
      await reopened.waitForFunction(() => innerWidth >= 200 && innerHeight > 0);
      await eventually(async () => assert.deepEqual(await reopened.locator('.provider-console .provider-row').evaluateAll(nodes => nodes.map(n => n.dataset.provider)),
        ['meta','grok','chatgpt','claude','gemini']), 'native close and reopen activation order');
      report.native.checks.push({scenario:'actual-native-panel-close-reopen-order',status:'pass'});
      await reopened.screenshot({path:path.join(out,'native-reopened-brand.png')});
      report.native.status = 'pass';
    } catch (error) { report.native.status = 'fail'; report.native.error = error.stack; }
  } else report.native = { status: 'skipped' };
} catch (error) {
  report.setupError = error.stack;
} finally {
  try { await context?.close(); }
  catch (error) { report.cleanupError = error.stack || String(error); }
  report.finishedAt = new Date().toISOString();
  report.status = !report.setupError && !report.cleanupError && report.standalone.status === 'pass'
    && ['pass', 'skipped'].includes(report.native.status) && report.pageErrors.length === 0 ? 'pass' : 'fail';
  await fs.writeFile(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ output: out, standalone: report.standalone.status, native: report.native.status,
    setupError: report.setupError, cleanupError: report.cleanupError,
    standaloneError: report.standalone.error, nativeError: report.native.error }, null, 2));
}
if (report.status !== 'pass') process.exitCode = 1;
