import { EmailMessage } from "cloudflare:email";
import PostalMime from "postal-mime";
import { shouldAutoSpam } from "./auto-spam";
import { classify, type MailSource } from "./classify";
import { classifyInputFromHeaders, headerBag } from "./headers";
import { extractLinks } from "./links";
import { verifiedDestinationEmails } from "./destinations";
import { parseGitIdentity } from "./identity-settings";
import { describeSpamReport } from "./spam";
import { asSub, notifyNewMail, readSubs, removeSub, serviceWorkerScript, upsertSub, writeSubs } from "./push";

const SOURCES = new Set<MailSource>(["github", "gitee", "npm", "verify", "other", "untrusted"]);

export default {
  async email(message, env, ctx): Promise<void> {
    await ensureSchema(env);
    const raw = await new Response(message.raw).arrayBuffer();
    await ingest(message, env, raw, ctx);
  },

  async fetch(request, env): Promise<Response> {
    await ensureSchema(env);
    const url = new URL(request.url);
    const user = request.headers.get("Cf-Access-Authenticated-User-Email");
    const identity = await getIdentity(env);

    if (request.method === "GET" && url.pathname === "/sw.js") {
      return new Response(serviceWorkerScript(), {
        headers: {
          "content-type": "application/javascript; charset=utf-8",
          "cache-control": "no-cache",
          "service-worker-allowed": "/",
        },
      });
    }

    if (url.pathname === "/push/subscribe" && request.method === "POST") {
      return savePushSubscription(request, env);
    }

    if (url.pathname === "/push/unsubscribe" && request.method === "POST") {
      return dropPushSubscription(request, env);
    }

    if (request.method === "GET" && url.pathname === "/favicon.ico") {
      return new Response(faviconSvg(), {
        headers: { "content-type": "image/svg+xml", "cache-control": "public, max-age=86400" },
      });
    }

    if (url.pathname === "/api/bootstrap" && request.method === "GET") {
      return json({
        user,
        identity: {
          user_name: identity.user_name,
          user_email: identity.user_email,
          gpg_fingerprint: identity.gpg_fingerprint,
          github_verified: identity.github_verified,
          gitee_verified: identity.gitee_verified,
        },
        theme: await loadTheme(env),
        forwardTo: await env.CONFIG.get("forward_verify_to"),
        reportTo: await env.CONFIG.get("report_spam_to"),
        pushPublicKey: env.VAPID_PUBLIC_KEY || null,
      });
    }

    if (url.pathname === "/api/messages" && request.method === "GET") {
      const sourceParam = url.searchParams.get("source");
      const source = sourceParam && SOURCES.has(sourceParam as MailSource) ? (sourceParam as MailSource) : null;
      const junk = url.searchParams.get("mailbox") === "junk" || url.searchParams.get("spam") === "1";
      const rows = await listMessages(env, source, junk);
      return json({ messages: rows.map((row) => publicMessage(row, false)), mailbox: junk ? "junk" : "inbox" });
    }

    const apiMessage = url.pathname.match(/^\/api\/messages\/([^/]+)$/);
    if (apiMessage && request.method === "GET") {
      const id = decodeURIComponent(apiMessage[1]);
      const msg = await env.DB.prepare("SELECT * FROM messages WHERE id = ?").bind(id).first<StoredMessage>();
      if (!msg) return json({ message: "账册里找不到这封信。回到列表看最近的记录。" }, 404);
      await env.DB.prepare("UPDATE messages SET read = 1 WHERE id = ?").bind(id).run();
      return json(publicMessage({ ...msg, read: 1 }, true));
    }

    if (apiMessage && request.method === "DELETE") {
      return deleteMessage(env, decodeURIComponent(apiMessage[1]));
    }

    const spamMatch = url.pathname.match(/^\/api\/messages\/([^/]+)\/spam$/);
    if (spamMatch && request.method === "POST") {
      return setSpamFlag(request, env, decodeURIComponent(spamMatch[1]));
    }

    const reportMatch = url.pathname.match(/^\/api\/messages\/([^/]+)\/report$/);
    if (reportMatch && request.method === "POST") {
      return reportSpam(env, identity, decodeURIComponent(reportMatch[1]));
    }

    if (url.pathname === "/api/destinations" && request.method === "GET") {
      const listed = await listVerifiedDestinations(env, identity.user_email);
      return json({ destinations: listed.destinations, message: listed.message });
    }

    if (url.pathname === "/api/settings" && request.method === "POST") {
      return saveSettings(request, env, identity.user_email);
    }

    const rawMatch = url.pathname.match(/^\/m\/([^/]+)\/raw$/);
    if (rawMatch && request.method === "GET") {
      const id = decodeURIComponent(rawMatch[1]);
      const msg = await env.DB.prepare("SELECT r2_key FROM messages WHERE id = ?").bind(id).first<{ r2_key: string | null }>();
      if (!msg) return json({ message: "账册里找不到这封信。回到列表看最近的记录。" }, 404);
      if (!msg.r2_key) return json({ message: "这封信没有保存原始邮件。" }, 404);
      const raw = await env.MAIL.get(msg.r2_key, "arrayBuffer");
      if (!raw) return json({ message: "记录还在，原始邮件不在。回账册继续看其它信。" }, 404);
      return new Response(raw, {
        headers: {
          "content-type": "message/rfc822",
          "content-disposition": `attachment; filename="${id}.eml"`,
        },
      });
    }

    if (url.pathname.startsWith("/api/")) {
      return json({ message: "没有这个接口。" }, 404);
    }

    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;

async function ensureSchema(env: Env): Promise<void> {
  try {
    await env.DB.prepare("ALTER TABLE messages ADD COLUMN spam INTEGER NOT NULL DEFAULT 0").run();
  } catch {
    // Column already exists on upgraded databases.
  }
}

async function ingest(message: ForwardableEmailMessage, env: Env, raw: ArrayBuffer, ctx: ExecutionContext): Promise<void> {
  const parsed = await PostalMime.parse(raw);
  const headers = headerBag(message.headers);
  const result = classify(
    classifyInputFromHeaders(message.headers, message.from, {
      fromAddress: parsed.from?.address ?? null,
      subject: parsed.subject ?? null,
      text: parsed.text ?? null,
      html: parsed.html ?? null,
    }),
  );

  const messageId = headers.get("message-id") || parsed.messageId || null;
  if (messageId) {
    const existing = await env.DB.prepare(
      "SELECT id FROM messages WHERE message_id = ? AND rcpt_to = ?",
    )
      .bind(messageId, message.to)
      .first<{ id: string }>();
    if (existing) return;
  }

  const id = crypto.randomUUID();
  const received = Date.now();
  const dt = new Date(received);
  const key = `mail/${dt.getUTCFullYear()}/${String(dt.getUTCMonth() + 1).padStart(2, "0")}/${id}.eml`;
  const links = extractLinks(parsed.text ?? null, parsed.html ?? null);
  const headerFrom =
    formatAddress(parsed.from?.name, parsed.from?.address) || headers.get("from");
  const subject = parsed.subject ?? headers.get("subject") ?? null;
  const autoSpam = shouldAutoSpam({
    source: result.source,
    auth: result.auth,
    headerFrom,
    envelopeFrom: message.from,
    subject,
    text: parsed.text ?? null,
    html: parsed.html ?? null,
  });
  const spamFlag = autoSpam ? 1 : 0;

  await env.MAIL.put(key, raw);
  let saved = false;
  try {
    await env.DB.prepare(
      `INSERT INTO messages (
        id, message_id, received_at, envelope_from, header_from, rcpt_to, source,
        auth_dmarc, auth_dkim, subject, r2_key, size_bytes, github_reason,
        text_preview, html, links, read, spam
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
    )
      .bind(
        id,
        messageId,
        received,
        message.from,
        headerFrom,
        message.to,
        result.source,
        result.auth?.dmarc ?? null,
        result.auth?.dkim ?? null,
        subject,
        key,
        message.rawSize,
        result.githubReason,
        clip(parsed.text ?? null, 8000),
        clip(parsed.html ?? null, 100000),
        JSON.stringify(links),
        spamFlag,
      )
      .run();
    saved = true;
  } catch (err) {
    const text = String(err);
    if (!/UNIQUE/i.test(text)) throw err;
  }

  if (saved && !autoSpam) {
    ctx.waitUntil(notifyNewMail(env, { id, subject, source: result.source }));
  }

  if (result.source === "verify") {
    const dest = await env.CONFIG.get("forward_verify_to");
    if (dest && dest.includes("@")) {
      try {
        await message.forward(dest, new Headers({ "X-Git-Inbox-Id": id }));
      } catch (err) {
        console.log(JSON.stringify({ msg: "forward_failed", dest, err: String(err) }));
      }
    }
  }

  console.log(
    JSON.stringify({
      msg: "ingested",
      id,
      source: result.source,
      spam: spamFlag,
      auto_spam: autoSpam,
      from: message.from,
      to: message.to,
      subject,
    }),
  );
}

async function listMessages(env: Env, source: MailSource | null, junk: boolean): Promise<StoredMessage[]> {
  const spam = junk ? 1 : 0;
  const sql = source
    ? "SELECT * FROM messages WHERE IFNULL(spam, 0) = ? AND source = ? ORDER BY received_at DESC LIMIT 100"
    : "SELECT * FROM messages WHERE IFNULL(spam, 0) = ? ORDER BY received_at DESC LIMIT 100";
  const stmt = source ? env.DB.prepare(sql).bind(spam, source) : env.DB.prepare(sql).bind(spam);
  const { results } = await stmt.all<StoredMessage>();
  return results ?? [];
}

async function deleteMessage(env: Env, id: string): Promise<Response> {
  const msg = await env.DB.prepare("SELECT id, r2_key FROM messages WHERE id = ?")
    .bind(id)
    .first<{ id: string; r2_key: string | null }>();
  if (!msg) return json({ message: "账册里找不到这封信。回到列表看最近的记录。" }, 404);
  if (msg.r2_key) {
    try {
      await env.MAIL.delete(msg.r2_key);
    } catch (err) {
      console.log(JSON.stringify({ msg: "mail_delete_failed", key: msg.r2_key, err: String(err) }));
    }
  }
  await env.DB.prepare("DELETE FROM messages WHERE id = ?").bind(id).run();
  return json({ message: "已删除这封信。", deleted: true });
}

async function setSpamFlag(request: Request, env: Env, id: string): Promise<Response> {
  const body = (await request.json().catch(() => null)) as { spam?: unknown } | null;
  const spam = body?.spam === true || body?.spam === 1 || body?.spam === "1";
  const clear = body?.spam === false || body?.spam === 0 || body?.spam === "0";
  if (!spam && !clear) return json({ message: "请标明是标记垃圾还是取消垃圾。" }, 400);
  const msg = await env.DB.prepare("SELECT id FROM messages WHERE id = ?").bind(id).first<{ id: string }>();
  if (!msg) return json({ message: "账册里找不到这封信。回到列表看最近的记录。" }, 404);
  await env.DB.prepare("UPDATE messages SET spam = ? WHERE id = ?").bind(spam ? 1 : 0, id).run();
  const row = await env.DB.prepare("SELECT * FROM messages WHERE id = ?").bind(id).first<StoredMessage>();
  return json({
    message: spam ? "已标为垃圾。" : "已移出垃圾箱。",
    message_row: row ? publicMessage(row, true) : null,
  });
}

async function reportSpam(env: Env, identity: IdentityRow, id: string): Promise<Response> {
  const msg = await env.DB.prepare("SELECT * FROM messages WHERE id = ?").bind(id).first<StoredMessage>();
  if (!msg) return json({ message: "账册里找不到这封信。回到列表看最近的记录。" }, 404);

  await env.DB.prepare("UPDATE messages SET spam = 1 WHERE id = ?").bind(id).run();
  const reportTo = await env.CONFIG.get("report_spam_to");
  const plan = describeSpamReport({
    reportTo,
    hasRaw: Boolean(msg.r2_key),
    canSend: Boolean(env.EMAIL),
  });

  let forwarded = false;
  if (plan.shouldForward && reportTo && msg.r2_key && env.EMAIL) {
    const listed = await listVerifiedDestinations(env, identity.user_email);
    if (listed.message) {
      const row = await env.DB.prepare("SELECT * FROM messages WHERE id = ?").bind(id).first<StoredMessage>();
      return json({
        message: `已标为垃圾。${listed.message}原信没有外送。`,
        forwarded: false,
        message_row: row ? publicMessage(row, true) : null,
      });
    }
    const dest = listed.destinations.find((email) => email.toLowerCase() === reportTo.toLowerCase());
    if (!dest) {
      await env.CONFIG.delete("report_spam_to");
      const row = await env.DB.prepare("SELECT * FROM messages WHERE id = ?").bind(id).first<StoredMessage>();
      return json({
        message: "已标为垃圾。举报收件人已不在已验证 destination 里，原信没有外送。请到设置里重选。",
        forwarded: false,
        message_row: row ? publicMessage(row, true) : null,
      });
    }
    const raw = await env.MAIL.get(msg.r2_key, "arrayBuffer");
    if (!raw) {
      const row = await env.DB.prepare("SELECT * FROM messages WHERE id = ?").bind(id).first<StoredMessage>();
      return json({
        message: "已标为垃圾。原始邮件不在，无法外送。",
        forwarded: false,
        message_row: row ? publicMessage(row, true) : null,
      });
    }
    const from = identity.user_email || env.PUBLIC_MAILBOX;
    const stream = new Response(raw).body;
    if (!stream) {
      const row = await env.DB.prepare("SELECT * FROM messages WHERE id = ?").bind(id).first<StoredMessage>();
      return json({
        message: "已标为垃圾。原始邮件无法读取，没有外送。",
        forwarded: false,
        message_row: row ? publicMessage(row, true) : null,
      });
    }
    try {
      await env.EMAIL.send(new EmailMessage(from, dest, stream));
      forwarded = true;
    } catch (err) {
      console.log(JSON.stringify({ msg: "spam_report_forward_failed", dest, err: String(err) }));
      const row = await env.DB.prepare("SELECT * FROM messages WHERE id = ?").bind(id).first<StoredMessage>();
      return json({
        message: "已标为垃圾。外送失败，原信只留在垃圾箱。",
        forwarded: false,
        message_row: row ? publicMessage(row, true) : null,
      });
    }
  }

  const row = await env.DB.prepare("SELECT * FROM messages WHERE id = ?").bind(id).first<StoredMessage>();
  return json({
    message: forwarded ? `已标为垃圾，并把原信转到 ${reportTo}。` : plan.message,
    forwarded,
    message_row: row ? publicMessage(row, true) : null,
  });
}

async function listVerifiedDestinations(
  env: Env,
  identityEmail: string,
): Promise<{ destinations: string[]; message: string | null }> {
  if (!env.CF_API_TOKEN || !env.CF_ACCOUNT_ID) {
    return { destinations: [], message: "还不能读取 Email Routing 里的地址。" };
  }
  const rows: unknown[] = [];
  for (let page = 1; page <= 10; page++) {
    const response = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${env.CF_ACCOUNT_ID}/email/routing/addresses?per_page=50&page=${page}&verified=true`,
      { headers: { authorization: `Bearer ${env.CF_API_TOKEN}` } },
    );
    if (!response.ok) {
      return { destinations: [], message: "没有读到已验证的转发地址。过一会儿再打开设置。" };
    }
    const body = (await response.json()) as { result?: unknown; result_info?: { total_pages?: number } };
    if (Array.isArray(body.result)) rows.push(...body.result);
    if (page >= (body.result_info?.total_pages ?? 1)) break;
  }
  return { destinations: verifiedDestinationEmails(rows, identityEmail), message: null };
}

async function loadTheme(env: Env): Promise<ThemeChoice> {
  const raw = await env.CONFIG.get("ui_theme");
  if (raw === "light" || raw === "dark" || raw === "system") return raw;
  return "system";
}

async function settingsExtras(env: Env): Promise<{ theme: ThemeChoice; forwardTo: string | null; reportTo: string | null }> {
  return {
    theme: await loadTheme(env),
    forwardTo: await env.CONFIG.get("forward_verify_to"),
    reportTo: await env.CONFIG.get("report_spam_to"),
  };
}

async function saveSettings(request: Request, env: Env, identityEmail: string): Promise<Response> {
  const body = (await request.json().catch(() => null)) as {
    intent?: unknown;
    theme?: unknown;
    forward_to?: unknown;
    report_to?: unknown;
    user_name?: unknown;
    user_email?: unknown;
  } | null;
  const intent = String(body?.intent ?? "");
  if (intent === "identity") {
    const parsed = parseGitIdentity(body?.user_name, body?.user_email);
    if (!parsed.ok) return json({ message: parsed.message }, 400);
    await env.DB.prepare(
      `INSERT INTO identity (id, user_name, user_email) VALUES (1, ?, ?)
       ON CONFLICT(id) DO UPDATE SET user_name = excluded.user_name, user_email = excluded.user_email`,
    )
      .bind(parsed.userName, parsed.userEmail)
      .run();
    const saved = await getIdentity(env);
    return json({
      message: "身份已保存。",
      ...(await settingsExtras(env)),
      identity: {
        user_name: saved.user_name,
        user_email: saved.user_email,
        gpg_fingerprint: saved.gpg_fingerprint,
        github_verified: saved.github_verified,
        gitee_verified: saved.gitee_verified,
      },
    });
  }
  if (intent === "theme") {
    const next = String(body?.theme ?? "");
    if (next !== "light" && next !== "dark" && next !== "system") {
      return json({ message: "没有这个外观选项。重选后再保存。" }, 400);
    }
    await env.CONFIG.put("ui_theme", next);
    return json({
      message: "外观已保存。",
      ...(await settingsExtras(env)),
      theme: next,
    });
  }
  if (intent === "forward") {
    const requested = String(body?.forward_to ?? "").trim();
    if (!requested) {
      await env.CONFIG.delete("forward_verify_to");
      return json({
        message: "已停止转发验证信。",
        ...(await settingsExtras(env)),
        forwardTo: null,
      });
    }
    const listed = await listVerifiedDestinations(env, identityEmail);
    if (listed.message) return json({ message: listed.message }, 503);
    const dest = listed.destinations.find((email) => email.toLowerCase() === requested.toLowerCase());
    if (!dest) return json({ message: "这个地址不在已验证的 destination 里。重新选择后再保存。" }, 400);
    await env.CONFIG.put("forward_verify_to", dest);
    return json({
      message: "验证信会转到这个地址。",
      ...(await settingsExtras(env)),
      forwardTo: dest,
    });
  }
  if (intent === "report") {
    const requested = String(body?.report_to ?? "").trim();
    if (!requested) {
      await env.CONFIG.delete("report_spam_to");
      return json({
        message: "已取消举报收件人。举报只会标成垃圾，不会外送。",
        ...(await settingsExtras(env)),
        reportTo: null,
      });
    }
    const listed = await listVerifiedDestinations(env, identityEmail);
    if (listed.message) return json({ message: listed.message }, 503);
    const dest = listed.destinations.find((email) => email.toLowerCase() === requested.toLowerCase());
    if (!dest) return json({ message: "这个地址不在已验证的 destination 里。重新选择后再保存。" }, 400);
    await env.CONFIG.put("report_spam_to", dest);
    return json({
      message: "举报时会把原信转到这个地址。",
      ...(await settingsExtras(env)),
      reportTo: dest,
    });
  }
  return json({ message: "没有这项设置。回到设置页再保存。" }, 400);
}

async function savePushSubscription(request: Request, env: Env): Promise<Response> {
  if (!sameOrigin(request)) return new Response("来源不对。从设置页再开启。", { status: 403 });
  const sub = asSub(await request.json().catch(() => null));
  if (!sub) return new Response("订阅格式不对。重新开启通知。", { status: 400 });
  const list = await readSubs(env);
  await writeSubs(env, upsertSub(list, sub));
  return new Response(null, { status: 204 });
}

async function dropPushSubscription(request: Request, env: Env): Promise<Response> {
  if (!sameOrigin(request)) return new Response("来源不对。从设置页再关闭。", { status: 403 });
  const body = (await request.json().catch(() => null)) as { endpoint?: unknown } | null;
  const endpoint = body && typeof body.endpoint === "string" ? body.endpoint : "";
  if (!endpoint.startsWith("https://")) return new Response("没有这台订阅。", { status: 400 });
  await writeSubs(env, removeSub(await readSubs(env), endpoint));
  return new Response(null, { status: 204 });
}

function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("Origin");
  if (!origin) return false;
  return origin === new URL(request.url).origin;
}

async function getIdentity(env: Env): Promise<IdentityRow> {
  const row = await env.DB.prepare("SELECT * FROM identity WHERE id = 1").first<IdentityRow>();
  return (
    row ?? {
      id: 1,
      user_name: env.IDENTITY_NAME || "Git User",
      user_email: env.PUBLIC_MAILBOX || "git@example.com",
      gpg_fingerprint: null,
      github_verified: 0,
      gitee_verified: 0,
    }
  );
}

function formatAddress(name: string | undefined, address: string | undefined): string | null {
  if (!address) return null;
  return name ? `${name} <${address}>` : address;
}

function clip(value: string | null, max: number): string | null {
  if (!value) return null;
  return value.length > max ? `${value.slice(0, max)}…` : value;
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

function publicMessage(row: StoredMessage, full: boolean) {
  const summary = {
    id: row.id,
    received_at: row.received_at,
    envelope_from: row.envelope_from,
    header_from: row.header_from,
    rcpt_to: row.rcpt_to,
    source: row.source,
    auth_dmarc: row.auth_dmarc,
    auth_dkim: row.auth_dkim,
    subject: row.subject,
    github_reason: row.github_reason,
    read: row.read,
    spam: Number(row.spam) === 1 ? 1 : 0,
    has_raw: Boolean(row.r2_key),
  };
  if (!full) return summary;
  return { ...summary, text_preview: row.text_preview, html: row.html, links: parseLinks(row.links) };
}

function parseLinks(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

function faviconSvg(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="6" fill="#c23b22"/><path fill="#fff" d="M6 10h20v12H6z"/><path fill="#c23b22" d="M6 10l10 8 10-8"/></svg>`;
}
