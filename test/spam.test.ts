import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { describeSpamReport } from "../src/spam.ts";

describe("describeSpamReport", () => {
  it("keeps junk local when no report destination is set", () => {
    const result = describeSpamReport({ reportTo: null, hasRaw: true, canSend: true });
    assert.equal(result.shouldForward, false);
    assert.match(result.message, /没有设置举报收件人/);
    assert.match(result.message, /没有外送/);
  });

  it("forwards when destination, raw mail, and send binding are ready", () => {
    const result = describeSpamReport({
      reportTo: "desk@example.com",
      hasRaw: true,
      canSend: true,
    });
    assert.equal(result.shouldForward, true);
    assert.match(result.message, /desk@example\.com/);
  });

  it("does not invent an external report path without raw mail", () => {
    const result = describeSpamReport({
      reportTo: "desk@example.com",
      hasRaw: false,
      canSend: true,
    });
    assert.equal(result.shouldForward, false);
    assert.match(result.message, /无法外送/);
  });
});
