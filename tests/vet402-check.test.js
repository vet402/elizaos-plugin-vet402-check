import { test } from "node:test";
import assert from "node:assert/strict";
import {
  recommendationFromBody,
  formatCheckSummary,
  fetchVet402Check,
  formatUncheckedMessage,
  shouldStopPayment,
} from "../dist/vet402-check.js";

test("recommendationFromBody", () => {
  assert.equal(recommendationFromBody({ recommendation: "ALLOW" }), "ALLOW");
  assert.equal(recommendationFromBody({ recommendation: "WARN" }), "WARN");
  assert.equal(recommendationFromBody({ recommendation: "BLOCK" }), "BLOCK");
  assert.equal(recommendationFromBody({ recommendation: null }), null);
  assert.equal(recommendationFromBody({}), null);
});

test("shouldStopPayment: only BLOCK", () => {
  assert.equal(shouldStopPayment({ ok: true, recommendation: "BLOCK" }), true);
  assert.equal(shouldStopPayment({ ok: true, recommendation: "WARN" }), false);
  assert.equal(shouldStopPayment({ ok: false, failOpen: true, error: "timeout" }), false);
});

test("formatCheckSummary includes recommendation", () => {
  const text = formatCheckSummary({
    recommendation: "WARN",
    canonical_url: "https://example.test/paid",
    reasons: [{ text: "Stale evidence." }],
  });
  assert.ok(text.includes("WARN"));
  assert.ok(text.includes("https://example.test/paid"));
});

test("fetchVet402Check: fail-open on HTTP error", async () => {
  const fetchImpl = async () => ({
    ok: false,
    status: 503,
    text: async () => "{}",
  });
  const result = await fetchVet402Check("https://example.test/x", { fetchImpl });
  assert.equal(result.failOpen, true);
  assert.notEqual(result.recommendation, "BLOCK");
});

test("fetchVet402Check: parses BLOCK", async () => {
  const payload = { recommendation: "BLOCK", reasons: [{ text: "Repeated empty delivery." }] };
  const fetchImpl = async () => ({
    ok: true,
    status: 200,
    text: async () => JSON.stringify(payload),
  });
  const result = await fetchVet402Check("https://example.test/x", { fetchImpl });
  assert.equal(result.recommendation, "BLOCK");
  assert.equal(shouldStopPayment(result), true);
});

test("fetchVet402Check: names itself in User-Agent", async () => {
  let headers;
  const fetchImpl = async (_url, init) => {
    headers = init.headers;
    return { ok: true, status: 200, text: async () => '{"recommendation":"ALLOW"}' };
  };
  await fetchVet402Check("https://example.test/x", { fetchImpl });
  assert.match(headers["User-Agent"], /^elizaos-plugin-vet402-check\/\d+\.\d+\.\d+$/);
});

test("formatUncheckedMessage: no record is not reported as unavailable", async () => {
  const fetchImpl = async () => ({
    ok: true,
    status: 200,
    text: async () => '{"recommendation":null,"not_in_catalog":true}',
  });
  const result = await fetchVet402Check("https://example.test/x", { fetchImpl });
  assert.equal(result.failOpen, true);
  assert.match(formatUncheckedMessage(result, "u"), /no record of this URL/);
  assert.match(formatUncheckedMessage({ ok: false, failOpen: true, error: "timeout" }, "u"), /unavailable \(timeout\)/);
});
