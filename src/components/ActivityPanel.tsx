import { useState } from "react";
import { Activity, Zap, BarChart3, ChevronDown, ChevronRight } from "lucide-react";
import { ActionQueueItem, PromptTelemetry, RuntimeEvent } from "../types";
import { ActivitySubTab, HealthReady, formatTimeShort } from "./types";

interface ActivityPanelProps {
  events: RuntimeEvent[];
  actions: ActionQueueItem[];
  telemetry: PromptTelemetry[];
  health: HealthReady | null;
}

function eventLabel(type: string): string {
  return type
    .toLowerCase()
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

function actionStatusTone(status: string): string {
  switch (status) {
    case "completed":
      return "text-green-700";
    case "running":
      return "text-teal-700";
    case "dead_letter":
    case "failed":
      return "text-red-700";
    default:
      return "text-amber-700";
  }
}

export function ActivityPanel({ events, actions, telemetry, health }: ActivityPanelProps) {
  const [subTab, setSubTab] = useState<ActivitySubTab>("events");
  const [expandedEventId, setExpandedEventId] = useState<string | null>(null);

  const avgLatency =
    telemetry.length > 0
      ? Math.round(telemetry.reduce((acc, t) => acc + t.latency_ms, 0) / telemetry.length)
      : null;
  const totalInTokens = telemetry.reduce((acc, t) => acc + t.input_tokens, 0);
  const totalOutTokens = telemetry.reduce((acc, t) => acc + t.output_tokens, 0);

  return (
    <div className="space-y-4">
      {/* Segmented Control */}
      <div
        className="grid grid-cols-3 rounded-xl bg-slate-200/60 p-1"
        role="tablist"
        aria-label="Activity view"
      >
        {[
          { id: "events" as const, label: "Events", icon: Activity, count: events.length },
          { id: "actions" as const, label: "Actions", icon: Zap, count: actions.length },
          { id: "metrics" as const, label: "Metrics", icon: BarChart3, count: telemetry.length },
        ].map(({ id, label, icon: Icon }) => {
          const active = subTab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSubTab(id)}
              className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700/40 ${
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

      {/* Events List */}
      {subTab === "events" && (
        <section className="rounded-2xl border border-slate-200/80 bg-white">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <h2 className="text-sm font-semibold text-slate-900">Session Event Log</h2>
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              {events.length}
            </span>
          </div>

          {events.length === 0 ? (
            <div className="px-4 py-10 text-center">
              <p className="text-sm font-medium text-slate-700">No events recorded yet</p>
              <p className="mt-1 text-xs text-slate-500">
                Send a message in Chat to record intents, facts, and transitions.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {events.map((evt) => {
                const isOpen = expandedEventId === evt.event_id;
                const summary =
                  evt.event_type === "STATE_TRANSITION" && evt.payload
                    ? `${evt.payload.from} → ${evt.payload.to}`
                    : evt.event_type === "INTENT_PARSED" && evt.payload
                    ? `${evt.payload.intent} (${Math.round((evt.payload.confidence || 0) * 100)}%)`
                    : evt.event_type === "INPUT_RECEIVED" && evt.payload?.text
                    ? `"${String(evt.payload.text)}"`
                    : null;

                return (
                  <li key={evt.event_id}>
                    <button
                      type="button"
                      onClick={() => setExpandedEventId(isOpen ? null : evt.event_id)}
                      className="flex min-h-[52px] w-full items-start justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-700/40"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          {isOpen ? (
                            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          ) : (
                            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          )}
                          <span className="truncate text-xs font-semibold text-slate-800">
                            {eventLabel(evt.event_type)}
                          </span>
                        </div>
                        {summary && (
                          <p className="mt-0.5 truncate pl-5 font-mono text-[11px] text-slate-500">
                            {summary}
                          </p>
                        )}
                      </div>
                      <span className="shrink-0 font-mono text-[11px] text-slate-400 tabular-nums">
                        {formatTimeShort(evt.created_at)}
                      </span>
                    </button>
                    {isOpen && (
                      <div className="border-t border-slate-100 bg-slate-50 px-4 py-3">
                        <pre className="max-h-48 overflow-auto font-mono text-[11px] leading-relaxed text-slate-700">
                          {JSON.stringify(evt.payload, null, 2)}
                        </pre>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {/* Action Queue */}
      {subTab === "actions" && (
        <section className="rounded-2xl border border-slate-200/80 bg-white">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <h2 className="text-sm font-semibold text-slate-900">Queued Actions</h2>
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              {actions.length}
            </span>
          </div>

          {actions.length === 0 ? (
            <div className="px-4 py-10 text-center">
              <p className="text-sm font-medium text-slate-700">No background actions</p>
              <p className="mt-1 text-xs text-slate-500">
                Complete the demo workflow to queue availability, calendar, and confirmation jobs.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {actions.map((act) => (
                <li key={act.action_id} className="px-4 py-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-mono text-xs font-medium text-slate-900">
                      {act.action_type}
                    </span>
                    <span
                      className={`shrink-0 text-xs font-semibold capitalize ${actionStatusTone(
                        act.status
                      )}`}
                    >
                      {act.status === "dead_letter" ? "Dead letter" : act.status}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                    <span>Updated {formatTimeShort(act.updated_at)}</span>
                    {act.retries > 0 && (
                      <span className="font-mono text-amber-700">
                        Retry {act.retries}/{act.max_retries || 3}
                      </span>
                    )}
                  </div>
                  {act.last_error && (
                    <p className="mt-2 rounded-lg bg-red-50 px-2.5 py-1.5 text-[11px] text-red-700">
                      {act.last_error}
                    </p>
                  )}
                  <pre className="mt-2 overflow-x-auto rounded-lg bg-slate-50 px-2.5 py-2 font-mono text-[11px] text-slate-600">
                    {JSON.stringify(act.payload, null, 2)}
                  </pre>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* Real Runtime Metrics */}
      {subTab === "metrics" && (
        <div className="space-y-4">
          <section className="rounded-2xl border border-slate-200/80 bg-white p-4">
            <h2 className="mb-3 text-sm font-semibold text-slate-900">Runtime Summary</h2>
            <dl className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-slate-50 p-3">
                <dt className="text-slate-500">Avg latency</dt>
                <dd className="mt-1 font-mono text-base font-semibold text-slate-900 tabular-nums">
                  {avgLatency !== null ? `${avgLatency} ms` : "—"}
                </dd>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <dt className="text-slate-500">Turns logged</dt>
                <dd className="mt-1 font-mono text-base font-semibold text-slate-900 tabular-nums">
                  {telemetry.length}
                </dd>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <dt className="text-slate-500">Input tokens</dt>
                <dd className="mt-1 font-mono text-base font-semibold text-slate-900 tabular-nums">
                  {totalInTokens.toLocaleString()}
                </dd>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <dt className="text-slate-500">Output tokens</dt>
                <dd className="mt-1 font-mono text-base font-semibold text-slate-900 tabular-nums">
                  {totalOutTokens.toLocaleString()}
                </dd>
              </div>
            </dl>

            <div className="mt-4 divide-y divide-slate-100 border-t border-slate-100 pt-2 text-xs">
              <div className="flex items-center justify-between gap-2 py-2">
                <span className="text-slate-500">Parser mode</span>
                <span className="font-medium text-slate-900">
                  {health?.runtime_mode === "llm" ? "Gemini LLM" : "Heuristic fallback"}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 py-2">
                <span className="text-slate-500">Active model</span>
                <span className="truncate font-mono text-[11px] text-slate-800">
                  {health?.active_model || "Unavailable"}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 py-2">
                <span className="text-slate-500">Prompt version</span>
                <span className="font-mono text-[11px] text-slate-800">
                  {health?.prompt_version || "—"}
                </span>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200/80 bg-white">
            <div className="border-b border-slate-100 px-4 py-3">
              <h3 className="text-sm font-semibold text-slate-900">Recent Invocations</h3>
            </div>
            {telemetry.length === 0 ? (
              <p className="px-4 py-8 text-center text-xs text-slate-500">
                No parser invocations recorded yet.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {telemetry.slice(0, 20).map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-3 px-4 py-3 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-mono font-medium text-slate-800">{t.model}</p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {t.provider} · {formatTimeShort(t.created_at)}
                      </p>
                    </div>
                    <div className="shrink-0 text-right font-mono tabular-nums">
                      <p className="font-medium text-slate-900">{t.latency_ms} ms</p>
                      <p className="text-[11px] text-slate-500">
                        {t.input_tokens} / {t.output_tokens} tok
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
