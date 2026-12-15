import {
  extractEmailAddress,
  registeredDomain,
  type AuthResult,
  type MailSource,
} from "./classify";

export type AutoSpamInput = {
  source: MailSource;
  auth: AuthResult | null;
  headerFrom: string | null;
  envelopeFrom: string | null;
  subject: string | null;
  text: string | null;
  html: string | null;
};

const SUSPEND_RE =
  /\b(account\s+suspension|account\s+suspended|suspended\s+account|suspension\s+notice|suspend(ed|sion)?)\b|账号暂停|账户暂停|帐号暂停|账号停用|账户停用/i;
const BILLING_RE =
  /\b(invoice|billing\s+statement|payment\s+overdue|unpaid\s+(invoice|balance)|past\s+due|final\s+notice)\b|账单|欠费|催缴|逾期付款/i;
const AWS_RE = /\b(aws|amazon\s+web\s+services|amazon\s+aws)\b|亚马逊云/i;

const GIT_PLATFORM_ROOTS = [
  "github.com",
  "gitee.com",
  "git.oschina.net",
  "gitmail.oschina.net",
  "mailer.oschina.net",
];

const AMAZON_ROOTS = ["amazon.com", "amazonaws.com", "aws.amazon.com", "amazon.co.jp", "amazon.co.uk"];

/**
 * Auto-junk using signals already on the message. No external scoring service.
 * Never marks GitHub/Gitee notifications or verification mail.
 */
export function shouldAutoSpam(input: AutoSpamInput): boolean {
  if (input.source === "github" || input.source === "gitee" || input.source === "verify") {
    return false;
  }

  const dmarc = input.auth?.dmarc?.toLowerCase() ?? null;
  if (dmarc === "pass") return false;

  const headerDomain = domainOf(extractEmailAddress(input.headerFrom));
  const envelopeDomain = domainOf(extractEmailAddress(input.envelopeFrom));
  const dkimDomain = input.auth?.dkimDomain ?? null;
  const domains = [headerDomain, envelopeDomain, dkimDomain];

  if (domains.some(isGitPlatformDomain)) return false;

  const blob = [input.subject, input.text, stripTags(input.html)].filter(Boolean).join("\n");
  return looksLikePhishContent(blob, domains);
}

function looksLikePhishContent(blob: string, domains: Array<string | null>): boolean {
  const suspend = SUSPEND_RE.test(blob);
  const billing = BILLING_RE.test(blob);
  if (!suspend && !billing) return false;

  const awsFlavored = AWS_RE.test(blob) || (suspend && /\bamazon\b/i.test(blob));
  if (awsFlavored) {
    // Real AWS/Amazon mail is not auto-junked here; phishing uses odd relay domains.
    if (domains.some(isAmazonDomain)) return false;
    return true;
  }

  return suspend || billing;
}

function isGitPlatformDomain(domain: string | null): boolean {
  const root = registeredDomain(domain);
  if (!root || !domain) return false;
  return GIT_PLATFORM_ROOTS.some((item) => domain === item || domain.endsWith(`.${item}`) || root === item);
}

function isAmazonDomain(domain: string | null): boolean {
  const root = registeredDomain(domain);
  if (!root || !domain) return false;
  return AMAZON_ROOTS.some((item) => domain === item || domain.endsWith(`.${item}`) || root === item || root.endsWith(".amazon.com"));
}

function domainOf(address: string | null): string | null {
  if (!address) return null;
  const at = address.lastIndexOf("@");
  if (at < 0) return null;
  return address.slice(at + 1).trim().toLowerCase().replace(/\.+$/, "");
}

function stripTags(html: string | null): string {
  if (!html) return "";
  return html.replace(/<[^>]+>/g, " ");
}
