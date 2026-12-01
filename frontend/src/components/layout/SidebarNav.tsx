import {
  BarChart3,
  LayoutDashboard,
  LogOut,
  Settings,
  Users,
} from "lucide-react";
import { AppLogo } from "../common/AppLogo";
import type { WsConnectionStatus } from "../../services/wsClient";
import type { User } from "../../types/api";
import { getAvatarColor, getInitials } from "../../utils/format";

export type NavSection = "dashboard" | "clients" | "analytics" | "settings";

interface SidebarNavProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  totalUnread: number;
  wsStatus: WsConnectionStatus;
  user: User;
  onLogout: () => void;
}

const WS_LABELS: Record<WsConnectionStatus, string> = {
  connected: "Real-time connected",
  connecting: "Connecting...",
  reconnecting: "Reconnecting...",
  disconnected: "Offline (REST fallback)",
};

export function SidebarNav({
  activeSection,
  onSelectSection,
  totalUnread,
  wsStatus,
  user,
  onLogout,
}: SidebarNavProps) {
  return (
    <aside className="sidebar-rail">
      <div className="brand-header">
        <AppLogo size={36} />
        <div className="brand-text">
          <p className="brand-title">ChatHub</p>
          <p className="brand-subtitle">Multi-Client Chat</p>
        </div>
      </div>

      <nav aria-label="Primary">
        <ul className="nav-list">
          <li>
            <button
              type="button"
              className={`nav-item-btn ${activeSection === "dashboard" ? "is-active" : ""}`}
              onClick={() => onSelectSection("dashboard")}
              aria-current={activeSection === "dashboard" ? "page" : undefined}
              aria-label="Dashboard"
            >
              <LayoutDashboard size={19} aria-hidden="true" />
              <span className="nav-label">Dashboard</span>
              {totalUnread > 0 ? (
                <span className="badge badge-unread nav-unread-pill">{totalUnread}</span>
              ) : null}
            </button>
          </li>
          <li>
            <button
              type="button"
              className={`nav-item-btn ${activeSection === "clients" ? "is-active" : ""}`}
              onClick={() => onSelectSection("clients")}
              aria-current={activeSection === "clients" ? "page" : undefined}
              aria-label="Clients"
            >
              <Users size={19} aria-hidden="true" />
              <span className="nav-label">Clients</span>
            </button>
          </li>
          <li>
            <button
              type="button"
              className={`nav-item-btn ${activeSection === "analytics" ? "is-active" : ""}`}
              onClick={() => onSelectSection("analytics")}
              aria-current={activeSection === "analytics" ? "page" : undefined}
              aria-label="Analytics"
            >
              <BarChart3 size={19} aria-hidden="true" />
              <span className="nav-label">Analytics</span>
            </button>
          </li>
          <li>
            <button
              type="button"
              className={`nav-item-btn ${activeSection === "settings" ? "is-active" : ""}`}
              onClick={() => onSelectSection("settings")}
              aria-current={activeSection === "settings" ? "page" : undefined}
              aria-label="Settings"
            >
              <Settings size={19} aria-hidden="true" />
              <span className="nav-label">Settings</span>
            </button>
          </li>
        </ul>
      </nav>

      <div className="rail-footer">
        <div className="connection-card">
          <div className="connection-card-title">Stay Connected Across Clients</div>
          <div className="connection-status-row" aria-live="polite">
            <span className={`status-dot status-dot--${wsStatus}`} aria-hidden="true" />
            <span>{WS_LABELS[wsStatus]}</span>
          </div>
        </div>

        <div className="operator-pill">
          <span
            className="avatar avatar-sm"
            style={{ backgroundColor: getAvatarColor(user.email) }}
            aria-hidden="true"
          >
            {getInitials(user.display_name)}
          </span>
          <div className="operator-meta">
            <div className="operator-name">{user.display_name}</div>
            <div className="operator-email">{user.email}</div>
          </div>
        </div>

        <button
          type="button"
          className="nav-item-btn"
          onClick={onLogout}
          aria-label="Logout"
        >
          <LogOut size={19} aria-hidden="true" />
          <span className="nav-label">Logout</span>
        </button>
      </div>
    </aside>
  );
}
