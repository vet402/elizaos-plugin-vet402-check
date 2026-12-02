/**
 * vet402 public check — wallet-independent, fail-open except explicit BLOCK.
 */

export const DEFAULT_VET402_CHECK = "https://vet402.com/api/v1/check";
const TIMEOUT_MS = 15_000;
const USER_AGENT = "elizaos-plugin-vet402-check/0.1.1";

export type Vet402Recommendation = "ALLOW" | "WARN" | "BLOCK";

export interface Vet402CheckBody {
  recommendation?: Vet402Recommendation | null;
  canonical_url?: string | null;
  not_in_catalog?: boolean;
  reasons?: Array<{ text?: string }>;
  evidence_age?: { text?: string } | null;
}

export interface Vet402CheckResult {
  ok: boolean;
  recommendation?: Vet402Recommendation | null;
  failOpen?: boolean;
  error?: string;
  body?: Vet402CheckBody;
}

export function recommendationFromBody(body: unknown): Vet402Recommendation | null {
  if (!body || typeof body !== "object") return null;
  const rec = (body as Vet402CheckBody).recommendation;
  if (rec === "ALLOW" || rec === "WARN" || rec === "BLOCK") return rec;
  return null;
}

export function formatCheckSummary(body: Vet402CheckBody): string {
  const lines: string[] = [];
  const rec = recommendationFromBody(body);
  if (rec) lines.push(`vet402 recommendation: ${rec}`);
  if (body.canonical_url) lines.push(`canonical_url: ${body.canonical_url}`);
  if (body.not_in_catalog) lines.push("not_in_catalog: true (no catalog record — not a safety guarantee)");
  if (Array.isArray(body.reasons)) {
    for (const r of body.reasons) {
      if (r?.text) lines.push(`- ${r.text}`);
    }
  }
  if (body.evidence_age?.text) lines.push(`evidence: ${body.evidence_age.text}`);
  return lines.join("\n");
}

export async function fetchVet402Check(
  resourceUrl: string,
  options: {
    method?: string;
    checkBase?: string;
    fetchImpl?: typeof fetch;
  } = {},
): Promise<Vet402CheckResult> {
  const checkBase = options.checkBase?.replace(/\?.*$/, "") || DEFAULT_VET402_CHECK;
  const checkUrl = new URL(checkBase);
  checkUrl.searchParams.set("url", resourceUrl);
  const method = (options.method || "GET").toUpperCase();
  if (method !== "GET") checkUrl.searchParams.set("method", method);

  const fetchImpl = options.fetchImpl ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const res = await fetchImpl(checkUrl.toString(), {
      headers: { "User-Agent": USER_AGENT },
      signal: controller.signal,
    });
    const text = await res.text();
    let body: Vet402CheckBody;
    try {
      body = JSON.parse(text) as Vet402CheckBody;
    } catch {
      return { ok: false, failOpen: true, error: "invalid_json" };
    }
    if (!res.ok) {
      return { ok: false, failOpen: true, error: "http_error", body };
    }
    const recommendation = recommendationFromBody(body);
    if (recommendation === "BLOCK") {
      return { ok: true, recommendation, body, failOpen: false };
    }
    if (recommendation === "ALLOW" || recommendation === "WARN") {
      return { ok: true, recommendation, body, failOpen: false };
    }
    // Missing or null recommendation (e.g. not_in_catalog) — fail-open, do not block pay.
    return {
      ok: true,
      recommendation: recommendation ?? null,
      body,
      failOpen: true,
      error: "missing_recommendation",
    };
  } catch (e: unknown) {
    const name = e && typeof e === "object" && "name" in e ? String((e as { name: string }).name) : "";
    const message =
      name === "AbortError" ? "timeout" : e instanceof Error ? e.message : "fetch_failed";
    return { ok: false, failOpen: true, error: message };
  } finally {
    clearTimeout(timer);
  }
}

export function shouldStopPayment(result: Vet402CheckResult): boolean {
  return result.recommendation === "BLOCK";
}

export function formatUncheckedMessage(result: Vet402CheckResult, url: string): string {
  if (result.error === "missing_recommendation" && result.body?.not_in_catalog === true) {
    return `vet402 has no record of this URL; proceeding (fail-open). URL: ${url}`;
  }
  return `vet402 check unavailable (${result.error}); proceeding (fail-open). URL: ${url}`;
}
