import type {
  AudioGenerateResponse,
  AuthResponse,
  ConnectionActionResponse,
  ConnectionsOverviewResponse,
  InsightsResponse,
  MeditatorSearchResponse,
  MindfulnessSession,
  SessionListResponse,
  SessionType,
  User,
  UserPreferencesUpdate,
  VoiceOption,
} from "./types";
import { readStoredTheme } from "./theme";

export const API_URL =
  process.env.NEXT_PUBLIC_API_URL ??
  (process.env.NODE_ENV === "production" ? "" : "http://localhost:8000");
const TOKEN_KEY = "mindful_v2_token";

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (token) {
      window.localStorage.setItem(TOKEN_KEY, token);
    } else {
      window.localStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // Ignore storage access errors.
  }
}

async function request<T>(path: string, init: RequestInit = {}, withAuth = true): Promise<T> {
  const headers = new Headers(init.headers);
  if (!headers.has("Accept")) {
    headers.set("Accept", "application/json");
  }
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  if (withAuth) {
    const token = getStoredToken();
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }
  }

  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers,
  });

  if (res.status === 401 && withAuth) {
    setStoredToken(null);
  }

  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const errBody = await res.json();
      if (typeof errBody?.detail === "string") {
        detail = errBody.detail;
      } else if (Array.isArray(errBody?.detail) && errBody.detail[0]?.msg) {
        detail = String(errBody.detail[0].msg);
      }
    } catch {
      // Keep default error message.
    }
    throw new ApiError(detail, res.status);
  }

  return (await res.json()) as T;
}

export const api = {
  signup(username: string, password: string, displayName?: string): Promise<AuthResponse> {
    return request<AuthResponse>(
      "/api/auth/signup",
      {
        method: "POST",
        body: JSON.stringify({
          username,
          password,
          display_name: displayName?.trim() || undefined,
          theme_preference: readStoredTheme(),
        }),
      },
      false,
    );
  },

  login(username: string, password: string): Promise<AuthResponse> {
    return request<AuthResponse>(
      "/api/auth/login",
      {
        method: "POST",
        body: JSON.stringify({ username, password }),
      },
      false,
    );
  },

  logout(): Promise<{ message: string }> {
    return request<{ message: string }>("/api/auth/logout", { method: "POST" });
  },

  me(): Promise<User> {
    return request<User>("/api/auth/me");
  },

  updatePreferences(payload: UserPreferencesUpdate): Promise<User> {
    return request<User>("/api/auth/me", {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  changePassword(currentPassword: string, newPassword: string): Promise<{ message: string }> {
    return request<{ message: string }>("/api/auth/change-password", {
      method: "POST",
      body: JSON.stringify({
        current_password: currentPassword,
        new_password: newPassword,
      }),
    });
  },

  deleteAccount(): Promise<{ message: string }> {
    return request<{ message: string }>("/api/auth/me", { method: "DELETE" });
  },

  listSessions(params: {
    sessionType?: SessionType | "";
    q?: string;
    limit?: number;
    offset?: number;
  }): Promise<SessionListResponse> {
    const query = new URLSearchParams();
    if (params.sessionType) query.set("session_type", params.sessionType);
    if (params.q?.trim()) query.set("q", params.q.trim());
    if (params.limit) query.set("limit", String(params.limit));
    if (params.offset) query.set("offset", String(params.offset));
    const qs = query.toString();
    return request<SessionListResponse>(`/api/sessions${qs ? `?${qs}` : ""}`);
  },

  getSession(id: number): Promise<MindfulnessSession> {
    return request<MindfulnessSession>(`/api/sessions/${id}`);
  },

  deleteSession(id: number): Promise<{ message: string }> {
    return request<{ message: string }>(`/api/sessions/${id}`, { method: "DELETE" });
  },

  saveBreathingSession(payload: {
    pattern: string;
    duration_seconds: number;
    cycles_completed: number;
    mood: string;
    mood_intensity?: number;
    note?: string;
  }): Promise<MindfulnessSession> {
    return request<MindfulnessSession>("/api/sessions/breathing", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  getInsights(): Promise<InsightsResponse> {
    return request<InsightsResponse>("/api/insights");
  },

  getPendingConnectionCount(): Promise<{ pending_incoming_count: number }> {
    return request<{ pending_incoming_count: number }>("/api/connections/pending-count");
  },

  getConnections(): Promise<ConnectionsOverviewResponse> {
    return request<ConnectionsOverviewResponse>("/api/connections");
  },

  searchMeditators(q: string): Promise<MeditatorSearchResponse> {
    const query = new URLSearchParams({ q: q.trim() });
    return request<MeditatorSearchResponse>(`/api/connections/search?${query.toString()}`);
  },

  sendConnectionRequest(recipientId: number): Promise<ConnectionActionResponse> {
    return request<ConnectionActionResponse>("/api/connections/request", {
      method: "POST",
      body: JSON.stringify({ recipient_id: recipientId }),
    });
  },

  respondConnectionRequest(
    connectionId: number,
    action: "accept" | "decline",
  ): Promise<ConnectionActionResponse> {
    return request<ConnectionActionResponse>(`/api/connections/${connectionId}/respond`, {
      method: "POST",
      body: JSON.stringify({ action }),
    });
  },

  removeConnection(connectionId: number): Promise<{ message: string }> {
    return request<{ message: string }>(`/api/connections/${connectionId}`, {
      method: "DELETE",
    });
  },

  generateAudio(
    sessionId: number,
    voice: VoiceOption,
    regenerate = false,
  ): Promise<AudioGenerateResponse> {
    return request<AudioGenerateResponse>(`/api/ai/meditation/${sessionId}/audio`, {
      method: "POST",
      body: JSON.stringify({ voice, regenerate }),
    });
  },

  async fetchAudioBlobUrl(audioPath: string): Promise<string> {
    const token = getStoredToken();
    const headers = new Headers();
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }
    const res = await fetch(`${API_URL}${audioPath}`, { headers, cache: "no-store" });
    if (!res.ok) {
      throw new ApiError("Could not load audio track.", res.status);
    }
    const blob = await res.blob();
    return URL.createObjectURL(blob);
  },

  async streamSSE(
    path: string,
    body: unknown,
    handlers: {
      onChunk: (delta: string) => void;
      onSaved: (session: MindfulnessSession) => void;
      onError: (detail: string) => void;
    },
    signal?: AbortSignal,
  ): Promise<void> {
    const token = getStoredToken();
    const headers = new Headers({
      "Content-Type": "application/json",
      Accept: "text/event-stream",
    });
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }

    const res = await fetch(`${API_URL}${path}`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal,
    });

    if (!res.ok) {
      let detail = `Request failed (${res.status})`;
      try {
        const err = await res.json();
        if (typeof err?.detail === "string") detail = err.detail;
      } catch {
        // Ignore parse error.
      }
      throw new ApiError(detail, res.status);
    }

    if (!res.body) {
      throw new ApiError("Streaming response body was empty.", 500);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    const dispatchBlock = (block: string) => {
      if (!block.trim()) return;
      let eventName = "message";
      const dataParts: string[] = [];
      for (const line of block.split(/\r?\n/)) {
        if (line.startsWith("event:")) {
          eventName = line.slice(6).trim();
        } else if (line.startsWith("data:")) {
          dataParts.push(line.slice(5).trim());
        }
      }
      if (!dataParts.length) return;
      const parsed = JSON.parse(dataParts.join("\n"));
      if (eventName === "chunk" && typeof parsed.delta === "string") {
        handlers.onChunk(parsed.delta);
      } else if (eventName === "saved" && parsed.session) {
        handlers.onSaved(parsed.session as MindfulnessSession);
      } else if (eventName === "error" && typeof parsed.detail === "string") {
        handlers.onError(parsed.detail);
      }
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop() ?? "";
      for (const block of blocks) {
        dispatchBlock(block);
      }
    }

    if (buffer.trim()) {
      dispatchBlock(buffer);
    }
  },
};
