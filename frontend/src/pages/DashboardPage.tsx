import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnalyticsView } from "../components/analytics/AnalyticsView";
import { ChatPanel } from "../components/chat/ChatPanel";
import { ConversationList } from "../components/chat/ConversationList";
import { ClientFormModal } from "../components/clients/ClientFormModal";
import { ClientsView } from "../components/clients/ClientsView";
import { DialogModal } from "../components/common/DialogModal";
import { SidebarNav, type NavSection } from "../components/layout/SidebarNav";
import { SettingsView } from "../components/settings/SettingsView";
import { useAuth } from "../hooks/useAuth";
import { useToast } from "../hooks/useToast";
import {
  archiveClient,
  createClient,
  fetchClients,
  updateClient,
} from "../services/clientsApi";
import {
  fetchAnalytics,
  fetchConversations,
  fetchMessages,
  markConversationRead,
  openClientConversation,
  sendMessageRest,
} from "../services/conversationsApi";
import {
  ChatWebSocketClient,
  type WsConnectionStatus,
  type WsIncomingEvent,
} from "../services/wsClient";
import type {
  AnalyticsSummary,
  ClientPayload,
  ClientRecord,
  ConversationRecord,
  MessageRecord,
} from "../types/api";

function sortConversations(items: ConversationRecord[]): ConversationRecord[] {
  return [...items].sort((a, b) => {
    const aTime = new Date(a.last_message_at || a.updated_at).getTime();
    const bTime = new Date(b.last_message_at || b.updated_at).getTime();
    return bTime - aTime;
  });
}

function mergeMessages(existing: MessageRecord[], incoming: MessageRecord[]): MessageRecord[] {
  const map = new Map<string, MessageRecord>();
  for (const item of existing) {
    map.set(item.id, item);
  }
  for (const item of incoming) {
    // Replace matching optimistic message by client_message_id if present
    if (item.client_message_id) {
      for (const [key, val] of map.entries()) {
        if (val.client_message_id === item.client_message_id && key !== item.id) {
          map.delete(key);
        }
      }
    }
    map.set(item.id, { ...item, delivery_status: "sent" });
  }
  return Array.from(map.values()).sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
  );
}

export function DashboardPage() {
  const { user, token, logout, saveProfile } = useAuth();
  const { pushToast } = useToast();

  const [activeSection, setActiveSection] = useState<NavSection>("dashboard");
  const [mobileView, setMobileView] = useState<"list" | "chat">("list");

  const [conversations, setConversations] = useState<ConversationRecord[]>([]);
  const [convSearch, setConvSearch] = useState("");
  const [loadingConvs, setLoadingConvs] = useState(true);
  const [selectedConvId, setSelectedConvId] = useState<string | null>(null);

  const [messagesByConv, setMessagesByConv] = useState<Record<string, MessageRecord[]>>({});
  const [hasMoreByConv, setHasMoreByConv] = useState<Record<string, boolean>>({});
  const [nextBeforeByConv, setNextBeforeByConv] = useState<Record<string, string | null>>({});
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);

  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [clientsSearch, setClientsSearch] = useState("");
  const [includeArchived, setIncludeArchived] = useState(false);
  const [loadingClients, setLoadingClients] = useState(false);

  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);

  const [clientModalOpen, setClientModalOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<ClientRecord | null>(null);
  const [confirmArchiveClient, setConfirmArchiveClient] = useState<ClientRecord | null>(null);

  const [wsStatus, setWsStatus] = useState<WsConnectionStatus>("disconnected");
  const wsClientRef = useRef<ChatWebSocketClient | null>(null);
  const selectedConvIdRef = useRef<string | null>(null);
  const hasConnectedOnceRef = useRef(false);
  const messagesByConvRef = useRef(messagesByConv);

  useEffect(() => {
    selectedConvIdRef.current = selectedConvId;
  }, [selectedConvId]);

  useEffect(() => {
    messagesByConvRef.current = messagesByConv;
  }, [messagesByConv]);

  const loadConversations = useCallback(
    async (query = convSearch) => {
      try {
        const res = await fetchConversations({ q: query.trim() || undefined });
        const sorted = sortConversations(res.items);
        setConversations(sorted);
        setSelectedConvId((prev) => {
          if (prev && sorted.some((c) => c.id === prev)) return prev;
          return sorted[0]?.id ?? null;
        });
      } catch (err) {
        pushToast(
          err instanceof Error ? err.message : "Failed to load conversations.",
          "error"
        );
      } finally {
        setLoadingConvs(false);
      }
    },
    [convSearch, pushToast]
  );

  const loadClients = useCallback(async () => {
    setLoadingClients(true);
    try {
      const res = await fetchClients({
        q: clientsSearch.trim() || undefined,
        include_archived: includeArchived,
        limit: 100,
      });
      setClients(res.items);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Failed to load clients.", "error");
    } finally {
      setLoadingClients(false);
    }
  }, [clientsSearch, includeArchived, pushToast]);

  const loadAnalytics = useCallback(async () => {
    setLoadingAnalytics(true);
    try {
      const data = await fetchAnalytics();
      setAnalytics(data);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Failed to load analytics.", "error");
    } finally {
      setLoadingAnalytics(false);
    }
  }, [pushToast]);

  // Debounced conversation search
  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadConversations(convSearch);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [convSearch, loadConversations]);

  useEffect(() => {
    if (activeSection === "clients") {
      const timer = window.setTimeout(() => {
        loadClients();
      }, 150);
      return () => window.clearTimeout(timer);
    }
    if (activeSection === "analytics") {
      loadAnalytics();
    }
  }, [activeSection, clientsSearch, includeArchived, loadClients, loadAnalytics]);

  const applyServerMessage = useCallback(
    (msg: MessageRecord, markAsAck = false) => {
      setMessagesByConv((prev) => ({
        ...prev,
        [msg.conversation_id]: mergeMessages(prev[msg.conversation_id] || [], [msg]),
      }));

      const isActiveConv = selectedConvIdRef.current === msg.conversation_id;
      setConversations((prev) =>
        sortConversations(
          prev.map((conv) => {
            if (conv.id !== msg.conversation_id) return conv;
            const shouldIncrementUnread =
              !markAsAck && !isActiveConv && msg.sender_role !== "operator";
            return {
              ...conv,
              last_message: msg,
              last_message_at: msg.created_at,
              updated_at: msg.created_at,
              unread_count: shouldIncrementUnread ? conv.unread_count + 1 : conv.unread_count,
            };
          })
        )
      );

      if (isActiveConv && msg.sender_role !== "operator") {
        markConversationRead(msg.conversation_id, msg.id).catch(() => {});
      }
    },
    []
  );

  // WebSocket lifecycle & reconnect recovery
  useEffect(() => {
    if (!token) return;

    const handleWsEvent = (event: WsIncomingEvent) => {
      if (event.type === "connection:ready") {
        if (hasConnectedOnceRef.current) {
          // Reconnect recovery: refresh conversation previews and fetch missed messages
          loadConversations();
          const activeId = selectedConvIdRef.current;
          if (activeId) {
            const loaded = messagesByConvRef.current[activeId] || [];
            const lastServer = [...loaded]
              .reverse()
              .find((m) => m.delivery_status !== "sending" && m.delivery_status !== "failed");
            fetchMessages(activeId, { after_id: lastServer?.id, limit: 100 })
              .then((res) => {
                if (res.items.length > 0) {
                  setMessagesByConv((prev) => ({
                    ...prev,
                    [activeId]: mergeMessages(prev[activeId] || [], res.items),
                  }));
                }
              })
              .catch(() => {});
          }
        }
        hasConnectedOnceRef.current = true;
        return;
      }

      if (event.type === "message:ack") {
        applyServerMessage(event.message, true);
        return;
      }

      if (event.type === "message:new") {
        applyServerMessage(event.message, false);
        return;
      }

      if (event.type === "conversation:read") {
        setConversations((prev) =>
          prev.map((c) =>
            c.id === event.conversation_id ? { ...c, unread_count: 0 } : c
          )
        );
        return;
      }

      if (event.type === "message:error") {
        if (event.client_message_id) {
          setMessagesByConv((prev) => {
            const next = { ...prev };
            for (const [convId, list] of Object.entries(next)) {
              next[convId] = list.map((m) =>
                m.client_message_id === event.client_message_id
                  ? { ...m, delivery_status: "failed", error_detail: event.detail }
                  : m
              );
            }
            return next;
          });
        }
        pushToast(event.detail, "error");
      }
    };

    const wsClient = new ChatWebSocketClient(handleWsEvent, setWsStatus);
    wsClientRef.current = wsClient;
    wsClient.connect(token);

    return () => {
      wsClient.disconnect();
      wsClientRef.current = null;
    };
  }, [token, applyServerMessage, loadConversations, pushToast]);

  // Load messages whenever selected conversation changes
  useEffect(() => {
    if (!selectedConvId) return;
    let cancelled = false;
    setLoadingMsgs(true);

    fetchMessages(selectedConvId, { limit: 40 })
      .then((res) => {
        if (cancelled) return;
        setMessagesByConv((prev) => ({
          ...prev,
          [selectedConvId]: mergeMessages(prev[selectedConvId] || [], res.items),
        }));
        setHasMoreByConv((prev) => ({ ...prev, [selectedConvId]: res.has_more }));
        setNextBeforeByConv((prev) => ({ ...prev, [selectedConvId]: res.next_before_id }));

        const latestId = res.items[res.items.length - 1]?.id;
        markConversationRead(selectedConvId, latestId)
          .then(() => {
            setConversations((prev) =>
              prev.map((c) => (c.id === selectedConvId ? { ...c, unread_count: 0 } : c))
            );
          })
          .catch(() => {});
      })
      .catch((err) => {
        if (!cancelled) {
          pushToast(
            err instanceof Error ? err.message : "Failed to load conversation messages.",
            "error"
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingMsgs(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedConvId, pushToast]);

  const selectedConversation = useMemo(
    () => conversations.find((c) => c.id === selectedConvId) ?? null,
    [conversations, selectedConvId]
  );

  const totalUnread = useMemo(
    () => conversations.reduce((acc, c) => acc + c.unread_count, 0),
    [conversations]
  );

  const handleSelectConversation = (conv: ConversationRecord) => {
    setSelectedConvId(conv.id);
    setMobileView("chat");
  };

  const handleLoadOlder = async () => {
    if (!selectedConvId || loadingOlder) return;
    const beforeId = nextBeforeByConv[selectedConvId];
    if (!beforeId) return;

    setLoadingOlder(true);
    try {
      const res = await fetchMessages(selectedConvId, { limit: 40, before_id: beforeId });
      setMessagesByConv((prev) => ({
        ...prev,
        [selectedConvId]: mergeMessages(res.items, prev[selectedConvId] || []),
      }));
      setHasMoreByConv((prev) => ({ ...prev, [selectedConvId]: res.has_more }));
      setNextBeforeByConv((prev) => ({ ...prev, [selectedConvId]: res.next_before_id }));
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Failed to load older messages.", "error");
    } finally {
      setLoadingOlder(false);
    }
  };

  const transmitMessage = async (
    conversationId: string,
    body: string,
    existingClientMsgId?: string
  ) => {
    const clientMessageId =
      existingClientMsgId ||
      (typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `msg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);

    const optimistic: MessageRecord = {
      id: `temp-${clientMessageId}`,
      conversation_id: conversationId,
      sender_user_id: user?.id ?? null,
      sender_role: "operator",
      client_message_id: clientMessageId,
      body,
      message_type: "text",
      created_at: new Date().toISOString(),
      edited_at: null,
      deleted_at: null,
      delivery_status: "sending",
    };

    setMessagesByConv((prev) => {
      const list = prev[conversationId] || [];
      const filtered = list.filter((m) => m.client_message_id !== clientMessageId);
      return { ...prev, [conversationId]: [...filtered, optimistic] };
    });

    const sentOverWs = wsClientRef.current?.sendMessage(
      conversationId,
      clientMessageId,
      body
    );

    if (!sentOverWs) {
      try {
        const saved = await sendMessageRest(conversationId, {
          body,
          client_message_id: clientMessageId,
        });
        applyServerMessage(saved, true);
      } catch (err) {
        const detail = err instanceof Error ? err.message : "Failed to send message.";
        setMessagesByConv((prev) => ({
          ...prev,
          [conversationId]: (prev[conversationId] || []).map((m) =>
            m.client_message_id === clientMessageId
              ? { ...m, delivery_status: "failed", error_detail: detail }
              : m
          ),
        }));
        pushToast(detail, "error");
      }
    }
  };

  const handleSaveClient = async (payload: ClientPayload) => {
    if (editingClient) {
      const updated = await updateClient(editingClient.id, payload);
      pushToast(`Updated ${updated.name}.`, "success");
    } else {
      const created = await createClient(payload);
      const conv = await openClientConversation(created.id);
      setSelectedConvId(conv.id);
      setActiveSection("dashboard");
      setMobileView("chat");
      pushToast(`Created client ${created.name}.`, "success");
    }
    await loadConversations();
    if (activeSection === "clients") {
      await loadClients();
    }
  };

  const handleConfirmArchive = async () => {
    if (!confirmArchiveClient) return;
    const target = confirmArchiveClient;
    setConfirmArchiveClient(null);
    try {
      await archiveClient(target.id);
      pushToast(`Archived ${target.name}.`, "info");
      if (selectedConversation?.client.id === target.id) {
        setSelectedConvId(null);
        setMobileView("list");
      }
      await loadConversations();
      if (activeSection === "clients") {
        await loadClients();
      }
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Failed to archive client.", "error");
    }
  };

  const handleRestoreClient = async (client: ClientRecord) => {
    try {
      await updateClient(client.id, { archived: false });
      pushToast(`Restored ${client.name}.`, "success");
      await loadConversations();
      await loadClients();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Failed to restore client.", "error");
    }
  };

  const handleOpenChatFromDirectory = async (client: ClientRecord) => {
    try {
      if (client.archived_at) {
        await updateClient(client.id, { archived: false });
      }
      const conv = await openClientConversation(client.id);
      await loadConversations();
      setSelectedConvId(conv.id);
      setActiveSection("dashboard");
      setMobileView("chat");
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Failed to open chat.", "error");
    }
  };

  const handleSaveProfile = async (displayName: string) => {
    try {
      await saveProfile(displayName);
      pushToast("Profile updated.", "success");
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Failed to update profile.", "error");
    }
  };

  if (!user) return null;

  return (
    <div className="workspace-shell">
      <SidebarNav
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        totalUnread={totalUnread}
        wsStatus={wsStatus}
        user={user}
        onLogout={logout}
      />

      <main className="workspace-main">
        {activeSection === "dashboard" ? (
          <div className="chat-split-view" data-mobile-view={mobileView}>
            <ConversationList
              conversations={conversations}
              selectedConversationId={selectedConvId}
              searchQuery={convSearch}
              onSearchChange={setConvSearch}
              onSelectConversation={handleSelectConversation}
              onCreateClientClick={() => {
                setEditingClient(null);
                setClientModalOpen(true);
              }}
              loading={loadingConvs}
            />

            <ChatPanel
              conversation={selectedConversation}
              messages={selectedConvId ? messagesByConv[selectedConvId] || [] : []}
              loadingMessages={loadingMsgs}
              loadingOlder={loadingOlder}
              hasMoreMessages={selectedConvId ? Boolean(hasMoreByConv[selectedConvId]) : false}
              onLoadOlder={handleLoadOlder}
              onSendMessage={(body) => {
                if (selectedConvId) {
                  transmitMessage(selectedConvId, body);
                }
              }}
              onRetryMessage={(msg) => {
                transmitMessage(
                  msg.conversation_id,
                  msg.body,
                  msg.client_message_id || undefined
                );
              }}
              onEditClient={(client) => {
                setEditingClient(client);
                setClientModalOpen(true);
              }}
              onArchiveClient={(client) => setConfirmArchiveClient(client)}
              onMobileBack={() => setMobileView("list")}
              onNewClient={() => {
                setEditingClient(null);
                setClientModalOpen(true);
              }}
            />
          </div>
        ) : null}

        {activeSection === "clients" ? (
          <ClientsView
            clients={clients}
            loading={loadingClients}
            searchQuery={clientsSearch}
            includeArchived={includeArchived}
            onSearchChange={setClientsSearch}
            onToggleArchived={setIncludeArchived}
            onCreateClient={() => {
              setEditingClient(null);
              setClientModalOpen(true);
            }}
            onEditClient={(client) => {
              setEditingClient(client);
              setClientModalOpen(true);
            }}
            onArchiveClient={(client) => setConfirmArchiveClient(client)}
            onRestoreClient={handleRestoreClient}
            onOpenChat={handleOpenChatFromDirectory}
          />
        ) : null}

        {activeSection === "analytics" ? (
          <AnalyticsView
            summary={analytics}
            loading={loadingAnalytics}
            onRefresh={loadAnalytics}
          />
        ) : null}

        {activeSection === "settings" ? (
          <SettingsView user={user} wsStatus={wsStatus} onSaveProfile={handleSaveProfile} />
        ) : null}
      </main>

      <ClientFormModal
        open={clientModalOpen}
        editingClient={editingClient}
        onClose={() => {
          setClientModalOpen(false);
          setEditingClient(null);
        }}
        onSubmit={handleSaveClient}
      />

      <DialogModal
        open={Boolean(confirmArchiveClient)}
        title="Archive Client"
        onClose={() => setConfirmArchiveClient(null)}
      >
        <p style={{ marginTop: 0, color: "var(--text-secondary)", lineHeight: 1.5 }}>
          Archive <strong>{confirmArchiveClient?.name}</strong>? Their conversation history will
          be preserved and you can restore them anytime from the Clients directory.
        </p>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.6rem" }}>
          <button
            type="button"
            className="btn btn-secondary"
            autoFocus
            onClick={() => setConfirmArchiveClient(null)}
          >
            Cancel
          </button>
          <button type="button" className="btn btn-danger" onClick={handleConfirmArchive}>
            Archive Client
          </button>
        </div>
      </DialogModal>
    </div>
  );
}
