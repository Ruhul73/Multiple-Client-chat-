import type { MessageRecord } from "../types/api";

export type WsConnectionStatus = "disconnected" | "connecting" | "connected" | "reconnecting";

export type WsIncomingEvent =
  | { type: "connection:ready"; user_id: string; server_time: string }
  | { type: "message:ack"; client_message_id: string | null; message: MessageRecord }
  | { type: "message:new"; message: MessageRecord }
  | {
      type: "message:error";
      client_message_id: string | null;
      code: string;
      detail: string;
    }
  | {
      type: "conversation:read";
      conversation_id: string;
      last_read_message_id: string | null;
      last_read_at: string;
    }
  | { type: "pong"; server_time: string };

function buildWsUrl(token: string): string {
  const customBase = import.meta.env.VITE_WS_BASE_URL;
  if (customBase) {
    const clean = customBase.replace(/\/$/, "");
    return `${clean}?token=${encodeURIComponent(token)}`;
  }
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${window.location.host}/api/ws?token=${encodeURIComponent(token)}`;
}

export class ChatWebSocketClient {
  private ws: WebSocket | null = null;
  private token: string | null = null;
  private shouldReconnect = false;
  private reconnectAttempt = 0;
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;
  private onEvent: (event: WsIncomingEvent) => void;
  private onStatusChange: (status: WsConnectionStatus) => void;

  constructor(
    onEvent: (event: WsIncomingEvent) => void,
    onStatusChange: (status: WsConnectionStatus) => void
  ) {
    this.onEvent = onEvent;
    this.onStatusChange = onStatusChange;
  }

  connect(token: string): void {
    this.token = token;
    this.shouldReconnect = true;
    this.openSocket(false);
  }

  disconnect(): void {
    this.shouldReconnect = false;
    this.clearTimers();
    if (this.ws) {
      this.ws.close(1000, "Client disconnected");
      this.ws = null;
    }
    this.onStatusChange("disconnected");
  }

  sendMessage(conversationId: string, clientMessageId: string, body: string): boolean {
    return this.sendJson({
      type: "message:send",
      conversation_id: conversationId,
      client_message_id: clientMessageId,
      body,
    });
  }

  sendReadReceipt(conversationId: string, lastReadMessageId?: string | null): boolean {
    return this.sendJson({
      type: "conversation:read",
      conversation_id: conversationId,
      last_read_message_id: lastReadMessageId || null,
    });
  }

  private sendJson(payload: Record<string, unknown>): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return false;
    }
    try {
      this.ws.send(JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  }

  private openSocket(isRetry: boolean): void {
    if (!this.token || !this.shouldReconnect) return;
    this.clearTimers();
    this.onStatusChange(isRetry ? "reconnecting" : "connecting");

    const socket = new WebSocket(buildWsUrl(this.token));
    this.ws = socket;

    socket.onopen = () => {
      this.reconnectAttempt = 0;
      this.pingTimer = window.setInterval(() => {
        this.sendJson({ type: "ping" });
      }, 25000);
    };

    socket.onmessage = (msgEvent) => {
      try {
        const parsed = JSON.parse(msgEvent.data) as WsIncomingEvent;
        if (parsed.type === "connection:ready") {
          this.onStatusChange("connected");
        }
        this.onEvent(parsed);
      } catch {
        // Ignore malformed server frame
      }
    };

    socket.onclose = (closeEvent) => {
      this.clearTimers();
      this.ws = null;
      if (!this.shouldReconnect || closeEvent.code === 4401) {
        this.onStatusChange("disconnected");
        return;
      }
      this.scheduleReconnect();
    };

    socket.onerror = () => {
      // onclose handles reconnect
    };
  }

  private scheduleReconnect(): void {
    if (!this.shouldReconnect) return;
    this.onStatusChange("reconnecting");
    const delayMs = Math.min(1000 * Math.pow(1.6, this.reconnectAttempt), 15000);
    this.reconnectAttempt += 1;
    this.reconnectTimer = window.setTimeout(() => {
      this.openSocket(true);
    }, delayMs);
  }

  private clearTimers(): void {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }
}
