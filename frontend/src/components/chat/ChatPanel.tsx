import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Archive,
  ArrowLeft,
  Check,
  CheckCheck,
  Clock,
  Info,
  MessageSquare,
  Pencil,
  Search,
  Send,
  Smile,
  X,
} from "lucide-react";
import type { ClientRecord, ConversationRecord, MessageRecord } from "../../types/api";
import {
  formatDateSeparator,
  formatLocalTime,
  getAvatarColor,
  getInitials,
  getLocalDayKey,
} from "../../utils/format";

const QUICK_EMOJIS = [
  "👋",
  "😊",
  "👍",
  "🎉",
  "🚀",
  "🙏",
  "✅",
  "🔥",
  "💡",
  "📌",
  "⏳",
  "💬",
];

interface ChatPanelProps {
  conversation: ConversationRecord | null;
  messages: MessageRecord[];
  loadingMessages: boolean;
  loadingOlder: boolean;
  hasMoreMessages: boolean;
  onLoadOlder: () => void;
  onSendMessage: (body: string) => void;
  onRetryMessage: (message: MessageRecord) => void;
  onEditClient: (client: ClientRecord) => void;
  onArchiveClient: (client: ClientRecord) => void;
  onMobileBack: () => void;
  onNewClient: () => void;
}

export function ChatPanel({
  conversation,
  messages,
  loadingMessages,
  loadingOlder,
  hasMoreMessages,
  onLoadOlder,
  onSendMessage,
  onRetryMessage,
  onEditClient,
  onArchiveClient,
  onMobileBack,
  onNewClient,
}: ChatPanelProps) {
  const [draft, setDraft] = useState("");
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showSearchBar, setShowSearchBar] = useState(false);
  const [inChatQuery, setInChatQuery] = useState("");
  const [showDetails, setShowDetails] = useState(false);

  const formRef = useRef<HTMLFormElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const timelineEndRef = useRef<HTMLDivElement | null>(null);
  const prevConvIdRef = useRef<string | null>(null);
  const prevCountRef = useRef<number>(0);

  useEffect(() => {
    setShowSearchBar(false);
    setInChatQuery("");
    setShowEmojiPicker(false);
  }, [conversation?.id]);

  useEffect(() => {
    if (!conversation) return;
    const isNewConv = prevConvIdRef.current !== conversation.id;
    const grew = messages.length > prevCountRef.current;
    if (isNewConv || grew) {
      if (typeof timelineEndRef.current?.scrollIntoView === "function") {
        timelineEndRef.current.scrollIntoView({ behavior: isNewConv ? "auto" : "smooth" });
      }
    }
    prevConvIdRef.current = conversation.id;
    prevCountRef.current = messages.length;
  }, [conversation?.id, messages.length]);

  const filteredMessages = useMemo(() => {
    const q = inChatQuery.trim().toLowerCase();
    if (!q) return messages;
    return messages.filter((m) => m.body.toLowerCase().includes(q));
  }, [messages, inChatQuery]);

  if (!conversation) {
    return (
      <section className="chat-panel" aria-label="Active conversation">
        <div className="empty-panel">
          <div className="empty-card">
            <MessageSquare size={42} color="#22c55e" aria-hidden="true" />
            <h2>Select a client conversation</h2>
            <p>
              Choose a client from the list to view message history and reply in real time, or
              add a new client to start a fresh thread.
            </p>
            <button type="button" className="btn btn-primary" onClick={onNewClient}>
              Create New Client
            </button>
          </div>
        </div>
      </section>
    );
  }

  const client = conversation.client;
  const subtitleParts = [client.company, client.email, client.phone].filter(Boolean);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) return;
    onSendMessage(trimmed);
    setDraft("");
    setShowEmojiPicker(false);
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
  };

  /**
   * IME-safe Enter-to-submit per modern-web-guidance:
   * checks both `event.isComposing` and Safari's `event.keyCode === 229` fallback.
   */
  const handleTextareaKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      if (event.nativeEvent.isComposing || event.keyCode === 229) {
        return;
      }
      formRef.current?.requestSubmit();
    }
  };

  const handleTextareaChange = (event: React.ChangeEvent<HTMLTextAreaElement>) => {
    setDraft(event.target.value);
    const el = event.target;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  };

  const insertEmoji = (emoji: string) => {
    setDraft((prev) => `${prev}${emoji}`);
    setShowEmojiPicker(false);
    textareaRef.current?.focus();
  };

  return (
    <section className="chat-panel" aria-label={`Chat with ${client.name}`}>
      <header className="chat-header">
        <div className="chat-header-left">
          <button
            type="button"
            className="icon-btn mobile-only"
            onClick={onMobileBack}
            aria-label="Back to client list"
          >
            <ArrowLeft size={19} aria-hidden="true" />
          </button>

          <span
            className="avatar"
            style={{ backgroundColor: getAvatarColor(client.name) }}
            aria-hidden="true"
          >
            {getInitials(client.name)}
          </span>

          <div className="chat-header-meta">
            <div className="chat-header-title-row">
              <h2 className="chat-header-title">{client.name}</h2>
              {client.is_sample ? <span className="badge badge-sample">Sample Data</span> : null}
            </div>
            <p className="chat-header-sub">
              {subtitleParts.length > 0 ? subtitleParts.join(" · ") : "Active client thread"}
            </p>
          </div>
        </div>

        <div className="chat-header-actions">
          <button
            type="button"
            className={`icon-btn ${showSearchBar ? "is-active" : ""}`}
            onClick={() => setShowSearchBar((prev) => !prev)}
            aria-label="Search messages in conversation"
            aria-pressed={showSearchBar}
          >
            <Search size={18} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => onEditClient(client)}
            aria-label="Edit client details"
          >
            <Pencil size={18} aria-hidden="true" />
          </button>
          <button
            type="button"
            className={`icon-btn ${showDetails ? "is-active" : ""}`}
            onClick={() => setShowDetails((prev) => !prev)}
            aria-label="Toggle client details panel"
            aria-pressed={showDetails}
          >
            <Info size={18} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => onArchiveClient(client)}
            aria-label="Archive client"
          >
            <Archive size={18} aria-hidden="true" />
          </button>
        </div>
      </header>

      {showSearchBar ? (
        <div className="in-chat-search-bar">
          <label htmlFor="in-chat-search" className="visually-hidden">
            Filter loaded messages
          </label>
          <Search size={15} color="#9fb0bc" aria-hidden="true" />
          <input
            id="in-chat-search"
            type="search"
            className="input-control"
            style={{ padding: "0.35rem 0.65rem" }}
            placeholder="Filter messages in this conversation..."
            value={inChatQuery}
            onChange={(e) => setInChatQuery(e.target.value)}
            autoFocus
          />
          <button
            type="button"
            className="icon-btn"
            onClick={() => {
              setInChatQuery("");
              setShowSearchBar(false);
            }}
            aria-label="Close message search"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      ) : null}

      <div className="chat-body-split">
        <div className="chat-timeline-wrap">
          <div className="message-timeline" role="log" aria-live="polite" aria-label="Messages">
            {hasMoreMessages && !inChatQuery.trim() ? (
              <div style={{ display: "flex", justifyContent: "center", marginBottom: "0.5rem" }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={onLoadOlder}
                  disabled={loadingOlder}
                >
                  {loadingOlder ? "Loading older messages..." : "Load older messages"}
                </button>
              </div>
            ) : null}

            {loadingMessages ? (
              <div className="empty-panel">
                <p className="field-hint">Loading message history...</p>
              </div>
            ) : filteredMessages.length === 0 ? (
              <div className="empty-panel">
                <div className="empty-card">
                  <p>
                    {inChatQuery.trim()
                      ? "No messages match that search term."
                      : `No messages with ${client.name} yet. Send the first message below.`}
                  </p>
                </div>
              </div>
            ) : (
              filteredMessages.map((msg, idx) => {
                const prev = idx > 0 ? filteredMessages[idx - 1] : null;
                const showDateSep =
                  !prev || getLocalDayKey(prev.created_at) !== getLocalDayKey(msg.created_at);
                const isOperator = msg.sender_role === "operator";
                const status = msg.delivery_status || "sent";

                return (
                  <React.Fragment key={msg.id}>
                    {showDateSep ? (
                      <div className="date-separator">
                        {formatDateSeparator(msg.created_at)}
                      </div>
                    ) : null}

                    <div
                      className={`message-row ${
                        isOperator ? "message-row--out" : "message-row--in"
                      } ${status === "failed" ? "message-row--failed" : ""}`}
                    >
                      <div className="message-bubble">
                        <div>{msg.body}</div>
                        <div className="message-meta">
                          <span>{formatLocalTime(msg.created_at)}</span>
                          {isOperator ? (
                            status === "sending" ? (
                              <span title="Sending">
                                <Clock size={12} aria-label="Sending" />
                              </span>
                            ) : status === "failed" ? (
                              <>
                                <span style={{ color: "#fca5a5" }}>Failed</span>
                                <button
                                  type="button"
                                  className="message-retry-btn"
                                  onClick={() => onRetryMessage(msg)}
                                >
                                  Retry
                                </button>
                              </>
                            ) : msg.client_message_id ? (
                              <span title="Sent and saved">
                                <CheckCheck size={13} aria-label="Sent" />
                              </span>
                            ) : (
                              <span title="Sent">
                                <Check size={13} aria-label="Sent" />
                              </span>
                            )
                          ) : null}
                        </div>
                      </div>
                    </div>
                  </React.Fragment>
                );
              })
            )}
            <div ref={timelineEndRef} />
          </div>

          <form ref={formRef} className="composer-form" onSubmit={handleSubmit}>
            {showEmojiPicker ? (
              <div className="emoji-popover" role="group" aria-label="Quick emojis">
                {QUICK_EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    className="emoji-btn"
                    onClick={() => insertEmoji(emoji)}
                    aria-label={`Insert ${emoji}`}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            ) : null}

            <button
              type="button"
              className={`icon-btn ${showEmojiPicker ? "is-active" : ""}`}
              onClick={() => setShowEmojiPicker((prev) => !prev)}
              aria-label="Toggle emoji picker"
              aria-expanded={showEmojiPicker}
            >
              <Smile size={20} aria-hidden="true" />
            </button>

            <label htmlFor="chat-composer-input" className="visually-hidden">
              Type a message
            </label>
            <textarea
              ref={textareaRef}
              id="chat-composer-input"
              className="composer-textarea"
              rows={1}
              maxLength={4000}
              placeholder="Type a message... (Enter to send, Shift+Enter for new line)"
              value={draft}
              onChange={handleTextareaChange}
              onKeyDown={handleTextareaKeyDown}
            />

            <button
              type="submit"
              className="send-circle-btn"
              disabled={!draft.trim()}
              aria-label="Send message"
            >
              <Send size={18} aria-hidden="true" />
            </button>
          </form>
        </div>

        {showDetails ? (
          <aside className="details-drawer" aria-label="Client details">
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <h3 style={{ margin: 0, fontSize: "1rem" }}>Client Profile</h3>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setShowDetails(false)}
                aria-label="Close client details"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <div>
              <div className="details-section-label">Name</div>
              <div className="details-value">{client.name}</div>
            </div>
            <div>
              <div className="details-section-label">Company</div>
              <div className="details-value">{client.company || "—"}</div>
            </div>
            <div>
              <div className="details-section-label">Email</div>
              <div className="details-value">{client.email || "—"}</div>
            </div>
            <div>
              <div className="details-section-label">Phone</div>
              <div className="details-value">{client.phone || "—"}</div>
            </div>
            <div>
              <div className="details-section-label">Notes</div>
              <div className="details-value" style={{ whiteSpace: "pre-wrap" }}>
                {client.notes || "No internal notes added."}
              </div>
            </div>

            <div style={{ display: "flex", gap: "0.5rem", marginTop: "auto" }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                style={{ flex: 1 }}
                onClick={() => onEditClient(client)}
              >
                Edit
              </button>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                style={{ flex: 1 }}
                onClick={() => onArchiveClient(client)}
              >
                Archive
              </button>
            </div>
          </aside>
        ) : null}
      </div>
    </section>
  );
}
