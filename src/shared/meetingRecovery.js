import { isProviderId } from "./providers.js";
import { normalizeText } from "./text.js";

// Match the provider page's single-message capture guard (JavaScript UTF-16 code units).
export const MAX_MANUAL_REPLY_CHARS = 250000;
export const MANUAL_REPLY_LIMIT_MESSAGE = `請貼上 1–${MAX_MANUAL_REPLY_CHARS.toLocaleString("en-US")} 字元的完整 AI 回覆；內容不會自動截斷。`;

export function isRecoverableReply(content) {
  return typeof content === "string" && (
    /^\[(?:錯誤[：:]|服務狀態[：:])/.test(content)
    || /^無法載入(?:這則|此則)?回覆[。.!]?$/.test(content.trim())
  );
}

export function normalizePastedReply(provider, content) {
  const text = normalizeText(content);
  if (provider === "gemini") return text.replace(/^Gemini 說了(?:[ \t]*\n+|(?=（|$))/, "").trim();
  return text;
}

export function pendingReplyRepairs(state) {
  if (state?.repairDiscarded) return [];
  const departed = new Set([...(state?.departedProviders || []), ...(state?.transcript?.departedProviders || [])]);
  const pending = [];
  const collect = (replies, phase) => {
    for (const [provider, content] of Object.entries(replies || {})) {
      if (isProviderId(provider) && !departed.has(provider) && isRecoverableReply(content)) pending.push({ provider, phase, content });
    }
  };
  collect(state?.transcript?.answers, "first-round");
  for (const [index, replies] of (state?.transcript?.critiqueRounds || []).entries()) {
    collect(replies, index === 0 ? "critique" : `critique-${index + 1}`);
  }
  collect(state?.summaries, "summary");
  if (state?.sourceProvider) collect({ [state.sourceProvider]: state.sourceSummary }, "source-summary");
  collect(state?.transcript?.reveal?.reactions, "reveal");
  return pending;
}
