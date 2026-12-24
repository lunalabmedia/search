import { ExternalLink, LogOut, PauseCircle, RefreshCw, ShieldAlert } from 'lucide-react';
import { LunaLogo } from './LunaLogo';
import { useMyLuLab } from '../context/MyLuLabContext';
import { getMyLuLabUrl } from '../lib/plans';

export function LoadingScreen() {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-6 text-slate-900 dark:text-slate-100">
      <LunaLogo size="lg" className="mb-5" />
      <p className="font-display text-lg font-semibold tracking-tight">Luna Lab Search</p>
      <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5">Loading your MyLuLab session…</p>
    </div>
  );
}

export function ApprovalGate({ status }: { status: 'pending' | 'rejected' }) {
  const { user, signOut, refreshAccount, accountLoading } = useMyLuLab();
  const isRejected = status === 'rejected';

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center">
        <div className="flex justify-center mb-4">
          <LunaLogo size="md" />
        </div>
        <div className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 mb-3">
          <ShieldAlert className="w-5 h-5" />
        </div>
        <h1 className="font-display text-xl font-semibold">
          {isRejected ? 'Account access declined' : 'Account approval pending'}
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-2 leading-relaxed">
          {isRejected
            ? `Your MyLuLab account (${user?.email || 'current user'}) is currently not approved for Luna Lab Search. Visit MyLuLab to review your account status.`
            : `Your MyLuLab account (${user?.email || 'current user'}) is waiting for approval. Open MyLuLab to check approval status or redeem an Access Card.`}
        </p>

        <div className="mt-6 flex flex-col gap-2.5">
          <a
            href={getMyLuLabUrl()}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium bg-indigo-700 hover:bg-indigo-800 dark:bg-indigo-600 dark:hover:bg-indigo-500 text-white rounded-lg transition-colors"
          >
            <span>Open MyLuLab</span>
            <ExternalLink className="w-4 h-4" />
          </a>
          <button
            type="button"
            disabled={accountLoading}
            onClick={() => void refreshAccount()}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${accountLoading ? 'animate-spin' : ''}`} />
            <span>Refresh status</span>
          </button>
          <button
            type="button"
            onClick={() => void signOut()}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition-colors mt-1"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign out</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export function ServicePausedGate() {
  const { signOut, refreshAccount, accountLoading } = useMyLuLab();

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center">
        <div className="flex justify-center mb-4">
          <LunaLogo size="md" />
        </div>
        <div className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 mb-3">
          <PauseCircle className="w-5 h-5" />
        </div>
        <h1 className="font-display text-xl font-semibold">Luna Lab Search is paused</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-2 leading-relaxed">
          Search is currently turned off for your account. You can re-enable it anytime in{' '}
          <strong className="font-medium text-slate-900 dark:text-slate-200">
            MyLuLab &rarr; Connected services
          </strong>
          .
        </p>

        <div className="mt-6 flex flex-col gap-2.5">
          <a
            href={getMyLuLabUrl()}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium bg-indigo-700 hover:bg-indigo-800 dark:bg-indigo-600 dark:hover:bg-indigo-500 text-white rounded-lg transition-colors"
          >
            <span>Open Connected services</span>
            <ExternalLink className="w-4 h-4" />
          </a>
          <button
            type="button"
            disabled={accountLoading}
            onClick={() => void refreshAccount()}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${accountLoading ? 'animate-spin' : ''}`} />
            <span>Check again</span>
          </button>
          <button
            type="button"
            onClick={() => void signOut()}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition-colors mt-1"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign out</span>
          </button>
        </div>
      </div>
    </div>
  );
}
