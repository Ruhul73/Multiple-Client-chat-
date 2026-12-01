export interface User {
  id: string;
  display_name: string;
  email: string;
  created_at: string;
  updated_at: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface ClientRecord {
  id: string;
  owner_user_id: string;
  name: string;
  email: string | null;
  phone: string | null;
  company: string | null;
  notes: string | null;
  is_sample: boolean;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
}

export interface ClientListResponse {
  items: ClientRecord[];
  total: number;
  limit: number;
  offset: number;
}

export interface ClientPayload {
  name: string;
  email?: string | null;
  phone?: string | null;
  company?: string | null;
  notes?: string | null;
}

export interface ClientUpdatePayload extends Partial<ClientPayload> {
  archived?: boolean;
}

export type MessageDeliveryStatus = "sending" | "sent" | "failed";

export interface MessageRecord {
  id: string;
  conversation_id: string;
  sender_user_id: string | null;
  sender_role: "operator" | "client";
  client_message_id: string | null;
  body: string;
  message_type: string;
  created_at: string;
  edited_at: string | null;
  deleted_at: string | null;
  // Client-side optimistic status
  delivery_status?: MessageDeliveryStatus;
  error_detail?: string;
}

export interface MessageListResponse {
  items: MessageRecord[];
  has_more: boolean;
  next_before_id: string | null;
}

export interface ConversationRecord {
  id: string;
  owner_user_id: string;
  client_id: string;
  status: string;
  created_at: string;
  updated_at: string;
  last_message_at: string | null;
  client: ClientRecord;
  last_message: MessageRecord | null;
  unread_count: number;
}

export interface ConversationListResponse {
  items: ConversationRecord[];
  total: number;
}

export interface ClientActivityItem {
  client_id: string;
  client_name: string;
  company: string | null;
  is_sample: boolean;
  message_count: number;
  unread_count: number;
}

export interface AnalyticsSummary {
  total_clients: number;
  active_clients: number;
  archived_clients: number;
  total_conversations: number;
  total_messages: number;
  operator_messages: number;
  client_messages: number;
  total_unread_messages: number;
  top_clients: ClientActivityItem[];
}
