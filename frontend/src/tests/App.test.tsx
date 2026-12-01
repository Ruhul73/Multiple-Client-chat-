import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import App from "../App";
import { ChatPanel } from "../components/chat/ChatPanel";
import type { ConversationRecord } from "../types/api";

describe("ChatHub Frontend", () => {
  it("renders Sign In form with autofill attributes and sample credentials fill", () => {
    render(<App />);
    const emailInput = screen.getByLabelText("Email Address") as HTMLInputElement;
    const passwordInput = screen.getByLabelText("Password") as HTMLInputElement;

    expect(emailInput.autocomplete).toBe("username");
    expect(passwordInput.autocomplete).toBe("current-password");

    fireEvent.click(screen.getByRole("button", { name: "Fill Sample Credentials" }));
    expect(emailInput.value).toBe("demo@chathub.app");
    expect(passwordInput.value).toBe("DemoUser!2026");

    // Toggle password visibility
    const toggleBtn = screen.getByRole("button", { name: "Show password" });
    fireEvent.click(toggleBtn);
    expect(passwordInput.type).toBe("text");
  });

  it("blocks IME composing Enter from submitting message in ChatPanel", () => {
    const onSendMessage = vi.fn();
    const conv: ConversationRecord = {
      id: "conv-1",
      owner_user_id: "user-1",
      client_id: "client-1",
      status: "active",
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      last_message_at: new Date().toISOString(),
      unread_count: 0,
      last_message: null,
      client: {
        id: "client-1",
        owner_user_id: "user-1",
        name: "Alice Cooper",
        email: "alice@example.com",
        phone: "+1 555-0142",
        company: "Northstar Studio",
        notes: null,
        is_sample: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        archived_at: null,
      },
    };

    render(
      <ChatPanel
        conversation={conv}
        messages={[]}
        loadingMessages={false}
        loadingOlder={false}
        hasMoreMessages={false}
        onLoadOlder={vi.fn()}
        onSendMessage={onSendMessage}
        onRetryMessage={vi.fn()}
        onEditClient={vi.fn()}
        onArchiveClient={vi.fn()}
        onMobileBack={vi.fn()}
        onNewClient={vi.fn()}
      />
    );

    const textarea = screen.getByLabelText("Type a message");
    fireEvent.change(textarea, { target: { value: "こんにちは" } });

    // Simulate IME composition Enter (keyCode 229 fallback)
    fireEvent.keyDown(textarea, { key: "Enter", keyCode: 229 });
    expect(onSendMessage).not.toHaveBeenCalled();

    // Normal Enter submits
    fireEvent.keyDown(textarea, { key: "Enter", keyCode: 13 });
    expect(onSendMessage).toHaveBeenCalledWith("こんにちは");
  });
});
