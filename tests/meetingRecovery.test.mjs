import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { DebateEngine } from "../src/background/debateEngine.js";
import { isRecoverableReply, MANUAL_REPLY_LIMIT_MESSAGE, MAX_MANUAL_REPLY_CHARS, pendingReplyRepairs } from "../src/shared/meetingRecovery.js";
import { buildMeetingExport } from "../src/background/meetingArchive.js";
import { PROVIDERS, isProviderId, normalizeProviderIds, providerLabel } from "../src/shared/providers.js";
import { shouldShowChatControls } from "../src/sidepanel/modeRules.js";
import { boundRecoveryPrompts, forgetRecoveryPrompt } from "../src/shared/recoveryPrompts.js";
import { isSessionExpired, recoverSession, SESSION_RETENTION_MS } from "../src/background/sessionRecovery.js";
import { createStateStorageQueue } from "../src/background/statePersistence.js";

test("departure resolves every fault slot for only that provider without deleting history", () => {
  const state = {departedProviders: ["grok"], transcript: {answers: {grok: "[錯誤：額度用完]", meta: "[錯誤：寫入失敗]"},
    critiqueRounds: [{grok: "[錯誤：等待回覆逾時]"}]}, summaries: {grok: "[服務狀態：額度用完]"}};
  assert.deepEqual(pendingReplyRepairs(state).map(p => p.provider), ["meta"]);
  assert.equal(state.transcript.answers.grok, "[錯誤：額度用完]");
  const restored = {...state, departedProviders: [], transcript: {...state.transcript, departedProviders: ["grok"]}};
  assert.deepEqual(pendingReplyRepairs(restored).map(p => p.provider), ["meta"]);
});

function failedMeeting(round = 7) {
  const engine = new DebateEngine(["chatgpt", "grok"], "chatgpt", 1, { openEnded: true });
  engine.start("原本的題目");
  engine.recordAnswer("chatgpt", "首輪 A");
  engine.recordAnswer("grok", "首輪 B");
  for (let i = 1; i <= round; i++) {
    if (i > 1) engine.addChatRound();
    engine.recordCritique("chatgpt", `GPT 第 ${i} 輪`, i);
    engine.recordCritique("grok", `Grok 第 ${i} 輪`, i);
  }
  engine.markProviderError("chatgpt", `critique-${round}`, "[送出提示] ChatGPT 未確認送出");
  return engine;
}

test("pending repairs include every fault stage and ignore quoted error text in valid replies", () => {
  const state = { transcript: { answers: { chatgpt: "無法載入這則回覆", gemini: "有人提到無法載入這則回覆，但這是有效回答。" },
    critiqueRounds: [{ grok: "[錯誤：未確認送出]" }], reveal: { reactions: { claude: "[服務狀態：讀取失敗]" } } },
    summaries: { meta: "[服務狀態：未取得總結]" }, sourceProvider: "chatgpt", sourceSummary: "[錯誤：來源失敗]" };
  assert.deepEqual(pendingReplyRepairs(state).map(({ provider, phase }) => [provider, phase]), [
    ["chatgpt", "first-round"], ["grok", "critique"], ["meta", "summary"], ["chatgpt", "source-summary"], ["claude", "reveal"],
  ]);
  assert.deepEqual(pendingReplyRepairs({ ...state, repairDiscarded: true }), []);
});

test("manual repair targets round seven and its complete text reaches the next prompt after restore", () => {
  const engine = failedMeeting();
  const before = engine.snapshot();
  const reply = "補回的完整回答\n另一段理由與最後一句。";
  engine.repairProviderReply({ provider: "chatgpt", phase: "critique-7", content: reply,
    expectedContent: before.critiqueRounds[6].chatgpt, sessionId: before.sessionId });
  const restored = DebateEngine.restore(engine.snapshot());
  const next = restored.addChatRound("接著聊");
  const jobs = restored.buildUserMessageJobs("接著聊", next);
  const peerPrompt = jobs.find(({ provider }) => provider === "grok").prompt;
  assert.ok(peerPrompt.includes("補回的完整回答") && peerPrompt.includes("另一段理由與最後一句。"));
  assert.equal(restored.snapshot().critiqueRounds[5].chatgpt, "GPT 第 6 輪");
  assert.equal(restored.snapshot().manualRepairs[0].source, "manual");
  assert.equal(restored.snapshot().errors[0].resolvedManually, true);
});

test("manual repair refuses a stale meeting, changed slot, non-error, or oversized paste without mutation", () => {
  const engine = failedMeeting();
  const original = engine.snapshot();
  const request = { provider: "chatgpt", phase: "critique-7", content: "補入",
    expectedContent: original.critiqueRounds[6].chatgpt, sessionId: original.sessionId };
  for (const override of [{ sessionId: "other" }, { phase: "critique-6" }, { expectedContent: "changed" },
    { content: "" }, { content: "a".repeat(MAX_MANUAL_REPLY_CHARS + 1) }, { content: "[錯誤：test]" }, { provider: "meta" }]) {
    assert.throws(() => engine.repairProviderReply({ ...request, ...override }));
    assert.deepEqual(engine.snapshot(), original);
  }
  engine.repairProviderReply(request);
  assert.throws(() => engine.repairProviderReply(request), /不是故障回覆/);
});

test("manual replies accept the shared 250,000 UTF-16-unit boundary and reject the next unit", () => {
  const engine = failedMeeting();
  const before = engine.snapshot();
  const content = "x".repeat(MAX_MANUAL_REPLY_CHARS);
  engine.repairProviderReply({ provider: "chatgpt", phase: "critique-7", content,
    expectedContent: before.critiqueRounds[6].chatgpt, sessionId: before.sessionId });
  assert.equal(engine.snapshot().critiqueRounds[6].chatgpt.length, 250000);

  const tooLong = failedMeeting();
  const state = tooLong.snapshot();
  assert.throws(() => tooLong.repairProviderReply({ provider: "chatgpt", phase: "critique-7",
    content: "x".repeat(MAX_MANUAL_REPLY_CHARS + 1), expectedContent: state.critiqueRounds[6].chatgpt,
    sessionId: state.sessionId }), error => error.message === MANUAL_REPLY_LIMIT_MESSAGE);
  assert.equal(tooLong.snapshot().critiqueRounds[6].chatgpt, state.critiqueRounds[6].chatgpt);
});

test("first-round manual repair supports legacy snapshots and anonymous speaker names", () => {
  const engine = new DebateEngine(["chatgpt", "grok"], "grok", 1, { summaryStrategy: "allAnonymous" });
  engine.start("test");
  engine.markProviderError("chatgpt", "first-round", "未確認送出");
  engine.recordAnswer("grok", "首輪");
  const snapshot = engine.snapshot();
  delete snapshot.sessionId;
  const restored = DebateEngine.restore(snapshot);
  restored.repairProviderReply({ provider: "chatgpt", phase: "first-round", content: "我的暱稱是：小羊\n回答已補入",
    expectedContent: snapshot.answers.chatgpt, sessionId: restored.snapshot().sessionId });
  assert.equal(restored.snapshot().answers.chatgpt, "我的暱稱是：小羊\n回答已補入");
  assert.ok(restored.snapshot().sessionId);
});

const source = await readFile("src/background/service-worker.js", "utf8");
const recoverySource = source.slice(source.indexOf("async function assertLinkedTabBindingsCurrent"), source.indexOf("function validateNextRound"));

test("automatic resume rejects cancelled tokens or a cleared pause before changing state", async () => {
  const body = source.slice(source.indexOf("async function resumeRepairedMeeting"), source.indexOf("function recordProviderResult"));
  const cancelled = () => Object.assign(new Error("cancelled"), { code: "RUN_CANCELLED" });
  const original = { status: "idle", repairPause: null };
  const context = vm.createContext({ runtimeState: original, createRunCancelledError: cancelled,
    runController: { assertCurrent() { throw cancelled(); } } });
  vm.runInContext(body, context);
  await assert.rejects(context.resumeRepairedMeeting(1), { code: "RUN_CANCELLED" });
  assert.equal(context.runtimeState, original);
  context.runController.assertCurrent = () => {};
  await assert.rejects(context.resumeRepairedMeeting(1), { code: "RUN_CANCELLED" });
  assert.equal(context.runtimeState, original);
});

test("reading state cannot overwrite a completed auto-resume with an older busy snapshot", async () => {
  const body = source.slice(source.indexOf("async function getRuntimeState"), source.indexOf("function resumeCompletedRepairIfReady"));
  let resolveEntitlements;
  let signalReadStarted;
  const readStarted = new Promise((resolve) => { signalReadStarted = resolve; });
  const context = vm.createContext({ runtimeState: { status: "running", busy: true },
    stateWithLiveReplySlots: (state) => state,
    ensureRuntimeStateRetention: async () => {}, getEntitlements: () => new Promise((resolve) => {
      resolveEntitlements = resolve; signalReadStarted();
    }) });
  vm.runInContext(body, context);
  const pending = context.getRuntimeState();
  await readStarted;
  context.runtimeState = { status: "done", busy: false, summary: "已完成" };
  resolveEntitlements({ plan: "free" });
  const state = await pending;
  assert.equal(state.status, "done");
  assert.equal(state.busy, false);
  assert.equal(state.summary, "已完成");
});

function runtimeHarness(overrides = {}) {
  const context = vm.createContext({
    DebateEngine, PROVIDERS, isProviderId, normalizeProviderIds, providerLabel, isRecoverableReply, MANUAL_REPLY_LIMIT_MESSAGE, MAX_MANUAL_REPLY_CHARS, pendingReplyRepairs, forgetRecoveryPrompt,
    runtimeState: { transcript: failedMeeting().snapshot(), errors: [], busy: false, mode: "fast", summary: "舊總結", summaries: { chatgpt: "舊總結" } },
    runController: { assertCurrent() {} },
    getCurrentActiveTab: async () => ({ id: 99 }),
    restoreActiveTab: async () => {}, activateProviderTabForReadiness: async () => {},
    delay: async () => {},
    ensureProviderContentScript: async () => {}, providerRpc: (promise) => promise,
    engine: null,
    publishState: async (_token, _operation, options) => {
      if (options?.nextState) context.runtimeState = options.nextState;
      return true;
    },
    critiqueRoundFromPhase: (phase) => Number(phase.split("-")[1] || 1), READINESS_TIMEOUT_MS: 15000,
    LINKED_TAB_LOAD_TIMEOUT_MS: 30000,
    isProviderTabReady: () => true, isProviderLoginTab: () => false,
    urlMatchesPatternForReadiness: (url, pattern) => {
      const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
      return new RegExp(`^${escaped}$`).test(url);
    },
    isRunCancelledError: (error) => error.code === "RUN_CANCELLED",
    chrome: { tabs: { get: async (id) => ({ id, url: "https://chatgpt.com/", status: "complete" }), update: async () => {},
      sendMessage: async () => ({ ok: true, content: "目前的完整回答" }) } },
    ...overrides,
  });
  vm.runInContext(recoverySource, context);
  return context;
}

test("a long ChatGPT repair preserves its tail in worker export and later Chrome fallback writes", async () => {
  const transcript = failedMeeting().snapshot();
  const response = `${"ChatGPT 長回答段落。".repeat(12000)}\n最後一段保留完整尾句。`;
  assert.ok(response.length > 12000 && response.length < MAX_MANUAL_REPLY_CHARS);
  let persisted;
  const context = runtimeHarness({
    runtimeState: { transcript, errors: [], busy: false, status: "waiting_for_user", phase: "waiting_for_user",
      mode: "fast", summary: "舊總結", summaries: { chatgpt: "舊總結" } },
    lifecycleRevision: 1, controlOperation: null, pendingArchiveEvents: [], archiveStatus: "saved",
    stateWithLiveReplySlots: state => state,
    isSessionExpired: () => false,
    runController: { assertCurrent() {}, isCurrent: () => true },
    enqueueStateStorage: work => work(),
    meetingArchive: { available: false },
    STORAGE_KEY: "test-state",
    createBoundedPersistedState: () => assert.fail("manual reply must bypass truncating fallback bounds"),
    safePersistState: async (_storage, state, key, options) => {
      assert.equal(key, "test-state");
      assert.equal(options.allowReducedState, false);
      persisted = structuredClone(state);
      return true;
    },
    chrome: { runtime: { sendMessage: async () => {} } },
  });
  vm.runInContext(source.slice(source.indexOf("async function publishState("), source.indexOf("function appendArchiveEvent(")), context);
  const result = await context.repairMeetingReply({ sessionId: transcript.sessionId, provider: "chatgpt",
    phase: "critique-7", expectedContent: transcript.critiqueRounds[6].chatgpt, content: response }, 1);
  assert.equal(result.ok, true);
  assert.equal(persisted.transcript.critiqueRounds[6].chatgpt, response);

  await context.publishState();
  assert.equal(persisted.transcript.critiqueRounds[6].chatgpt, response,
    "later state writes must not silently truncate manually repaired content");
  const exported = buildMeetingExport(persisted, [{ provider: "chatgpt", phase: "critique-7", stage: "manual-repair", response }],
    "saved", "test");
  assert.equal(exported.transcript.critiqueRounds[6].chatgpt, response);
  assert.equal(exported.providerEvents[0].response, response);
  assert.ok(exported.transcript.critiqueRounds[6].chatgpt.endsWith("最後一段保留完整尾句。"));
});

test("capture only reads explicitly linked active tabs and restores the active tab on partial failure", async () => {
  const messages = [];
  let restored;
  const context = runtimeHarness({
    runtimeState: { transcript: null, errors: [], busy: false },
    restoreActiveTab: async (tab) => { restored = tab.id; },
    chrome: { tabs: { get: async (id) => ({
      id, status: "complete", url: id === 7 ? "https://chatgpt.com/c/fixture" : "https://grok.com/c/fixture",
    }), update: async () => {}, sendMessage: async (id, payload) => {
      messages.push({ id, payload });
      return id === 8 ? { ok: false, error: "AI 還在生成" } : { ok: true, content: "完整回答" };
    } } },
  });
  const replies = await context.captureLinkedReplies({ activeProviders: ["chatgpt", "grok"], hookedTabs: { chatgpt: 7, grok: 8, meta: 9 } }, 1);
  assert.deepEqual(messages.map(({ id }) => id), [7, 8]);
  assert.ok(messages.every(({ payload }) => payload.type === "aiDebate:readCurrentReply" && !payload.prompt));
  assert.equal(replies[0].content, "完整回答");
  assert.equal(replies[1].ok, false);
  assert.equal(restored, 99);
});

test("linked capture waits for the same Claude URL to finish loading before reading", async () => {
  let status = "loading";
  let reads = 0;
  const context = runtimeHarness({
    runtimeState: { transcript: null, errors: [], busy: false },
    chrome: { tabs: {
      async get(id) { return { id, url: "https://claude.ai/chat/fixture", status }; },
      async update(id) { assert.equal(id, 7); },
      async sendMessage(_id, message) {
        assert.equal(message.type, "aiDebate:readCurrentReply");
        reads += 1;
        return { ok: true, content: "Claude reply" };
      },
    } },
    delay: async (ms) => {
      if (status === "loading") {
        assert.equal(ms, 250);
        status = "complete";
      } else assert.equal(ms, 200);
    },
  });

  const replies = await context.captureLinkedReplies({
    activeProviders: ["claude"], hookedTabs: { claude: 7 },
  }, 1);
  assert.equal(replies[0].ok, true);
  assert.equal(reads, 1);
});

test("linked capture rejects a pending navigation away from the selected Claude URL", async () => {
  let reads = 0;
  let activated = false;
  const context = runtimeHarness({
    runtimeState: { transcript: null, errors: [], busy: false },
    chrome: { tabs: {
      async get(id) {
        return { id, url: "https://claude.ai/chat/fixture", pendingUrl: "https://example.com/", status: "loading" };
      },
      async update() { activated = true; },
      async sendMessage() { reads += 1; return { ok: true, content: "unexpected" }; },
    } },
  });

  const replies = await context.captureLinkedReplies({
    activeProviders: ["claude"], hookedTabs: { claude: 7 },
  }, 1);
  assert.equal(replies[0].ok, false);
  assert.match(replies[0].error, /已切換/);
  assert.equal(activated, false);
  assert.equal(reads, 0);
});

test("linked preflight accepts a loading tab only after its bound URL completes", async () => {
  let status = "loading";
  let reads = 0;
  const context = runtimeHarness({
    chrome: { tabs: { async get(id) {
      reads += 1;
      return { id, url: "https://claude.ai/chat/fixture", status };
    } } },
    delay: async (ms) => {
      assert.equal(ms, 250);
      status = "complete";
    },
  });

  await context.assertLinkedTabBindingsCurrent({
    claude: { id: 7, url: "https://claude.ai/chat/fixture" },
  }, null, 1);
  assert.equal(reads, 2);
});

test("manual repair updates runtime, invalidates the old summary, and opens continued discussion", async () => {
  const context = runtimeHarness();
  const before = context.runtimeState.transcript;
  const result = await context.repairMeetingReply({ sessionId: before.sessionId, originalQuestion: before.originalQuestion,
    provider: "chatgpt", phase: "critique-7", expectedContent: before.critiqueRounds[6].chatgpt, content: "完整補入內容" }, 1);
  assert.equal(result.ok, true);
  assert.equal(context.runtimeState.transcript.critiqueRounds[6].chatgpt, "完整補入內容");
  assert.equal(context.runtimeState.summary, "");
  assert.equal(context.runtimeState.phase, "waiting_for_user");
  assert.equal(shouldShowChatControls("fast", context.runtimeState), true);
  const stale = { ...before, sessionId: "wrong" };
  await assert.rejects(context.repairMeetingReply({ sessionId: stale.sessionId }, 1), /會議已變更/);
});

test("an unsaved manual repair restores the fault and never acknowledges the draft", async () => {
  const previousEngine = failedMeeting();
  const context = runtimeHarness({ engine: previousEngine,
    publishState: async (_token, _operation, { nextState, archiveEvent }) => {
      assert.notEqual(nextState, context.runtimeState);
      assert.equal(archiveEvent.response, "保留使用者貼上的原文");
      assert.match(context.runtimeState.transcript.critiqueRounds[6].chatgpt, /錯誤/);
      return false;
    },
  });
  const previousState = context.runtimeState;
  const transcript = previousState.transcript;
  await assert.rejects(context.repairMeetingReply({ sessionId: transcript.sessionId,
    provider: "chatgpt", phase: "critique-7", expectedContent: transcript.critiqueRounds[6].chatgpt,
    content: "保留使用者貼上的原文" }, 1), { code: "MEETING_ARCHIVE_UNAVAILABLE" });
  assert.equal(context.runtimeState, previousState);
  assert.equal(context.engine, previousEngine);
});

test("a paused meeting expiring during the repair commit is not restored or acknowledged", async () => {
  const writeStarted = Promise.withResolvers();
  const finishWrite = Promise.withResolvers();
  const previousEngine = failedMeeting();
  let now = Date.now();
  let storedState;
  const broadcasts = [];
  const context = runtimeHarness({
    engine: previousEngine,
    lifecycleRevision: 1, controlOperation: null, pendingArchiveEvents: [], cachedEntitlements: {},
    stateWithLiveReplySlots: (state) => state,
    runController: { assertCurrent() {}, isCurrent: () => true },
    enqueueStateStorage: createStateStorageQueue(),
    createIdleState: () => ({ transcript: null, status: "idle", savedAt: now }),
    isSessionExpired: (state) => isSessionExpired(state, now),
    recoverSession: (state, createIdle) => recoverSession(state, createIdle, now),
    createRunCancelledError: () => Object.assign(new Error("cancelled"), { code: "RUN_CANCELLED" }),
    chrome: { runtime: { sendMessage: async ({ state }) => { broadcasts.push(state); } } },
    meetingArchive: { available: true, save: async (state) => {
      if (state.transcript) {
        writeStarted.resolve();
        await finishWrite.promise;
      }
      storedState = state;
    } },
  });
  vm.runInContext(source.slice(source.indexOf("async function publishState"), source.indexOf("function appendArchiveEvent")), context);
  vm.runInContext(source.slice(source.indexOf("async function ensureRuntimeStateRetention"), source.indexOf("async function requireProFeature")), context);
  Object.assign(context.runtimeState, { savedAt: now, status: "waiting_for_user" });
  const transcript = context.runtimeState.transcript;
  const pendingRepair = context.repairMeetingReply({ sessionId: transcript.sessionId,
    provider: "chatgpt", phase: "critique-7", expectedContent: transcript.critiqueRounds[6].chatgpt,
    content: "過期前貼上的草稿" }, 1);
  await writeStarted.promise;
  now += SESSION_RETENTION_MS + 1;
  const retention = context.ensureRuntimeStateRetention();
  finishWrite.resolve();
  await assert.rejects(pendingRepair, { code: "RUN_CANCELLED" });
  await retention;
  assert.equal(context.runtimeState.transcript, null);
  assert.notEqual(context.engine, previousEngine);
  assert.equal(storedState.transcript, null);
  assert.ok(broadcasts.length >= 1);
  assert.ok(broadcasts.every((state) => state.transcript === null));
});

test("export discards a meeting that expires on the archive read boundary", async () => {
  const begin = source.indexOf("async function exportCurrentMeeting");
  const end = source.indexOf("export function createBoundedPersistedState", begin);
  let checks = 0;
  let expired = false;
  const context = vm.createContext({ structuredClone,
    runtimeState: { transcript: { sessionId: "expiring" }, savedAt: 1 },
    controlOperation: null, lifecycleRevision: 1, pendingArchiveEvents: [], archiveStatus: "saved",
    ensureRuntimeStateRetention: async () => { checks++; },
    isSessionExpired: () => expired,
    enqueueStateStorage: (work) => work(),
    meetingArchive: { available: true, readEvents: async () => { expired = true; return ["private test text"]; } },
    buildMeetingExport: () => assert.fail("expired meeting reached the export payload builder"),
  });
  vm.runInContext(source.slice(begin, end), context);
  await assert.rejects(context.exportCurrentMeeting(), /沒有可下載的會議/);
  assert.equal(checks, 2);
});

function persistedSnapshot(state) {
  const context = vm.createContext({ boundRecoveryPrompts, isProviderId });
  for (const name of ["MAX_PERSISTED_TRANSCRIPT_CHARS", "MAX_PERSISTED_TEXT_CHARS", "MAX_DEBUG_EVENTS"]) {
    vm.runInContext(source.match(new RegExp(`const ${name} = \\d+;`))[0], context);
  }
  vm.runInContext(source.slice(source.indexOf("export function createBoundedPersistedState"),
    source.indexOf("async function setProviderDiagnostic")).replace("export function", "function"), context);
  return JSON.parse(JSON.stringify(context.createBoundedPersistedState(state)));
}

for (const phase of ["critique-7", "summary", "source-summary"]) {
  test(`manual ${phase} repair survives persisted question compaction in either direction`, async () => {
    const transcript = failedMeeting().snapshot();
    transcript.originalQuestion = "公開合成長題目".repeat(3000);
    const fault = "[服務狀態：總結讀取失敗]";
    const full = { transcript, errors: [], busy: false, mode: "fast", savedAt: Date.now(),
      summaries: { chatgpt: fault }, sourceProvider: "chatgpt", sourceSummary: fault };
    const persisted = persistedSnapshot(full);
    assert.notEqual(persisted.transcript.originalQuestion, transcript.originalQuestion);
    assert.equal(persisted.transcript.sessionId, transcript.sessionId);
    const restored = recoverSession(persisted, () => ({})).state;
    for (const [visible, runtime] of [[full, restored], [persisted, full]]) {
      const context = runtimeHarness({ runtimeState: structuredClone(runtime) });
      const expectedContent = phase === "critique-7" ? visible.transcript.critiqueRounds[6].chatgpt : fault;
      const result = await context.repairMeetingReply({ sessionId: visible.transcript.sessionId,
        originalQuestion: visible.transcript.originalQuestion, provider: "chatgpt", phase,
        expectedContent, content: "完整補回內容" }, 1);
      assert.equal(result.ok, true);
      const current = context.runtimeState;
      assert.equal(phase === "critique-7" ? current.transcript.critiqueRounds[6].chatgpt :
        phase === "source-summary" ? current.sourceSummary : current.summaries.chatgpt, "完整補回內容");
      assert.equal(current.transcript.sessionId, transcript.sessionId);
    }
  });
}

test("runtime repair rejects missing identity, a different meeting with the same question, and changed fault slots", async () => {
  for (const override of [{ sessionId: undefined }, { sessionId: "" }, { sessionId: "other-meeting" },
    { expectedContent: "[錯誤：另一段故障]" }, { phase: "critique-6" }, { provider: "grok" }]) {
    const context = runtimeHarness();
    const before = structuredClone(context.runtimeState);
    const transcript = before.transcript;
    await assert.rejects(context.repairMeetingReply({ sessionId: transcript.sessionId,
      originalQuestion: transcript.originalQuestion, provider: "chatgpt", phase: "critique-7",
      expectedContent: transcript.critiqueRounds[6].chatgpt, content: "必須保留的草稿", ...override }, 1));
    assert.equal(JSON.stringify(context.runtimeState), JSON.stringify(before));
  }
});

test("edit endpoint restores a completed meeting and edits summary/source replies with basis revisions", async () => {
  const transcript = failedMeeting(1).snapshot();
  transcript.reveal = { reactions: { chatgpt: "已完成反應", grok: "另一反應" } };
  const summaryState = { transcript, busy: false, status: "done", phase: "done", savedAt: Date.now(),
    summary: "舊總結", summaries: { chatgpt: "舊總結" }, summaryProvider: "chatgpt",
    sourceProvider: "chatgpt", sourceSummary: "來源舊摘要", replyBasisRevision: 0 };
  const context = runtimeHarness({ runtimeState: structuredClone(summaryState), engine: new DebateEngine(),
    controlOperation: null, runController: { isReserved: () => false },
    ensureRuntimeInitialized: async () => {}, ensureRuntimeStateRetention: async () => {},
    appendArchiveEvent() {}, publishState: async () => true });
  vm.runInContext(source.slice(source.indexOf("async function editMeetingReply"), source.indexOf("async function validateNextRound")), context);
  const base = { sessionId: transcript.sessionId, provider: "chatgpt" };
  await context.editMeetingReply({ ...base, mode: "edit", phase: "summary", expectedContent: "舊總結", content: "新總結" });
  assert.equal(context.runtimeState.summary, "新總結");
  assert.equal(context.runtimeState.summaries.chatgpt, "新總結");
  assert.equal(context.runtimeState.transcript.manualRepairs.at(-1).previousContent, "舊總結");
  assert.equal(context.runtimeState.transcript.manualRepairs.at(-1).originalError, undefined);
  assert.equal(context.runtimeState.replyBasisRevision, 0);
  assert.equal(context.runtimeState.summaryStale, false);
  await context.editMeetingReply({ ...base, mode: "edit", phase: "source-summary", expectedContent: "來源舊摘要", content: "來源新摘要" });
  assert.equal(context.runtimeState.sourceSummary, "來源新摘要");
  assert.equal(context.runtimeState.replyBasisRevision, 1);
  assert.equal(context.runtimeState.transcript.manualRepairs.at(-1).phase, "source-summary");
  assert.equal(context.runtimeState.summaryStale, true);
  context.runController.isReserved = () => true;
  await assert.rejects(context.editMeetingReply({ ...base, mode: "edit", phase: "summary",
    expectedContent: "新總結", content: "仍在等待其他操作" }), { code: "BUSY" });
  assert.equal(context.runtimeState.summary, "新總結");
});

test("an accepted edit can retry failed storage without duplicating its history or losing live replies", async () => {
  const transcript = failedMeeting(1).snapshot();
  const events = [];
  let saved = false;
  const context = runtimeHarness({
    runtimeState: { transcript, busy: false, phase: "done", summary: "原總結", summaries: { chatgpt: "原總結" }, summaryProvider: "chatgpt" },
    engine: new DebateEngine(), controlOperation: null, runController: { isReserved: () => false },
    ensureRuntimeInitialized: async () => {}, ensureRuntimeStateRetention: async () => {},
    appendArchiveEvent(event) { events.push(event); },
    async publishState() {
      context.runtimeState = { ...context.runtimeState, providerDiagnostics: { grok: { stage: "received" } } };
      return saved;
    },
  });
  vm.runInContext(source.slice(source.indexOf("async function editMeetingReply"), source.indexOf("async function validateNextRound")), context);
  const request = { mode: "edit", provider: "chatgpt", phase: "summary", sessionId: transcript.sessionId,
    expectedContent: "原總結", content: "完整總結" };
  const result = await context.editMeetingReply(request);
  assert.equal(result.ok, true);
  assert.equal(result.saved, false);
  assert.equal(result.appliedContent, "完整總結");
  assert.equal(result.state.providerDiagnostics.grok.stage, "received");
  saved = true;
  const retry = await context.editMeetingReply({ ...request, expectedContent: result.appliedContent });
  assert.equal(retry.saved, true);
  assert.equal(retry.state.transcript.manualRepairs.length, 1);
  assert.equal(events.length, 1);
});

test("repairing a historical fault during a summary pause preserves collected judge replies", async () => {
  const context = runtimeHarness();
  const before = context.runtimeState.transcript;
  context.runtimeState.repairPause = { target: "summary", remainingJobs: [], resumePlan: { type: "summary" } };
  context.runtimeState.summaries = { chatgpt: "已成功的裁判總結", grok: "[服務狀態：總結讀取失敗]" };
  await context.repairMeetingReply({ sessionId: before.sessionId, originalQuestion: before.originalQuestion,
    provider: "chatgpt", phase: "critique-7", expectedContent: before.critiqueRounds[6].chatgpt, content: "完整补回互評" }, 1);
  assert.equal(context.runtimeState.summaries.chatgpt, "已成功的裁判總結");
  assert.equal(context.runtimeState.summaries.grok, "[服務狀態：總結讀取失敗]");
  assert.equal(pendingReplyRepairs(context.runtimeState).length, 1);
  assert.equal(context.runtimeState.phase, "waiting_for_user");
});

test("capture cancellation sends no prompt and restores focus", async () => {
  let restored = false;
  let checks = 0;
  const context = runtimeHarness({
    runtimeState: { transcript: null, errors: [], busy: false },
    runController: { assertCurrent() { if (++checks > 1) throw Object.assign(new Error("cancelled"), { code: "RUN_CANCELLED" }); } },
    restoreActiveTab: async () => { restored = true; },
  });
  await assert.rejects(context.captureLinkedReplies({ activeProviders: ["chatgpt", "grok"], hookedTabs: { chatgpt: 7 } }, 1), /cancelled/);
  assert.equal(restored, true);
});
