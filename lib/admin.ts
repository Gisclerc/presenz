import { pool } from "@/lib/db";

export const DEFAULT_ADMIN_EMAILS = ["gmorisset@jdvlabs.tech"];

function getConfiguredAdminEmails(): Set<string> {
  const emails = new Set<string>(
    DEFAULT_ADMIN_EMAILS.map((email) => email.trim().toLowerCase()).filter(Boolean)
  );
  const envEmails = process.env.ADMIN_EMAILS;
  if (envEmails) {
    for (const part of envEmails.split(",")) {
      const normalized = part.trim().toLowerCase();
      if (normalized) {
        emails.add(normalized);
      }
    }
  }
  return emails;
}

export function isAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  if (!normalized) return false;
  return getConfiguredAdminEmails().has(normalized);
}

export async function getAdminAccess(
  userId: string | null | undefined,
  email: string | null | undefined
): Promise<boolean> {
  // Platform-wide Admin Console & /api/admin/* endpoints are strictly restricted
  // to configured Platform Super Admin emails (DEC-003). External enterprise_admin
  // rows must never receive cross-tenant access to platform analytics or messages.
  void userId;
  return isAdminEmail(email);
}

let ensureContactTablesPromise: Promise<void> | null = null;

export async function ensureContactTables(): Promise<void> {
  if (!ensureContactTablesPromise) {
    ensureContactTablesPromise = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS presenz_contact_messages (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          user_id TEXT,
          name TEXT NOT NULL,
          email TEXT NOT NULL,
          subject TEXT NOT NULL,
          description TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'new',
          notification_sent BOOLEAN NOT NULL DEFAULT false,
          notification_error TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          replied_at TIMESTAMPTZ
        );
        CREATE INDEX IF NOT EXISTS presenz_contact_messages_status_created_idx
          ON presenz_contact_messages (status, created_at DESC);
        CREATE INDEX IF NOT EXISTS presenz_contact_messages_email_created_idx
          ON presenz_contact_messages (email, created_at DESC);

        CREATE TABLE IF NOT EXISTS presenz_contact_replies (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          message_id UUID NOT NULL REFERENCES presenz_contact_messages(id) ON DELETE CASCADE,
          sender_email TEXT NOT NULL DEFAULT 'support@presenz.tech',
          admin_user_id TEXT,
          admin_email TEXT,
          body TEXT NOT NULL,
          email_sent BOOLEAN NOT NULL DEFAULT false,
          email_provider_id TEXT,
          email_error TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );
        CREATE INDEX IF NOT EXISTS presenz_contact_replies_message_id_idx
          ON presenz_contact_replies (message_id, created_at ASC);
      `);
    })().catch((err) => {
      ensureContactTablesPromise = null;
      throw err;
    });
  }

  return ensureContactTablesPromise;
}
