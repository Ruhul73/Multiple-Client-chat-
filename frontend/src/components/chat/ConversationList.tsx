import { Plus, Search } from "lucide-react";
import type { ConversationRecord } from "../../types/api";
import {
  formatConversationTimestamp,
  getAvatarColor,
  getInitials,
} from "../../utils/format";

interface ConversationListProps {
  conversations: ConversationRecord[];
  selectedConversationId: string | null;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onSelectConversation: (conversation: ConversationRecord) => void;
  onCreateClientClick: () => void;
  loading: boolean;
}

export function ConversationList({
  conversations,
  selectedConversationId,
  searchQuery,
  onSearchChange,
  onSelectConversation,
  onCreateClientClick,
  loading,
}: ConversationListProps) {
  return (
    <section className="conversation-column" aria-label="Client conversations">
      <div className="column-header">
        <h2 className="column-title">Clients ({conversations.length})</h2>
        <button
          type="button"
          className="icon-btn"
          onClick={onCreateClientClick}
          aria-label="Add new client"
          title="Add new client"
        >
          <Plus size={19} aria-hidden="true" />
        </button>
      </div>

      <div className="search-box">
        <label htmlFor="conversation-search" className="visually-hidden">
          Search clients by name, email, or phone
        </label>
        <div className="search-input-wrap">
          <Search size={15} className="search-icon" aria-hidden="true" />
          <input
            id="conversation-search"
            type="search"
            className="search-input"
            enterKeyHint="search"
            placeholder="Search name, email, or phone..."
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
          />
        </div>
      </div>

      {loading ? (
        <div className="empty-panel">
          <p className="field-hint">Loading conversations...</p>
        </div>
      ) : conversations.length === 0 ? (
        <div className="empty-panel">
          <div className="empty-card">
            <p>
              {searchQuery.trim()
                ? "No clients match your search."
                : "No active client conversations yet."}
            </p>
            {!searchQuery.trim() ? (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={onCreateClientClick}
              >
                <Plus size={15} aria-hidden="true" /> Add Client
              </button>
            ) : null}
          </div>
        </div>
      ) : (
        <ul className="conversation-list">
          {conversations.map((conv) => {
            const isSelected = conv.id === selectedConversationId;
            const previewText = conv.last_message
              ? `${conv.last_message.sender_role === "operator" ? "You: " : ""}${
                  conv.last_message.body
                }`
              : "No messages yet — start the conversation";

            return (
              <li key={conv.id}>
                <button
                  type="button"
                  className={`conversation-row-btn ${isSelected ? "is-selected" : ""}`}
                  onClick={() => onSelectConversation(conv)}
                  aria-current={isSelected ? "true" : undefined}
                >
                  <span
                    className="avatar"
                    style={{ backgroundColor: getAvatarColor(conv.client.name) }}
                    aria-hidden="true"
                  >
                    {getInitials(conv.client.name)}
                  </span>
                  <span className="conversation-row-body">
                    <span className="conversation-row-top">
                      <span className="conversation-name">
                        {conv.client.name}{" "}
                        {conv.client.is_sample ? (
                          <span className="badge badge-sample">Sample</span>
                        ) : null}
                      </span>
                      <span className="conversation-time">
                        {formatConversationTimestamp(
                          conv.last_message_at || conv.updated_at
                        )}
                      </span>
                    </span>
                    <span className="conversation-row-bottom">
                      <span className="conversation-preview">{previewText}</span>
                      {conv.unread_count > 0 ? (
                        <span
                          className="badge badge-unread"
                          aria-label={`${conv.unread_count} unread messages`}
                        >
                          {conv.unread_count}
                        </span>
                      ) : null}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
