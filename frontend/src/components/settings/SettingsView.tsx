import React, { useState } from "react";
import type { WsConnectionStatus } from "../../services/wsClient";
import type { User } from "../../types/api";

interface SettingsViewProps {
  user: User;
  wsStatus: WsConnectionStatus;
  onSaveProfile: (displayName: string) => Promise<void>;
}

export function SettingsView({ user, wsStatus, onSaveProfile }: SettingsViewProps) {
  const [displayName, setDisplayName] = useState(user.display_name);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = displayName.trim();
    if (cleaned.length < 2) return;
    setSaving(true);
    try {
      await onSaveProfile(cleaned);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page-scroll-view">
      <div className="page-header-row">
        <div>
          <h1>Settings</h1>
          <p className="page-header-sub">
            Manage your operator profile and review workspace connectivity.
          </p>
        </div>
      </div>

      <section className="panel-card" style={{ maxWidth: "560px" }}>
        <h2 style={{ margin: "0 0 1rem", fontSize: "1.05rem" }}>Operator Profile</h2>
        <form onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="settings-display-name">Display Name</label>
            <input
              id="settings-display-name"
              type="text"
              className="input-control"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              minLength={2}
              maxLength={120}
              required
            />
            <span className="field-error">Display name must be at least 2 characters.</span>
          </div>

          <div className="field">
            <label htmlFor="settings-email">Account Email</label>
            <input
              id="settings-email"
              type="email"
              className="input-control"
              value={user.email}
              disabled
            />
          </div>

          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? "Saving..." : "Update Profile"}
          </button>
        </form>
      </section>

      <section className="panel-card" style={{ maxWidth: "560px" }}>
        <h2 style={{ margin: "0 0 0.75rem", fontSize: "1.05rem" }}>Workspace Info</h2>
        <div style={{ display: "grid", gap: "0.55rem", fontSize: "0.88rem", color: "var(--text-secondary)" }}>
          <div>
            Real-time WebSocket status: <strong style={{ color: "var(--text-primary)" }}>{wsStatus}</strong>
          </div>
          <div>
            Composer shortcuts: <kbd>Enter</kbd> to send · <kbd>Shift + Enter</kbd> for new line · <kbd>Esc</kbd> closes dialogs.
          </div>
          <div>
            Privacy note: ChatHub is an independent multi-client workspace. Records labeled{" "}
            <span className="badge badge-sample">Sample</span> are seeded demo records for local testing.
          </div>
        </div>
      </section>
    </div>
  );
}
