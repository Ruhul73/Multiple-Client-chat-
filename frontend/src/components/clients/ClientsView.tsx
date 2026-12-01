import { ArchiveRestore, MessageSquare, Pencil, Plus, Search, Trash2 } from "lucide-react";
import type { ClientRecord } from "../../types/api";
import { getAvatarColor, getInitials } from "../../utils/format";

interface ClientsViewProps {
  clients: ClientRecord[];
  loading: boolean;
  searchQuery: string;
  includeArchived: boolean;
  onSearchChange: (value: string) => void;
  onToggleArchived: (include: boolean) => void;
  onCreateClient: () => void;
  onEditClient: (client: ClientRecord) => void;
  onArchiveClient: (client: ClientRecord) => void;
  onRestoreClient: (client: ClientRecord) => void;
  onOpenChat: (client: ClientRecord) => void;
}

export function ClientsView({
  clients,
  loading,
  searchQuery,
  includeArchived,
  onSearchChange,
  onToggleArchived,
  onCreateClient,
  onEditClient,
  onArchiveClient,
  onRestoreClient,
  onOpenChat,
}: ClientsViewProps) {
  return (
    <div className="page-scroll-view">
      <div className="page-header-row">
        <div>
          <h1>Clients</h1>
          <p className="page-header-sub">
            Create, search, edit, and archive your client directory.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={onCreateClient}>
          <Plus size={17} aria-hidden="true" /> New Client
        </button>
      </div>

      <div className="page-header-row">
        <div className="search-input-wrap" style={{ flex: "1 1 280px", maxWidth: "420px" }}>
          <Search size={15} className="search-icon" aria-hidden="true" />
          <label htmlFor="clients-dir-search" className="visually-hidden">
            Search clients directory
          </label>
          <input
            id="clients-dir-search"
            type="search"
            className="search-input"
            enterKeyHint="search"
            placeholder="Search by name, email, phone, or company..."
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
          />
        </div>

        <label style={{ display: "inline-flex", alignItems: "center", gap: "0.5rem", fontSize: "0.88rem" }}>
          <input
            type="checkbox"
            checked={includeArchived}
            onChange={(e) => onToggleArchived(e.target.checked)}
          />
          Show archived clients
        </label>
      </div>

      {loading ? (
        <div className="panel-card">
          <p className="field-hint">Loading clients...</p>
        </div>
      ) : clients.length === 0 ? (
        <div className="panel-card">
          <p style={{ margin: 0, color: "var(--text-secondary)" }}>
            No clients found. Try clearing the search filter or add a new client.
          </p>
        </div>
      ) : (
        <div className="clients-grid">
          {clients.map((client) => {
            const isArchived = Boolean(client.archived_at);
            return (
              <article key={client.id} className="client-card">
                <div className="client-card-head">
                  <span
                    className="avatar"
                    style={{ backgroundColor: getAvatarColor(client.name) }}
                    aria-hidden="true"
                  >
                    {getInitials(client.name)}
                  </span>
                  <div style={{ minInlineSize: 0, flex: 1 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", flexWrap: "wrap" }}>
                      <strong style={{ fontSize: "0.98rem" }}>{client.name}</strong>
                      {client.is_sample ? <span className="badge badge-sample">Sample</span> : null}
                      {isArchived ? <span className="badge badge-archived">Archived</span> : null}
                    </div>
                    <div style={{ fontSize: "0.82rem", color: "var(--text-secondary)" }}>
                      {client.company || "Independent client"}
                    </div>
                  </div>
                </div>

                <div style={{ fontSize: "0.83rem", color: "var(--text-secondary)", display: "grid", gap: "0.25rem" }}>
                  <div>Email: {client.email || "—"}</div>
                  <div>Phone: {client.phone || "—"}</div>
                  {client.notes ? (
                    <div style={{ color: "var(--text-muted)", marginTop: "0.2rem" }}>
                      {client.notes}
                    </div>
                  ) : null}
                </div>

                <div className="client-card-actions">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => onOpenChat(client)}
                  >
                    <MessageSquare size={14} aria-hidden="true" /> Open Chat
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => onEditClient(client)}
                  >
                    <Pencil size={14} aria-hidden="true" /> Edit
                  </button>
                  {isArchived ? (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => onRestoreClient(client)}
                    >
                      <ArchiveRestore size={14} aria-hidden="true" /> Restore
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => onArchiveClient(client)}
                    >
                      <Trash2 size={14} aria-hidden="true" /> Archive
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
