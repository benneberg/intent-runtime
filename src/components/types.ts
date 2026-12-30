import { BookingFacts } from "../types";

export interface ReplayStep {
  input_text: string;
  timestamp: string;
  intent: string;
  newly_extracted: BookingFacts;
  simulated_facts: BookingFacts;
  historical_facts: BookingFacts;
  simulated_state: string;
  historical_state: string;
  discrepancy: boolean;
}

export interface ReplayResponse {
  session_id: string;
  replayed_steps: ReplayStep[];
  final_reconstructed_state: string;
  final_reconstructed_facts: BookingFacts;
  total_steps: number;
  has_discrepancies: boolean;
}

export interface HealthReady {
  status: string;
  store_ready: boolean;
  gemini_client_configured: boolean;
  runtime_mode?: "llm" | "heuristic";
  active_model?: string;
  prompt_version?: string;
  active_sessions?: number;
  timestamp?: string;
}

export type InspectorTab = "booking" | "activity" | "replay";
export type MobileTab = "chat" | "booking" | "activity" | "replay";
export type ActivitySubTab = "events" | "actions" | "metrics";

export interface ToastMessage {
  id: string;
  kind: "success" | "error" | "info";
  text: string;
}

export interface LastIntentInfo {
  intent?: string;
  confidence?: number;
  extractedFacts?: BookingFacts;
}

export function formatStateLabel(state: string): string {
  switch (state) {
    case "idle":
      return "Ready";
    case "awaiting_date":
      return "Needs date";
    case "awaiting_time":
      return "Needs time";
    case "awaiting_contact_information":
      return "Needs contact";
    case "awaiting_confirmation":
      return "Confirming";
    case "completed":
      return "Confirmed";
    default:
      return state.replace(/_/g, " ");
  }
}

export function formatShortId(id: string): string {
  if (!id) return "";
  return id.length > 14 ? `${id.slice(0, 8)}…${id.slice(-4)}` : id;
}

export function formatTimeShort(isoOrTime: string): string {
  if (!isoOrTime) return "";
  const parsed = new Date(isoOrTime);
  if (Number.isNaN(parsed.getTime())) return isoOrTime;
  return parsed.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}
