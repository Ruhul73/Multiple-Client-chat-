import { apiRequest } from "./apiClient";
import type {
  ClientListResponse,
  ClientPayload,
  ClientRecord,
  ClientUpdatePayload,
} from "../types/api";

export function fetchClients(params?: {
  q?: string;
  include_archived?: boolean;
  limit?: number;
  offset?: number;
}): Promise<ClientListResponse> {
  const search = new URLSearchParams();
  if (params?.q) search.set("q", params.q);
  if (params?.include_archived) search.set("include_archived", "true");
  if (params?.limit) search.set("limit", String(params.limit));
  if (params?.offset) search.set("offset", String(params.offset));
  const qs = search.toString();
  return apiRequest<ClientListResponse>(`/clients${qs ? `?${qs}` : ""}`);
}

export function createClient(payload: ClientPayload): Promise<ClientRecord> {
  return apiRequest<ClientRecord>("/clients", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateClient(
  clientId: string,
  payload: ClientUpdatePayload
): Promise<ClientRecord> {
  return apiRequest<ClientRecord>(`/clients/${encodeURIComponent(clientId)}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function archiveClient(clientId: string): Promise<ClientRecord> {
  return apiRequest<ClientRecord>(`/clients/${encodeURIComponent(clientId)}`, {
    method: "DELETE",
  });
}
