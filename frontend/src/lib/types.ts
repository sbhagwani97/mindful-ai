export type VoiceOption = "sage" | "nova" | "coral" | "alloy" | "echo" | "shimmer";
export type ThemeOption = "system" | "light" | "dark" | "winter";
export type SessionType = "meditation" | "reflection" | "breathing";

export interface User {
  id: number;
  username: string;
  email: string | null;
  display_name: string;
  password_algorithm: string;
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

export const VOICE_OPTIONS: ReadonlyArray<{ id: VoiceOption; label: string; tone: string }> = [
  { id: "sage", label: "Sage", tone: "Warm and measured" },
  { id: "nova", label: "Nova", tone: "Clear and gentle" },
  { id: "coral", label: "Coral", tone: "Bright and grounded" },
  { id: "alloy", label: "Alloy", tone: "Steady and neutral" },
  { id: "echo", label: "Echo", tone: "Soft and unhurried" },
  { id: "shimmer", label: "Shimmer", tone: "Light and airy" },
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
