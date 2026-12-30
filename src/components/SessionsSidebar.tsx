import { useState } from "react";
import { Plus, RotateCcw, Search, X, MessageSquare } from "lucide-react";
import { RuntimeSession } from "../types";
import { HealthReady, formatShortId, formatStateLabel } from "./types";

interface SessionsContentProps {
  sessions: RuntimeSession[];
  activeSessionId: string;
  onSelectSession: (id: string) => void;
  onNewSession: () => void;
  onResetSession: () => void;
  health: HealthReady | null;
  onClose?: () => void;
}

function SessionsListContent({
  sessions,
  activeSessionId,
  onSelectSession,
  onNewSession,
  onResetSession,
  health,
  onClose,
}: SessionsContentProps) {
  const [query, setQuery] = useState("");
  const normalized = query.trim().toLowerCase();

  const filtered = normalized
    ? sessions.filter((s) => {
        const name = (s.facts?.name || "").toLowerCase();
        const id = s.session_id.toLowerCase();
        const state = s.current_state.toLowerCase();
        return name.includes(normalized) || id.includes(normalized) || state.includes(normalized);
      })
    : sessions;

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Brand Header */}
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-teal-700 font-display text-xs font-bold text-white">
            IR
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-sm font-bold text-slate-900">Intent Runtime</h1>
            <p className="truncate text-[11px] text-slate-500">
              {health
                ? health.runtime_mode === "llm"
                  ? "Gemini LLM active"
                  : "Heuristic parser"
                : "Connecting…"}
            </p>
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sessions drawer"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Primary Actions */}
      <div className="space-y-2.5 p-3.5">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => {
              onNewSession();
              onClose?.();
            }}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 text-xs font-medium text-white transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
          >
            <Plus className="h-4 w-4" />
            <span className="whitespace-nowrap">New session</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onResetSession();
              onClose?.();
            }}
            aria-label="Reset current session"
            title="Reset current session"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700/40"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter sessions…"
            aria-label="Filter sessions"
            className="min-h-[40px] w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-700/15"
          />
        </div>
      </div>

      {/* Session List */}
      <div className="flex-1 overflow-y-auto px-2.5 pb-4">
        <p className="px-2 pb-1.5 text-[11px] font-medium text-slate-400 tabular-nums">
          Sessions ({filtered.length})
        </p>

        {filtered.length === 0 ? (
          <div className="px-3 py-8 text-center text-xs text-slate-500">
            No matching sessions.
          </div>
        ) : (
          <ul className="space-y-1">
            {filtered.map((sess) => {
              const isActive = sess.session_id === activeSessionId;
              const factCount = Object.values(sess.facts || {}).filter(
                (v) => v !== undefined && v !== null && v !== ""
              ).length;

              return (
                <li key={sess.session_id}>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectSession(sess.session_id);
                      onClose?.();
                    }}
                    className={`flex min-h-[56px] w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700/40 ${
                      isActive
                        ? "bg-teal-50 text-teal-950"
                        : "text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                        isActive ? "bg-teal-700 text-white" : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      <MessageSquare className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-medium">
                          {sess.facts?.name || "Runtime session"}
                        </span>
                        <span
                          className={`shrink-0 text-[11px] font-medium ${
                            isActive ? "text-teal-700" : "text-slate-400"
                          }`}
                        >
                          {formatStateLabel(sess.current_state)}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate font-mono text-[11px] text-slate-400 tabular-nums">
                        {formatShortId(sess.session_id)} · {factCount} fact
                        {factCount === 1 ? "" : "s"}
                      </p>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

export function DesktopSessionsSidebar(props: Omit<SessionsContentProps, "onClose">) {
  return (
    <aside className="hidden w-[272px] shrink-0 flex-col border-r border-slate-200/80 bg-white lg:flex">
      <SessionsListContent {...props} />
    </aside>
  );
}

interface MobileSheetProps extends SessionsContentProps {
  open: boolean;
  onClose: () => void;
}

export function MobileSessionsSheet({ open, onClose, ...props }: MobileSheetProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Sessions">
      <button
        type="button"
        aria-label="Dismiss sessions menu"
        onClick={onClose}
        className="absolute inset-0 bg-slate-900/40 backdrop-blur-[2px]"
      />
      <div className="absolute inset-x-0 bottom-0 flex max-h-[82dvh] flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl pb-safe">
        <div className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-slate-300" aria-hidden="true" />
        <div className="min-h-0 flex-1 overflow-hidden">
          <SessionsListContent {...props} onClose={onClose} />
        </div>
      </div>
    </div>
  );
}
