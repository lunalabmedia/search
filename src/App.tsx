import { useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { MyLuLabProvider, useMyLuLab } from './context/MyLuLabContext';
import { AuthGate } from './components/AuthGate';
import { ApprovalGate, LoadingScreen, ServicePausedGate } from './components/StatusGates';
import { Header } from './components/Header';
import { LegacyBanner } from './components/LegacyBanner';
import { SearchWorkspace } from './components/SearchWorkspace';
import { SavedView } from './components/SavedView';
import { HistoryView } from './components/HistoryView';
import { PlansView } from './components/PlansView';
import { SettingsView } from './components/SettingsView';
import { getMyLuLabUrl } from './lib/plans';
import type { AppView, SearchMode } from './types/luna';

function LunaLabShell() {
  const { authReady, user, profile, searchService, isAdmin, accountLoading } = useMyLuLab();
  const [activeView, setActiveView] = useState<AppView>('search');
  const [externalQuery, setExternalQuery] = useState<{
    text: string;
    mode: SearchMode;
    nonce: number;
  } | null>(null);
  const [resetNonce, setResetNonce] = useState(0);

  if (!authReady || (user && accountLoading && !profile)) {
    return <LoadingScreen />;
  }

  if (!user) {
    return <AuthGate />;
  }

  // Approval gating for pending/rejected accounts (verified admin bypasses)
  if (!isAdmin && profile && (profile.approvalStatus === 'pending' || profile.approvalStatus === 'rejected')) {
    return <ApprovalGate status={profile.approvalStatus} />;
  }

  // Paused state when services/search.enabled === false
  if (searchService && searchService.enabled === false) {
    return <ServicePausedGate />;
  }

  const handleRerunQuery = (text: string, mode: SearchMode) => {
    setExternalQuery({ text, mode, nonce: Date.now() });
    setActiveView('search');
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <Header
        activeView={activeView}
        onNavigate={setActiveView}
        onHomeReset={() => setResetNonce((n) => n + 1)}
      />
      <LegacyBanner onOpenPlans={() => setActiveView('plans')} />

      <main className="flex-1">
        {activeView === 'search' && (
          <SearchWorkspace
            externalQuery={externalQuery}
            resetNonce={resetNonce}
            onOpenPlans={() => setActiveView('plans')}
            onOpenSettings={() => setActiveView('settings')}
          />
        )}
        {activeView === 'saved' && <SavedView onOpenPlans={() => setActiveView('plans')} />}
        {activeView === 'history' && <HistoryView onRerunQuery={handleRerunQuery} />}
        {activeView === 'plans' && <PlansView />}
        {activeView === 'settings' && <SettingsView />}
      </main>

      <footer className="border-t border-slate-200/80 dark:border-slate-800/80 py-5 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
          <span>Luna Lab Search · Luna Lab Media</span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setActiveView('plans')}
              className="hover:text-slate-800 dark:hover:text-slate-200"
            >
              Plans
            </button>
            <button
              type="button"
              onClick={() => setActiveView('settings')}
              className="hover:text-slate-800 dark:hover:text-slate-200"
            >
              Settings
            </button>
            <a
              href={getMyLuLabUrl()}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-slate-800 dark:hover:text-slate-200"
            >
              MyLuLab
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MyLuLabProvider>
        <LunaLabShell />
      </MyLuLabProvider>
    </ErrorBoundary>
  );
}
