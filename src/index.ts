import type { Action, ActionResult, HandlerCallback, IAgentRuntime, Memory, Plugin } from "@elizaos/core";
import {
  DEFAULT_VET402_CHECK,
  fetchVet402Check,
  formatCheckSummary,
  shouldStopPayment,
} from "./vet402-check.js";

const URL_IN_TEXT = /https?:\/\/[^\s<>"')\]]+/i;

function extractUrl(text: string, options?: Record<string, unknown>): string | null {
  const fromOptions = options?.url ?? options?.x402Url ?? options?.resourceUrl;
  if (typeof fromOptions === "string" && fromOptions.trim()) return fromOptions.trim();
  const match = text.match(URL_IN_TEXT);
  return match ? match[0].replace(/[.,;]+$/, "") : null;
}

export const vet402CheckAction: Action = {
  name: "VET402_CHECK_X402_URL",
  description:
    "Before paying an x402-protected HTTP URL, call vet402's free check API and return ALLOW, WARN, or BLOCK from public delivery evidence. " +
    "Does not sign, hold keys, or spend. On API errors or missing verdict, fail-open (payment may proceed). Only BLOCK stops payment.",
  similes: ["CHECK_X402_DELIVERY", "VET402_PREFLIGHT", "X402_DELIVERY_CHECK"],
  validate: async (_runtime: IAgentRuntime, message: Memory) => {
    const text = message.content?.text ?? "";
    return URL_IN_TEXT.test(text) || text.toLowerCase().includes("x402");
  },
  handler: async (
    runtime: IAgentRuntime,
    message: Memory,
    _state,
    options,
    callback?: HandlerCallback,
  ): Promise<ActionResult> => {
    const text = message.content?.text ?? "";
    const url = extractUrl(text, options as Record<string, unknown> | undefined);
    if (!url) {
      const err = "No x402 URL found in the message or action params (url / x402Url / resourceUrl).";
      await callback?.({ text: err, source: message.content?.source });
      return { success: false, text: err, error: "missing_url" };
    }

    const baseSetting = runtime.getSetting("VET402_CHECK_BASE");
    const checkBase = typeof baseSetting === "string" && baseSetting.trim() ? baseSetting.trim() : DEFAULT_VET402_CHECK;

    const result = await fetchVet402Check(url, { checkBase });

    if (result.failOpen && result.error) {
      const msg =
        `vet402 check unavailable (${result.error}); proceeding (fail-open). URL: ${url}`;
      await callback?.({ text: msg, source: message.content?.source });
      return {
        success: true,
        text: msg,
        data: { url, failOpen: true, error: result.error },
      };
    }

    const summary = result.body ? formatCheckSummary(result.body) : `vet402 recommendation: ${result.recommendation ?? "unknown"}`;
    const blocked = shouldStopPayment(result);

    if (blocked) {
      const msg = `${summary}\n\nvet402 BLOCK — do not pay this endpoint.`;
      await callback?.({ text: msg, source: message.content?.source });
      return {
        success: false,
        text: msg,
        error: "vet402_block",
        data: { url, recommendation: "BLOCK", body: result.body },
      };
    }

    const warnNote =
      result.recommendation === "WARN"
        ? "\n\nvet402 WARN — show this evidence to the user before payment confirmation."
        : "";
    const msg = `${summary}${warnNote}`;
    await callback?.({ text: msg, source: message.content?.source });
    return {
      success: true,
      text: msg,
      data: {
        url,
        recommendation: result.recommendation,
        failOpen: result.failOpen ?? false,
        body: result.body,
      },
    };
  },
  examples: [
    [
      {
        name: "{{user}}",
        content: { text: "Check x402 delivery before pay: https://example.com/paid" },
      },
      {
        name: "{{agent}}",
        content: {
          text: "vet402 recommendation: ALLOW",
          actions: ["VET402_CHECK_X402_URL"],
        },
      },
    ],
  ],
};

export const vet402CheckPlugin: Plugin = {
  name: "vet402-x402-check",
  description:
    "Keyless vet402 pre-payment delivery check for x402 URLs. One action; fail-open unless BLOCK.",
  packageName: "elizaos-plugin-vet402-check",
  actions: [vet402CheckAction],
};

export default vet402CheckPlugin;

export {
  DEFAULT_VET402_CHECK,
  fetchVet402Check,
  formatCheckSummary,
  recommendationFromBody,
  shouldStopPayment,
} from "./vet402-check.js";