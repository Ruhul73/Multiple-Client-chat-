import React, { useEffect, useState } from "react";
import { DialogModal } from "../common/DialogModal";
import type { ClientPayload, ClientRecord } from "../../types/api";

interface ClientFormModalProps {
  open: boolean;
  editingClient: ClientRecord | null;
  onClose: () => void;
  onSubmit: (payload: ClientPayload) => Promise<void>;
}

export function ClientFormModal({
  open,
  editingClient,
  onClose,
  onSubmit,
}: ClientFormModalProps) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [company, setCompany] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setName(editingClient?.name || "");
      setEmail(editingClient?.email || "");
      setPhone(editingClient?.phone || "");
      setCompany(editingClient?.company || "");
      setNotes(editingClient?.notes || "");
      setError(null);
      setSaving(false);
    }
  }, [open, editingClient]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError("Client name is required.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSubmit({
        name: trimmedName,
        email: email.trim() || null,
        phone: phone.trim() || null,
        company: company.trim() || null,
        notes: notes.trim() || null,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save client.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <DialogModal
      open={open}
      title={editingClient ? "Edit Client" : "New Client"}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit}>
        {error ? (
          <div className="alert-banner alert-banner--error" role="alert">
            {error}
          </div>
        ) : null}

        <div className="field">
          <label htmlFor="client-name">Client Name *</label>
          <input
            id="client-name"
            name="client_name"
            type="text"
            className="input-control"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Nadia Rahman"
            required
            maxLength={150}
            autoFocus
          />
          <span className="field-error">Please enter a client name.</span>
        </div>

        <div className="field">
          <label htmlFor="client-email">Email Address</label>
          <input
            id="client-email"
            name="client_email"
            type="email"
            spellCheck={false}
            className="input-control"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="client@company.com"
          />
          <span className="field-error">Please enter a valid email address.</span>
        </div>

        <div className="field">
          <label htmlFor="client-phone">Phone Number</label>
          <input
            id="client-phone"
            name="client_phone"
            type="tel"
            className="input-control"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+1 555-0100"
            maxLength={40}
          />
        </div>

        <div className="field">
          <label htmlFor="client-company">Company</label>
          <input
            id="client-company"
            name="client_company"
            type="text"
            className="input-control"
            value={company}
            onChange={(e) => setCompany(e.target.value)}
            placeholder="Organization or studio"
            maxLength={150}
          />
        </div>

        <div className="field">
          <label htmlFor="client-notes">Internal Notes</label>
          <textarea
            id="client-notes"
            name="client_notes"
            className="input-control"
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Key context, SLA, or preferences..."
            maxLength={2000}
          />
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.6rem", marginTop: "1rem" }}>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? "Saving..." : editingClient ? "Save Changes" : "Create Client"}
          </button>
        </div>
      </form>
    </DialogModal>
  );
}
