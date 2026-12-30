import { useState, useEffect } from "react";
import { Check, Edit3, X, Calendar, Clock, Users, User, Phone } from "lucide-react";
import { BookingFacts, RuntimeSession, WorkflowState } from "../types";
import { LastIntentInfo, formatStateLabel } from "./types";

interface BookingPanelProps {
  session: RuntimeSession;
  lastIntent: LastIntentInfo;
  onSaveOverride: (
    facts: Record<string, string>,
    expectedVersion?: number
  ) => Promise<{ ok: boolean; error?: string }>;
}

const STEPS: Array<{ id: WorkflowState; label: string; hint: string }> = [
  { id: "idle", label: "Ready", hint: "Waiting for a booking request" },
  { id: "awaiting_date", label: "Date", hint: "Collecting reservation date" },
  { id: "awaiting_time", label: "Time", hint: "Collecting preferred time" },
  { id: "awaiting_contact_information", label: "Contact", hint: "Collecting name and phone" },
  { id: "awaiting_confirmation", label: "Confirm", hint: "Reviewing booking summary" },
  { id: "completed", label: "Booked", hint: "Saved and queued actions" },
];

export function BookingPanel({ session, lastIntent, onSaveOverride }: BookingPanelProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [draft, setDraft] = useState({
    name: "",
    phone: "",
    date: "",
    time: "",
    party_size: "",
  });

  useEffect(() => {
    setIsEditing(false);
    setFormError(null);
  }, [session.session_id]);

  const currentIdx = Math.max(
    0,
    STEPS.findIndex((s) => s.id === session.current_state)
  );

  const openEditor = () => {
    setDraft({
      name: session.facts?.name || "",
      phone: session.facts?.phone || "",
      date: session.facts?.date || "",
      time: session.facts?.time || "",
      party_size: session.facts?.party_size ? String(session.facts.party_size) : "",
    });
    setFormError(null);
    setIsEditing(true);
  };

  const handleSave = async () => {
    setIsSaving(true);
    setFormError(null);
    const result = await onSaveOverride(draft, session.version);
    setIsSaving(false);
    if (result.ok) {
      setIsEditing(false);
    } else {
      setFormError(result.error || "Could not update facts. Check field formats.");
    }
  };

  const facts: BookingFacts = session.facts || {};
  const filledCount = [facts.date, facts.time, facts.party_size, facts.name, facts.phone].filter(
    (v) => v !== undefined && v !== null && v !== ""
  ).length;

  return (
    <div className="space-y-5">
      {/* Workflow Progress */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5">
        <div className="mb-4 flex items-baseline justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Workflow State</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {STEPS[currentIdx]?.hint} · <span className="font-mono">table_booking</span> demo
            </p>
          </div>
          <span className="whitespace-nowrap font-mono text-xs font-medium text-teal-700">
            {formatStateLabel(session.current_state)}
          </span>
        </div>

        <ol className="space-y-2" aria-label="Booking workflow steps">
          {STEPS.map((step, idx) => {
            const isComplete = idx < currentIdx || (step.id === "completed" && session.current_state === "completed");
            const isCurrent = step.id === session.current_state && step.id !== "completed";

            return (
              <li
                key={step.id}
                className={`flex items-center gap-3 rounded-xl px-3 py-2 text-xs transition-colors ${
                  isCurrent
                    ? "bg-teal-50 text-teal-900"
                    : isComplete
                    ? "text-slate-700"
                    : "text-slate-400"
                }`}
              >
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums ${
                    isComplete
                      ? "bg-teal-700 text-white"
                      : isCurrent
                      ? "border-2 border-teal-700 bg-white text-teal-700"
                      : "border border-slate-200 bg-slate-50 text-slate-400"
                  }`}
                >
                  {isComplete ? <Check className="h-3.5 w-3.5" /> : idx + 1}
                </span>
                <span className="font-medium">{step.label}</span>
                {isCurrent && (
                  <span className="ml-auto font-mono text-[11px] text-teal-700">Active</span>
                )}
              </li>
            );
          })}
        </ol>

        {lastIntent.intent && (
          <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
            <span className="text-slate-500">Last intent</span>
            <span className="font-mono font-medium text-slate-800 tabular-nums">
              {lastIntent.intent}
              {lastIntent.confidence !== undefined
                ? ` · ${Math.round(lastIntent.confidence * 100)}%`
                : ""}
            </span>
          </div>
        )}
      </section>

      {/* Extracted & Editable Facts */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Reconciled Facts</h2>
            <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
              {filledCount} of 5 schema fields · rev {session.version}
            </p>
          </div>

          {!isEditing ? (
            <button
              type="button"
              onClick={openEditor}
              className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700/40"
            >
              <Edit3 className="h-3.5 w-3.5" />
              <span>Edit</span>
            </button>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setIsEditing(false);
                  setFormError(null);
                }}
                disabled={isSaving}
                className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
                aria-label="Cancel editing"
              >
                <X className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={isSaving}
                className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-teal-700 px-3 text-xs font-medium text-white hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 disabled:opacity-60"
              >
                <Check className="h-3.5 w-3.5" />
                <span>{isSaving ? "Saving…" : "Save"}</span>
              </button>
            </div>
          )}
        </div>

        {formError && (
          <div
            role="alert"
            className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
          >
            {formError}
          </div>
        )}

        {!isEditing ? (
          <dl className="divide-y divide-slate-100 text-sm">
            {[
              { key: "date", label: "Date", value: facts.date, icon: Calendar, mono: true },
              { key: "time", label: "Time", value: facts.time, icon: Clock, mono: true },
              {
                key: "party_size",
                label: "Guests",
                value: facts.party_size ? `${facts.party_size}` : undefined,
                icon: Users,
                mono: true,
              },
              { key: "name", label: "Name", value: facts.name, icon: User, mono: false },
              { key: "phone", label: "Phone", value: facts.phone, icon: Phone, mono: true },
            ].map(({ key, label, value, icon: Icon, mono }) => (
              <div key={key} className="flex items-center justify-between gap-3 py-2.5">
                <dt className="flex items-center gap-2 text-slate-500">
                  <Icon className="h-4 w-4 text-slate-400" />
                  <span>{label}</span>
                </dt>
                <dd
                  className={`text-right ${mono ? "font-mono text-xs tabular-nums" : "text-sm"} ${
                    value ? "font-medium text-slate-900" : "text-slate-400"
                  }`}
                >
                  {value || "Not set"}
                </dd>
              </div>
            ))}
          </dl>
        ) : (
          <div className="space-y-3 text-sm">
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-slate-600">Date</span>
                <input
                  type="text"
                  value={draft.date}
                  onChange={(e) => setDraft((p) => ({ ...p, date: e.target.value }))}
                  placeholder="YYYY-MM-DD"
                  className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-xs text-slate-900 focus:border-teal-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-700/15"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-slate-600">Time (24h)</span>
                <input
                  type="text"
                  value={draft.time}
                  onChange={(e) => setDraft((p) => ({ ...p, time: e.target.value }))}
                  placeholder="HH:MM"
                  className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-xs text-slate-900 focus:border-teal-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-700/15"
                />
              </label>
            </div>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-600">Party size</span>
              <input
                type="number"
                min={1}
                max={50}
                value={draft.party_size}
                onChange={(e) => setDraft((p) => ({ ...p, party_size: e.target.value }))}
                placeholder="e.g., 4"
                className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-xs text-slate-900 focus:border-teal-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-700/15"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-600">Guest name</span>
              <input
                type="text"
                value={draft.name}
                onChange={(e) => setDraft((p) => ({ ...p, name: e.target.value }))}
                placeholder="e.g., Alex Morgan"
                className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-teal-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-700/15"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-600">Phone</span>
              <input
                type="text"
                value={draft.phone}
                onChange={(e) => setDraft((p) => ({ ...p, phone: e.target.value }))}
                placeholder="e.g., 415-555-0199"
                className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-xs text-slate-900 focus:border-teal-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-700/15"
              />
            </label>
          </div>
        )}
      </section>
    </div>
  );
}
