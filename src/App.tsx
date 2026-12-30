import React, { useCallback, useEffect, useState } from "react";
import {
  MessageSquare,
  CalendarCheck2,
  Activity,
  History,
  Menu,
  RotateCcw,
  Plus,
  X,
  KeyRound,
} from "lucide-react";
import {
  ActionQueueItem,
  ChatMessage,
  PromptTelemetry,
  RuntimeEvent,
  RuntimeSession,
  WorkflowState,
} from "./types";
import {
  HealthReady,
  InspectorTab,
  LastIntentInfo,
  MobileTab,
  ReplayResponse,
  ToastMessage,
  formatShortId,
  formatStateLabel,
} from "./components/types";
import { ChatPanel } from "./components/ChatPanel";
import { BookingPanel } from "./components/BookingPanel";
import { ActivityPanel } from "./components/ActivityPanel";
import { ReplayPanel } from "./components/ReplayPanel";
import {
  DesktopSessionsSidebar,
  MobileSessionsSheet,
} from "./components/SessionsSidebar";

const DEFAULT_SESSION_ID = "demo-session-id-123456789";
const TRANSCRIPTS_KEY = "intent_runtime_transcripts_v1";

function makeId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function nowLabel(): string {
  return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function createGreetingMessage(): ChatMessage {
  return {
    id: makeId(),
    sender: "bot",
    text: "Intent Runtime playground ready (demo workflow: table_booking). Try saying: \"Book a table for 4 tomorrow at 7pm\" to watch facts reconcile and states transition.",
    timestamp: nowLabel(),
  };
}

function loadTranscripts(): Record<string, ChatMessage[]> {
  try {
    const raw = sessionStorage.getItem(TRANSCRIPTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") return parsed;
    }
  } catch {
    // Ignore storage access errors
  }
  return { [DEFAULT_SESSION_ID]: [createGreetingMessage()] };
}

function formatValidationErrors(details: unknown): string | null {
  if (!details || typeof details !== "object") return null;
  const messages: string[] = [];
  const walk = (node: unknown, path: string) => {
    if (!node || typeof node !== "object") return;
    const obj = node as Record<string, unknown>;
    if (Array.isArray(obj._errors) && obj._errors.length > 0) {
      const label = path || "Input";
      messages.push(`${label}: ${obj._errors.join(", ")}`);
    }
    for (const [k, v] of Object.entries(obj)) {
      if (k === "_errors") continue;
      walk(v, path ? `${path}.${k}` : k);
    }
  };
  walk(details, "");
  return messages.length > 0 ? messages.join(" · ") : null;
}

export default function App() {
  const [sessions, setSessions] = useState<RuntimeSession[]>([]);
  const [events, setEvents] = useState<RuntimeEvent[]>([]);
  const [telemetry, setTelemetry] = useState<PromptTelemetry[]>([]);
  const [actionQueue, setActionQueue] = useState<ActionQueueItem[]>([]);
  const [health, setHealth] = useState<HealthReady | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [activeSessionId, setActiveSessionId] = useState<string>(DEFAULT_SESSION_ID);
  const [transcripts, setTranscripts] = useState<Record<string, ChatMessage[]>>(loadTranscripts);
  const [inputValue, setInputValue] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [lastIntentBySession, setLastIntentBySession] = useState<Record<string, LastIntentInfo>>({});

  // Navigation state
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>("booking");
  const [mobileTab, setMobileTab] = useState<MobileTab>("chat");
  const [sessionsSheetOpen, setSessionsSheetOpen] = useState(false);

  // Replay state
  const [selectedReplaySession, setSelectedReplaySession] = useState<string>(DEFAULT_SESSION_ID);
  const [isReplaying, setIsReplaying] = useState(false);
  const [replayResult, setReplayResult] = useState<ReplayResponse | null>(null);

  // In-memory admin token (only used if server enforces ADMIN_API_KEY)
  const [adminKey, setAdminKey] = useState("");
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [adminKeyDraft, setAdminKeyDraft] = useState("");

  // Inline toast notification (replaces window.alert)
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const showToast = useCallback((kind: ToastMessage["kind"], text: string) => {
    const id = makeId();
    setToast({ id, kind, text });
    window.setTimeout(() => {
      setToast((current) => (current?.id === id ? null : current));
    }, 4500);
  }, []);

  // Persist per-session UI transcripts in sessionStorage
  useEffect(() => {
    try {
      sessionStorage.setItem(TRANSCRIPTS_KEY, JSON.stringify(transcripts));
    } catch {
      // Ignore quota/storage errors
    }
  }, [transcripts]);

  const fetchHealth = useCallback(async () => {
    try {
      const res = await fetch("/api/health/ready");
      if (res.ok) {
        const data: HealthReady = await res.json();
        setHealth(data);
      }
    } catch {
      setHealth(null);
    }
  }, []);

  const fetchDbStats = useCallback(async (sessionId: string) => {
    try {
      const params = new URLSearchParams({
        session_id: sessionId,
        limit: "100",
        page: "1",
      });
      const res = await fetch(`/api/db/stats?${params.toString()}`);
      if (!res.ok) {
        setLoadError("Unable to load runtime state from server.");
        return;
      }
      const data = await res.json();
      setSessions(data.sessions || []);
      setEvents(data.events || []);
      setTelemetry(data.telemetry || []);
      setActionQueue(data.actionQueue || []);
      setLoadError(null);
    } catch {
      setLoadError("Cannot reach the runtime server. Retrying…");
    }
  }, []);

  useEffect(() => {
    fetchHealth();
    fetchDbStats(activeSessionId);
    const interval = window.setInterval(() => {
      fetchDbStats(activeSessionId);
    }, 3000);
    return () => window.clearInterval(interval);
  }, [activeSessionId, fetchDbStats, fetchHealth]);

  const activeSession: RuntimeSession = sessions.find((s) => s.session_id === activeSessionId) || {
    session_id: activeSessionId,
    current_state: "idle" as WorkflowState,
    facts: {},
    version: 1,
    created_at: "",
    updated_at: "",
  };

  const activeMessages = transcripts[activeSessionId] || [createGreetingMessage()];

  const appendMessage = (sessionId: string, msg: ChatMessage) => {
    setTranscripts((prev) => ({
      ...prev,
      [sessionId]: [...(prev[sessionId] || [createGreetingMessage()]), msg],
    }));
  };

  const buildAuthHeaders = (): Record<string, string> => {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (adminKey.trim()) {
      headers["X-Admin-Key"] = adminKey.trim();
    }
    return headers;
  };

  const handleSelectSession = (id: string) => {
    setActiveSessionId(id);
    setSelectedReplaySession(id);
    setReplayResult(null);
    setTranscripts((prev) => (prev[id] ? prev : { ...prev, [id]: [createGreetingMessage()] }));
  };

  const handleResetSession = async (targetId?: string) => {
    const id = targetId || activeSessionId;
    try {
      const res = await fetch("/api/session/reset", {
        method: "POST",
        headers: buildAuthHeaders(),
        body: JSON.stringify({ session_id: id }),
      });

      if (res.status === 401) {
        setShowAdminModal(true);
        showToast("error", "Admin API key required to reset sessions.");
        return;
      }

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        showToast("error", err.message || err.error || "Failed to reset session.");
        return;
      }

      await fetchDbStats(id);
      setTranscripts((prev) => ({
        ...prev,
        [id]: [createGreetingMessage()],
      }));
      setLastIntentBySession((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      setReplayResult(null);
      showToast("success", "Session reset to initial state.");
    } catch {
      showToast("error", "Network error while resetting session.");
    }
  };

  const handleCreateNewSession = () => {
    const newId = `session-${makeId().slice(0, 8)}`;
    setActiveSessionId(newId);
    setSelectedReplaySession(newId);
    setReplayResult(null);
    setTranscripts((prev) => ({
      ...prev,
      [newId]: [createGreetingMessage()],
    }));
    setMobileTab("chat");
    showToast("info", `Started new session ${formatShortId(newId)}.`);
  };

  const handleSendMessage = async (textToSend: string) => {
    const clean = textToSend.trim();
    if (!clean || isSending) return;

    const targetSessionId = activeSessionId;
    appendMessage(targetSessionId, {
      id: makeId(),
      sender: "user",
      text: clean,
      timestamp: nowLabel(),
    });
    setInputValue("");
    setIsSending(true);

    try {
      const res = await fetch("/api/session/input", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          session_id: targetSessionId,
          text: clean,
          request_id: makeId(),
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        const detail =
          err.message ||
          formatValidationErrors(err.details) ||
          err.error ||
          "Could not process your message.";
        appendMessage(targetSessionId, {
          id: makeId(),
          sender: "system",
          text: detail,
          timestamp: nowLabel(),
        });
        showToast("error", detail);
        return;
      }

      const data = await res.json();
      appendMessage(targetSessionId, {
        id: makeId(),
        sender: "bot",
        text: data.reply || "Processed.",
        timestamp: nowLabel(),
      });
      setLastIntentBySession((prev) => ({
        ...prev,
        [targetSessionId]: {
          intent: data.intent,
          confidence: data.confidence,
          extractedFacts: data.extractedFacts,
        },
      }));
      await fetchDbStats(targetSessionId);
    } catch {
      appendMessage(targetSessionId, {
        id: makeId(),
        sender: "system",
        text: "Unable to reach the runtime server. Please try again.",
        timestamp: nowLabel(),
      });
      showToast("error", "Connection error sending message.");
    } finally {
      setIsSending(false);
    }
  };

  const handleSaveFactsOverride = async (
    draftFacts: Record<string, string>,
    expectedVersion?: number
  ): Promise<{ ok: boolean; error?: string }> => {
    try {
      const res = await fetch("/api/session/facts/override", {
        method: "POST",
        headers: buildAuthHeaders(),
        body: JSON.stringify({
          session_id: activeSessionId,
          expected_version: expectedVersion,
          facts: draftFacts,
        }),
      });

      if (res.status === 401) {
        setShowAdminModal(true);
        return { ok: false, error: "Admin API key required to override reconciled facts." };
      }

      if (res.status === 409) {
        await fetchDbStats(activeSessionId);
        return {
          ok: false,
          error: "Session changed in another request. Refreshed latest state—please save again.",
        };
      }

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        const msg =
          formatValidationErrors(err.details) || err.message || err.error || "Override failed.";
        return { ok: false, error: msg };
      }

      await fetchDbStats(activeSessionId);
      appendMessage(activeSessionId, {
        id: makeId(),
        sender: "system",
        text: "Reconciled facts overridden manually and workflow state re-evaluated.",
        timestamp: nowLabel(),
      });
      showToast("success", "Reconciled facts updated.");
      return { ok: true };
    } catch {
      return { ok: false, error: "Network error while saving changes." };
    }
  };

  const handleRunReplay = async (sessionId: string) => {
    if (!sessionId) return;
    setIsReplaying(true);
    setReplayResult(null);
    try {
      const res = await fetch("/api/session/replay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ session_id: sessionId }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        showToast("error", err.error || "Replay audit failed.");
        return;
      }
      const data: ReplayResponse = await res.json();
      setReplayResult(data);
    } catch {
      showToast("error", "Network error running replay audit.");
    } finally {
      setIsReplaying(false);
    }
  };

  const saveAdminKey = (e: React.FormEvent) => {
    e.preventDefault();
    setAdminKey(adminKeyDraft.trim());
    setShowAdminModal(false);
    showToast("info", adminKeyDraft.trim() ? "Admin key applied for this session." : "Admin key cleared.");
  };

  const sessionsForUi =
    sessions.some((s) => s.session_id === activeSessionId)
      ? sessions
      : [activeSession, ...sessions];

  return (
    <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[#F7F8FA] text-slate-900">
      {/* Main Horizontal Frame */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Desktop Sidebar */}
        <DesktopSessionsSidebar
          sessions={sessionsForUi}
          activeSessionId={activeSessionId}
          onSelectSession={handleSelectSession}
          onNewSession={handleCreateNewSession}
          onResetSession={() => handleResetSession()}
          health={health}
        />

        {/* Workspace Content */}
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          {/* Top Header Bar (56px compact, respects mobile 15% sticky chrome cap together with bottom nav) */}
          <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-slate-200/80 bg-white px-3 sm:px-5">
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                onClick={() => setSessionsSheetOpen(true)}
                aria-label="Open sessions"
                className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700/40 lg:hidden"
              >
                <Menu className="h-5 w-5" />
              </button>

              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="truncate font-display text-sm font-semibold text-slate-900 sm:text-base">
                    {activeSession.facts?.name || "Runtime Session"}
                  </span>
                  <span className="hidden whitespace-nowrap font-mono text-xs text-slate-400 sm:inline">
                    {formatShortId(activeSession.session_id)}
                  </span>
                </div>
                <p className="truncate text-[11px] text-slate-500">
                  {formatStateLabel(activeSession.current_state)} · table_booking demo
                  {health?.active_model ? ` · ${health.runtime_mode === "llm" ? "Gemini LLM" : "Heuristic"}` : ""}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={handleCreateNewSession}
                aria-label="New session"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700/40 lg:hidden"
              >
                <Plus className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => handleResetSession()}
                className="hidden min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700/40 lg:inline-flex whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setInspectorTab("replay");
                  setMobileTab("replay");
                  setSelectedReplaySession(activeSessionId);
                }}
                className="hidden min-h-[38px] items-center gap-1.5 rounded-xl bg-teal-700 px-3 text-xs font-medium text-white transition-colors hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 focus-visible:ring-offset-2 lg:inline-flex whitespace-nowrap shrink-0"
              >
                <History className="h-3.5 w-3.5" />
                <span>Replay audit</span>
              </button>
            </div>
          </header>

          {/* Connectivity / Error Notice */}
          {loadError && (
            <div
              role="alert"
              className="shrink-0 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900"
            >
              {loadError}
            </div>
          )}

          {/* Desktop 2-Column Stage / Mobile Single Active Tab */}
          <main className="relative flex min-h-0 flex-1 overflow-hidden lg:gap-5 lg:p-5">
            {/* Chat Column (visible on desktop always, on mobile only when tab === "chat") */}
            <section
              aria-label="Conversation"
              className={`min-h-0 min-w-0 flex-1 flex-col ${
                mobileTab === "chat" ? "flex" : "hidden lg:flex"
              }`}
            >
              <ChatPanel
                messages={activeMessages}
                inputValue={inputValue}
                onInputChange={setInputValue}
                onSend={handleSendMessage}
                isSending={isSending}
                currentState={activeSession.current_state}
              />
            </section>

            {/* Right Inspector Column on Desktop / Dedicated Tab Content on Mobile */}
            <aside
              aria-label="Session inspector"
              className={`min-h-0 flex-col overflow-hidden lg:flex lg:w-[390px] lg:shrink-0 xl:w-[420px] ${
                mobileTab !== "chat" ? "flex flex-1" : "hidden"
              }`}
            >
              {/* Desktop Inspector Tabs */}
              <div
                className="mb-3 hidden shrink-0 grid-cols-3 rounded-xl bg-slate-200/60 p-1 lg:grid"
                role="tablist"
                aria-label="Inspector sections"
              >
                {[
                  { id: "booking" as const, label: "State", icon: CalendarCheck2 },
                  { id: "activity" as const, label: "Activity", icon: Activity },
                  { id: "replay" as const, label: "Replay", icon: History },
                ].map(({ id, label, icon: Icon }) => {
                  const active = inspectorTab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setInspectorTab(id)}
                      className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700/40 ${
                        active
                          ? "bg-white text-slate-900 shadow-sm"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span className="whitespace-nowrap">{label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Scrollable Inspector Content */}
              <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 lg:px-0 lg:py-0">
                {(mobileTab === "booking" || (mobileTab === "chat" && inspectorTab === "booking")) && (
                  <div className={mobileTab === "booking" ? "block" : "hidden lg:block"}>
                    <BookingPanel
                      session={activeSession}
                      lastIntent={lastIntentBySession[activeSessionId] || {}}
                      onSaveOverride={handleSaveFactsOverride}
                    />
                  </div>
                )}

                {(mobileTab === "activity" || (mobileTab === "chat" && inspectorTab === "activity")) && (
                  <div className={mobileTab === "activity" ? "block" : "hidden lg:block"}>
                    <ActivityPanel
                      events={events}
                      actions={actionQueue}
                      telemetry={telemetry}
                      health={health}
                    />
                  </div>
                )}

                {(mobileTab === "replay" || (mobileTab === "chat" && inspectorTab === "replay")) && (
                  <div className={mobileTab === "replay" ? "block" : "hidden lg:block"}>
                    <ReplayPanel
                      sessions={sessionsForUi}
                      selectedSessionId={selectedReplaySession}
                      onSelectSession={(id) => {
                        setSelectedReplaySession(id);
                        setReplayResult(null);
                      }}
                      onRunReplay={handleRunReplay}
                      isReplaying={isReplaying}
                      replayResult={replayResult}
                    />
                  </div>
                )}
              </div>
            </aside>
          </main>
        </div>
      </div>

      {/* Mobile Fixed Bottom Tab Bar (Thumb Zone) */}
      <nav
        aria-label="Primary navigation"
        className="shrink-0 border-t border-slate-200/80 bg-white/95 backdrop-blur-md pb-safe lg:hidden"
      >
        <div className="grid h-16 grid-cols-4 items-center">
          {[
            { id: "chat" as const, label: "Chat", icon: MessageSquare },
            { id: "booking" as const, label: "State", icon: CalendarCheck2 },
            { id: "activity" as const, label: "Activity", icon: Activity },
            { id: "replay" as const, label: "Replay", icon: History },
          ].map(({ id, label, icon: Icon }) => {
            const active = mobileTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setMobileTab(id);
                  if (id !== "chat") setInspectorTab(id);
                }}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-[48px] flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-700/40 ${
                  active ? "text-teal-700" : "text-slate-500"
                }`}
              >
                <Icon className={`h-5 w-5 ${active ? "stroke-[2.25]" : "stroke-[1.75]"}`} />
                <span className="leading-none">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Mobile Sessions Bottom Sheet */}
      <MobileSessionsSheet
        open={sessionsSheetOpen}
        onClose={() => setSessionsSheetOpen(false)}
        sessions={sessionsForUi}
        activeSessionId={activeSessionId}
        onSelectSession={handleSelectSession}
        onNewSession={handleCreateNewSession}
        onResetSession={() => handleResetSession()}
        health={health}
      />

      {/* Inline Toast Feedback */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed inset-x-0 top-16 z-50 flex justify-center px-4"
        >
          <div
            className={`pointer-events-auto flex max-w-md items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs font-medium shadow-lg ${
              toast.kind === "error"
                ? "border-red-200 bg-red-50 text-red-900"
                : toast.kind === "success"
                ? "border-green-200 bg-green-50 text-green-900"
                : "border-slate-200 bg-white text-slate-800"
            }`}
          >
            <span className="leading-snug">{toast.text}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Dismiss message"
              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg hover:bg-black/5"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Optional Admin Token Prompt (only opened when server returns 401) */}
      {showAdminModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Admin access"
        >
          <form
            onSubmit={saveAdminKey}
            className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-xl"
          >
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                <KeyRound className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Admin key required</h2>
                <p className="mt-1 text-xs text-slate-500">
                  Enter the server&apos;s admin token to unlock manual edits and resets for this
                  browser session.
                </p>
              </div>
            </div>
            <input
              type="password"
              value={adminKeyDraft}
              onChange={(e) => setAdminKeyDraft(e.target.value)}
              placeholder="Admin token"
              autoFocus
              className="mt-4 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-teal-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-700/15"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAdminModal(false)}
                className="min-h-[40px] rounded-xl border border-slate-200 px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[40px] rounded-xl bg-teal-700 px-4 text-xs font-medium text-white hover:bg-teal-800"
              >
                Apply
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
