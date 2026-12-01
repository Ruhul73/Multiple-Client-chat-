import { apiRequest } from "./apiClient";
import type {
  AnalyticsSummary,
  ConversationListResponse,
  ConversationRecord,
  MessageListResponse,
  MessageRecord,
} from "../types/api";

export function fetchConversations(params?: {
  q?: string;
  include_archived?: boolean;
}): Promise<ConversationListResponse> {
  const search = new URLSearchParams();
  if (params?.q) search.set("q", params.q);
  if (params?.include_archived) search.set("include_archived", "true");
  const qs = search.toString();
  return apiRequest<ConversationListResponse>(`/conversations${qs ? `?${qs}` : ""}`);
}

export function openClientConversation(clientId: string): Promise<ConversationRecord> {
  return apiRequest<ConversationRecord>("/conversations", {
    method: "POST",
    body: JSON.stringify({ client_id: clientId }),
  });
}

export function fetchMessages(
  conversationId: string,
  params?: { limit?: number; before_id?: string; after_id?: string }
): Promise<MessageListResponse> {
  const search = new URLSearchParams();
  if (params?.limit) search.set("limit", String(params.limit));
  if (params?.before_id) search.set("before_id", params.before_id);
  if (params?.after_id) search.set("after_id", params.after_id);
  const qs = search.toString();
  return apiRequest<MessageListResponse>(
    `/conversations/${encodeURIComponent(conversationId)}/messages${qs ? `?${qs}` : ""}`
  );
}

export function sendMessageRest(
  conversationId: string,
  payload: { body: string; client_message_id?: string }
): Promise<MessageRecord> {
  return apiRequest<MessageRecord>(
    `/conversations/${encodeURIComponent(conversationId)}/messages`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
}

export function markConversationRead(
  conversationId: string,
  lastReadMessageId?: string
): Promise<void> {
  return apiRequest<void>(
    `/conversations/${encodeURIComponent(conversationId)}/read`,
    {
      method: "PATCH",
      body: JSON.stringify({
        last_read_message_id: lastReadMessageId || null,
      }),
    }
  );
}

export function fetchAnalytics(): Promise<AnalyticsSummary> {
  return apiRequest<AnalyticsSummary>("/analytics");
}
