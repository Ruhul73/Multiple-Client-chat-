import { useEffect } from "react";
import { ToastContainer } from "./components/common/ToastContainer";
import { AuthProvider, useAuth } from "./hooks/useAuth";
import { ToastProvider } from "./hooks/useToast";
import { AuthPage } from "./pages/AuthPage";
import { DashboardPage } from "./pages/DashboardPage";
import { initAriaValidationSync } from "./utils/ariaValidationSync";

function AppRoot() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <main className="auth-page">
        <p style={{ color: "var(--text-secondary)" }}>Loading ChatHub workspace...</p>
      </main>
    );
  }

  return user ? <DashboardPage /> : <AuthPage />;
}

export function App() {
  useEffect(() => {
    return initAriaValidationSync();
  }, []);

  return (
    <ToastProvider>
      <AuthProvider>
        <AppRoot />
        <ToastContainer />
      </AuthProvider>
    </ToastProvider>
  );
}

export default App;
