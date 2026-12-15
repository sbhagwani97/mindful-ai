"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Check, Search, UserCheck, UserMinus, UserPlus, Users, X } from "lucide-react";
import { AppShell, CONNECTIONS_CHANGED_EVENT } from "@/components/AppShell";
import { api } from "@/lib/api";
import type { ConnectionsOverviewResponse, MeditatorSearchItem } from "@/lib/types";

function initials(displayName: string): string {
  return (displayName.trim()[0] || "M").toUpperCase();
}

export default function CommunityPage() {
  const [overview, setOverview] = useState<ConnectionsOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<MeditatorSearchItem[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");

  const notifyBadgeRefresh = () => {
    window.dispatchEvent(new Event(CONNECTIONS_CHANGED_EVENT));
  };

  const loadOverview = useCallback(async () => {
    try {
      const data = await api.getConnections();
      setOverview(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load fellow meditators.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const runSearch = useCallback(async (rawQuery: string) => {
    const trimmed = rawQuery.trim();
    if (!trimmed) {
      setSearchResults([]);
      setHasSearched(false);
      return;
    }
    setSearching(true);
    setError("");
    try {
      const res = await api.searchMeditators(trimmed);
      setSearchResults(res.items);
      setHasSearched(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not search meditators.");
    } finally {
      setSearching(false);
    }
  }, []);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setSearchResults([]);
      setHasSearched(false);
      return;
    }
    const timer = window.setTimeout(() => {
      void runSearch(trimmed);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchQuery, runSearch]);

  const refreshAll = async () => {
    await loadOverview();
    if (searchQuery.trim()) {
      await runSearch(searchQuery);
    }
    notifyBadgeRefresh();
  };

  const handleSendRequest = async (recipientId: number) => {
    setBusyKey(`send-${recipientId}`);
    setError("");
    setFeedback("");
    try {
      const res = await api.sendConnectionRequest(recipientId);
      setFeedback(res.message);
      await refreshAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send request.");
    } finally {
      setBusyKey(null);
    }
  };

  const handleRespond = async (connectionId: number, action: "accept" | "decline") => {
    setBusyKey(`respond-${connectionId}-${action}`);
    setError("");
    setFeedback("");
    try {
      const res = await api.respondConnectionRequest(connectionId, action);
      setFeedback(res.message);
      await refreshAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update request.");
    } finally {
      setBusyKey(null);
    }
  };

  const handleRemove = async (connectionId: number, label: string) => {
    setBusyKey(`remove-${connectionId}`);
    setError("");
    setFeedback("");
    try {
      await api.removeConnection(connectionId);
      setFeedback(`Removed connection with ${label}.`);
      await refreshAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove connection.");
    } finally {
      setBusyKey(null);
    }
  };

  const incoming = overview?.incoming_requests ?? [];
  const outgoing = overview?.outgoing_requests ?? [];
  const fellows = overview?.fellows ?? [];

  return (
    <AppShell>
      <div className="app-page-head">
        <div>
          <h1>Fellow Meditators</h1>
          <p style={{ marginTop: "var(--space-2xs)" }}>
            Connect with people practicing alongside you. Connected fellows share sessions, minutes, and streaks—your moods and reflections stay private.
          </p>
        </div>
      </div>

      {error && (
        <div className="alert alert--error" role="alert" style={{ marginBottom: "var(--space-md)" }}>
          {error}
        </div>
      )}
      {feedback && (
        <div className="alert alert--success" role="status" style={{ marginBottom: "var(--space-md)" }}>
          {feedback}
        </div>
      )}

      <div className="fellows-layout">
        {incoming.length > 0 && (
          <section className="panel-surface" aria-label="Incoming connection requests">
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "var(--space-sm)" }}>
              <h2>Connection requests ({incoming.length})</h2>
              <span style={{ fontSize: "var(--text-sm)", color: "var(--color-muted)" }}>
                Waiting for your reply
              </span>
            </div>

            <div className="request-list">
              {incoming.map((req) => (
                <div key={req.id} className="request-row">
                  <div className="request-row__identity">
                    <span className="app-user-badge__avatar" aria-hidden="true">
                      {initials(req.display_name)}
                    </span>
                    <div className="request-row__meta">
                      <span className="request-row__name">{req.display_name}</span>
                      <span className="request-row__handle">@{req.username}</span>
                    </div>
                  </div>

                  <div className="request-row__actions">
                    <button
                      type="button"
                      className="btn btn--app btn--primary"
                      disabled={busyKey !== null}
                      onClick={() => void handleRespond(req.id, "accept")}
                    >
                      <Check size={14} aria-hidden="true" />
                      <span>Accept</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn--app"
                      disabled={busyKey !== null}
                      onClick={() => void handleRespond(req.id, "decline")}
                    >
                      <X size={14} aria-hidden="true" />
                      <span>Decline</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="panel-surface" aria-label="Find fellow meditators">
          <h2>Find fellow meditators</h2>
          <p style={{ marginTop: "var(--space-2xs)" }}>
            Search by display name or username to invite someone to practice together.
          </p>

          <form
            className="fellow-search-bar"
            onSubmit={(e) => {
              e.preventDefault();
              void runSearch(searchQuery);
            }}
          >
            <label htmlFor="fellow-search" className="visually-hidden">
              Search meditators by name or username
            </label>
            <input
              id="fellow-search"
              type="search"
              className="field__input"
              placeholder="Search by name or @username…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            <button type="submit" className="btn btn--app btn--primary" disabled={searching || !searchQuery.trim()}>
              <Search size={14} aria-hidden="true" />
              <span>{searching ? "Searching…" : "Search"}</span>
            </button>
          </form>

          {hasSearched && (
            <div className="request-list" aria-live="polite">
              {searchResults.length === 0 ? (
                <p style={{ color: "var(--color-muted)" }}>
                  No meditators matched &ldquo;{searchQuery.trim()}&rdquo;.
                </p>
              ) : (
                searchResults.map((candidate) => (
                  <div key={candidate.id} className="request-row">
                    <div className="request-row__identity">
                      <span className="app-user-badge__avatar" aria-hidden="true">
                        {initials(candidate.display_name)}
                      </span>
                      <div className="request-row__meta">
                        <span className="request-row__name">{candidate.display_name}</span>
                        <span className="request-row__handle">@{candidate.username}</span>
                      </div>
                    </div>

                    <div className="request-row__actions">
                      {candidate.relationship_status === "none" && (
                        <button
                          type="button"
                          className="btn btn--app btn--primary"
                          disabled={busyKey !== null}
                          onClick={() => void handleSendRequest(candidate.id)}
                        >
                          <UserPlus size={14} aria-hidden="true" />
                          <span>Add fellow</span>
                        </button>
                      )}

                      {candidate.relationship_status === "pending_outgoing" && candidate.connection_id && (
                        <>
                          <span style={{ fontSize: "var(--text-sm)", color: "var(--color-muted)" }}>
                            Request sent
                          </span>
                          <button
                            type="button"
                            className="btn btn--app"
                            disabled={busyKey !== null}
                            onClick={() =>
                              void handleRemove(candidate.connection_id!, candidate.display_name)
                            }
                          >
                            Cancel
                          </button>
                        </>
                      )}

                      {candidate.relationship_status === "pending_incoming" && candidate.connection_id && (
                        <>
                          <button
                            type="button"
                            className="btn btn--app btn--primary"
                            disabled={busyKey !== null}
                            onClick={() => void handleRespond(candidate.connection_id!, "accept")}
                          >
                            <Check size={14} aria-hidden="true" />
                            <span>Accept</span>
                          </button>
                          <button
                            type="button"
                            className="btn btn--app"
                            disabled={busyKey !== null}
                            onClick={() => void handleRespond(candidate.connection_id!, "decline")}
                          >
                            <X size={14} aria-hidden="true" />
                            <span>Decline</span>
                          </button>
                        </>
                      )}

                      {candidate.relationship_status === "accepted" && (
                        <span
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "6px",
                            fontSize: "var(--text-sm)",
                            color: "var(--color-accent)",
                            fontWeight: 500,
                          }}
                        >
                          <UserCheck size={14} aria-hidden="true" />
                          <span>Connected</span>
                        </span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </section>

        <section className="panel-surface" aria-label="Connected fellow meditators">
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "var(--space-sm)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "var(--space-xs)" }}>
              <Users size={18} aria-hidden="true" style={{ color: "var(--color-accent)" }} />
              <h2>Connected fellows ({fellows.length})</h2>
            </div>
          </div>

          {loading ? (
            <p style={{ marginTop: "var(--space-md)", color: "var(--color-muted)" }}>
              Loading fellow progress…
            </p>
          ) : fellows.length === 0 ? (
            <p style={{ marginTop: "var(--space-md)", color: "var(--color-muted)" }}>
              You haven&apos;t connected with any fellow meditators yet. Search above to send an invitation.
            </p>
          ) : (
            <div className="fellows-grid">
              {fellows.map((fellow) => (
                <article key={fellow.connection_id} className="fellow-card">
                  <div className="fellow-card__head">
                    <div className="request-row__identity">
                      <span className="app-user-badge__avatar" aria-hidden="true">
                        {initials(fellow.display_name)}
                      </span>
                      <div className="request-row__meta">
                        <span className="request-row__name">{fellow.display_name}</span>
                        <span className="request-row__handle">@{fellow.username}</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      className="btn btn--app btn--ghost"
                      disabled={busyKey !== null}
                      onClick={() => void handleRemove(fellow.connection_id, fellow.display_name)}
                      aria-label={`Remove connection with ${fellow.display_name}`}
                    >
                      <UserMinus size={14} aria-hidden="true" />
                      <span>Remove</span>
                    </button>
                  </div>

                  <div className="fellow-card__stats">
                    <div className="fellow-stat">
                      <span className="fellow-stat__value">{fellow.progress.total_sessions}</span>
                      <span className="fellow-stat__label">Sessions</span>
                    </div>
                    <div className="fellow-stat">
                      <span className="fellow-stat__value">{fellow.progress.total_minutes}</span>
                      <span className="fellow-stat__label">Minutes</span>
                    </div>
                    <div className="fellow-stat">
                      <span className="fellow-stat__value">{fellow.progress.current_streak_days}d</span>
                      <span className="fellow-stat__label">Streak</span>
                    </div>
                    <div className="fellow-stat">
                      <span className="fellow-stat__value">{fellow.progress.longest_streak_days}d</span>
                      <span className="fellow-stat__label">Longest</span>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {outgoing.length > 0 && (
          <section className="panel-surface" aria-label="Sent requests">
            <h2>Sent requests ({outgoing.length})</h2>
            <div className="request-list">
              {outgoing.map((req) => (
                <div key={req.id} className="request-row">
                  <div className="request-row__identity">
                    <span className="app-user-badge__avatar" aria-hidden="true">
                      {initials(req.display_name)}
                    </span>
                    <div className="request-row__meta">
                      <span className="request-row__name">{req.display_name}</span>
                      <span className="request-row__handle">@{req.username}</span>
                    </div>
                  </div>

                  <div className="request-row__actions">
                    <span style={{ fontSize: "var(--text-sm)", color: "var(--color-muted)" }}>
                      Pending
                    </span>
                    <button
                      type="button"
                      className="btn btn--app"
                      disabled={busyKey !== null}
                      onClick={() => void handleRemove(req.id, req.display_name)}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </AppShell>
  );
}
