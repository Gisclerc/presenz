import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { pool } from "@/lib/db";
import { ensureContactTables, getAdminAccess } from "@/lib/admin";
import { sendSupportReplyEmail, SUPPORT_REPLY_TO } from "@/lib/email";

export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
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

    const { id } = await params;
    if (!UUID_REGEX.test(id)) {
      return NextResponse.json(
        { error: "Invalid message ID format" },
        { status: 400 }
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

    const bodyRecord = rawBody as Record<string, unknown>;
    const trimmedBody =
      typeof bodyRecord.body === "string" ? bodyRecord.body.trim() : "";

    if (trimmedBody.length < 1 || trimmedBody.length > 5000) {
      return NextResponse.json(
        { error: "Reply body must be between 1 and 5000 characters." },
        { status: 400 }
      );
    }

    await ensureContactTables();

    const msgRes = await pool.query<{
      id: string;
      name: string;
      email: string;
      subject: string;
      description: string;
    }>(
      `SELECT id, name, email, subject, description
       FROM presenz_contact_messages
       WHERE id = $1
       LIMIT 1`,
      [id]
    );

    const msg = msgRes.rows[0];
    if (!msg) {
      return NextResponse.json({ error: "Message not found" }, { status: 404 });
    }

    const sendRes = await sendSupportReplyEmail({
      toEmail: msg.email,
      toName: msg.name,
      originalSubject: msg.subject,
      originalDescription: msg.description,
      replyBody: trimmedBody,
    });

    const insertReplyRes = await pool.query(
      `INSERT INTO presenz_contact_replies (
         message_id,
         sender_email,
         admin_user_id,
         admin_email,
         body,
         email_sent,
         email_provider_id,
         email_error
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [
        msg.id,
        SUPPORT_REPLY_TO,
        session.user.id,
        session.user.email ?? null,
        trimmedBody,
        sendRes.sent,
        sendRes.id ?? null,
        sendRes.error ?? null,
      ]
    );

    await pool.query(
      `UPDATE presenz_contact_messages
       SET status = 'replied', replied_at = now(), updated_at = now()
       WHERE id = $1`,
      [msg.id]
    );

    return NextResponse.json(
      {
        success: true,
        reply: insertReplyRes.rows[0],
        emailSent: sendRes.sent,
        emailError: sendRes.error ?? null,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("[api/admin/messages/[id]/reply] POST error:", err);
    return NextResponse.json(
      { error: "Failed to send support reply" },
      { status: 500 }
    );
  }
}
