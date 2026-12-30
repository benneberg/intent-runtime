import React, { useEffect, useRef } from "react";
import { Send, ArrowUpRight, AlertCircle } from "lucide-react";
import { ChatMessage, WorkflowState } from "../types";

interface ChatPanelProps {
  messages: ChatMessage[];
  inputValue: string;
  onInputChange: (val: string) => void;
  onSend: (text: string) => void;
  isSending: boolean;
  currentState: WorkflowState;
}

function renderFormattedText(text: string): React.ReactNode {
  const lines = text.split("\n");
  return lines.map((line, lineIdx) => {
    const trimmed = line.trim();
    const isBullet = trimmed.startsWith("- ");
    const content = isBullet ? trimmed.slice(2) : line;

    const parts = content.split(/(\*\*[^*]+\*\*)/g).map((part, idx) => {
      if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
        return (
          <strong key={idx} className="font-semibold text-slate-900">
            {part.slice(2, -2)}
          </strong>
        );
      }
      return <React.Fragment key={idx}>{part}</React.Fragment>;
    });

    if (isBullet) {
      return (
        <div key={lineIdx} className="flex items-start gap-2 pl-1">
          <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-teal-700" aria-hidden="true" />
          <span>{parts}</span>
        </div>
      );
    }

    return (
      <div key={lineIdx} className={trimmed === "" ? "h-2" : ""}>
        {parts}
      </div>
    );
  });
}

function getContextualPrompts(state: WorkflowState): Array<{ label: string; text: string }> {
  switch (state) {
    case "idle":
      return [
        { label: "Book for 4 tomorrow", text: "I'd like to book a table for 4 people tomorrow." },
        { label: "Book tomorrow 7pm", text: "Book a table for 2 tomorrow at 7pm." },
        { label: "Say hello", text: "Hi there!" },
      ];
    case "awaiting_date":
      return [
        { label: "Tomorrow", text: "Tomorrow please." },
        { label: "Today", text: "Today would be great." },
        { label: "2026-07-04", text: "Let's book for 2026-07-04." },
      ];
    case "awaiting_time":
      return [
        { label: "6:00 PM", text: "6pm works for us." },
        { label: "7:00 PM", text: "7pm please." },
        { label: "8:00 PM", text: "8:00 PM please." },
      ];
    case "awaiting_contact_information":
      return [
        { label: "Share sample contact", text: "My name is Alex and my phone is 415-555-0199." },
        { label: "Cancel booking", text: "No, cancel this." },
      ];
    case "awaiting_confirmation":
      return [
        { label: "Confirm booking", text: "Yes, confirm it!" },
        { label: "Change time to 8pm", text: "Actually change the time to 8pm." },
        { label: "Cancel", text: "No, cancel this." },
      ];
    case "completed":
      return [
        { label: "New reservation", text: "I'd like to book another table for 2 tomorrow at 7pm." },
      ];
    default:
      return [];
  }
}

export function ChatPanel({
  messages,
  inputValue,
  onInputChange,
  onSend,
  isSending,
  currentState,
}: ChatPanelProps) {
  const endRef = useRef<HTMLDivElement>(null);
  const prompts = getContextualPrompts(currentState);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, isSending]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputValue.trim() || isSending) return;
    onSend(inputValue.trim());
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-white lg:rounded-2xl lg:border lg:border-slate-200/80">
      {/* Message List */}
      <div
        className="flex-1 space-y-4 overflow-y-auto px-4 py-5 sm:px-6"
        role="log"
        aria-live="polite"
        aria-label="Conversation transcript"
      >
        {messages.map((msg) => {
          if (msg.sender === "system") {
            return (
              <div
                key={msg.id}
                className="mx-auto flex max-w-lg items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
                <div className="min-w-0 flex-1">
                  <p className="leading-relaxed">{msg.text}</p>
                  <span className="mt-1 block font-mono text-[10px] text-slate-400 tabular-nums">
                    {msg.timestamp}
                  </span>
                </div>
              </div>
            );
          }

          const isUser = msg.sender === "user";
          return (
            <div
              key={msg.id}
              className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}
            >
              <div
                className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-relaxed sm:max-w-[78%] ${
                  isUser
                    ? "rounded-br-md bg-slate-900 text-white"
                    : "rounded-bl-md bg-slate-100 text-slate-800"
                }`}
              >
                {isUser ? msg.text : renderFormattedText(msg.text)}
              </div>
              <span className="mt-1 px-1 font-mono text-[10px] text-slate-400 tabular-nums">
                {isUser ? "Input" : "Runtime (demo)"} · {msg.timestamp}
              </span>
            </div>
          );
        })}

        {isSending && (
          <div className="flex flex-col items-start">
            <div className="flex items-center gap-2 rounded-2xl rounded-bl-md bg-slate-100 px-4 py-3 text-sm text-slate-500">
              <span className="h-2 w-2 animate-bounce rounded-full bg-teal-700 [animation-delay:-0.2s]" />
              <span className="h-2 w-2 animate-bounce rounded-full bg-teal-700 [animation-delay:-0.1s]" />
              <span className="h-2 w-2 animate-bounce rounded-full bg-teal-700" />
              <span className="ml-1 text-xs">Processing turn…</span>
            </div>
          </div>
        )}

        <div ref={endRef} />
      </div>

      {/* Contextual Quick Suggestions */}
      {prompts.length > 0 && (
        <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-2.5 sm:px-6">
          <div className="no-scrollbar flex gap-2 overflow-x-auto">
            {prompts.map((prompt) => (
              <button
                key={prompt.label}
                type="button"
                disabled={isSending}
                onClick={() => onSend(prompt.text)}
                className="inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-full border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 transition-colors hover:border-teal-700/40 hover:bg-teal-50/60 hover:text-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700/40 disabled:opacity-45"
              >
                <span className="whitespace-nowrap">{prompt.label}</span>
                <ArrowUpRight className="h-3.5 w-3.5 text-slate-400" />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={handleSubmit}
        className="border-t border-slate-200/80 bg-white px-3 py-3 sm:px-5 sm:py-3.5"
      >
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={inputValue}
            onChange={(e) => onInputChange(e.target.value)}
            placeholder="Test input on the table_booking demo (e.g., table for 4 tomorrow at 7pm)…"
            disabled={isSending}
            aria-label="Message input"
            className="min-h-[46px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-4 text-sm text-slate-900 transition-colors placeholder:text-slate-400 focus:border-teal-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-700/15 disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={isSending || !inputValue.trim()}
            aria-label="Send message"
            className="inline-flex min-h-[46px] min-w-[46px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-teal-700 px-4 text-sm font-medium text-white transition-colors hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
          >
            <Send className="h-4 w-4" />
            <span className="hidden sm:inline">Send</span>
          </button>
        </div>
      </form>
    </div>
  );
}
