import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { shouldAutoSpam } from "../src/auto-spam.ts";
import type { AuthResult } from "../src/classify.ts";

function auth(partial: Partial<AuthResult>): AuthResult {
  return {
    authservId: "mx.cloudflare.net",
    dmarc: null,
    dkim: null,
    spf: null,
    dkimDomain: null,
    dmarcFrom: null,
    raw: "mx.cloudflare.net; dmarc=none",
    ...partial,
  };
}

describe("shouldAutoSpam", () => {
  it("flags AWS suspension mail from a non-amazon domain when DMARC is not pass", () => {
    assert.equal(
      shouldAutoSpam({
        source: "other",
        auth: auth({ dmarc: "none", dkim: "pass", dkimDomain: "chinamailservice.com" }),
        headerFrom: "AWS Support <notice@chinamailservice.com>",
        envelopeFrom: "bounce@mslogicmx.net",
        subject: "AWS account suspension notice",
        text: "Your Amazon Web Services account will be suspended. Open https://s3.example/ticket",
        html: null,
      }),
      true,
    );
  });

  it("does not flag when DMARC passes", () => {
    assert.equal(
      shouldAutoSpam({
        source: "other",
        auth: auth({ dmarc: "pass", dkim: "pass", dkimDomain: "odd.example" }),
        headerFrom: "billing@odd.example",
        envelopeFrom: "billing@odd.example",
        subject: "Account suspension notice",
        text: "Your account will be suspended",
        html: null,
      }),
      false,
    );
  });

  it("does not flag GitHub notifications even if subject mentions verify", () => {
    assert.equal(
      shouldAutoSpam({
        source: "github",
        auth: auth({ dmarc: "pass", dkim: "pass", dkimDomain: "github.com" }),
        headerFrom: "GitHub <notifications@github.com>",
        envelopeFrom: "noreply@github.com",
        subject: "[org/repo] Issue opened",
        text: "A comment was added",
        html: null,
      }),
      false,
    );
  });

  it("does not flag GitHub, Gitee, or npm verification mail", () => {
    assert.equal(
      shouldAutoSpam({
        source: "verify",
        auth: auth({ dmarc: "pass", dkim: "pass", dkimDomain: "github.com" }),
        headerFrom: "GitHub <noreply@github.com>",
        envelopeFrom: "noreply@github.com",
        subject: "Verify your email address",
        text: "Please verify your email",
        html: null,
      }),
      false,
    );
    assert.equal(
      shouldAutoSpam({
        source: "verify",
        auth: auth({ dmarc: "fail", dkim: "pass", dkimDomain: "gitee.com" }),
        headerFrom: "noreply@gitee.com",
        envelopeFrom: "bounce@sendcloud.net",
        subject: "激活邮箱",
        text: "请激活你的邮箱",
        html: null,
      }),
      false,
    );
    assert.equal(
      shouldAutoSpam({
        source: "verify",
        auth: auth({ dmarc: "none", dkim: "pass", dkimDomain: "npmjs.com" }),
        headerFrom: "npm <noreply@npmjs.com>",
        envelopeFrom: "bounce@email.npmjs.com",
        subject: "Verify your email address",
        text: "Please confirm your email for npm",
        html: null,
      }),
      false,
    );
  });

  it("does not flag npm notifications or npmjs.com senders", () => {
    assert.equal(
      shouldAutoSpam({
        source: "npm",
        auth: auth({ dmarc: "pass", dkim: "pass", dkimDomain: "npmjs.com" }),
        headerFrom: "npm <website@npmjs.com>",
        envelopeFrom: "bounce@email.npmjs.com",
        subject: "Package published",
        text: "example@1.0.0 was published",
        html: null,
      }),
      false,
    );
    assert.equal(
      shouldAutoSpam({
        source: "other",
        auth: auth({ dmarc: "none", dkim: "pass", dkimDomain: "email.npmjs.com" }),
        headerFrom: "support@npmjs.com",
        envelopeFrom: "bounce@email.npmjs.com",
        subject: "Account suspension notice",
        text: "Your account will be suspended",
        html: null,
      }),
      false,
    );
  });

  it("does not flag AWS-looking mail from amazon domains", () => {
    assert.equal(
      shouldAutoSpam({
        source: "other",
        auth: auth({ dmarc: "none", dkim: "pass", dkimDomain: "amazon.com" }),
        headerFrom: "aws-marketing-email-replies@amazon.com",
        envelopeFrom: "aws-marketing-email-replies@amazon.com",
        subject: "AWS account suspension notice",
        text: "Your Amazon Web Services account",
        html: null,
      }),
      false,
    );
  });

  it("does not flag ordinary untrusted mail without phishing copy", () => {
    assert.equal(
      shouldAutoSpam({
        source: "untrusted",
        auth: null,
        headerFrom: "friend@random.example",
        envelopeFrom: "friend@random.example",
        subject: "Hello",
        text: "Just saying hi",
        html: null,
      }),
      false,
    );
  });

  it("flags billing phishing with DMARC fail from an unknown domain", () => {
    assert.equal(
      shouldAutoSpam({
        source: "untrusted",
        auth: auth({ dmarc: "fail", dkim: "fail", dkimDomain: "invoice-pay.example" }),
        headerFrom: "billing@invoice-pay.example",
        envelopeFrom: "billing@invoice-pay.example",
        subject: "Payment overdue — final notice",
        text: "Your unpaid invoice is past due",
        html: null,
      }),
      true,
    );
  });
});
