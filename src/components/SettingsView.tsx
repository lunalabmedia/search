import { useState } from 'react';
import { Check, ExternalLink, Lock, Plus, X } from 'lucide-react';
import { useMyLuLab } from '../context/MyLuLabContext';
import { getMyLuLabUrl, REGION_OPTIONS } from '../lib/plans';
import type { SafeSearchLevel, SearchMode, SearchRegion, ThemeOverride } from '../types/luna';

export function SettingsView() {
  const {
    profile,
    privateInfo,
    searchService,
    settings,
    effectivePlan,
    planInfo,
    hasLegacyGLabs,
    updateSettings,
  } = useMyLuLab();

  const [savedNotice, setSavedNotice] = useState(false);
  const [newMemberName, setNewMemberName] = useState('');

  const persist = async (patch: Parameters<typeof updateSettings>[0]) => {
    await updateSettings(patch);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1800);
  };

  const canUseBeta = planInfo.experimentalAccess || hasLegacyGLabs;
  const members = settings.familyMembers?.length ? settings.familyMembers : ['Primary'];

  const handleAddMember = async () => {
    const clean = newMemberName.trim().slice(0, 64);
    if (!clean || members.length >= 5 || members.includes(clean)) return;
    await persist({ familyMembers: [...members, clean] });
    setNewMemberName('');
  };

  const handleRemoveMember = async (name: string) => {
    if (members.length <= 1) return;
    const next = members.filter((m) => m !== name);
    await persist({
      familyMembers: next,
      activeFamilyMember: settings.activeFamilyMember === name ? next[0] : settings.activeFamilyMember,
    });
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3 pb-6 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            Search settings
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Preferences are saved to your MyLuLab account across devices.
          </p>
        </div>
        {savedNotice && (
          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
            <Check className="w-3.5 h-3.5" />
            Saved
          </span>
        )}
      </div>

      {/* Core Search Controls */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Search defaults
        </h2>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">SafeSearch</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Filter explicit content from web results and AI summaries.
            </p>
          </div>
          <div className="inline-flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800">
            {(['strict', 'moderate', 'off'] as SafeSearchLevel[]).map((level) => (
              <button
                key={level}
                type="button"
                onClick={() => void persist({ safeSearch: level })}
                className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors ${
                  settings.safeSearch === level
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {level}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-slate-100 dark:border-slate-800">
          <div>
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">Default mode</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {planInfo.aiModeIncluded
                ? 'Choose whether new searches open in Web or AI Mode.'
                : 'AI Mode requires Luna Lab Plus or higher.'}
            </p>
          </div>
          <div className="inline-flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800">
            {(['web', 'ai'] as SearchMode[]).map((m) => {
              const locked = m === 'ai' && !planInfo.aiModeIncluded;
              return (
                <button
                  key={m}
                  type="button"
                  disabled={locked}
                  onClick={() => void persist({ defaultMode: m })}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md transition-colors disabled:opacity-50 ${
                    settings.defaultMode === m && !locked
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {locked && <Lock className="w-3 h-3" />}
                  <span>{m === 'web' ? 'Web' : 'AI Mode'}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-slate-100 dark:border-slate-800">
          <div>
            <label htmlFor="region-select" className="text-sm font-medium text-slate-800 dark:text-slate-200">
              Search region
            </label>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Tailor regional relevance while staying ad-free.
            </p>
          </div>
          <select
            id="region-select"
            value={settings.region}
            onChange={(e) => void persist({ region: e.target.value as SearchRegion })}
            className="px-3 py-2 text-xs font-medium bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
          >
            {REGION_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-slate-100 dark:border-slate-800">
          <div>
            <label htmlFor="theme-select" className="text-sm font-medium text-slate-800 dark:text-slate-200">
              Appearance override
            </label>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Currently syncing <span className="capitalize">{profile?.theme || 'system'}</span> from MyLuLab.
            </p>
          </div>
          <select
            id="theme-select"
            value={settings.themeOverride}
            onChange={(e) => void persist({ themeOverride: e.target.value as ThemeOverride })}
            className="px-3 py-2 text-xs font-medium bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
          >
            <option value="sync">Sync with MyLuLab</option>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
            <option value="system">System</option>
          </select>
        </div>
      </section>

      {/* Family Profiles (LuLab Family) */}
      {effectivePlan === 'family' && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Family profiles ({members.length}/5)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Label household searches separately under your LuLab Family plan.
            </p>
          </div>

          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {members.map((member) => (
              <li key={member} className="flex items-center justify-between py-2.5 text-sm">
                <span className="text-slate-800 dark:text-slate-200">{member}</span>
                {members.length > 1 && (
                  <button
                    type="button"
                    onClick={() => void handleRemoveMember(member)}
                    className="p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400"
                    aria-label={`Remove ${member}`}
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </li>
            ))}
          </ul>

          {members.length < 5 && (
            <div className="flex items-center gap-2 pt-2">
              <input
                type="text"
                maxLength={64}
                value={newMemberName}
                onChange={(e) => setNewMemberName(e.target.value)}
                placeholder="Add member name…"
                className="flex-1 px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
              <button
                type="button"
                onClick={() => void handleAddMember()}
                className="inline-flex items-center gap-1 px-3.5 py-2 text-xs font-medium bg-indigo-700 hover:bg-indigo-800 text-white rounded-lg"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>
          )}
        </section>
      )}

      {/* Experimental Beta Tools (Studio or legacy gnet-glabs) */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Experimental features
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {canUseBeta
                ? hasLegacyGLabs
                  ? 'Unlocked via your linked gnet-glabs account.'
                  : 'Unlocked via LuLab Studio early access.'
                : 'Available on LuLab Studio or legacy gnet-glabs accounts.'}
            </p>
          </div>
          {!canUseBeta && <Lock className="w-4 h-4 text-slate-400 shrink-0" />}
        </div>

        <div className="space-y-3 pt-2">
          {[
            {
              key: 'betaCompactLayout' as const,
              label: 'Compact results density',
              description: 'Show tighter spacing and shorter two-line snippets.',
              value: Boolean(settings.betaCompactLayout),
            },
            {
              key: 'betaInstantPreviews' as const,
              label: 'Instant answer previews',
              description: 'Surface quick structured hints while exploring web results.',
              value: Boolean(settings.betaInstantPreviews),
            },
            {
              key: 'betaDeepArchive' as const,
              label: 'Deep archive ranking',
              description: 'Prioritize primary documentation and technical reference sources.',
              value: Boolean(settings.betaDeepArchive),
            },
          ].map((item) => (
            <label
              key={item.key}
              className={`flex items-start justify-between gap-4 py-2 ${
                canUseBeta ? 'cursor-pointer' : 'opacity-50 cursor-not-allowed'
              }`}
            >
              <div>
                <p className="text-sm font-medium text-slate-800 dark:text-slate-200">{item.label}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{item.description}</p>
              </div>
              <input
                type="checkbox"
                disabled={!canUseBeta}
                checked={item.value}
                onChange={(e) => void persist({ [item.key]: e.target.checked })}
                className="mt-1 h-4 w-4 rounded border-slate-300 text-indigo-700 focus:ring-indigo-600"
              />
            </label>
          ))}
        </div>
      </section>

      {/* Read-only MyLuLab Privacy Mirror */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            MyLuLab privacy &amp; service controls
          </h2>
          <a
            href={getMyLuLabUrl()}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-medium text-indigo-700 dark:text-indigo-400 hover:underline"
          >
            <span>Open MyLuLab</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
          <div className="py-2.5 flex items-center justify-between">
            <span className="text-slate-700 dark:text-slate-300">Search history sync</span>
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
              {privateInfo?.searchHistorySync ? 'Enabled' : 'Disabled'}
            </span>
          </div>
          <div className="py-2.5 flex items-center justify-between">
            <span className="text-slate-700 dark:text-slate-300">Cross-service recommendations</span>
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
              {privateInfo?.crossServiceRecs === false ? 'Disabled' : 'Enabled'}
            </span>
          </div>
          <div className="py-2.5 flex items-center justify-between">
            <span className="text-slate-700 dark:text-slate-300">Luna Lab Search service status</span>
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
              {searchService?.enabled === false ? 'Paused' : 'Active'}
            </span>
          </div>
          <div className="py-2.5 flex items-center justify-between">
            <span className="text-slate-700 dark:text-slate-300">Connected service data sync</span>
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
              {searchService?.syncData ? 'Enabled' : 'Disabled'}
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}
