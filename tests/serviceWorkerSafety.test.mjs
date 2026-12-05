import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

import { entitlementsForPlan } from "../src/shared/entitlements.js";
import { DebateEngine } from "../src/background/debateEngine.js";
import { recoverSession } from "../src/background/sessionRecovery.js";
import { pendingReplyRepairs } from "../src/shared/meetingRecovery.js";
test("fast provider jobs submit prompts before collecting replies", async () => {
  const script = await readFile("src/background/service-worker.js", "utf8");

  assert.match(script, /runFastProviderJobs/);
  assert.match(script, /submitProviderJob/);
  assert.match(script, /collectProviderJob/);
  assert.match(script, /submittedJobs\.push\(submitted\)/);
  assert.match(script, /await activateProviderTab\(tab\)/);
});

test("provider readiness has a stable service-worker boundary and status mapping", async () => {
  const script = await readFile("src/background/service-worker.js", "utf8");

  assert.match(script, /message\.type === "aiDebate:checkReadiness"/);
  assert.match(script, /async function checkReadinessRequest\(message = \{\}, readinessToken\)/);
  assert.match(script, /Array\.isArray\(message\.activeProviders\)/);
  assert.match(script, /preflightResults: results/);
  assert.match(script, /const PROVIDER_READINESS_TIMEOUT_MS = 90000;/);
  assert.match(script, /const PROVIDER_READINESS_LOAD_TIMEOUT_MS = 90000;/);
  assert.match(script, /sendProviderReadinessMessage\(effectiveTabId, \{[\s\S]*phase: "readiness"[\s\S]*\}, "aiDebate:checkReadiness", runToken\)/);
  for (const code of [
    "READY",
    "TAB_NOT_FOUND",
    "WRONG_URL",
    "LOGIN_REQUIRED",
    "INPUT_NOT_FOUND",
    "SEND_UNAVAILABLE",
    "GENERATING",
    "PROVIDER_ERROR",
    "CONTENT_SCRIPT_UNAVAILABLE",
    "TIMEOUT",
  ]) {
    assert.match(script, new RegExp(`"${code}"`));
  }
});

test("provider messaging repairs stale content scripts through a version handshake", async () => {
  const script = await readFile("src/background/service-worker.js", "utf8");

  assert.match(script, /PROVIDER_CONTENT_SCRIPT_VERSION = "0\.5\.5-driver\.22"/);
  assert.match(script, /PROVIDER_DRIVER_CONTRACT_VERSION = 1/);
  assert.match(script, /"src\/content\/provider-driver\.js"/);
  assert.match(script, /type: "aiDebate:getCapabilities"/);
  assert.match(script, /capabilities\?\.contentScriptVersion !== PROVIDER_CONTENT_SCRIPT_VERSION/);
  assert.match(script, /await ensureProviderContentScript\(tabId, options\)/);
  assert.match(script, /CONTENT_SCRIPT_VERSION_MISMATCH/);
});

test("collecting a known submitted run bypasses capability probes and repairs only a missing listener", async () => {
  const script = await readFile("src/background/service-worker.js", "utf8");
  const sendStart = script.indexOf("async function sendProviderMessage");
  const sendEnd = script.indexOf("function getProviderTimeoutMs", sendStart);
  const messaging = script.slice(sendStart, sendEnd);
  const retryStart = script.indexOf("async function readSubmittedResponseWithRetry");
  const retryEnd = script.indexOf("async function sendJob", retryStart);
  const retry = script.slice(retryStart, retryEnd);

  assert.match(messaging, /if \(type === "aiDebate:readSubmittedResponse"\) \{[\s\S]*?assertSubmittedReadTabReady\(tab, job\.provider\);\s*\} else if \(type === "aiDebate:submitPrompt"\) \{\s*await ensureProviderContentScript/);
  assert.match(messaging, /isDefinitelyMissingProviderListener\(error\)/);
  assert.match(messaging, /options\.listenerRepairState\?\.attempted/);
  assert.match(messaging, /ensureProviderContentScript\(tabId, \{ deadline: options\.deadline, repair: true \}\)/);
  assert.match(messaging, /assertBeforeDeadline\(options\.deadline\)/);
  assert.match(retry, /const listenerRepairState = \{ attempted: false \}/);
  assert.match(retry, /runId: submitted\.runId/);
  assert.match(script, /function isDefinitelyMissingProviderListener/);
  assert.match(script, /function assertSubmittedReadTabReady/);
});

test("debate warms and checks provider tabs sequentially before creating a formal engine run", async () => {
  const script = await readFile("src/background/service-worker.js", "utf8");
  const preflight = script.slice(script.indexOf("async function preflightProviderTabs"), script.indexOf("async function checkProviderTabReadiness"));
  const sequential = script.slice(script.indexOf("async function checkProviderTabsSequentially"), script.indexOf("async function checkProviderTabReadiness"));
  const questionStart = script.slice(script.indexOf("async function startQuestionDebate"), script.indexOf("async function startSummaryDebate"));

  assert.match(preflight, /checkProviderTabsSequentially\(uniqueProviderIds, hookedTabs, runToken, options\)/);
  assert.match(sequential, /for \(const providerId of providerIds\)/);
  assert.match(sequential, /forceNewTab: !Number\.isInteger\(seededTabId\)/);
  assert.match(sequential, /await activateProviderTabForReadiness\(tab, runToken, PROVIDER_READINESS_LOAD_TIMEOUT_MS\)/);
  assert.match(sequential, /results\.push\(await checkProviderTabReadiness\(tab\.id, providerId, runToken\)\)/);
  assert.match(sequential, /finally \{[\s\S]*await restoreActiveTab\(originalTab\)/);
  assert.match(sequential, /Open all required startup tabs before focusing any one of them/);
  assert.match(sequential, /preparedTabs = await Promise\.all\(providerIds\.map/);
  assert.ok(questionStart.indexOf("await preflightProviderTabs") < questionStart.indexOf("new DebateEngine"));
  assert.match(script, /const providerTabs = \{ \.\.\.\(options\.hookedTabs \|\| \{\}\), \.\.\.preflight\.providerTabs \};/);
  assert.match(script, /openEnded: true,[\s\S]*interactiveMode: true,[\s\S]*debateRounds: 1/);
  const startHandler = script.slice(script.indexOf('if (message.type === "aiDebate:start")'), script.indexOf('if (message.type === "aiDebate:checkReadiness")'));
  assert.ok(startHandler.indexOf("await validateStartRequestBeforePreflight(message)") < startHandler.indexOf("await preflightStartRequest(message, reservationToken)"));
  assert.match(script, /error\.code = "SUMMARY_PROVIDER_DISABLED"/);
  assert.ok(startHandler.indexOf("await preflightStartRequest(message, reservationToken)") < startHandler.indexOf("runController.claim(reservationToken)"));
  assert.match(startHandler, /reservationToken = runController\.reserve\(\)/);
  assert.match(startHandler, /busy: true,[\s\S]*status: "running",[\s\S]*phase: "preflight-complete",[\s\S]*runController\.claim\(reservationToken\)/);
  assert.match(startHandler, /runController\.claim\(reservationToken\)/);
  assert.match(startHandler, /if \(!runToken\) \{[\s\S]*busy: false[\s\S]*preflightResults:/);
  assert.equal(
    (script.match(/if \(runtimeState\.busy && runtimeState\.phase !== "preflight-complete"\)/g) || []).length,
    3,
  );
});

test("manual readiness stays optional while formal launch requests fresh tabs", async () => {
  const script = await readFile("src/background/service-worker.js", "utf8");
  const handler = script.slice(script.indexOf("async function checkReadinessRequest"), script.indexOf("async function checkReadinessForProvider"));
  const startPreflight = script.slice(script.indexOf("async function preflightStartRequest"), script.indexOf("async function validateStartRequestBeforePreflight"));

  assert.match(handler, /checkProviderTabsSequentially\(\[\.\.\.new Set\(providerIds\)\], requestedTabs, readinessToken\)/);
  assert.match(startPreflight, /preflightProviderTabs\([\s\S]*hookedTabs,[\s\S]*runToken,[\s\S]*forceNewTabs: true/);
  assert.match(script, /chrome\.tabs\.update\(tab\.id, \{ active: true \}\)/);
  assert.match(script, /activeTab\.active && activeTab\.status === "complete"/);
  assert.match(script, /await delay\(200\)/);
});

test("legacy basic requests use Fast while advanced feature validation remains explicit", async () => {
  const script = await readFile("src/background/service-worker.js", "utf8");

  assert.match(script, /basic: startFastDebate/);
  assert.doesNotMatch(script, /async function startBasicDebate/);
  assert.match(script, /runSequentialProviderJobs/);
  assert.match(script, /requireProFeature\("fastDebate"\)/);
  assert.match(script, /requireProFeature\("summaryDebate"\)/);
  assert.match(script, /async function startChatDebate\([^)]*\) \{[\s\S]*?requireProFeature\("chatMode"\)/);
  assert.match(script, /async function startTheaterDebate\([^)]*\) \{[\s\S]*?requireProFeature\("chatMode"\)/);
  assert.match(script, /requireProFeature\("observerChair"\)/);
  assert.match(script, /requireProFeature\("anonymousReview"\)/);
});

test("theater mode forces the interactive waiting path at the background boundary", async () => {
  const script = await readFile("src/background/service-worker.js", "utf8");
  const theaterStart = script.slice(
    script.indexOf("async function startTheaterDebate"),
    script.indexOf("async function startInteractiveDebate"),
  );

  assert.match(theaterStart, /\.\.\.options,[\s\S]*mode: "theater",[\s\S]*interactiveMode: true/);
  assert.match(script, /if \(options\.interactiveMode\) \{[\s\S]*status: "waiting_for_user"/);
});

test("free chat interactive mode waits after answers before the first critique", async () => {
  const script = await readFile("src/background/service-worker.js", "utf8");
  const interactiveDebate = script.slice(
    script.indexOf("async function startInteractiveDebate"),
    script.indexOf("function normalizeSummaryStrategy"),
  );
  const pauseBranch = interactiveDebate.indexOf('if (options.mode === "chat" && options.interactiveMode)');
  const critiqueLoop = interactiveDebate.indexOf("return continuePlannedDebate(1,");

  assert.ok(pauseBranch >= 0);
  assert.ok(critiqueLoop > pauseBranch);
  assert.match(interactiveDebate.slice(pauseBranch, critiqueLoop), /status: "waiting_for_user"/);
  assert.match(interactiveDebate.slice(pauseBranch, critiqueLoop), /return runtimeState;/);
  assert.doesNotMatch(interactiveDebate.slice(pauseBranch, critiqueLoop), /buildCritiqueJobs/);
  assert.match(interactiveDebate.slice(critiqueLoop), /continuePlannedDebate/);
});

test("imposter debates finish with deterministic reveal instead of the summary job", async () => {
  const script = await readFile("src/background/service-worker.js", "utf8");
  const revealStart = script.indexOf("async function finishImposterReveal");
  const revealEnd = script.indexOf("async function startQuestionDebate", revealStart);
  const revealHelper = script.slice(revealStart, revealEnd);
  const interactive = script.slice(
    script.indexOf("async function continuePlannedDebate"),
    script.indexOf("async function handleNextRound"),
  );

  assert.match(revealHelper, /engine\.buildRevealJobs\(\)/);
  assert.match(revealHelper, /runFastProviderJobs\(revealJobs, "reveal", runToken, \{ type: "reveal" \}\)/);
  const imposterBranch = interactive.indexOf('if (engine.interactionStyle === "imposter")');
  const skipSummaryBranch = interactive.indexOf("if (runtimeState.skipSummary)");
  assert.ok(imposterBranch >= 0 && imposterBranch < skipSummaryBranch);
  assert.match(interactive.slice(imposterBranch, skipSummaryBranch), /finishImposterReveal\(runToken\)/);
  assert.doesNotMatch(interactive.slice(imposterBranch, skipSummaryBranch), /buildRuntimeFinalJob/);
});
test("all imposter completion paths broadcast reveal jobs before summary handling", async () => {
  const script = await readFile("src/background/service-worker.js", "utf8");
  const interactive = script.slice(script.indexOf("async function startInteractiveDebate"), script.indexOf("function normalizeSummaryStrategy"));
  const rounds = script.slice(script.indexOf("async function runDebateRounds"), script.indexOf("async function handleNextRound"));
  const nextRound = script.slice(script.indexOf("async function handleNextRound"), script.indexOf("async function runSequentialProviderJobs"));

  assert.match(interactive, /continuePlannedDebate\(1,/);
  assert.match(rounds, /finishImposterReveal\(runToken\)/);
  assert.match(nextRound, /engine\.interactionStyle === "imposter"/);
  assert.match(nextRound, /finishImposterReveal\(runToken\)/);
  const revealBranchStart = rounds.indexOf('if (engine.interactionStyle === "imposter")');
  const summaryBranchStart = rounds.indexOf('if (runtimeState.skipSummary)');
  assert.ok(revealBranchStart >= 0 && summaryBranchStart > revealBranchStart);
  const revealBranch = rounds.slice(revealBranchStart, summaryBranchStart);
  assert.match(revealBranch, /return finishImposterReveal\(runToken\)/);
  assert.doesNotMatch(revealBranch, /buildRuntimeFinalJob/);
});
test("service worker forwards selected debate round count into the engine", async () => {
  const script = await readFile("src/background/service-worker.js", "utf8");

  assert.match(script, /debateRounds/);
  assert.match(script, /normalizeDebateRounds/);
  assert.match(script, /new DebateEngine\(activeProviders, summaryProvider, debateRounds, \{/);
  assert.match(script, /for \(let roundNumber = startRound; engine\.participatingProviders\.length >= 2 && roundNumber <= engine\.debateRounds; roundNumber \+= 1\)/);
});

test("new provider tabs open as active pages instead of dormant background tabs", async () => {
  const script = await readFile("src/background/service-worker.js", "utf8");

  assert.match(script, /chrome\.tabs\.create\(\{ url: provider\.startUrl, active: options\.activate !== false \}\)/);
});

test("summary debate starts from the current provider tab and returns the final prompt there", async () => {
  const script = await readFile("src/background/service-worker.js", "utf8");

  assert.match(script, /startSummaryDebate/);
  assert.match(script, /getActiveProviderTab/);
  assert.match(script, /sourceProvider/);
  assert.match(script, /summaryProvider: sourceProvider/);
});

test("runtime state refreshes entitlements even after a completed debate", async () => {
  const script = await readFile("src/background/service-worker.js", "utf8");

  assert.doesNotMatch(script, /if \(runtimeState\.status !== "idle" \|\| runtimeState\.busy\) \{\s+return runtimeState;\s+\}/);
  assert.match(script, /const entitlements = await getEntitlements\(\);\s*await ensureRuntimeStateRetention\(\);\s*runtimeState = \{\s*\.\.\.runtimeState,\s*entitlements,/);
});

test("service worker restores stored state once before handling messages", async () => {
  const script = await readFile("src/background/service-worker.js", "utf8");

  assert.match(script, /recoverSession/);
  assert.match(script, /ensureRuntimeInitialized/);
  assert.match(script, /initializationPromise/);
});

test("run tokens replace the process-local abort flag", async () => {
  const script = await readFile("src/background/service-worker.js", "utf8");

  assert.match(script, /new RunController\(\)/);
  assert.match(script, /runController\.assertCurrent\(runToken\)/);
  assert.match(script, /isRunCancelledError/);
  assert.doesNotMatch(script, /\bisAborted\b/);
});

test("service worker persists workflow checkpoints and supports clearing local debate data", async () => {
  const script = await readFile("src/background/service-worker.js", "utf8");

  assert.match(script, /workflowCheckpoint/);
  assert.match(script, /createWorkflowCheckpoint/);
  assert.match(script, /aiDebate:clearLocalData/);
  assert.match(script, /chrome\.storage\.local\.remove\(STORAGE_KEY\)/);
  assert.match(script, /aiDebate:clearSubmittedRuns/);
});

test("new user turns persist a not-yet-dispatched phase checkpoint with the transcript", async () => {
  const script = await readFile("src/background/service-worker.js", "utf8");
  const recovery = await readFile("src/background/sessionRecovery.js", "utf8");
  const nextRound = script.slice(script.indexOf("async function handleNextRound"), script.indexOf("async function runSequentialProviderJobs"));
  const checkpoints = nextRound.match(/workflowCheckpoint: \{ stage: "prepared", phase: newRound === 1 \? "critique" : `critique-\$\{newRound\}`, round: newRound, updatedAt: Date\.now\(\) \}/g) || [];
  const atomicCheckpoints = nextRound.match(/workflowCheckpoint: \{ stage: "prepared"[\s\S]{0,180}transcript: engine\.snapshot\(\),[\s\S]{0,30}await publishState\(runToken\)/g) || [];

  assert.equal(checkpoints.length, 2);
  assert.equal(atomicCheckpoints.length, 2);
  assert.match(recovery, /\["prepared", "submitting", "submitted", "collecting"/);
  assert.match(recovery, /!checkpoint\.provider && checkpoint\.stage !== "prepared"/);
});

test("linked-tab identity checks revalidate cancellation and reject pending navigation", async () => {
  const script = await readFile("src/background/service-worker.js", "utf8");
  const startHandler = script.slice(script.indexOf('if (message.type === "aiDebate:start")'), script.indexOf('if (message.type === "aiDebate:checkReadiness")'));
  const submit = script.slice(script.indexOf("async function submitProviderJob"), script.indexOf("async function collectProviderJob"));
  const binding = script.slice(script.indexOf("function matchesLinkedTabBinding"), script.indexOf("async function captureLinkedReplies"));

  assert.match(startHandler, /await assertLinkedTabBindingsCurrent\(initialContext\?\.linkedTabBindings, null, runToken\);\s*runController\.assertCurrent\(runToken\)/);
  assert.match(submit, /rememberRecoveryPrompt\(runtimeState\.recoveryPrompts, job\)[\s\S]*?if \(!job\.forceNewTab\) \{\s*await assertLinkedTabBindingsCurrent\(runtimeState\.linkedTabBindings, job\.provider, runToken\);\s*\}\s*runController\.assertCurrent\(runToken\);[\s\S]*?sendProviderMessage\(tab\.id, job, "aiDebate:submitPrompt"/);
  assert.match(binding, /tab\.status === "complete"[\s\S]*?urls\.every\(\(url\) => url === binding\.url\)/);
});

test("provider overload and quota error codes survive the service-worker boundary", async () => {
  const script = await readFile("src/background/service-worker.js", "utf8");

  assert.match(script, /providerResponseError/);
  assert.match(script, /response\?\.code \|\| "PROVIDER_AUTOMATION_FAILED"/);
  assert.match(script, /formatProviderFailure/);
  assert.match(script, /code: error\.code \|\| "PROVIDER_AUTOMATION_FAILED"/);
  assert.match(script, /error\.providerContent = response\?\.providerContent/);
  assert.match(script, /errorContent: error\.providerContent/);
  assert.match(script, /result\.errorContent \|\| ""/);
  assert.match(script, /OVERLOAD_REFRESH_RETRIES = 0/);
  assert.match(script, /error\.code === "PROVIDER_OVERLOADED"/);
  assert.match(script, /chrome\.tabs\.reload\(tabId\)/);
  assert.match(script, /overload-refresh/);
});

test("provider debug history is bounded, persisted, and keeps only approved diagnostic details", async () => {
  const script = await readFile("src/background/service-worker.js", "utf8");

  assert.match(script, /MAX_DEBUG_EVENTS = 100/);
  assert.match(script, /debugEvents: \[\]/);
  assert.match(script, /debugEvents: \[\.\.\.previousEvents,[\s\S]*?\]\.slice\(-MAX_DEBUG_EVENTS\)/);
  assert.match(script, /bounded\.debugEvents = .*?slice\(-MAX_DEBUG_EVENTS\)/s);
  assert.match(script, /timestamp: Date\.now\(\),[\s\S]*?provider: providerId,[\s\S]*?phase: patch\.phase[\s\S]*?stage: patch\.debugStage[\s\S]*?code: patch\.code[\s\S]*?message:/);
  for (const key of ["reason", "editorTag", "expectedLength", "actualLength", "expectedLines", "actualLines", "firstMismatch", "connected", "focused", "selectionInside", "expectedUserTurns", "actualUserTurns"]) {
    assert.match(script, new RegExp(`\\"${key}\\"`));
  }
  assert.match(script, /error\.debugDetails = sanitizeDebugDetails\(response\?\.debugDetails\)/);
  assert.match(script, /debugDetails: sanitizeDebugDetails\(error\.debugDetails\)/);
  assert.match(script, /PROVIDER_CONTENT_SCRIPT_VERSION = "0\.5\.5-driver\.22"/);
});

test("transient response read RPC failures retry the same run within the provider deadline", async () => {
  const script = await readFile("src/background/service-worker.js", "utf8");
  const collectStart = script.indexOf("async function collectProviderJob");
  const helperStart = script.indexOf("async function readSubmittedResponseWithRetry");
  const helperEnd = script.indexOf("async function sendJob", helperStart);
  const collect = script.slice(collectStart, helperStart);
  const helper = script.slice(helperStart, helperEnd);

  assert.match(collect, /readSubmittedResponseWithRetry\(submitted, tab\.id, deadline, runToken, liveAttempt\)/);
  assert.match(helper, /sendProviderMessage\(tabId, submitted, "aiDebate:readSubmittedResponse"/);
  assert.match(helper, /runId: submitted\.runId/);
  assert.match(helper, /isSafeReadRetryTransientError\(error\)/);
  assert.match(helper, /maxTransientRetries = 3/);
  assert.match(helper, /rpcDeadline = Date\.now\(\) \+ rpcBudgetMs/);
  assert.match(helper, /deadline - Date\.now\(\)/);
  assert.match(helper, /runController\.assertCurrent\(runToken\)/);
  assert.doesNotMatch(helper, /submitPrompt|sendJob\(|clearSubmittedRuns|refreshOverloadedProvider/);
  assert.match(script, /error\.rpcStage \|\|= stage/);
  assert.match(script, /wrapped\.providerReadDispatched = providerReadDispatched/);
  assert.match(script, /error\.rpcStage === "capabilities"/);
  assert.match(script, /error\.providerReadDispatched === true/);
  assert.match(script, /error\.providerReadDispatched = dispatchState\.providerReadDispatched/);
  assert.match(script, /dispatchState\.providerReadDispatched = true/);
});

test("collection RPC timeout keeps the read dispatch marker from the outer timeout wrapper", async () => {
  const script = await readFile("src/background/service-worker.js", "utf8");
  const rpcStart = script.indexOf("async function providerRpc(");
  const rpcEnd = script.indexOf("function isTransientProviderChannelError", rpcStart);
  const source = `${script.slice(rpcStart, rpcEnd)}\nglobalThis.runRpc = providerRpc;`;
  const context = {
    PROVIDER_CONTROL_TIMEOUT_MS: 1000,
    withReadinessTimeout: async () => {
      const error = new Error("provider readiness timeout");
      error.code = "READINESS_TIMEOUT";
      throw error;
    },
  };
  vm.runInNewContext(source, context);

  await assert.rejects(
    context.runRpc(new Promise(() => {}), "收集 AI 回覆", 25, { providerReadDispatched: true }),
    (error) => error.code === "PROVIDER_RPC_TIMEOUT" &&
      error.rpcStage === "收集 AI 回覆" && error.providerReadDispatched === true,
  );
});

test("read retry repeats after a lost collection reply and an undispatched capability failure only", async () => {
  const script = await readFile("src/background/service-worker.js", "utf8");
  const retryStart = script.indexOf("async function readSubmittedResponseWithRetry");
  const retryEnd = script.indexOf("async function sendJob", retryStart);
  const transientStart = script.indexOf("function isTransientProviderChannelError");
  const readinessStart = script.indexOf("// Read-only checks can be retried", transientStart);
  const source = `${script.slice(retryStart, retryEnd)}\n${script.slice(transientStart, readinessStart)}\nglobalThis.runRead = readSubmittedResponseWithRetry;`;

  const execute = ({ sendProviderMessage, isCancelled = () => false, delay = async () => {}, now = Date.now }) => {
    const context = {
      RESPONSE_POLL_BUDGET_MS: 12000,
      runController: { assertCurrent() { if (isCancelled()) throw Object.assign(new Error("cancelled"), { code: "RUN_CANCELLED" }); } },
      providerRpc: async (promise) => promise,
      sendProviderMessage,
      delay,
      Date: { now },
    };
    vm.runInNewContext(source, context);
    return context.runRead;
  };
  const submitted = { runId: "grok:critique-6:123", provider: "grok", phase: "critique-6" };

  const calls = [];
  const readWithRecovery = execute({ sendProviderMessage(_tabId, job, type, extra) {
    calls.push({ runId: extra.runId, type });
    if (calls.length === 1) {
      return Promise.reject(Object.assign(new Error("capabilities: provider readiness timeout"), {
        code: "PROVIDER_RPC_TIMEOUT", rpcStage: "capabilities", providerReadDispatched: false,
      }));
    }
    return Promise.resolve({ ok: true, pending: false, content: "saved reply" });
  } });
  const recovered = await readWithRecovery(submitted, 4, Date.now() + 2000, 1);
  assert.equal(recovered.content, "saved reply");
  assert.deepEqual(calls, [
    { runId: submitted.runId, type: "aiDebate:readSubmittedResponse" },
    { runId: submitted.runId, type: "aiDebate:readSubmittedResponse" },
  ]);

  let launchedReadAttempts = 0;
  const lostReplyRecovery = execute({ sendProviderMessage(_tabId, job, type, extra) {
    launchedReadAttempts += 1;
    calls.push({ runId: extra.runId, type });
    if (launchedReadAttempts === 1) {
      return Promise.reject(Object.assign(new Error("收集 AI 回覆: message port closed"), {
        code: "PROVIDER_RPC_TIMEOUT", rpcStage: "收集 AI 回覆", providerReadDispatched: true,
      }));
    }
    return Promise.resolve({ ok: true, pending: false, content: "saved reply" });
  } });
  const afterLostReply = await lostReplyRecovery(submitted, 4, Date.now() + 2000, 1);
  assert.equal(afterLostReply.content, "saved reply");
  assert.equal(launchedReadAttempts, 2);
  assert.deepEqual(calls.slice(-2), [
    { runId: submitted.runId, type: "aiDebate:readSubmittedResponse" },
    { runId: submitted.runId, type: "aiDebate:readSubmittedResponse" },
  ]);

  for (const failure of [
    { code: "PROVIDER_RPC_TIMEOUT", rpcStage: "collect", providerReadDispatched: undefined },
    { code: "PROVIDER_RPC_TIMEOUT", rpcStage: "content injection", providerReadDispatched: false },
    { code: "PROVIDER_RPC_TIMEOUT", rpcStage: "capabilities after injection", providerReadDispatched: false },
    { code: "PROVIDER_RPC_TIMEOUT", rpcStage: "capabilities", providerReadDispatched: true },
  ]) {
    let attempts = 0;
    const read = execute({ sendProviderMessage() {
      attempts += 1;
      return Promise.reject(Object.assign(new Error("provider readiness timeout"), failure));
    } });
    await assert.rejects(read(submitted, 4, Date.now() + 2000, 1), (error) => error.code === failure.code);
    assert.equal(attempts, 1);
  }

  let deadlineAttempts = 0;
  let clock = 1000;
  const deadlineRead = execute({ sendProviderMessage() {
    deadlineAttempts += 1;
    return Promise.reject(Object.assign(new Error("capabilities timeout"), {
      code: "PROVIDER_RPC_TIMEOUT", rpcStage: "capabilities", providerReadDispatched: false,
    }));
  }, now: () => clock, delay: async (ms) => { clock += ms; } });
  await assert.rejects(deadlineRead(submitted, 4, clock + 20, 1), (error) => error.code === "PROVIDER_RESPONSE_TIMEOUT");
  assert.equal(deadlineAttempts, 1);

  let cancelled = false;
  let cancelledAttempts = 0;
  const cancelRead = execute({
    sendProviderMessage() {
      cancelledAttempts += 1;
      return Promise.reject(Object.assign(new Error("capabilities timeout"), {
        code: "PROVIDER_RPC_TIMEOUT", rpcStage: "capabilities", providerReadDispatched: false,
      }));
    },
    isCancelled: () => cancelled,
    delay: async () => { cancelled = true; },
  });
  await assert.rejects(cancelRead(submitted, 4, Date.now() + 2000, 1), (error) => error.code === "RUN_CANCELLED");
  assert.equal(cancelledAttempts, 1);
});

test("Meta input write faults wait for manual repair rather than automatically resending", async () => {
  const script = await readFile("src/background/service-worker.js", "utf8");

  assert.match(script, /META_INPUT_REFRESH_RETRIES = 0/);
  assert.match(script, /error\.code === "PROVIDER_INPUT_WRITE_FAILED"/);
  assert.match(script, /job\.provider === "meta"/);
  assert.match(script, /refreshMetaInputProvider/);
  assert.match(script, /meta-input-refresh/);
  assert.match(script, /metaInputRetryCount \+ 1/);
});



test("nextRound validates phase, mode, and action before starting a run", async () => {
  const script = await readFile("src/background/service-worker.js", "utf8");
  const nextRoundHandler = script.slice(
    script.indexOf('if (message.type === "aiDebate:nextRound")'),
    script.indexOf('if (message.type === "aiDebate:stop")'),
  );

  assert.ok(
    nextRoundHandler.indexOf("validateNextRound(message.action)") <
      nextRoundHandler.indexOf("runToken = runController.start()"),
  );
  assert.ok(nextRoundHandler.includes("if (!runToken) {"));
  assert.ok(nextRoundHandler.includes("runRevision = lifecycleRevision"));
  assert.ok(nextRoundHandler.includes("lifecycleRevision !== runRevision"));
  assert.ok(
    nextRoundHandler.indexOf("await publishState(runToken)") <
      nextRoundHandler.lastIndexOf("runController.cancel()"),
  );
});

test("stop remembers a preflight reservation before the control operation cancels it", async () => {
  const script = await readFile("src/background/service-worker.js", "utf8");
  const stopHandler = script.slice(
    script.indexOf('if (message.type === "aiDebate:stop")'),
    script.indexOf("return false;", script.indexOf('if (message.type === "aiDebate:stop")')),
  );

  assert.ok(
    stopHandler.indexOf("const hadActiveOperation = runtimeState.busy || runController.isReserved()") <
      stopHandler.indexOf('beginControlOperation("stop")'),
  );
  assert.match(stopHandler, /runtimeState\.busy \|\| hadActiveOperation/);
});

test("runtime retention and entitlement fallback are explicit", async () => {
  const script = await readFile("src/background/service-worker.js", "utf8");

  assert.ok(script.includes("await ensureRuntimeStateRetention();"));
  assert.ok(script.includes("if (!Number.isFinite(state.savedAt)) state.savedAt = Date.now();"));
  assert.equal(script.includes("savedAt: Date.now(),\n  };\n  let stateToPublish"), false);
  assert.ok(script.includes("return entitlementsForPlan(previous?.plan, previous?.sheepMode ?? previous?.isPro)"));
  assert.ok(script.includes("createIdleState(undefined, runtimeState.entitlements)"));
});

test("Reset clears the local author entitlement and publishes Free immediately", async () => {
  const storageData = {
    "aiDebate.entitlementPlan": "pro",
    "aiDebate.sheepMode.v1": true,
    "aiDebate.currentState": {
      savedAt: Date.now(),
      busy: false,
      status: "idle",
      entitlements: entitlementsForPlan("pro"),
    },
  };
  const sentMessages = [];
  let onMessage;
  const chrome = {
    runtime: {
      onInstalled: { addListener() {} },
      onMessage: { addListener(listener) { onMessage = listener; } },
      sendMessage(message) {
        sentMessages.push(message);
        return Promise.resolve();
      },
    },
    storage: {
      local: {
        async get(key) {
          return { [key]: storageData[key] };
        },
        async set(values) {
          Object.assign(storageData, values);
        },
        async remove(key) {
          delete storageData[key];
        },
      },
    },
  };

  globalThis.chrome = chrome;
  await import("../src/background/service-worker.js?reset-regression");

  const response = await new Promise((resolve) => {
    assert.equal(onMessage({ type: "aiDebate:reset" }, {}, resolve), true);
  });

  assert.equal(response.ok, true);
  assert.equal(response.state.entitlements.plan, "free");
  assert.equal(response.state.entitlements.isPro, false);
  assert.equal(response.state.entitlements.sheepMode, false);
  assert.ok(Object.values(response.state.entitlements.features).every(Boolean));
  assert.equal(storageData["aiDebate.sheepMode.v1"], undefined);
  assert.equal(storageData["aiDebate.entitlementPlan"], undefined);
  assert.equal(storageData["aiDebate.currentState"].entitlements.plan, "free");
  assert.equal(sentMessages.at(-1).state.entitlements.plan, "free");
});

test("bounded persistence keeps open-ended round slots after a long conversation", async () => {
  globalThis.chrome = {
    runtime: {
      onInstalled: { addListener() {} },
      onMessage: { addListener() {} },
    },
  };
  const { createBoundedPersistedState } = await import("../src/background/service-worker.js?bounded-round-regression");
  const providers = ["chatgpt", "gemini", "grok", "claude", "meta"];
  const rounds = Array.from({ length: 125 }, () =>
    Object.fromEntries(providers.map((provider) => [provider, "x".repeat(2200)])));
  rounds.at(-1).gemini = "";
  const state = {
    transcript: {
      activeProviders: providers,
      openEnded: true,
      debateRounds: 5,
      currentCritiqueRound: rounds.length,
      critiqueRounds: rounds,
    },
  };
  const bounded = createBoundedPersistedState(state);
  assert.equal(bounded.transcript.critiqueRounds.length, rounds.length);
  assert.equal(bounded.transcript.currentCritiqueRound, rounds.length);
  assert.deepEqual(bounded.transcript.critiqueRounds[0], {});
  assert.equal(bounded.transcript.critiqueRounds.at(-2).chatgpt.length, 1001);
  assert.equal(bounded.transcript.critiqueRounds.at(-1).chatgpt.length, 1001);
});

test("bounded quota fallback preserves departures so departed providers stay departed after reload", async () => {
  globalThis.chrome = {
    runtime: {
      onInstalled: { addListener() {} },
      onMessage: { addListener() {} },
    },
  };
  const { createBoundedPersistedState } = await import("../src/background/service-worker.js?bounded-departures-regression");
  const providers = ["chatgpt", "gemini", "grok", "claude", "meta"];
  const rounds = Array.from({ length: 125 }, () =>
    Object.fromEntries(providers.map((provider) => [provider, "x".repeat(2200)])));
  const state = {
    departedProviders: ["gemini"],
    departures: [{ provider: "gemini", departedAt: 123 }],
    transcript: {
      sessionId: "quota-departure-session",
      activeProviders: providers,
      departedProviders: ["gemini"],
      departures: [{ provider: "gemini", departedAt: 123 }],
      openEnded: true,
      debateRounds: 5,
      currentCritiqueRound: rounds.length,
      critiqueRounds: rounds,
    },
  };
  const bounded = createBoundedPersistedState(state);
  assert.deepEqual(bounded.departedProviders, ["gemini"]);
  assert.deepEqual(bounded.departures, [{ provider: "gemini", departedAt: 123 }]);
  assert.deepEqual(bounded.transcript.departedProviders, ["gemini"]);
  assert.deepEqual(bounded.transcript.departures, [{ provider: "gemini", departedAt: 123 }]);
});

test("parallel starts are serialized before validation and preflight", async () => {
  const storageData = { "aiDebate.currentState": undefined };
  let onMessage;
  const chrome = {
    runtime: {
      onInstalled: { addListener() {} },
      onMessage: { addListener(listener) { onMessage = listener; } },
      sendMessage() { return Promise.resolve(); },
    },
    storage: {
      local: {
        async get(key) { return { [key]: storageData[key] }; },
        async set(values) { Object.assign(storageData, values); },
        async remove(key) { delete storageData[key]; },
      },
    },
  };
  globalThis.chrome = chrome;
  await import("../src/background/service-worker.js?parallel-start-regression");

  const responses = [];
  const first = new Promise((resolve) => {
    responses.push(resolve);
    assert.equal(onMessage({ type: "aiDebate:start", mode: "basic", question: "" }, {}, resolve), true);
  });
  const second = new Promise((resolve) => {
    responses.push(resolve);
    assert.equal(onMessage({ type: "aiDebate:start", mode: "basic", question: "第二個" }, {}, resolve), true);
  });

  const secondResponse = await second;
  const firstResponse = await first;
  assert.equal(secondResponse.code, "BUSY");
  assert.equal(firstResponse.ok, false);
  assert.equal(storageData["aiDebate.currentState"].busy, false);
});

test("manual readiness never clears an active run state", async () => {
  const stored = {
    "aiDebate.currentState": {
      busy: false,
      status: "idle",
      phase: "idle",
      mode: "idle",
      errors: [],
      providerTabs: {},
      preflightResults: [],
      transcript: null,
      savedAt: Date.now(),
    },
  };
  let onMessage;
  const chrome = {
    runtime: {
      onInstalled: { addListener() {} },
      onMessage: { addListener(listener) { onMessage = listener; } },
      sendMessage() { return Promise.resolve(); },
    },
    storage: {
      local: {
        async get(key) { return { [key]: stored[key] }; },
        async set(values) { Object.assign(stored, values); },
        async remove(key) { delete stored[key]; },
      },
    },
  };
  globalThis.chrome = chrome;
  await import("../src/background/service-worker.js?readiness-busy-regression");

  const readiness = new Promise((resolve) => {
    assert.equal(onMessage({ type: "aiDebate:checkReadiness", provider: "grok" }, {}, resolve), true);
  });
  const start = new Promise((resolve) => {
    assert.equal(onMessage({ type: "aiDebate:start", mode: "basic", question: "" }, {}, resolve), true);
  });

  const response = await readiness;
  const startResponse = await start;
  assert.equal(response.ok, false);
  assert.equal(startResponse.ok, false);
  assert.equal(startResponse.code, "BUSY");
  assert.equal(stored["aiDebate.currentState"].busy, false);
});

test("reset survives storage quota failure and notifies only provider tabs", async () => {
  const stored = {
    "aiDebate.currentState": {
      busy: false,
      status: "idle",
      phase: "idle",
      mode: "idle",
      errors: [],
      providerTabs: { grok: 1 },
      savedAt: Date.now(),
    },
    "aiDebate.entitlementPlan": "pro",
  };
  const sent = [];
  let onMessage;
  const chrome = {
    runtime: {
      onInstalled: { addListener() {} },
      onMessage: { addListener(listener) { onMessage = listener; } },
      sendMessage() { return Promise.resolve(); },
    },
    storage: {
      local: {
        async get(key) { return { [key]: stored[key] }; },
        async set() { const error = new Error("QUOTA_BYTES"); error.code = "QUOTA_BYTES"; throw error; },
        async remove(key) { delete stored[key]; },
      },
    },
    tabs: {
      async get(tabId) { return { id: tabId, status: "loading", url: "https://grok.com/" }; },
      async query() {
        return [
          { id: 1, status: "loading", url: "https://grok.com/" },
          { id: 2, status: "complete", url: "https://example.com/" },
        ];
      },
      async sendMessage(tabId, message) {
        sent.push({ tabId, message });
        return { ok: true };
      },
    },
  };
  globalThis.chrome = chrome;
  await import("../src/background/service-worker.js?quota-abort-regression");

  const response = await new Promise((resolve) => {
    assert.equal(onMessage({ type: "aiDebate:reset" }, {}, resolve), true);
  });

  assert.equal(response.ok, true);
  assert.equal(response.state.entitlements.plan, "free");
  assert.deepEqual(sent, [{ tabId: 1, message: { type: "aiDebate:abortAutomation" } }]);
});

test("readiness falls back to a fresh provider tab when the requested tab is stale", async () => {
  const stored = { "aiDebate.currentState": undefined };
  let onMessage;
  let created = 0;
  const chrome = {
    runtime: {
      onInstalled: { addListener() {} },
      onMessage: { addListener(listener) { onMessage = listener; } },
      sendMessage() { return Promise.resolve(); },
    },
    storage: {
      local: {
        async get(key) { return { [key]: stored[key] }; },
        async set(values) { Object.assign(stored, values); },
        async remove(key) { delete stored[key]; },
      },
    },
    tabs: {
      async get(tabId) {
        if (tabId === 404) throw new Error("No such tab");
        return { id: tabId, status: "complete", url: "https://grok.com/" };
      },
      async create() { created += 1; return { id: 405 }; },
      async update() {},
      async sendMessage(_tabId, message) {
        if (message.type === "aiDebate:getCapabilities") {
          return { contentScriptVersion: "0.5.5-driver.22", driverContractVersion: 1 };
        }
        return { ready: true, status: "ready", checks: {} };
      },
    },
    scripting: { async executeScript() {} },
  };
  globalThis.chrome = chrome;
  await import("../src/background/service-worker.js?stale-readiness-regression");

  const response = await new Promise((resolve) => {
    assert.equal(onMessage({ type: "aiDebate:checkReadiness", provider: "grok", tabId: 404 }, {}, resolve), true);
  });

  assert.equal(response.ok, true);
  assert.equal(response.code, "READY");
  assert.equal(response.tabId, 405);
  assert.equal(created, 1);
});
test("provider tabs reuse matching open pages before creating a fresh one", async () => {
  const script = await readFile("src/background/service-worker.js", "utf8");
  const helperStart = script.indexOf("async function getOrCreateProviderTab");
  const helper = script.slice(
    helperStart,
    script.indexOf("async function activateProviderTab(", helperStart),
  );

  assert.match(helper, /candidateTabIds\.push\(options\.preferredTabId\)[\s\S]*candidateTabIds\.push\(boundTabId\)[\s\S]*for \(const candidateTabId of candidateTabIds\)/);
  assert.match(helper, /if \(!options\.forceNewTab\) \{[\s\S]*chrome\.tabs\.query\(\{ url: pattern \}\)/);
  assert.match(helper, /const existingTab = existingTabs\.find\(\(tab\) => isProviderTabReady\(tab, provider\)\)/);
  assert.ok(helper.includes("chrome.tabs.create({ url: provider.startUrl, active: options.activate !== false })"));
  assert.ok(helper.indexOf("for (const candidateTabId of candidateTabIds)") < helper.indexOf("chrome.tabs.create"));
});

test("provider abort and cleanup messages cannot block control operations forever", async () => {
  const script = await readFile("src/background/service-worker.js", "utf8");
  const notifyStart = script.indexOf("async function notifyProviderAbortOperations");
  const notify = script.slice(notifyStart, script.indexOf("async function finishWithError", notifyStart));

  assert.match(script, /const PROVIDER_CONTROL_TIMEOUT_MS = 3000/);
  assert.equal((notify.match(/withProviderControlTimeout\(/g) || []).length, 3);
  assert.match(notify, /Promise\.race\(\[promise, timeout\]\)/);
  assert.match(notify, /clearTimeout\(timeoutId\)/);
});

test("overload recovery failures are converted to provider results", async () => {
  const script = (await readFile("src/background/service-worker.js", "utf8")).replace(/\r\n/g, "\n");

  assert.ok(script.includes("try {\n        await refreshOverloadedProvider"));
  assert.ok(script.includes("catch (retryError)"));
  assert.ok(script.includes("error = retryError;"));
});

test("service worker resolves chair strategies and routes anonymous summaries to a fresh tab", async () => {
  const script = await readFile("src/background/service-worker.js", "utf8");

  assert.match(script, /summaryStrategy/);
  assert.match(script, /resolveSummaryProvider/);
  assert.match(script, /resolveRandomProvider/);
  assert.match(script, /observerChair/);
  assert.match(script, /至少需勾選 3 家 AI/);
  assert.match(script, /anonymousReview/);
  assert.match(script, /forceNewTab: runtimeState\.summaryStrategy === "anonymousReview"/);
  assert.match(script, /getOrCreateProviderTab\(job\.provider, \{ forceNewTab: Boolean\(job\.forceNewTab\) \}\)/);
  const submit = script.slice(script.indexOf("async function submitProviderJob("), script.indexOf("async function collectProviderJob"));
  const collect = script.slice(script.indexOf("async function collectProviderJob("), script.indexOf("async function readSubmittedResponseWithRetry"));
  assert.match(submit, /if \(job\.forceNewTab\) \{[\s\S]*?const \{ sourceTab: _sourceTab, \.\.\.freshJob \} = job/);
  assert.match(submit, /forceNewTab: Boolean\(job\.forceNewTab\)/);
  assert.match(submit, /return await submitProviderJob\([\s\S]*?forceNewTab: Boolean\(job\.forceNewTab\)/);
  assert.match(submit, /runId: response\.runId \|\| runId,[\s\S]*?forceNewTab: Boolean\(job\.forceNewTab\)/);
  assert.match(collect, /forceNewTab: Boolean\(submitted\.forceNewTab\)/);
  assert.match(collect, /return await sendJob\([\s\S]*?forceNewTab: Boolean\(submitted\.forceNewTab\)/);
  assert.match(script, /assertLinkedTabBindingsCurrent\(runtimeState\.linkedTabBindings, job\.provider, runToken\)/);
  assert.match(script, /async function applyLinkedConversationTransition[\s\S]*?response\?\.conversationTransition/);
});

test("summary provider messages use a longer phase-aware timeout", async () => {
  const script = await readFile("src/background/service-worker.js", "utf8");

  const generalTimeout = Number(script.match(/const PROVIDER_TIMEOUT_MS = (\d+)/)?.[1]);
  const summaryTimeout = Number(script.match(/const SUMMARY_PROVIDER_TIMEOUT_MS = (\d+)/)?.[1]);

  assert.ok(Number.isFinite(generalTimeout));
  assert.ok(Number.isFinite(summaryTimeout));
  assert.ok(summaryTimeout > generalTimeout);
  assert.match(script, /phase === "summary" \|\| phase === "source-summary"/);
  assert.match(script, /timeoutMs: getProviderTimeoutMs\(job\.phase\)/);
});


test("service-worker persistence keeps cancellable submissions and repair continuations recoverable", async () => {
  const script = await readFile("src/background/service-worker.js", "utf8");
  const recovery = await readFile("src/background/sessionRecovery.js", "utf8");
  const submit = script.slice(script.indexOf("async function submitProviderJob("), script.indexOf("async function collectProviderJob"));
  const messageSender = script.slice(script.indexOf("async function sendProviderMessage("), script.indexOf("function getProviderTimeoutMs"));
  const resumed = script.slice(script.indexOf("async function resumeRepairedMeeting"), script.indexOf("function recordProviderResult"));
  const clearHandler = script.slice(script.indexOf('if (message.type === "aiDebate:clearLocalData")'), script.indexOf('if (message.type === "aiDebate:start")'));
  const departure = script.slice(script.indexOf('if (message.type === "aiDebate:departProvider")'), script.indexOf('if (["aiDebate:captureLinkedReplies"'));

  assert.match(submit, /await publishState\(runToken\);[\s\S]*?runController\.assertCurrent\(runToken\);\s*const response = await sendProviderMessage/);
  assert.match(messageSender, /type === "aiDebate:submitPrompt" && options\.runToken !== undefined[\s\S]*?runController\.assertCurrent\(options\.runToken\)/);
  assert.match(clearHandler, /\.catch\(\(error\) => \{[\s\S]*?MEETING_ARCHIVE_READ_FAILED[\s\S]*?\}\)\s*\.then\(async/);
  assert.doesNotMatch(script, /runtimeState = \{ \.\.\.runtimeState, workflowCheckpoint: null \};\s*await publishState\(runToken\);\s*return \{\s*ok: false,\s*provider: (?:job|submitted)\.provider/);
  assert.match(departure, /currentSummaryProvider !== message\.provider[\s\S]*?departedProviders\.includes\(currentSummaryProvider\)/);
  assert.match(resumed, /busy: true, status: "running"[\s\S]*?await runJobs\(pause\.remainingJobs[\s\S]*?if \(plan\.type === "planned"\)/);
  const resumedJobs = resumed.slice(resumed.indexOf("if (pause.remainingJobs.length)"), resumed.indexOf('if (plan.type === "planned")'));
  assert.doesNotMatch(resumedJobs, /repairPause: null/);
  assert.match(recovery, /recoverInterruptedRepairPause\(normalized\)/);
  assert.match(recovery, /checkpoint\?\.provider === job\.provider && checkpoint\?\.phase === phase/);
  assert.match(recovery, /jobsToRecover = jobsEngine\.buildFinalJobs\(\)/);
  assert.match(recovery, /jobsToRecover = jobsEngine\.buildRevealJobs\(\)/);
  assert.match(script, /allowReducedState: !nextState && !hasManualReplies/);
  assert.equal((script.match(/interactiveMode: Boolean\(options\.interactiveMode\),/g) || []).length >= 3, true);
});


test("interrupted refresh checkpoints retry only explicit undispatched Meta writes", () => {
  const providers = ["chatgpt", "gemini"];
  const makeState = (stage) => {
    const engine = new DebateEngine(providers);
    engine.start("refresh retry checkpoint");
    return {
      savedAt: Date.now(), busy: true, status: "running", phase: "first-round", mode: "fast",
      activeProviders: providers, transcript: engine.snapshot(),
      workflowCheckpoint: { stage, provider: "chatgpt", phase: "first-round" },
      providerDiagnostics: { chatgpt: { stage, phase: "first-round" } },
    };
  };
  const createIdle = () => ({ status: "idle", busy: false, phase: "done", activeProviders: providers, errors: [] });

  const metaRetry = recoverSession(makeState("meta-input-refresh"), createIdle);
  assert.equal(pendingReplyRepairs(metaRetry.state).length, 0);
  assert.deepEqual(metaRetry.state.repairPause.remainingJobs.map(({ provider }) => provider), providers);

  const overloadRetry = recoverSession(makeState("overload-refresh"), createIdle);
  assert.deepEqual(pendingReplyRepairs(overloadRetry.state).map(({ provider }) => provider), ["chatgpt"]);
  assert.deepEqual(overloadRetry.state.repairPause.remainingJobs.map(({ provider }) => provider), ["gemini"]);
});

test("interrupted reveal dispatch creates a repairable reaction without replacing saved reactions", () => {
  const providers = ["chatgpt", "gemini"];
  const engine = new DebateEngine(providers, "chatgpt", 1, { openEnded: true, interactionStyle: "imposter" });
  engine.start("reveal repair checkpoint");
  engine.recordAnswer("chatgpt", "chatgpt first answer");
  engine.recordAnswer("gemini", "gemini first answer");
  engine.buildReveal();
  engine.recordReveal("gemini", "已保存的揭曉反應");
  const recovered = recoverSession({
    savedAt: Date.now(), busy: true, status: "running", phase: "reveal", mode: "fast",
    activeProviders: providers, transcript: engine.snapshot(),
    workflowCheckpoint: { stage: "collecting", provider: "chatgpt", phase: "reveal" },
    repairPause: { target: "answer", pausedPhase: "first-round", remainingJobs: [],
      resumePlan: { type: "planned", nextRound: 1, scheduler: "fast", interactiveMode: false } },
    providerDiagnostics: {
      chatgpt: { stage: "waiting-response", phase: "reveal" },
      gemini: { stage: "received", phase: "reveal" },
    },
  }, () => ({ status: "idle", busy: false, phase: "done", activeProviders: providers, errors: [] }));

  assert.deepEqual(pendingReplyRepairs(recovered.state).map(({ provider, phase }) => ({ provider, phase })),
    [{ provider: "chatgpt", phase: "reveal" }]);
  assert.equal(recovered.state.transcript.reveal.reactions.gemini, "已保存的揭曉反應");
  assert.equal(recovered.state.repairPause.target, "reveal");
});
