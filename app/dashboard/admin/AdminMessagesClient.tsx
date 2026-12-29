"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Inbox,
  Loader2,
  Mail,
  MessageSquare,
  RefreshCw,
  Send,
  Shield,
} from "lucide-react";

type MessageStatus = "new" | "replied" | "closed";
type FilterStatus = "all" | MessageStatus;

interface ContactReply {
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

interface ContactMessage {
  id: string;
  user_id: string | null;
  name: string;
  email: string;
  subject: string;
  description: string;
  status: MessageStatus;
  notification_sent: boolean;
  notification_error: string | null;
  created_at: string;
  updated_at: string;
  replied_at: string | null;
  replies: ContactReply[];
}

interface MessageCounts {
  total: number;
  new: number;
  replied: number;
  closed: number;
}

interface AdminMessagesClientProps {
  adminEmail: string;
  embedded?: boolean;
  onUnreadCountChange?: (count: number) => void;
}

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

function getStatusBadgeClasses(status: MessageStatus): string {
  if (status === "new") {
    return "bg-signal/15 text-signal border-signal/35";
  }
  if (status === "replied") {
    return "bg-cleared/15 text-cleared border-cleared/35";
  }
  return "bg-edge/10 text-edge border-edge/25";
}

function getStatusLabel(status: MessageStatus): string {
  if (status === "new") return "New";
  if (status === "replied") return "Replied";
  return "Closed";
}

export default function AdminMessagesClient({
  adminEmail,
  embedded = false,
  onUnreadCountChange,
}: AdminMessagesClientProps) {
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [counts, setCounts] = useState<MessageCounts>({
    total: 0,
    new: 0,
    replied: 0,
    closed: 0,
  });
  const [emailConfigured, setEmailConfigured] = useState<boolean>(true);
  const [fromEmail, setFromEmail] = useState<string>(
    "Presenz Support <support@presenz.tech>"
  );
  const [notifyEmail, setNotifyEmail] = useState<string>(
    "gmorisset@jdvlabs.tech"
  );

  const [statusFilter, setStatusFilter] = useState<FilterStatus>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [updatingStatus, setUpdatingStatus] = useState<boolean>(false);
  const [statusError, setStatusError] = useState<string | null>(null);

  const [replyBody, setReplyBody] = useState<string>("");
  const [sendingReply, setSendingReply] = useState<boolean>(false);
  const [replyError, setReplyError] = useState<string | null>(null);
  const [replyFeedback, setReplyFeedback] = useState<{
    type: "sent" | "saved";
    text: string;
  } | null>(null);

  const fetchMessages = useCallback(
    async (filter: FilterStatus, isManualRefresh = false) => {
      if (isManualRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setLoadError(null);

      try {
        const query =
          filter === "all" ? "" : `?status=${encodeURIComponent(filter)}`;
        const res = await fetch(`/api/admin/messages${query}`, {
          cache: "no-store",
        });
        const data = (await res.json().catch(() => null)) as {
          messages?: ContactMessage[];
          counts?: MessageCounts;
          emailConfigured?: boolean;
          fromEmail?: string;
          notifyEmail?: string;
          error?: string;
        } | null;

        if (!res.ok || !data) {
          setLoadError(data?.error || "Failed to load user messages.");
          return;
        }

        const nextMessages = data.messages ?? [];
        const nextCounts = data.counts ?? {
          total: nextMessages.length,
          new: 0,
          replied: 0,
          closed: 0,
        };
        setMessages(nextMessages);
        setCounts(nextCounts);
        onUnreadCountChange?.(nextCounts.new);
        setEmailConfigured(Boolean(data.emailConfigured));
        if (data.fromEmail) setFromEmail(data.fromEmail);
        if (data.notifyEmail) setNotifyEmail(data.notifyEmail);

        setSelectedId((prev) => {
          if (prev && nextMessages.some((m) => m.id === prev)) {
            return prev;
          }
          return nextMessages[0]?.id ?? null;
        });
      } catch {
        setLoadError(
          "Network error while loading messages. Please try refreshing."
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [onUnreadCountChange]
  );

  useEffect(() => {
    void fetchMessages(statusFilter, false);
  }, [statusFilter, fetchMessages]);

  const selectedMessage =
    messages.find((msg) => msg.id === selectedId) ?? null;

  async function handleStatusChange(nextStatus: MessageStatus) {
    if (!selectedMessage || updatingStatus) return;
    setUpdatingStatus(true);
    setStatusError(null);

    try {
      const res = await fetch("/api/admin/messages", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: selectedMessage.id, status: nextStatus }),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;

      if (!res.ok) {
        setStatusError(data?.error || "Could not update message status.");
        return;
      }

      await fetchMessages(statusFilter, true);
    } catch {
      setStatusError("Network error while updating status.");
    } finally {
      setUpdatingStatus(false);
    }
  }

  async function handleSendReply(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selectedMessage || sendingReply) return;

    const trimmed = replyBody.trim();
    if (!trimmed) {
      setReplyError("Please enter a reply before sending.");
      return;
    }

    setSendingReply(true);
    setReplyError(null);
    setReplyFeedback(null);

    try {
      const res = await fetch(
        `/api/admin/messages/${encodeURIComponent(selectedMessage.id)}/reply`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ body: trimmed }),
        }
      );

      const data = (await res.json().catch(() => null)) as {
        error?: string;
        emailSent?: boolean;
        emailError?: string | null;
      } | null;

      if (!res.ok) {
        setReplyError(data?.error || "Failed to send reply.");
        return;
      }

      setReplyBody("");
      if (data?.emailSent) {
        setReplyFeedback({
          type: "sent",
          text: `Reply emailed to ${selectedMessage.email} from support@presenz.tech.`,
        });
      } else {
        setReplyFeedback({
          type: "saved",
          text: `Reply saved to database. Email pending configuration${data?.emailError ? ` (${data.emailError})` : ""}.`,
        });
      }

      await fetchMessages(statusFilter, true);
    } catch {
      setReplyError("Network error while sending reply.");
    } finally {
      setSendingReply(false);
    }
  }

  const filterTabs: { id: FilterStatus; label: string; count: number }[] = [
    { id: "all", label: "All", count: counts.total },
    { id: "new", label: "New", count: counts.new },
    { id: "replied", label: "Replied", count: counts.replied },
    { id: "closed", label: "Closed", count: counts.closed },
  ];

  return (
    <div
      className={
        embedded
          ? "relative z-10 min-w-0"
          : "relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 min-w-0"
      }
    >
      {/* Header */}
      {embedded ? (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
          <p className="text-edge text-xs sm:text-sm leading-relaxed break-words">
            Alerts route to{" "}
            <span className="text-clean font-medium">{notifyEmail}</span> ·
            Replies send from{" "}
            <span className="text-signal font-medium">
              support@presenz.tech
            </span>
          </p>

          <button
            type="button"
            onClick={() => void fetchMessages(statusFilter, true)}
            disabled={refreshing || loading}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-chamber border border-edge/20 hover:border-signal/50 text-clean text-sm font-semibold transition-colors disabled:opacity-60 w-full sm:w-auto shrink-0"
          >
            <RefreshCw
              className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            {refreshing ? "Refreshing…" : "Refresh"}
          </button>
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-2 rounded-full bg-alert/15 border border-alert/35 px-3 py-1 mb-3">
              <Shield className="w-3.5 h-3.5 text-alert" aria-hidden="true" />
              <span className="text-[11px] font-bold tracking-widest uppercase text-alert">
                ADMIN CONSOLE
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-clean tracking-tight">
              User Messages
            </h1>
            <p className="text-edge text-sm mt-1.5 leading-relaxed break-words">
              Alerts route to{" "}
              <span className="text-clean font-medium">{notifyEmail}</span> ·
              Replies send from{" "}
              <span className="text-signal font-medium">
                support@presenz.tech
              </span>
              {adminEmail ? (
                <span className="text-edge/60"> · Signed in as {adminEmail}</span>
              ) : null}
            </p>
          </div>

          <button
            type="button"
            onClick={() => void fetchMessages(statusFilter, true)}
            disabled={refreshing || loading}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-chamber border border-edge/20 hover:border-signal/50 text-clean text-sm font-semibold transition-colors disabled:opacity-60 w-full sm:w-auto shrink-0"
          >
            <RefreshCw
              className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            {refreshing ? "Refreshing…" : "Refresh"}
          </button>
        </div>
      )}

      {/* Non-blocking amber info banner when Resend is not yet configured */}
      {!loading && !emailConfigured && (
        <div
          role="status"
          className="mb-6 flex items-start gap-3 rounded-2xl bg-alert/10 border border-alert/35 px-4 py-3.5 text-sm text-clean"
        >
          <AlertTriangle
            className="w-5 h-5 text-alert shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div className="min-w-0 leading-relaxed">
            <p className="font-semibold text-alert">
              Resend email delivery is not configured yet
            </p>
            <p className="text-edge text-xs sm:text-sm mt-0.5 break-words">
              All contact messages and support replies are safely saved in Neon
              Postgres. Add{" "}
              <code className="px-1.5 py-0.5 rounded bg-obsidian/80 text-clean text-xs font-mono">
                RESEND_API_KEY
              </code>{" "}
              in Vercel (with{" "}
              <span className="text-clean font-medium">presenz.tech</span>{" "}
              verified in Resend) to deliver live alert and reply emails.
            </p>
          </div>
        </div>
      )}

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
        <div className="bg-chamber/90 border border-edge/15 rounded-2xl p-4 sm:p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-edge/70">
            Total
          </p>
          <p className="text-2xl sm:text-3xl font-black text-clean mt-1 tabular-nums">
            {counts.total}
          </p>
        </div>
        <div className="bg-chamber/90 border border-signal/25 rounded-2xl p-4 sm:p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-signal">
            New
          </p>
          <p className="text-2xl sm:text-3xl font-black text-clean mt-1 tabular-nums">
            {counts.new}
          </p>
        </div>
        <div className="bg-chamber/90 border border-cleared/25 rounded-2xl p-4 sm:p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-cleared">
            Replied
          </p>
          <p className="text-2xl sm:text-3xl font-black text-clean mt-1 tabular-nums">
            {counts.replied}
          </p>
        </div>
        <div className="bg-chamber/90 border border-edge/15 rounded-2xl p-4 sm:p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-edge/70">
            Closed
          </p>
          <p className="text-2xl sm:text-3xl font-black text-clean mt-1 tabular-nums">
            {counts.closed}
          </p>
        </div>
      </div>

      {/* Status Filter Pills */}
      <div
        role="tablist"
        aria-label="Filter messages by status"
        className="flex flex-wrap items-center gap-2 mb-6"
      >
        {filterTabs.map((tab) => {
          const active = statusFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setStatusFilter(tab.id);
                setReplyFeedback(null);
                setReplyError(null);
                setStatusError(null);
              }}
              className={`min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs sm:text-sm font-semibold border transition-all ${
                active
                  ? "bg-signal text-white border-signal"
                  : "bg-chamber/80 text-edge border-edge/15 hover:border-signal/40 hover:text-clean"
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] tabular-nums ${
                  active
                    ? "bg-white/20 text-white"
                    : "bg-obsidian/80 text-edge/80"
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {loadError && (
        <div
          role="alert"
          className="mb-6 flex items-start gap-2.5 rounded-2xl bg-flag/10 border border-flag/30 px-4 py-3.5 text-sm text-flag"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span className="break-words">{loadError}</span>
        </div>
      )}

      {/* 2-Column Responsive Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 items-start min-w-0">
        {/* Left: Message List */}
        <section
          aria-label="Message inbox"
          className="lg:col-span-2 bg-chamber/90 border border-edge/15 rounded-2xl overflow-hidden min-w-0"
        >
          <div className="px-4 py-3.5 border-b border-edge/10 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Inbox className="w-4 h-4 text-signal shrink-0" aria-hidden="true" />
              <h2 className="text-sm font-bold text-clean truncate">
                Inbox ({messages.length})
              </h2>
            </div>
            <span className="text-[11px] text-edge/60 uppercase tracking-wider shrink-0">
              Newest first
            </span>
          </div>

          {loading ? (
            <div className="p-8 flex flex-col items-center justify-center gap-3 text-edge/70">
              <Loader2 className="w-5 h-5 animate-spin text-signal" aria-hidden="true" />
              <p className="text-sm">Loading messages…</p>
            </div>
          ) : messages.length === 0 ? (
            <div className="p-8 text-center">
              <MessageSquare
                className="w-8 h-8 text-edge/35 mx-auto mb-3"
                aria-hidden="true"
              />
              <p className="text-clean text-sm font-semibold">
                No messages found
              </p>
              <p className="text-edge/65 text-xs mt-1">
                {statusFilter === "all"
                  ? "Submissions from /contact will appear here."
                  : `No messages currently marked "${statusFilter}".`}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-edge/10 max-h-[640px] overflow-y-auto">
              {messages.map((msg) => {
                const isSelected = msg.id === selectedMessage?.id;
                return (
                  <button
                    key={msg.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(msg.id);
                      setReplyBody("");
                      setReplyError(null);
                      setReplyFeedback(null);
                      setStatusError(null);
                    }}
                    className={`w-full min-h-[44px] text-left p-4 transition-colors block ${
                      isSelected
                        ? "bg-signal/15 border-l-2 border-l-signal"
                        : "hover:bg-obsidian/50 border-l-2 border-l-transparent"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2 mb-1">
                      <p className="text-sm font-bold text-clean truncate">
                        {msg.name}
                      </p>
                      <span
                        className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider border ${getStatusBadgeClasses(
                          msg.status
                        )}`}
                      >
                        {getStatusLabel(msg.status)}
                      </span>
                    </div>
                    <p className="text-xs text-edge/70 truncate mb-1.5">
                      {msg.email}
                    </p>
                    <p className="text-sm font-semibold text-clean/95 truncate mb-1">
                      {msg.subject}
                    </p>
                    <p className="text-xs text-edge/75 line-clamp-2 break-words">
                      {msg.description}
                    </p>
                    <div className="flex items-center justify-between gap-2 mt-2.5 text-[11px] text-edge/55">
                      <span className="inline-flex items-center gap-1 truncate">
                        <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                        {formatTimestamp(msg.created_at)}
                      </span>
                      <span className="shrink-0">
                        {msg.replies.length}{" "}
                        {msg.replies.length === 1 ? "reply" : "replies"}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Right: Selected Message Detail + Reply Thread + Composer */}
        <section
          aria-label="Message details"
          className="lg:col-span-3 bg-chamber/90 border border-edge/15 rounded-2xl p-5 sm:p-6 min-w-0"
        >
          {!selectedMessage ? (
            <div className="py-16 text-center">
              <Mail
                className="w-9 h-9 text-edge/35 mx-auto mb-3"
                aria-hidden="true"
              />
              <p className="text-clean text-base font-bold">
                Select a message to inspect
              </p>
              <p className="text-edge/65 text-sm mt-1">
                Choose any conversation from the inbox to read full details and
                reply from support@presenz.tech.
              </p>
            </div>
          ) : (
            <div className="space-y-6 min-w-0">
              {/* Message Header */}
              <div className="border-b border-edge/10 pb-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <h2 className="text-xl sm:text-2xl font-black text-clean break-words">
                      {selectedMessage.subject}
                    </h2>
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm text-edge">
                      <span className="font-semibold text-clean break-words">
                        {selectedMessage.name}
                      </span>
                      <span className="text-signal break-all">
                        {selectedMessage.email}
                      </span>
                    </div>
                    <p className="text-xs text-edge/60 mt-1">
                      Received {formatTimestamp(selectedMessage.created_at)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-semibold border ${getStatusBadgeClasses(
                        selectedMessage.status
                      )}`}
                    >
                      {getStatusLabel(selectedMessage.status)}
                    </span>
                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-medium border ${
                        selectedMessage.notification_sent
                          ? "bg-cleared/10 text-cleared border-cleared/30"
                          : "bg-alert/10 text-alert border-alert/30"
                      }`}
                    >
                      {selectedMessage.notification_sent
                        ? `Notified ${notifyEmail}`
                        : "Email pending setup"}
                    </span>
                  </div>
                </div>

                {/* Status Quick Actions */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={updatingStatus || selectedMessage.status === "new"}
                    onClick={() => void handleStatusChange("new")}
                    className="min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold border border-edge/20 bg-obsidian/70 text-clean hover:border-signal/50 disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                  >
                    Mark New
                  </button>
                  <button
                    type="button"
                    disabled={
                      updatingStatus || selectedMessage.status === "replied"
                    }
                    onClick={() => void handleStatusChange("replied")}
                    className="min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold border border-edge/20 bg-obsidian/70 text-clean hover:border-cleared/50 disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                  >
                    Mark Replied
                  </button>
                  <button
                    type="button"
                    disabled={
                      updatingStatus || selectedMessage.status === "closed"
                    }
                    onClick={() => void handleStatusChange("closed")}
                    className="min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold border border-edge/20 bg-obsidian/70 text-clean hover:border-edge/50 disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                  >
                    Close
                  </button>
                </div>

                {statusError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl bg-flag/10 border border-flag/30 px-3.5 py-2.5 text-xs text-flag"
                  >
                    <AlertCircle
                      className="w-4 h-4 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <span>{statusError}</span>
                  </div>
                )}
              </div>

              {/* Full Message Description */}
              <div className="bg-obsidian/80 border border-edge/15 rounded-xl p-4 sm:p-5">
                <p className="text-[11px] font-bold uppercase tracking-widest text-edge/60 mb-2">
                  Message
                </p>
                <p className="text-sm text-clean leading-relaxed whitespace-pre-wrap break-words">
                  {selectedMessage.description}
                </p>
              </div>

              {/* Chronological Reply Thread */}
              <div className="space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-widest text-edge/70">
                  Reply Thread ({selectedMessage.replies.length})
                </h3>

                {selectedMessage.replies.length === 0 ? (
                  <p className="text-xs text-edge/60 italic">
                    No replies sent yet.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {selectedMessage.replies.map((reply) => (
                      <div
                        key={reply.id}
                        className="rounded-xl bg-obsidian/70 border border-signal/20 p-4 space-y-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-clean break-all">
                            From: {reply.sender_email || "support@presenz.tech"}
                          </span>
                          <span className="text-edge/60">
                            {formatTimestamp(reply.created_at)}
                          </span>
                        </div>
                        <p className="text-sm text-clean/95 leading-relaxed whitespace-pre-wrap break-words">
                          {reply.body}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                              reply.email_sent
                                ? "bg-cleared/10 text-cleared border-cleared/30"
                                : "bg-alert/10 text-alert border-alert/30"
                            }`}
                          >
                            {reply.email_sent ? (
                              <>
                                <CheckCircle2
                                  className="w-3 h-3"
                                  aria-hidden="true"
                                />
                                Email sent
                              </>
                            ) : (
                              <>
                                <AlertTriangle
                                  className="w-3 h-3"
                                  aria-hidden="true"
                                />
                                Saved — email pending RESEND_API_KEY
                              </>
                            )}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Reply Composer */}
              <form
                onSubmit={handleSendReply}
                className="border-t border-edge/10 pt-5 space-y-4"
              >
                <div className="rounded-xl bg-obsidian/60 border border-edge/15 p-3.5 text-xs space-y-1 text-edge">
                  <p className="break-words">
                    <span className="text-edge/60">From:</span>{" "}
                    <span className="text-clean font-medium">{fromEmail}</span>
                  </p>
                  <p className="break-all">
                    <span className="text-edge/60">To:</span>{" "}
                    <span className="text-signal font-medium">
                      {selectedMessage.email}
                    </span>
                  </p>
                  <p className="break-words">
                    <span className="text-edge/60">Subject:</span>{" "}
                    <span className="text-clean font-medium">
                      Re: {selectedMessage.subject}
                    </span>
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="admin-reply-body"
                    className="block text-xs font-semibold uppercase tracking-wider text-edge mb-2"
                  >
                    Reply Message
                  </label>
                  <textarea
                    id="admin-reply-body"
                    name="replyBody"
                    required
                    maxLength={5000}
                    rows={5}
                    placeholder={`Write your response to ${selectedMessage.name}...`}
                    value={replyBody}
                    onChange={(e) => {
                      setReplyBody(e.target.value);
                      if (replyError) setReplyError(null);
                    }}
                    className="w-full min-h-[120px] px-4 py-3 rounded-xl bg-obsidian/90 border border-edge/20 text-clean text-sm placeholder:text-edge/40 focus:outline-none focus:border-signal focus:ring-2 focus:ring-signal/30 transition-all resize-y"
                  />
                </div>

                {replyError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl bg-flag/10 border border-flag/30 px-3.5 py-2.5 text-xs sm:text-sm text-flag"
                  >
                    <AlertCircle
                      className="w-4 h-4 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <span className="break-words">{replyError}</span>
                  </div>
                )}

                {replyFeedback && (
                  <div
                    role="status"
                    className={`flex items-start gap-2 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm border ${
                      replyFeedback.type === "sent"
                        ? "bg-cleared/10 border-cleared/30 text-cleared"
                        : "bg-alert/10 border-alert/30 text-alert"
                    }`}
                  >
                    {replyFeedback.type === "sent" ? (
                      <CheckCircle2
                        className="w-4 h-4 shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                    ) : (
                      <AlertTriangle
                        className="w-4 h-4 shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                    )}
                    <span className="break-words">{replyFeedback.text}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={sendingReply}
                  className="inline-flex items-center justify-center gap-2 min-h-[44px] w-full sm:w-auto px-6 py-2.5 rounded-full bg-signal hover:bg-depth disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-semibold transition-all"
                >
                  {sendingReply ? (
                    <>
                      <Loader2
                        className="w-4 h-4 animate-spin"
                        aria-hidden="true"
                      />
                      Sending Reply…
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" aria-hidden="true" />
                      Send Reply as support@presenz.tech
                    </>
                  )}
                </button>
              </form>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
