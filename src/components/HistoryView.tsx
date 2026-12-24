import { useEffect, useState } from 'react';
import { Clock, Download, ExternalLink, Search, Trash2 } from 'lucide-react';
import { useMyLuLab } from '../context/MyLuLabContext';
import {
  clearSearchHistory,
  deleteSearchHistoryEntry,
  formatRelativeDate,
  loadSearchHistory,
} from '../lib/searchData';
import { getMyLuLabUrl } from '../lib/plans';
import type { SearchHistoryEntry, SearchMode } from '../types/luna';

interface HistoryViewProps {
  onRerunQuery: (text: string, mode: SearchMode) => void;
}

export function HistoryView({ onRerunQuery }: HistoryViewProps) {
  const { user, planInfo, searchHistorySyncAllowed, privateInfo, searchService } = useMyLuLab();
  const [entries, setEntries] = useState<SearchHistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterText, setFilterText] = useState('');

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    setLoading(true);
    void loadSearchHistory(user.uid)
      .then((rows) => {
        if (!cancelled) setEntries(rows);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  const filtered = entries.filter((entry) =>
    entry.query.toLowerCase().includes(filterText.trim().toLowerCase())
  );

  const handleDeleteOne = async (id: string) => {
    if (!user) return;
    await deleteSearchHistoryEntry(user.uid, id);
    setEntries((prev) => prev.filter((e) => e.id !== id));
  };

  const handleClearAll = async () => {
    if (!user || entries.length === 0) return;
    await clearSearchHistory(
      user.uid,
      entries.map((e) => e.id)
    );
    setEntries([]);
  };

  const handleExport = (format: 'json' | 'csv') => {
    if (!planInfo.historyExport || entries.length === 0) return;
    let content = '';
    let mime = 'application/json';
    if (format === 'json') {
      content = JSON.stringify(
        entries.map((e) => ({
          query: e.query,
          mode: e.mode,
          region: e.region || 'global',
          memberLabel: e.memberLabel || null,
          createdAt: formatRelativeDate(e.createdAt),
        })),
        null,
        2
      );
    } else {
      mime = 'text/csv';
      const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
      content = [
        'query,mode,region,member,when',
        ...entries.map((e) =>
          [
            esc(e.query),
            esc(e.mode),
            esc(e.region || 'global'),
            esc(e.memberLabel || ''),
            esc(formatRelativeDate(e.createdAt)),
          ].join(',')
        ),
      ].join('\n');
    }
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `luna-lab-search-history.${format}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            Search history
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Controlled by your MyLuLab privacy and connected service sync settings.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {planInfo.historyExport && entries.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => handleExport('csv')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </button>
              <button
                type="button"
                onClick={() => handleExport('json')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export JSON</span>
              </button>
            </>
          )}
          {entries.length > 0 && (
            <button
              type="button"
              onClick={() => void handleClearAll()}
              className="px-3 py-1.5 text-xs font-medium text-red-700 dark:text-red-400 border border-red-200 dark:border-red-900/60 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40"
            >
              Clear all
            </button>
          )}
        </div>
      </div>

      {/* Privacy Sync Status Notice */}
      <div className="mt-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-300">
        <div className="leading-relaxed">
          <span className="font-semibold text-slate-900 dark:text-slate-100">
            History sync is {searchHistorySyncAllowed ? 'active' : 'paused'}.
          </span>{' '}
          Privacy toggle ({privateInfo?.searchHistorySync ? 'on' : 'off'}) · Service data sync (
          {searchService?.syncData ? 'on' : 'off'}).
        </div>
        <a
          href={getMyLuLabUrl()}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 font-medium text-indigo-700 dark:text-indigo-400 hover:underline whitespace-nowrap"
        >
          <span>Change in MyLuLab</span>
          <ExternalLink className="w-3 h-3" />
        </a>
      </div>

      {entries.length > 0 && (
        <div className="mt-5 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            type="text"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Filter recent searches…"
            className="w-full sm:w-80 pl-9 pr-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-600"
          />
        </div>
      )}

      {loading ? (
        <div className="mt-6 space-y-2.5">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-12 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="py-16 text-center">
          <Clock className="w-8 h-8 text-slate-300 dark:text-slate-700 mx-auto mb-3" />
          <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
            No synced searches yet
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {searchHistorySyncAllowed
              ? 'Your searches will appear here after you run a query.'
              : 'Enable Search History Sync and Data Sync in MyLuLab to keep queries synced.'}
          </p>
        </div>
      ) : (
        <ul className="mt-5 divide-y divide-slate-200 dark:divide-slate-800 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          {filtered.map((entry) => (
            <li
              key={entry.id}
              className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
            >
              <button
                type="button"
                onClick={() => onRerunQuery(entry.query, entry.mode)}
                className="flex-1 min-w-0 text-left"
              >
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                  {entry.query}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                  {entry.mode === 'ai' ? 'AI Mode' : 'Web'}
                  {entry.memberLabel ? ` · ${entry.memberLabel}` : ''}
                  {entry.region ? ` · ${entry.region.toUpperCase()}` : ''} ·{' '}
                  {formatRelativeDate(entry.createdAt)}
                </p>
              </button>
              <button
                type="button"
                onClick={() => void handleDeleteOne(entry.id)}
                className="p-2 rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 shrink-0"
                aria-label={`Delete "${entry.query}" from history`}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
