type ThemeChoice = "light" | "dark" | "system";

interface Env {
  DB: D1Database;
  CONFIG: KVNamespace;
  MAIL: KVNamespace;
  ASSETS: Fetcher;
  EMAIL?: SendEmail;
  PUBLIC_MAILBOX: string;
  IDENTITY_NAME: string;
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  VAPID_SUBJECT?: string;
  CF_API_TOKEN?: string;
  CF_ACCOUNT_ID?: string;
}

type MailSource = "github" | "gitee" | "npm" | "verify" | "other" | "untrusted";

interface StoredMessage {
  id: string;
  message_id: string | null;
  received_at: number;
  envelope_from: string | null;
  header_from: string | null;
  rcpt_to: string | null;
  source: MailSource;
  auth_dmarc: string | null;
  auth_dkim: string | null;
  subject: string | null;
  r2_key: string | null;
  size_bytes: number | null;
  github_reason: string | null;
  text_preview: string | null;
  html: string | null;
  links: string | null;
  read: number;
  spam: number | null;
}

interface IdentityRow {
  id: number;
  user_name: string;
  user_email: string;
  gpg_fingerprint: string | null;
  github_verified: number;
  gitee_verified: number;
}
