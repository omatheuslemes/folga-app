import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { EnvSetupScreen } from '@/components/layout/EnvSetupScreen';
import { ErrorBoundary } from '@/components/layout/ErrorBoundary';
import { AuthPage } from '@/pages/AuthPage';
import { CardsLoansPage } from '@/pages/CardsLoansPage';
import { OverviewPage } from '@/pages/OverviewPage';
import { SettingsPage } from '@/pages/SettingsPage';
import { StatementPage } from '@/pages/StatementPage';
import { env } from '@/lib/env';
import { useAuth } from '@/providers/AuthProvider';

function RequireAuth() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-bg text-fg-muted">
        <div className="flex items-center gap-2 text-sm">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>Carregando sessão...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/auth" replace />;
  }

  return <Outlet />;
}

export function App() {
  if (!env.isSupabaseConfigured) {
    return <EnvSetupScreen />;
  }

  return (
    <ErrorBoundary>
      <BrowserRouter>
        <Routes>
          <Route path="/auth" element={<AuthPage />} />
          <Route element={<RequireAuth />}>
            <Route element={<AppShell />}>
              <Route path="/" element={<OverviewPage />} />
              <Route path="/extrato" element={<StatementPage />} />
              <Route path="/cartoes" element={<CardsLoansPage />} />
              <Route path="/ajustes" element={<SettingsPage />} />
              <Route path="/fixas" element={<Navigate to="/ajustes" replace />} />
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
