import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { pool } from "@/lib/db";
import { ensureContactTables, getAdminAccess } from "@/lib/admin";
import {
  ADMIN_NOTIFY_EMAIL,
  isEmailConfigured,
  SUPPORT_FROM_EMAIL,
} from "@/lib/email";

export const dynamic = "force-dynamic";

const VALID_STATUSES = new Set(["new", "replied", "closed"]);
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface ContactMessageRow {
  id: string;
  user_id: string | null;
  name: string;
  email: string;
  subject: string;
  description: string;
  status: string;
  notification_sent: boolean;
  notification_error: string | null;
  created_at: string;
  updated_at: string;
  replied_at: string | null;
}

interface ContactReplyRow {
  id: string;
  message_id: string;
  sender_email: string;
  admin_user_id: string | null;
  admin_email: string | null;
  body: string;
  email_sent: boolean;
  email_provider_id: string | null;
  email_error: string | null;
  created_at: string;
}

export async function GET(req: NextRequest) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const isAdmin = await getAdminAccess(session.user.id, session.user.email);
    if (!isAdmin) {
      return NextResponse.json(
        { error: "Forbidden — Admin access required" },
        { status: 403 }
      );
    }

    await ensureContactTables();

    const statusParam = req.nextUrl.searchParams.get("status")?.trim().toLowerCase();
    if (statusParam && statusParam !== "all" && !VALID_STATUSES.has(statusParam)) {
      return NextResponse.json(
        { error: "Invalid status filter. Must be new, replied, or closed." },
        { status: 400 }
      );
    }

    const filterStatus =
      statusParam && statusParam !== "all" ? statusParam : null;

    const [messagesRes, countsRes] = await Promise.all([
      filterStatus
        ? pool.query<ContactMessageRow>(
            `SELECT id, user_id, name, email, subject, description, status,
                    notification_sent, notification_error, created_at, updated_at, replied_at
             FROM presenz_contact_messages
             WHERE status = $1
             ORDER BY created_at DESC
             LIMIT 200`,
            [filterStatus]
          )
        : pool.query<ContactMessageRow>(
            `SELECT id, user_id, name, email, subject, description, status,
                    notification_sent, notification_error, created_at, updated_at, replied_at
             FROM presenz_contact_messages
             ORDER BY created_at DESC
             LIMIT 200`
          ),
      pool.query<{ status: string; count: number }>(
        `SELECT status, COUNT(*)::int AS count
         FROM presenz_contact_messages
         GROUP BY status`
      ),
    ]);

    const messageIds = messagesRes.rows.map((row) => row.id);
    const repliesByMessageId = new Map<string, ContactReplyRow[]>();

    if (messageIds.length > 0) {
      const repliesRes = await pool.query<ContactReplyRow>(
        `SELECT id, message_id, sender_email, admin_user_id, admin_email,
                body, email_sent, email_provider_id, email_error, created_at
         FROM presenz_contact_replies
         WHERE message_id = ANY($1::uuid[])
         ORDER BY created_at ASC`,
        [messageIds]
      );

      for (const reply of repliesRes.rows) {
        const list = repliesByMessageId.get(reply.message_id) ?? [];
        list.push(reply);
        repliesByMessageId.set(reply.message_id, list);
      }
    }

    const counts = {
      total: 0,
      new: 0,
      replied: 0,
      closed: 0,
    };

    for (const row of countsRes.rows) {
      const count = Number(row.count) || 0;
      counts.total += count;
      if (row.status === "new") counts.new = count;
      else if (row.status === "replied") counts.replied = count;
      else if (row.status === "closed") counts.closed = count;
    }

    const messages = messagesRes.rows.map((msg) => ({
      ...msg,
      replies: repliesByMessageId.get(msg.id) ?? [],
    }));

    return NextResponse.json({
      messages,
      counts,
      emailConfigured: isEmailConfigured(),
      fromEmail: SUPPORT_FROM_EMAIL,
      notifyEmail: ADMIN_NOTIFY_EMAIL,
    });
  } catch (err) {
    console.error("[api/admin/messages] GET error:", err);
    return NextResponse.json(
      { error: "Failed to load admin messages" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const isAdmin = await getAdminAccess(session.user.id, session.user.email);
    if (!isAdmin) {
      return NextResponse.json(
        { error: "Forbidden — Admin access required" },
        { status: 403 }
      );
    }

    let rawBody: unknown;
    try {
      rawBody = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const body = rawBody as Record<string, unknown>;
    const id = typeof body.id === "string" ? body.id.trim() : "";
    const status =
      typeof body.status === "string" ? body.status.trim().toLowerCase() : "";

    if (!UUID_REGEX.test(id)) {
      return NextResponse.json(
        { error: "Invalid message ID format" },
        { status: 400 }
      );
    }

    if (!VALID_STATUSES.has(status)) {
      return NextResponse.json(
        { error: "Status must be one of: new, replied, closed" },
        { status: 400 }
      );
    }

    await ensureContactTables();

    const updateRes = await pool.query<{
      id: string;
      status: string;
      updated_at: string;
    }>(
      `UPDATE presenz_contact_messages
       SET status = $1, updated_at = now()
       WHERE id = $2
       RETURNING id, status, updated_at`,
      [status, id]
    );

    if (updateRes.rows.length === 0) {
      return NextResponse.json({ error: "Message not found" }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      message: updateRes.rows[0],
    });
  } catch (err) {
    console.error("[api/admin/messages] PATCH error:", err);
    return NextResponse.json(
      { error: "Failed to update message status" },
      { status: 500 }
    );
  }
}
