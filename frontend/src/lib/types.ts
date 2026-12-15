export type VoiceOption = "cedar" | "claire" | "solstice" | "haven" | "meadow" | "lumen";
export type ThemeOption = "system" | "light" | "dark" | "winter";
export type SessionType = "meditation" | "reflection" | "breathing";

export interface User {
  id: number;
  username: string;
  email: string | null;
  display_name: string;
  default_voice: VoiceOption;
  default_duration_min: number;
  theme_preference: ThemeOption;
  ambient_chime: boolean;
  created_at: string;
  last_login: string | null;
}

export interface UserPreferencesUpdate {
  display_name?: string;
  email?: string;
  default_voice?: VoiceOption;
  default_duration_min?: number;
  theme_preference?: ThemeOption;
  ambient_chime?: boolean;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface ReflectionMessage {
  role: "user" | "assistant";
  content: string;
  created_at: string;
}

export interface MindfulnessSession {
  id: number;
  session_type: SessionType;
  title: string;
  mood: string;
  mood_intensity: number | null;
  duration_seconds: number;
  user_input: string;
  ai_response: string;
  messages: ReflectionMessage[];
  voice: VoiceOption | null;
  audio_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface SessionListResponse {
  items: MindfulnessSession[];
  total: number;
}

export interface DailyActivityPoint {
  date: string;
  sessions: number;
  minutes: number;
}

export interface MoodCount {
  mood: string;
  count: number;
}

export interface InsightsResponse {
  total_sessions: number;
  total_minutes: number;
  current_streak_days: number;
  longest_streak_days: number;
  by_type: Record<SessionType, number>;
  mood_counts: MoodCount[];
  daily_activity: DailyActivityPoint[];
  heatmap: DailyActivityPoint[];
}

export interface AudioGenerateResponse {
  session_id: number;
  voice: VoiceOption;
  audio_url: string;
}

export type ConnectionStatus = "pending" | "accepted" | "declined";
export type RelationshipState = "none" | "pending_outgoing" | "pending_incoming" | "accepted";

export interface FellowProgressStats {
  total_sessions: number;
  total_minutes: number;
  current_streak_days: number;
  longest_streak_days: number;
}

export interface MeditatorSearchItem {
  id: number;
  username: string;
  display_name: string;
  relationship_status: RelationshipState;
  connection_id: number | null;
}

export interface MeditatorSearchResponse {
  items: MeditatorSearchItem[];
}

export interface ConnectionRequestItem {
  id: number;
  user_id: number;
  username: string;
  display_name: string;
  status: ConnectionStatus;
  created_at: string;
}

export interface FellowMeditator {
  connection_id: number;
  user_id: number;
  username: string;
  display_name: string;
  connected_at: string;
  progress: FellowProgressStats;
}

export interface ConnectionsOverviewResponse {
  incoming_requests: ConnectionRequestItem[];
  outgoing_requests: ConnectionRequestItem[];
  fellows: FellowMeditator[];
  pending_incoming_count: number;
}

export interface ConnectionActionResponse {
  id: number;
  status: ConnectionStatus;
  message: string;
}

export const VOICE_OPTIONS: ReadonlyArray<{ id: VoiceOption; label: string; tone: string }> = [
  { id: "cedar", label: "Cedar", tone: "Warm and measured" },
  { id: "claire", label: "Claire", tone: "Clear and gentle" },
  { id: "solstice", label: "Solstice", tone: "Bright and grounded" },
  { id: "haven", label: "Haven", tone: "Steady and neutral" },
  { id: "meadow", label: "Meadow", tone: "Soft and unhurried" },
  { id: "lumen", label: "Lumen", tone: "Light and airy" },
];

export const MOOD_OPTIONS: readonly string[] = [
  "Anxious",
  "Restless",
  "Tired",
  "Overwhelmed",
  "Reflective",
  "Grounded",
  "Grateful",
];

export const SEASONAL_MOODS: readonly string[] = [
  "Year-end gratitude",
  "New Year intention",
];
