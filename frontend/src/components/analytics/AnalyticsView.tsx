import { RefreshCw } from "lucide-react";
import type { AnalyticsSummary } from "../../types/api";

interface AnalyticsViewProps {
  summary: AnalyticsSummary | null;
  loading: boolean;
  onRefresh: () => void;
}

export function AnalyticsView({ summary, loading, onRefresh }: AnalyticsViewProps) {
  return (
    <div className="page-scroll-view">
      <div className="page-header-row">
        <div>
          <h1>Analytics</h1>
          <p className="page-header-sub">
            Live metrics calculated directly from your persisted database records.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={onRefresh}
          disabled={loading}
        >
          <RefreshCw size={15} aria-hidden="true" /> {loading ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      {!summary ? (
        <div className="panel-card">
          <p className="field-hint">{loading ? "Loading analytics..." : "Analytics unavailable."}</p>
        </div>
      ) : (
        <>
          <div className="stats-grid">
            <div className="stat-card">
              <span className="stat-label">Active Clients</span>
              <span className="stat-value">{summary.active_clients}</span>
              <span className="field-hint">{summary.archived_clients} archived</span>
            </div>
            <div className="stat-card">
              <span className="stat-label">Total Conversations</span>
              <span className="stat-value">{summary.total_conversations}</span>
              <span className="field-hint">1 thread per client</span>
            </div>
            <div className="stat-card">
              <span className="stat-label">Total Messages</span>
              <span className="stat-value">{summary.total_messages}</span>
              <span className="field-hint">
                {summary.operator_messages} sent · {summary.client_messages} received
              </span>
            </div>
            <div className="stat-card">
              <span className="stat-label">Unread Messages</span>
              <span className="stat-value">{summary.total_unread_messages}</span>
              <span className="field-hint">Across active threads</span>
            </div>
          </div>

          <section className="panel-card">
            <h2 style={{ margin: "0 0 0.85rem", fontSize: "1.05rem" }}>
              Activity by Client
            </h2>
            {summary.top_clients.length === 0 ? (
              <p className="field-hint">No client activity recorded yet.</p>
            ) : (
              <table className="activity-table">
                <caption className="visually-hidden">Message counts by client</caption>
                <thead>
                  <tr>
                    <th scope="col">Client</th>
                    <th scope="col">Company</th>
                    <th scope="col">Messages</th>
                    <th scope="col">Unread</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.top_clients.map((item) => (
                    <tr key={item.client_id}>
                      <td>
                        {item.client_name}{" "}
                        {item.is_sample ? <span className="badge badge-sample">Sample</span> : null}
                      </td>
                      <td style={{ color: "var(--text-secondary)" }}>{item.company || "—"}</td>
                      <td>{item.message_count}</td>
                      <td>
                        {item.unread_count > 0 ? (
                          <span className="badge badge-unread">{item.unread_count}</span>
                        ) : (
                          "0"
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </>
      )}
    </div>
  );
}
