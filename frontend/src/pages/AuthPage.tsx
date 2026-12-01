import React, { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { AppLogo } from "../components/common/AppLogo";
import { useAuth } from "../hooks/useAuth";

export function AuthPage() {
  const { login, register } = useAuth();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === "login") {
        await login(email.trim(), password);
      } else {
        await register(displayName.trim(), email.trim(), password);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemoCredentials = () => {
    setMode("login");
    setEmail("demo@chathub.app");
    setPassword("DemoUser!2026");
    setError(null);
  };

  return (
    <main className="auth-page">
      <div className="auth-card">
        <div className="auth-brand">
          <AppLogo size={42} />
          <div>
            <h1>ChatHub</h1>
            <p>Multiple Client Chat Room</p>
          </div>
        </div>

        <div className="auth-tabs" role="tablist" aria-label="Authentication mode">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "login"}
            className={`auth-tab ${mode === "login" ? "is-active" : ""}`}
            onClick={() => {
              setMode("login");
              setError(null);
            }}
          >
            Sign In
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "register"}
            className={`auth-tab ${mode === "register" ? "is-active" : ""}`}
            onClick={() => {
              setMode("register");
              setError(null);
            }}
          >
            Create Account
          </button>
        </div>

        {error ? (
          <div className="alert-banner alert-banner--error" role="alert">
            {error}
          </div>
        ) : null}

        <form onSubmit={handleSubmit}>
          {mode === "register" ? (
            <div className="field">
              <label htmlFor="auth-fullname">Full Name</label>
              <input
                id="auth-fullname"
                name="fullname"
                type="text"
                autoComplete="name"
                enterKeyHint="next"
                required
                minLength={2}
                maxLength={120}
                className="input-control"
                placeholder="Alex Operator"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
              />
              <span className="field-error">Please enter at least 2 characters.</span>
            </div>
          ) : null}

          <div className="field">
            <label htmlFor="auth-email">Email Address</label>
            <input
              id="auth-email"
              name="email"
              type="email"
              autoComplete="username"
              spellCheck={false}
              enterKeyHint="next"
              required
              className="input-control"
              placeholder="operator@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <span className="field-error">Please enter a valid email address.</span>
          </div>

          <div className="field">
            <label htmlFor="auth-password">Password</label>
            {mode === "register" ? (
              <p id="auth-password-hint" className="field-hint">
                Use at least 8 characters.
              </p>
            ) : null}
            <div className="password-wrap">
              <input
                id="auth-password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                enterKeyHint="done"
                required
                minLength={mode === "register" ? 8 : 1}
                aria-describedby={mode === "register" ? "auth-password-hint" : undefined}
                className="input-control"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
              >
                {showPassword ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
              </button>
            </div>
            <span className="field-error">
              {mode === "register"
                ? "Password must be at least 8 characters."
                : "Please enter your password."}
            </span>
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: "100%", marginTop: "0.5rem" }}
            disabled={submitting}
          >
            {submitting
              ? mode === "login"
                ? "Signing In..."
                : "Creating Account..."
              : mode === "login"
              ? "Sign In"
              : "Create Account"}
          </button>
        </form>

        <div className="demo-callout">
          <div className="demo-callout-title">Local Sample Data Account</div>
          <div className="demo-callout-meta">
            Email: <code>demo@chathub.app</code> · Password: <code>DemoUser!2026</code>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={fillDemoCredentials}
          >
            Fill Sample Credentials
          </button>
        </div>
      </div>
    </main>
  );
}
