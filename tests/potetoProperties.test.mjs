import test from "node:test";
import assert from "node:assert/strict";
import { buildRoundZero, MAX_ROUND_ZERO_QUOTE_CHARS, ROUND_ZERO_CONTEXT_TARGET_CHARS } from "../src/shared/roundZero.js";
import { DebateEngine } from "../src/background/debateEngine.js";

const SEED = 0x504f5445;

function random(seed = SEED) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function randomText(next, units) {
  const alphabet = ["中", "文", "é", "🪸", "🦀", "\n", "A", "🙂"];
  let text = "";
  while (text.length < units) {
    const char = alphabet[Math.floor(next() * alphabet.length)];
    if (text.length + char.length <= units) text += char;
  }
  return text;
}

function assertWellFormedUtf16(text, label) {
  for (let index = 0; index < text.length; index += 1) {
    const unit = text.charCodeAt(index);
    if (unit >= 0xd800 && unit <= 0xdbff) {
      const low = text.charCodeAt(index + 1);
      assert.ok(low >= 0xdc00 && low <= 0xdfff, `${label}: unpaired high surrogate at ${index}`);
      index += 1;
    } else {
      assert.ok(!(unit >= 0xdc00 && unit <= 0xdfff), `${label}: unpaired low surrogate at ${index}`);
    }
  }
}

test("Poteto property: seeded round-zero captures stay bounded and preserve Unicode", () => {
  const next = random();
  for (let caseIndex = 0; caseIndex < 120; caseIndex += 1) {
    const sourceCount = 1 + Math.floor(next() * 4);
    const sources = Array.from({ length: sourceCount }, (_, index) => {
      const messageCount = 1 + Math.floor(next() * 5);
      const messages = Array.from({ length: messageCount }, () => ({
        role: next() < 0.5 ? "User" : "AI",
        text: randomText(next, 20 + Math.floor(next() * 3000)),
      }));
      return {
        ok: true,
        provider: ["chatgpt", "gemini", "claude", "grok"][index],
        content: messages.map(({ role, text }) => `${role}:\n${text}`).join("\n\n"),
        messages,
      };
    });
    const note = `補充${randomText(next, 8 + Math.floor(next() * 40))}結尾`;
    const result = buildRoundZero(sources, note);

    assert.ok(result.question.length <= ROUND_ZERO_CONTEXT_TARGET_CHARS,
      `case ${caseIndex}: prompt ${result.question.length} > ${ROUND_ZERO_CONTEXT_TARGET_CHARS}`);
    assert.ok(result.question.endsWith(note), `case ${caseIndex}: note was truncated`);
    assert.equal(result.roundZero.sources.length, sourceCount);
    assertWellFormedUtf16(result.question, `case ${caseIndex} prompt`);
    let quotedUnits = 0;
    for (const [sourceIndex, source] of result.roundZero.sources.entries()) {
      assert.equal(source.content, sources[sourceIndex].content, `case ${caseIndex}: raw capture changed`);
      assertWellFormedUtf16(source.quote, `case ${caseIndex} quote ${sourceIndex}`);
      quotedUnits += source.quote.length;
    }
    assert.ok(quotedUnits <= MAX_ROUND_ZERO_QUOTE_CHARS, `case ${caseIndex}: all quotes exceeded the shared cap`);
  }
});

test("Poteto property: tiny round-zero budgets omit cleanly without malformed UTF-16", () => {
  const next = random(0x0badcafe);
  for (let sourceUnits = 1; sourceUnits <= 8; sourceUnits += 1) {
    const sourceText = randomText(next, sourceUnits * 512);
    for (let noteUnits = 58500; noteUnits <= 60000; noteUnits += 100) {
      const note = `N${"n".repeat(noteUnits - 1)}`;
      const result = buildRoundZero([{ ok: true, provider: "chatgpt", content: sourceText }], note);
      const label = `source length ${sourceText.length}, note length ${note.length}`;
      assertWellFormedUtf16(result.question, `${label} prompt`);
      assertWellFormedUtf16(result.roundZero.sources[0].quote, `${label} quote`);
    }
  }
});

test("Poteto property: seeded manual repairs survive snapshot restore exactly", () => {
  const next = random(0x13579bdf);
  for (let caseIndex = 0; caseIndex < 48; caseIndex += 1) {
    const engine = new DebateEngine(["chatgpt", "grok"], "chatgpt", 1, { openEnded: true });
    engine.start(`題目 ${caseIndex}`);
    engine.recordAnswer("grok", "正常回答");
    const rounds = 1 + Math.floor(next() * 8);
    for (let round = 1; round <= rounds; round += 1) {
      if (round > 1) engine.addChatRound();
      engine.markProviderError("chatgpt", `critique-${round}`, "測試故障");
      engine.recordCritique("grok", `Grok ${round}`, round);
      const before = engine.snapshot();
      const reply = `🦀 ${randomText(next, 12 + Math.floor(next() * 1800))} 尾端🪸`;
      engine.repairProviderReply({
        provider: "chatgpt",
        phase: `critique-${round}`,
        content: reply,
        expectedContent: before.critiqueRounds[round - 1].chatgpt,
        sessionId: before.sessionId,
      });
      const restored = DebateEngine.restore(JSON.parse(JSON.stringify(engine.snapshot())));
      assert.equal(restored.snapshot().critiqueRounds[round - 1].chatgpt, reply,
        `case ${caseIndex}, round ${round}: repaired reply changed after restore`);
      assert.equal(restored.snapshot().manualRepairs.at(-1).phase, `critique-${round}`);
    }
  }
});
