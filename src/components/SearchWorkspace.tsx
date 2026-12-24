import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  ExternalLink,
  Filter,
  Globe,
  Lock,
  Search,
  Send,
  SlidersHorizontal,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { LunaLogo } from './LunaLogo';
import { SafeMarkdown } from './SafeMarkdown';
import { useMyLuLab } from '../context/MyLuLabContext';
import { runAiSearch, runWebSearch } from '../lib/api';
import { CONNECTED_APP_CATALOG, getMyLuLabUrl, REGION_OPTIONS } from '../lib/plans';
import { recordSearchHistory, saveAnswerPin } from '../lib/searchData';
import type {
  AiSource,
  AiTurn,
  SearchFilters,
  SearchMode,
  WebSearchResult,
} from '../types/luna';

interface SearchWorkspaceProps {
  externalQuery: { text: string; mode: SearchMode; nonce: number } | null;
  resetNonce: number;
  onOpenPlans: () => void;
  onOpenSettings: () => void;
}

const DEFAULT_FILTERS: SearchFilters = {
  contentType: 'all',
  timeRange: 'any',
  siteFilter: '',
  deepArchive: false,
};

const QUICK_PROMPTS = [
  'How does solar battery storage work at home?',
  'Best open-source note-taking tools in 2026',
  'Simple sourdough starter timeline for beginners',
  'What is the difference between HTTP/2 and HTTP/3?',
];

export function SearchWorkspace({
  externalQuery,
  resetNonce,
  onOpenPlans,
  onOpenSettings,
}: SearchWorkspaceProps) {
  const {
    user,
    profile,
    effectivePlan,
    planInfo,
    settings,
    connectedServices,
    searchHistorySyncAllowed,
    crossServiceAllowed,
    gpassDiscount,
    updateSettings,
  } = useMyLuLab();

  const [queryInput, setQueryInput] = useState('');
  const [mode, setMode] = useState<SearchMode>(
    planInfo.aiModeIncluded ? settings.defaultMode : 'web'
  );
  const [activeQuery, setActiveQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [staticNotice, setStaticNotice] = useState<string | null>(null);

  const [webResults, setWebResults] = useState<WebSearchResult[]>([]);
  const [relatedQueries, setRelatedQueries] = useState<string[]>([]);
  const [aiTurns, setAiTurns] = useState<AiTurn[]>([]);
  const [followUpInput, setFollowUpInput] = useState('');
  const [showAiUpgradeNotice, setShowAiUpgradeNotice] = useState(false);

  const [filters, setFilters] = useState<SearchFilters>(DEFAULT_FILTERS);
  const [showFilters, setShowFilters] = useState(false);
  const [pinnedKeys, setPinnedKeys] = useState<Set<string>>(new Set());
  const [saveDialog, setSaveDialog] = useState<{
    key: string;
    title: string;
    query: string;
    mode: SearchMode;
    summary: string;
    sourceUrl?: string;
    sourceDomain?: string;
  } | null>(null);
  const [saveCollection, setSaveCollection] = useState('Research');
  const [savingPin, setSavingPin] = useState(false);
  const [saveToast, setSaveToast] = useState<string | null>(null);

  // Keep mode safely aligned if plan changes
  useEffect(() => {
    if (!planInfo.aiModeIncluded && mode === 'ai') {
      setMode('web');
    }
  }, [planInfo.aiModeIncluded, mode]);

  // Reset to clean home state when clicking brand wordmark
  useEffect(() => {
    if (resetNonce === 0) return;
    setActiveQuery('');
    setQueryInput('');
    setWebResults([]);
    setRelatedQueries([]);
    setAiTurns([]);
    setErrorMsg(null);
    setStaticNotice(null);
    setShowAiUpgradeNotice(false);
  }, [resetNonce]);

  const executeSearch = async (
    rawText: string,
    targetMode: SearchMode,
    options?: { isFollowUp?: boolean; overrideFilters?: SearchFilters }
  ) => {
    const clean = rawText.trim();
    if (!clean) return;

    if (targetMode === 'ai' && !planInfo.aiModeIncluded) {
      setShowAiUpgradeNotice(true);
      setMode('web');
      return;
    }

    setShowAiUpgradeNotice(false);
    setErrorMsg(null);
    setStaticNotice(null);
    setLoading(true);
    setActiveQuery(clean);
    setMode(targetMode);
    if (!options?.isFollowUp) {
      setQueryInput(clean);
    }

    const activeFilters = options?.overrideFilters ?? filters;
    const region = settings.region || 'global';
    const safeSearch = settings.safeSearch || 'moderate';
    const memberLabel = effectivePlan === 'family' ? settings.activeFamilyMember || 'Primary' : undefined;

    // Record history strictly when privacy & service sync toggles both allow
    if (user && searchHistorySyncAllowed) {
      void recordSearchHistory({
        uid: user.uid,
        queryText: clean,
        mode: targetMode,
        memberLabel,
        region,
        searchHistorySync: searchHistorySyncAllowed,
        serviceSyncData: connectedServices.search?.syncData === true,
      });
    }

    try {
      if (targetMode === 'web') {
        const res = await runWebSearch({
          query: clean,
          safeSearch,
          region,
          filters: planInfo.studioFilters ? activeFilters : undefined,
        });
        if (!res.ok || !res.data) {
          if (res.staticUnavailable) {
            setStaticNotice(res.error || 'Search backend unavailable on this static host.');
          } else {
            setErrorMsg(res.error || 'Search could not be completed.');
          }
          setWebResults([]);
          setRelatedQueries([]);
        } else {
          setWebResults(res.data.results);
          setRelatedQueries(res.data.relatedQueries);
        }
      } else {
        const historyPayload = options?.isFollowUp
          ? aiTurns.map((t) => ({ role: t.role, text: t.text }))
          : [];
        const userTurn: AiTurn = {
          id: `u-${Date.now()}`,
          role: 'user',
          text: clean,
          query: clean,
          createdAt: new Date().toISOString(),
        };
        setAiTurns((prev) => (options?.isFollowUp ? [...prev, userTurn] : [userTurn]));

        const res = await runAiSearch({
          query: clean,
          history: historyPayload,
          safeSearch,
          region,
          plan: effectivePlan,
          deepArchive: Boolean(settings.betaDeepArchive || activeFilters.deepArchive),
        });

        if (!res.ok || !res.data) {
          if (res.staticUnavailable) {
            setStaticNotice(res.error || 'AI Mode backend unavailable on this static host.');
          } else {
            setErrorMsg(res.error || 'AI Mode could not complete this request.');
          }
        } else {
          const assistantTurn: AiTurn = {
            id: `a-${Date.now()}`,
            role: 'assistant',
            text: res.data.answer,
            sources: res.data.sources,
            followUps: res.data.followUps,
            query: clean,
            createdAt: res.data.generatedAt,
          };
          setAiTurns((prev) => [...prev, assistantTurn]);
          setFollowUpInput('');
        }
      }
    } finally {
      setLoading(false);
    }
  };

  // Run searches re-launched from History view
  useEffect(() => {
    if (!externalQuery) return;
    const safeMode: SearchMode =
      externalQuery.mode === 'ai' && !planInfo.aiModeIncluded ? 'web' : externalQuery.mode;
    void executeSearch(externalQuery.text, safeMode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalQuery?.nonce]);

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    void executeSearch(queryInput, mode);
  };

  const handleModeSwitch = (target: SearchMode) => {
    if (target === 'ai' && !planInfo.aiModeIncluded) {
      setShowAiUpgradeNotice(true);
      return;
    }
    setShowAiUpgradeNotice(false);
    setMode(target);
    if (activeQuery) {
      void executeSearch(activeQuery, target);
    }
  };

  const handleConfirmSavePin = async () => {
    if (!user || !saveDialog) return;
    setSavingPin(true);
    try {
      await saveAnswerPin({
        uid: user.uid,
        title: saveDialog.title,
        query: saveDialog.query,
        mode: saveDialog.mode,
        summary: saveDialog.summary,
        collection: saveCollection.trim() || 'General',
        sourceUrl: saveDialog.sourceUrl,
        sourceDomain: saveDialog.sourceDomain,
      });
      setPinnedKeys((prev) => new Set(prev).add(saveDialog.key));
      setSaveDialog(null);
      setSaveToast(`Saved to ${saveCollection.trim() || 'General'}`);
      window.setTimeout(() => setSaveToast(null), 2600);
    } finally {
      setSavingPin(false);
    }
  };

  const familyMembers =
    effectivePlan === 'family'
      ? settings.familyMembers && settings.familyMembers.length > 0
        ? settings.familyMembers
        : ['Primary']
      : [];

  const connectedCrossApps = CONNECTED_APP_CATALOG.filter((app) => {
    const svc = connectedServices[app.key];
    return svc ? svc.enabled === true : false;
  });

  const isCompact = Boolean(settings.betaCompactLayout);
  const regionLabel =
    REGION_OPTIONS.find((r) => r.value === settings.region)?.label || 'Global';
  const hasResultsView = Boolean(activeQuery);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
      {/* Subtle toast feedback */}
      {saveToast && (
        <div
          role="status"
          className="fixed bottom-6 right-6 z-40 px-4 py-2.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-sm font-medium shadow-lg"
        >
          {saveToast}
        </div>
      )}

      {/* Search Home Hero */}
      {!hasResultsView && (
        <div className="min-h-[calc(100vh-14rem)] flex flex-col items-center justify-center">
          <div className="w-full max-w-2xl">
            <div className="flex flex-col items-center text-center mb-8">
              <LunaLogo size="lg" className="mb-4" />
              <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                Luna Lab Search
              </h1>
              <p className="text-sm sm:text-[15px] text-slate-600 dark:text-slate-400 mt-2">
                Ad-free web search grounded in your MyLuLab account.
                {planInfo.aiModeIncluded ? ' AI Mode ready.' : ''}
              </p>
            </div>

            {/* Family Member Quick Switcher */}
            {effectivePlan === 'family' && familyMembers.length > 0 && (
              <div className="flex items-center justify-center gap-2 mb-4 text-xs text-slate-600 dark:text-slate-400">
                <Users className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Searching as</span>
                <div className="inline-flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800">
                  {familyMembers.map((member) => {
                    const active = (settings.activeFamilyMember || 'Primary') === member;
                    return (
                      <button
                        key={member}
                        type="button"
                        onClick={() => void updateSettings({ activeFamilyMember: member })}
                        className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                          active
                            ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50 shadow-sm'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                        }`}
                      >
                        {member}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Main Search Box */}
            <form
              onSubmit={handleFormSubmit}
              className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-2xl p-2 shadow-sm focus-within:ring-2 focus-within:ring-indigo-600/70 focus-within:border-transparent transition-shadow"
            >
              <div className="flex items-center gap-3 px-2.5 py-1.5">
                <Search className="w-5 h-5 text-slate-400 shrink-0" aria-hidden="true" />
                <input
                  type="text"
                  value={queryInput}
                  onChange={(e) => setQueryInput(e.target.value)}
                  placeholder={
                    mode === 'ai'
                      ? 'Ask a question for an AI summary with sources…'
                      : 'Search the web without ads or tracking…'
                  }
                  className="flex-1 bg-transparent text-[15px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none min-w-0"
                  aria-label="Search query"
                />
                {queryInput && (
                  <button
                    type="button"
                    onClick={() => setQueryInput('')}
                    className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    aria-label="Clear query"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 px-2 pb-1 border-t border-slate-100 dark:border-slate-800/80">
                <div className="inline-flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-950 rounded-lg">
                  <button
                    type="button"
                    onClick={() => handleModeSwitch('web')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
                      mode === 'web'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50 shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Web</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleModeSwitch('ai')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
                      mode === 'ai'
                        ? 'bg-white dark:bg-slate-800 text-indigo-800 dark:text-indigo-300 shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {planInfo.aiModeIncluded ? (
                      <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>AI Mode</span>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onOpenSettings}
                    className="text-xs text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 px-2 py-1 whitespace-nowrap"
                  >
                    {regionLabel} · SafeSearch {settings.safeSearch}
                  </button>
                  <button
                    type="submit"
                    disabled={loading || !queryInput.trim()}
                    className="px-4 py-1.5 text-xs font-medium bg-indigo-700 hover:bg-indigo-800 dark:bg-indigo-600 dark:hover:bg-indigo-500 text-white rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap"
                  >
                    Search
                  </button>
                </div>
              </div>
            </form>

            {/* Calm non-pushy AI Mode prompt for Core (free) plan */}
            {showAiUpgradeNotice && !planInfo.aiModeIncluded && (
              <div className="mt-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed max-w-lg">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    AI Mode is part of Luna Lab Plus.
                  </span>{' '}
                  Your LuLab Core plan includes fast, ad-free web search. Upgrade in MyLuLab whenever you want grounded summaries, follow-ups, and saved collections.
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={onOpenPlans}
                    className="text-xs font-medium text-indigo-700 dark:text-indigo-400 hover:underline whitespace-nowrap"
                  >
                    View plans
                  </button>
                  <a
                    href={getMyLuLabUrl()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg hover:opacity-90 whitespace-nowrap"
                  >
                    <span>Open MyLuLab</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
            )}

            {/* Quick editorial suggestions */}
            <div className="mt-7 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {QUICK_PROMPTS.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => void executeSearch(suggestion, mode)}
                  className="text-left px-3.5 py-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800/80 hover:border-slate-300 dark:hover:border-slate-700 bg-white/70 dark:bg-slate-900/50 text-sm text-slate-700 dark:text-slate-300 flex items-center justify-between gap-2 transition-colors"
                >
                  <span className="truncate">{suggestion}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                </button>
              ))}
            </div>

            {/* Quiet plan metadata footer line */}
            <div className="mt-8 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
              <span>{planInfo.name}</span>
              {profile?.plusGrantedByAdmin && profile.subscriptionPlan === 'free' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Admin Plus access</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>Ad-free</span>
              <span aria-hidden="true">·</span>
              <span>History sync {searchHistorySyncAllowed ? 'on' : 'off'}</span>
              {gpassDiscount && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>GPass {gpassDiscount.tier}</span>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Results View */}
      {hasResultsView && (
        <div>
          {/* Top Inline Search Bar */}
          <form onSubmit={handleFormSubmit} className="mb-5">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex-1 min-w-[260px] flex items-center gap-2.5 px-3.5 py-2.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl focus-within:ring-2 focus-within:ring-indigo-600/70 focus-within:border-transparent">
                <Search className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                <input
                  type="text"
                  value={queryInput}
                  onChange={(e) => setQueryInput(e.target.value)}
                  className="flex-1 bg-transparent text-sm text-slate-900 dark:text-slate-100 focus:outline-none min-w-0"
                  aria-label="Refine search query"
                />
                {queryInput && (
                  <button
                    type="button"
                    onClick={() => setQueryInput('')}
                    className="p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    aria-label="Clear search box"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
                <button
                  type="button"
                  onClick={() => handleModeSwitch('web')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap transition-colors ${
                    mode === 'web'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Web</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleModeSwitch('ai')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap transition-colors ${
                    mode === 'ai'
                      ? 'bg-white dark:bg-slate-800 text-indigo-800 dark:text-indigo-300 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {planInfo.aiModeIncluded ? (
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>AI Mode</span>
                </button>
              </div>

              {planInfo.studioFilters && mode === 'web' && (
                <button
                  type="button"
                  onClick={() => setShowFilters((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl border transition-colors whitespace-nowrap ${
                    showFilters
                      ? 'border-indigo-600 text-indigo-700 dark:text-indigo-300 bg-indigo-50/70 dark:bg-indigo-950/40'
                      : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Studio filters</span>
                </button>
              )}

              <button
                type="submit"
                disabled={loading || !queryInput.trim()}
                className="px-4 py-2 text-xs font-medium bg-indigo-700 hover:bg-indigo-800 dark:bg-indigo-600 dark:hover:bg-indigo-500 text-white rounded-xl transition-colors disabled:opacity-50 whitespace-nowrap"
              >
                Search
              </button>
            </div>

            {/* Studio Advanced Workspace Filters */}
            {planInfo.studioFilters && mode === 'web' && showFilters && (
              <div className="mt-3 p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl flex flex-wrap items-end gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Content focus
                  </label>
                  <select
                    value={filters.contentType}
                    onChange={(e) =>
                      setFilters((prev) => ({
                        ...prev,
                        contentType: e.target.value as SearchFilters['contentType'],
                      }))
                    }
                    className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  >
                    <option value="all">All content</option>
                    <option value="docs">Documentation</option>
                    <option value="code">Code &amp; engineering</option>
                    <option value="research">Research papers</option>
                    <option value="news">News &amp; briefings</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Time window
                  </label>
                  <select
                    value={filters.timeRange}
                    onChange={(e) =>
                      setFilters((prev) => ({
                        ...prev,
                        timeRange: e.target.value as SearchFilters['timeRange'],
                      }))
                    }
                    className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  >
                    <option value="any">Any time</option>
                    <option value="day">Past 24 hours</option>
                    <option value="week">Past week</option>
                    <option value="month">Past month</option>
                    <option value="year">Past year</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Prioritize domain
                  </label>
                  <input
                    type="text"
                    value={filters.siteFilter}
                    onChange={(e) =>
                      setFilters((prev) => ({ ...prev, siteFilter: e.target.value }))
                    }
                    placeholder="e.g. mozilla.org"
                    className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                  />
                </div>

                <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 py-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={filters.deepArchive}
                    onChange={(e) =>
                      setFilters((prev) => ({ ...prev, deepArchive: e.target.checked }))
                    }
                    className="rounded border-slate-300 text-indigo-700 focus:ring-indigo-600"
                  />
                  <span>Deep archive ranking</span>
                </label>

                <button
                  type="button"
                  onClick={() => void executeSearch(queryInput || activeQuery, 'web', { overrideFilters: filters })}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg hover:opacity-90"
                >
                  <Filter className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Apply</span>
                </button>
              </div>
            )}
          </form>

          {/* Quiet upgrade notice when Core user clicks AI Mode from results */}
          {showAiUpgradeNotice && !planInfo.aiModeIncluded && (
            <div className="mb-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-slate-700 dark:text-slate-300">
                <strong className="font-semibold text-slate-900 dark:text-slate-100">
                  AI Mode requires Luna Lab Plus.
                </strong>{' '}
                Your ad-free web results are shown below.
              </p>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={onOpenPlans}
                  className="text-xs font-medium text-indigo-700 dark:text-indigo-400 hover:underline"
                >
                  Compare plans
                </button>
                <a
                  href={getMyLuLabUrl()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-medium text-slate-900 dark:text-slate-100 underline underline-offset-2"
                >
                  Open MyLuLab
                </a>
              </div>
            </div>
          )}

          {/* Static host / API unavailable notice */}
          {staticNotice && (
            <div
              role="status"
              className="mb-6 bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 rounded-xl p-5"
            >
              <h2 className="text-sm font-semibold text-amber-950 dark:text-amber-200">
                Live search backend not connected
              </h2>
              <p className="text-sm text-amber-900/90 dark:text-amber-100/80 mt-1 leading-relaxed max-w-2xl">
                {staticNotice} Your MyLuLab profile, search history, saved answers, and settings remain fully available.
              </p>
            </div>
          )}

          {/* Error state */}
          {errorMsg && (
            <div
              role="alert"
              className="mb-6 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-xl p-4 text-sm text-red-800 dark:text-red-300"
            >
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Primary Results / AI Column */}
            <div className={crossServiceAllowed ? 'lg:col-span-8' : 'lg:col-span-9'}>
              {mode === 'web' && (
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-4 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                    <span>
                      Ad-free web results · {regionLabel} · SafeSearch {settings.safeSearch}
                    </span>
                    {!loading && webResults.length > 0 && (
                      <span className="font-mono tabular-nums">
                        {webResults.length} results
                      </span>
                    )}
                  </div>

                  {loading ? (
                    <div className="space-y-6">
                      {[1, 2, 3, 4].map((n) => (
                        <div key={n} className="animate-pulse space-y-2">
                          <div className="h-3 w-40 bg-slate-200 dark:bg-slate-800 rounded" />
                          <div className="h-5 w-3/4 bg-slate-200 dark:bg-slate-800 rounded" />
                          <div className="h-4 w-full bg-slate-100 dark:bg-slate-800/60 rounded" />
                        </div>
                      ))}
                    </div>
                  ) : webResults.length > 0 ? (
                    <div className={isCompact ? 'space-y-4' : 'space-y-6'}>
                      {webResults.map((result) => {
                        const pinKey = `web:${result.url}`;
                        const isPinned = pinnedKeys.has(pinKey);
                        return (
                          <article key={result.url} className="group">
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mb-1">
                                  <span className="font-medium text-slate-700 dark:text-slate-300">
                                    {result.domain}
                                  </span>
                                  {result.category && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span>{result.category}</span>
                                    </>
                                  )}
                                  {result.publishedLabel && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span className="tabular-nums">{result.publishedLabel}</span>
                                    </>
                                  )}
                                </div>
                                <a
                                  href={result.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-baseline gap-1.5 text-[18px] font-medium leading-snug text-indigo-800 dark:text-indigo-400 group-hover:underline underline-offset-2"
                                >
                                  <span>{result.title}</span>
                                </a>
                                <p
                                  className={`text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-[68ch] ${
                                    isCompact ? 'mt-0.5 line-clamp-2' : 'mt-1.5'
                                  }`}
                                >
                                  {result.snippet}
                                </p>
                              </div>

                              {planInfo.savedCollections && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSaveDialog({
                                      key: pinKey,
                                      title: result.title,
                                      query: activeQuery,
                                      mode: 'web',
                                      summary: result.snippet,
                                      sourceUrl: result.url,
                                      sourceDomain: result.domain,
                                    })
                                  }
                                  className="p-2 rounded-lg text-slate-400 hover:text-indigo-700 dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
                                  aria-label={isPinned ? 'Saved result' : 'Save result'}
                                  title="Save to collection"
                                >
                                  {isPinned ? (
                                    <BookmarkCheck className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
                                  ) : (
                                    <Bookmark className="w-4 h-4" />
                                  )}
                                </button>
                              )}
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  ) : (
                    !staticNotice &&
                    !errorMsg && (
                      <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                        No results matched your query. Try broadening your keywords or adjusting region settings.
                      </div>
                    )
                  )}

                  {/* Related Queries */}
                  {!loading && relatedQueries.length > 0 && (
                    <div className="mt-10 pt-6 border-t border-slate-200 dark:border-slate-800">
                      <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
                        Related searches
                      </h2>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {relatedQueries.map((rq) => (
                          <button
                            key={rq}
                            type="button"
                            onClick={() => void executeSearch(rq, 'web')}
                            className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 text-left text-sm text-slate-700 dark:text-slate-300 transition-colors"
                          >
                            <span className="truncate">{rq}</span>
                            <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* AI Mode View */}
              {mode === 'ai' && (
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                    <span>AI Mode · Grounded web synthesis · Ad-free</span>
                    <span>{planInfo.name}</span>
                  </div>

                  {aiTurns.map((turn) => {
                    if (turn.role === 'user') {
                      return (
                        <div key={turn.id} className="pt-2">
                          <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-50">
                            {turn.text}
                          </h2>
                        </div>
                      );
                    }
                    const pinKey = `ai:${turn.id}`;
                    const isPinned = pinnedKeys.has(pinKey);
                    return (
                      <div
                        key={turn.id}
                        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6"
                      >
                        <SafeMarkdown content={turn.text} />

                        {/* Cited Sources */}
                        {turn.sources && turn.sources.length > 0 && (
                          <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800">
                            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2.5">
                              Sources
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {turn.sources.slice(0, 6).map((src: AiSource) => (
                                <a
                                  key={src.url}
                                  href={src.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="flex flex-col px-3 py-2 rounded-lg border border-slate-200/80 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors min-w-0"
                                >
                                  <span className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                                    {src.title}
                                  </span>
                                  <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                    {src.domain}
                                  </span>
                                </a>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Actions row */}
                        <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                          {planInfo.savedCollections ? (
                            <button
                              type="button"
                              onClick={() =>
                                setSaveDialog({
                                  key: pinKey,
                                  title: turn.query || activeQuery,
                                  query: turn.query || activeQuery,
                                  mode: 'ai',
                                  summary: turn.text,
                                  sourceUrl: turn.sources?.[0]?.url,
                                  sourceDomain: turn.sources?.[0]?.domain,
                                })
                              }
                              className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-700 dark:text-indigo-400 hover:underline"
                            >
                              {isPinned ? (
                                <BookmarkCheck className="w-4 h-4" />
                              ) : (
                                <Bookmark className="w-4 h-4" />
                              )}
                              <span>{isPinned ? 'Saved to collection' : 'Save answer'}</span>
                            </button>
                          ) : (
                            <span />
                          )}
                          <span className="text-xs text-slate-400 dark:text-slate-500">
                            Verify important facts with cited sources
                          </span>
                        </div>

                        {/* Follow-up suggestions */}
                        {turn.followUps && turn.followUps.length > 0 && (
                          <div className="mt-4 flex flex-col gap-1.5">
                            {turn.followUps.map((f) => (
                              <button
                                key={f}
                                type="button"
                                onClick={() => void executeSearch(f, 'ai', { isFollowUp: true })}
                                className="text-left text-xs text-slate-600 dark:text-slate-400 hover:text-indigo-700 dark:hover:text-indigo-400 inline-flex items-center gap-1.5 py-1 transition-colors"
                              >
                                <ArrowRight className="w-3 h-3 shrink-0" aria-hidden="true" />
                                <span>{f}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {loading && (
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 animate-pulse space-y-3">
                      <div className="h-4 w-2/3 bg-slate-200 dark:bg-slate-800 rounded" />
                      <div className="h-4 w-full bg-slate-100 dark:bg-slate-800/60 rounded" />
                      <div className="h-4 w-5/6 bg-slate-100 dark:bg-slate-800/60 rounded" />
                    </div>
                  )}

                  {/* Follow-up question bar */}
                  {!staticNotice && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!followUpInput.trim()) return;
                        void executeSearch(followUpInput, 'ai', { isFollowUp: true });
                      }}
                      className="flex items-center gap-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl p-2 focus-within:ring-2 focus-within:ring-indigo-600/70 focus-within:border-transparent"
                    >
                      <input
                        type="text"
                        value={followUpInput}
                        onChange={(e) => setFollowUpInput(e.target.value)}
                        placeholder="Ask a follow-up question…"
                        className="flex-1 bg-transparent px-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none min-w-0"
                        aria-label="Follow-up question"
                      />
                      <button
                        type="submit"
                        disabled={loading || !followUpInput.trim()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-indigo-700 hover:bg-indigo-800 dark:bg-indigo-600 dark:hover:bg-indigo-500 text-white rounded-lg disabled:opacity-50"
                      >
                        <Send className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Ask</span>
                      </button>
                    </form>
                  )}
                </div>
              )}
            </div>

            {/* Right Rail: Cross-service search (Plus/Studio/Family) & Plan context */}
            <aside className={`${crossServiceAllowed ? 'lg:col-span-4' : 'lg:col-span-3'} space-y-6`}>
              {crossServiceAllowed && (
                <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Connected Luna Lab apps
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                    Cross-service discovery is enabled in your MyLuLab privacy settings.
                  </p>
                  {connectedCrossApps.length > 0 ? (
                    <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
                      {connectedCrossApps.map((app) => (
                        <li key={app.key} className="py-2.5 first:pt-0 last:pb-0">
                          <a
                            href={getMyLuLabUrl()}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center justify-between gap-2 group"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-slate-800 dark:text-slate-200 group-hover:text-indigo-700 dark:group-hover:text-indigo-400 truncate">
                                {app.label}
                              </p>
                              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                {app.description}
                              </p>
                            </div>
                            <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          </a>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-4 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                      Connect Drive, Mail, Music, Home, or Portal in MyLuLab to surface them alongside your searches.
                    </p>
                  )}
                </section>
              )}

              <section className="border-t lg:border-t-0 lg:border border-slate-200 dark:border-slate-800 lg:bg-white lg:dark:bg-slate-900 lg:rounded-xl pt-5 lg:p-5">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {planInfo.name}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  {planInfo.summary}
                </p>
                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                  <span className="text-slate-500 dark:text-slate-400">
                    History sync: {searchHistorySyncAllowed ? 'Active' : 'Paused'}
                  </span>
                  <button
                    type="button"
                    onClick={onOpenPlans}
                    className="font-medium text-indigo-700 dark:text-indigo-400 hover:underline"
                  >
                    View perks
                  </button>
                </div>
              </section>
            </aside>
          </div>
        </div>
      )}

      {/* Save Answer / Collection Dialog */}
      {saveDialog && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/40 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="save-dialog-title"
        >
          <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 mb-4">
              <h2 id="save-dialog-title" className="text-base font-semibold text-slate-900 dark:text-slate-50">
                Save to collection
              </h2>
              <button
                type="button"
                onClick={() => setSaveDialog(null)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                aria-label="Close save dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200 line-clamp-2 mb-4">
              {saveDialog.title}
            </p>
            <label
              htmlFor="collection-name"
              className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
            >
              Collection name
            </label>
            <input
              id="collection-name"
              type="text"
              maxLength={60}
              value={saveCollection}
              onChange={(e) => setSaveCollection(e.target.value)}
              placeholder="Research, Reading list, Work..."
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-600"
            />
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setSaveDialog(null)}
                className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingPin}
                onClick={() => void handleConfirmSavePin()}
                className="px-4 py-2 text-xs font-medium bg-indigo-700 hover:bg-indigo-800 dark:bg-indigo-600 dark:hover:bg-indigo-500 text-white rounded-lg disabled:opacity-60"
              >
                {savingPin ? 'Saving…' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
