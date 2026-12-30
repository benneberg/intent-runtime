import { Play, AlertTriangle, CheckCircle2 } from "lucide-react";
import { RuntimeSession } from "../types";
import { ReplayResponse, formatShortId, formatStateLabel, formatTimeShort } from "./types";

interface ReplayPanelProps {
  sessions: RuntimeSession[];
  selectedSessionId: string;
  onSelectSession: (id: string) => void;
  onRunReplay: (id: string) => void;
  isReplaying: boolean;
  replayResult: ReplayResponse | null;
}

export function ReplayPanel({
  sessions,
  selectedSessionId,
  onSelectSession,
  onRunReplay,
  isReplaying,
  replayResult,
}: ReplayPanelProps) {
  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5">
        <h2 className="text-sm font-semibold text-slate-900">Replay Audit</h2>
        <p className="mt-1 text-xs leading-relaxed text-slate-500">
          Re-runs a session&apos;s recorded inputs through the deterministic state machine to verify
          transitions match historical logs.
        </p>

        <div className="mt-4 space-y-3">
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-slate-600">Session</span>
            <select
              value={selectedSessionId}
              onChange={(e) => onSelectSession(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-teal-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-700/15"
            >
              {sessions.map((s) => (
                <option key={s.session_id} value={s.session_id}>
                  {s.facts?.name || "Unnamed session"} · {formatShortId(s.session_id)}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            disabled={isReplaying || !selectedSessionId}
            onClick={() => onRunReplay(selectedSessionId)}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 text-sm font-medium text-white transition-colors hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
          >
            <Play className="h-4 w-4" />
            <span>{isReplaying ? "Running audit…" : "Run replay audit"}</span>
          </button>
        </div>
      </section>

      {replayResult && (
        <section className="rounded-2xl border border-slate-200/80 bg-white">
          <div className="flex items-start justify-between gap-3 border-b border-slate-100 p-4">
            <div className="flex items-start gap-2.5">
              {replayResult.has_discrepancies ? (
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              ) : (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-green-700" />
              )}
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {replayResult.has_discrepancies
                    ? "Discrepancy detected"
                    : "All transitions match"}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                  {replayResult.total_steps} turn{replayResult.total_steps === 1 ? "" : "s"} · Final:{" "}
                  <span className="font-mono text-slate-800">
                    {formatStateLabel(replayResult.final_reconstructed_state)}
                  </span>
                </p>
              </div>
            </div>
          </div>

          {replayResult.replayed_steps.length === 0 ? (
            <p className="px-4 py-8 text-center text-xs text-slate-500">
              No conversational inputs found for this session.
            </p>
          ) : (
            <ol className="divide-y divide-slate-100">
              {replayResult.replayed_steps.map((step, idx) => (
                <li key={`${step.timestamp}-${idx}`} className="p-4 text-xs">
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                    <span className="font-mono font-medium text-slate-700 tabular-nums">
                      Turn {idx + 1} · {step.intent}
                    </span>
                    <span className="font-mono tabular-nums">{formatTimeShort(step.timestamp)}</span>
                  </div>
                  <p className="mt-1.5 text-sm text-slate-900">&ldquo;{step.input_text}&rdquo;</p>
                  <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-2.5 text-[11px]">
                    <div>
                      <span className="block text-slate-500">Simulated</span>
                      <span className="font-mono font-medium text-teal-800">
                        {formatStateLabel(step.simulated_state)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-slate-500">Recorded</span>
                      <span className="font-mono font-medium text-slate-800">
                        {formatStateLabel(step.historical_state)}
                      </span>
                    </div>
                  </div>
                  {step.discrepancy && (
                    <p className="mt-2 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-800">
                      Simulated state differs from the recorded transition.
                    </p>
                  )}
                </li>
              ))}
            </ol>
          )}
        </section>
      )}
    </div>
  );
}
