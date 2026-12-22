// ─────────────────────────────────────────────────────────────────────────────
// lib/local-recordings.ts — Device-Local Compressed Playback Storage (IndexedDB)
//
// Zero cloud video storage cost + maximum user privacy:
//   - Stores compressed 480p @ 15fps (~350 kbps video + 48 kbps audio ≈ 3 MB/min)
//     or audio-only (~48 kbps ≈ 0.3 MB/min) clips strictly on the user's device.
//   - Automatic rolling LRU pruning: max 20 recordings OR 150 MB total.
//   - Supports 1-click Download, inline-confirmed Delete, and sessionId rebinding.
// ─────────────────────────────────────────────────────────────────────────────

import type { NonverbalModule } from "./nonverbal-brain";

const DB_NAME = "presenz-recordings-db";
const DB_VERSION = 1;
const STORE_NAME = "recordings";

export const MAX_RECORDINGS_COUNT = 20;
export const MAX_RECORDINGS_BYTES = 150 * 1024 * 1024; // 150 MB

export interface LocalRecordingRecord {
  id: string;
  sessionId: string;
  module: NonverbalModule;
  clipIndex: number;
  clipLabel: string;
  mediaType: "video" | "audio";
  mimeType: string;
  sizeBytes: number;
  durationSeconds: number;
  createdAt: number;
  lastAccessedAt: number;
  blob: Blob;
}

export type LocalRecordingMeta = Omit<LocalRecordingRecord, "blob">;

export interface SaveLocalRecordingInput {
  id?: string;
  sessionId: string;
  module: NonverbalModule;
  clipIndex?: number;
  clipLabel?: string;
  mediaType: "video" | "audio";
  mimeType: string;
  durationSeconds: number;
  blob: Blob;
}

export function isIndexedDBSupported(): boolean {
  return typeof window !== "undefined" && typeof window.indexedDB !== "undefined";
}

function openRecordingsDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!isIndexedDBSupported()) {
      reject(new Error("IndexedDB is not supported in this browser."));
      return;
    }

    const req = window.indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: "id" });
        store.createIndex("by_sessionId", "sessionId", { unique: false });
        store.createIndex("by_createdAt", "createdAt", { unique: false });
        store.createIndex("by_lastAccessedAt", "lastAccessedAt", { unique: false });
      }
    };

    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Failed to open IndexedDB."));
  });
}

function generateRecordingId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `rec-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

async function getAllRecordsInternal(db: IDBDatabase): Promise<LocalRecordingRecord[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const store = tx.objectStore(STORE_NAME);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as LocalRecordingRecord[]) ?? []);
    req.onerror = () => reject(req.error ?? new Error("Failed to read recordings."));
  });
}

async function enforceStorageQuota(
  db: IDBDatabase,
  protectedId?: string
): Promise<void> {
  const all = await getAllRecordsInternal(db);
  if (all.length === 0) return;

  // Sort oldest-accessed first (LRU)
  const sorted = [...all].sort(
    (a, b) => (a.lastAccessedAt || a.createdAt) - (b.lastAccessedAt || b.createdAt)
  );

  let totalBytes = sorted.reduce((sum, r) => sum + (r.sizeBytes || r.blob?.size || 0), 0);
  let remainingCount = sorted.length;
  const idsToDelete: string[] = [];

  for (const rec of sorted) {
    if (remainingCount <= MAX_RECORDINGS_COUNT && totalBytes <= MAX_RECORDINGS_BYTES) {
      break;
    }
    if (protectedId && rec.id === protectedId) {
      continue;
    }
    idsToDelete.push(rec.id);
    totalBytes -= rec.sizeBytes || rec.blob?.size || 0;
    remainingCount -= 1;
  }

  if (idsToDelete.length === 0) return;

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    for (const id of idsToDelete) {
      store.delete(id);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Failed to prune recordings."));
  });
}

export async function saveLocalRecording(
  input: SaveLocalRecordingInput
): Promise<LocalRecordingMeta | null> {
  if (!isIndexedDBSupported() || !input.blob || input.blob.size === 0) {
    return null;
  }

  let db: IDBDatabase | null = null;
  try {
    db = await openRecordingsDB();
    const now = Date.now();
    const record: LocalRecordingRecord = {
      id: input.id ?? generateRecordingId(),
      sessionId: input.sessionId,
      module: input.module,
      clipIndex: input.clipIndex ?? 0,
      clipLabel: input.clipLabel ?? "Session Recording",
      mediaType: input.mediaType,
      mimeType: input.mimeType || input.blob.type || (input.mediaType === "video" ? "video/webm" : "audio/webm"),
      sizeBytes: input.blob.size,
      durationSeconds: Math.max(0, Math.round(input.durationSeconds)),
      createdAt: now,
      lastAccessedAt: now,
      blob: input.blob,
    };

    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      store.put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("Failed to save recording."));
    });

    await enforceStorageQuota(db, record.id);

    const { blob: _ignored, ...meta } = record;
    void _ignored;
    return meta;
  } catch (err) {
    console.warn("[presenz/local-recordings] Save failed (non-fatal):", err);
    return null;
  } finally {
    db?.close();
  }
}

export async function getRecordingsBySession(
  sessionId: string
): Promise<LocalRecordingRecord[]> {
  if (!isIndexedDBSupported() || !sessionId) return [];

  let db: IDBDatabase | null = null;
  try {
    db = await openRecordingsDB();
    const records = await new Promise<LocalRecordingRecord[]>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const index = store.index("by_sessionId");
      const req = index.getAll(IDBKeyRange.only(sessionId));
      req.onsuccess = () => resolve((req.result as LocalRecordingRecord[]) ?? []);
      req.onerror = () => reject(req.error ?? new Error("Failed to load session recordings."));
    });

    // Touch lastAccessedAt for LRU tracking (non-blocking)
    if (records.length > 0) {
      const now = Date.now();
      try {
        await new Promise<void>((resolve) => {
          const tx = db!.transaction(STORE_NAME, "readwrite");
          const store = tx.objectStore(STORE_NAME);
          for (const rec of records) {
            store.put({ ...rec, lastAccessedAt: now });
          }
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        });
      } catch {
        // ignore touch errors
      }
    }

    return records.sort((a, b) => a.clipIndex - b.clipIndex || a.createdAt - b.createdAt);
  } catch (err) {
    console.warn("[presenz/local-recordings] Read failed:", err);
    return [];
  } finally {
    db?.close();
  }
}

export async function reassignSessionRecordings(
  fromSessionId: string,
  toSessionId: string
): Promise<number> {
  if (!isIndexedDBSupported() || !fromSessionId || !toSessionId || fromSessionId === toSessionId) {
    return 0;
  }

  let db: IDBDatabase | null = null;
  try {
    db = await openRecordingsDB();
    const existing = await new Promise<LocalRecordingRecord[]>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, "readonly");
      const index = tx.objectStore(STORE_NAME).index("by_sessionId");
      const req = index.getAll(IDBKeyRange.only(fromSessionId));
      req.onsuccess = () => resolve((req.result as LocalRecordingRecord[]) ?? []);
      req.onerror = () => reject(req.error ?? new Error("Failed to read recordings for reassignment."));
    });

    if (existing.length === 0) return 0;

    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      for (const rec of existing) {
        store.put({ ...rec, sessionId: toSessionId, lastAccessedAt: Date.now() });
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("Failed to reassign recordings."));
    });

    return existing.length;
  } catch (err) {
    console.warn("[presenz/local-recordings] Reassign failed:", err);
    return 0;
  } finally {
    db?.close();
  }
}

export async function deleteLocalRecording(id: string): Promise<void> {
  if (!isIndexedDBSupported() || !id) return;

  let db: IDBDatabase | null = null;
  try {
    db = await openRecordingsDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("Failed to delete recording."));
    });
  } catch (err) {
    console.warn("[presenz/local-recordings] Delete failed:", err);
  } finally {
    db?.close();
  }
}

export async function deleteSessionRecordings(sessionId: string): Promise<void> {
  if (!isIndexedDBSupported() || !sessionId) return;
  const recs = await getRecordingsBySession(sessionId);
  for (const r of recs) {
    await deleteLocalRecording(r.id);
  }
}

export async function getStorageStats(): Promise<{
  count: number;
  totalBytes: number;
  maxCount: number;
  maxBytes: number;
}> {
  if (!isIndexedDBSupported()) {
    return {
      count: 0,
      totalBytes: 0,
      maxCount: MAX_RECORDINGS_COUNT,
      maxBytes: MAX_RECORDINGS_BYTES,
    };
  }

  let db: IDBDatabase | null = null;
  try {
    db = await openRecordingsDB();
    const all = await getAllRecordsInternal(db);
    const totalBytes = all.reduce((sum, r) => sum + (r.sizeBytes || r.blob?.size || 0), 0);
    return {
      count: all.length,
      totalBytes,
      maxCount: MAX_RECORDINGS_COUNT,
      maxBytes: MAX_RECORDINGS_BYTES,
    };
  } catch {
    return {
      count: 0,
      totalBytes: 0,
      maxCount: MAX_RECORDINGS_COUNT,
      maxBytes: MAX_RECORDINGS_BYTES,
    };
  } finally {
    db?.close();
  }
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatTimestamp(seconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const mm = String(Math.floor(safe / 60)).padStart(2, "0");
  const ss = String(safe % 60).padStart(2, "0");
  return `${mm}:${ss}`;
}

export function triggerRecordingDownload(record: LocalRecordingRecord): void {
  if (typeof window === "undefined" || !record.blob) return;
  const url = URL.createObjectURL(record.blob);
  const ext = record.mimeType.includes("mp4")
    ? record.mediaType === "video"
      ? "mp4"
      : "m4a"
    : record.mimeType.includes("ogg")
    ? "ogg"
    : "webm";

  const safeLabel = record.clipLabel
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 32);

  const a = document.createElement("a");
  a.href = url;
  a.download = `presenz-${safeLabel || "recording"}-${record.id.slice(0, 6)}.${ext}`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
