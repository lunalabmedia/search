import { useEffect, useMemo, useState } from 'react';
import { Bookmark, Check, Copy, ExternalLink, Trash2 } from 'lucide-react';
import { useMyLuLab } from '../context/MyLuLabContext';
import { deleteSavedAnswer, formatRelativeDate, loadSavedAnswers } from '../lib/searchData';
import { getMyLuLabUrl } from '../lib/plans';
import { SafeMarkdown } from './SafeMarkdown';
import type { SavedAnswer } from '../types/luna';

export function SavedView({ onOpenPlans }: { onOpenPlans: () => void }) {
  const { user, planInfo } = useMyLuLab();
  const [items, setItems] = useState<SavedAnswer[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCollection, setSelectedCollection] = useState('All');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (!user || !planInfo.savedCollections) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    void loadSavedAnswers(user.uid)
      .then((rows) => {
        if (!cancelled) setItems(rows);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user, planInfo.savedCollections]);

  const collections = useMemo(() => {
    const names = new Set<string>(['All']);
    for (const item of items) {
      names.add(item.collection || 'General');
    }
    return Array.from(names);
  }, [items]);

  const filtered = useMemo(() => {
    if (selectedCollection === 'All') return items;
    return items.filter((item) => (item.collection || 'General') === selectedCollection);
  }, [items, selectedCollection]);

  const handleDelete = async (id: string) => {
    if (!user) return;
    await deleteSavedAnswer(user.uid, id);
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleCopy = async (item: SavedAnswer) => {
    try {
      await navigator.clipboard.writeText(`${item.title}\n\n${item.summary}`);
      setCopiedId(item.id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard unavailable in restricted contexts
    }
  };

  if (!planInfo.savedCollections) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8">
          <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center mb-4">
            <Bookmark className="w-5 h-5 text-slate-600 dark:text-slate-300" />
          </div>
          <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-slate-50">
            Saved answers &amp; collections
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-2 leading-relaxed max-w-xl">
            Pin web results and AI Mode answers into organized collections with{' '}
            <strong className="font-medium text-slate-900 dark:text-slate-200">Luna Lab Plus</strong>,{' '}
            <strong className="font-medium text-slate-900 dark:text-slate-200">LuLab Studio</strong>, or{' '}
            <strong className="font-medium text-slate-900 dark:text-slate-200">LuLab Family</strong>.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onOpenPlans}
              className="px-4 py-2 text-sm font-medium bg-indigo-700 hover:bg-indigo-800 dark:bg-indigo-600 dark:hover:bg-indigo-500 text-white rounded-lg transition-colors"
            >
              Compare plans
            </button>
            <a
              href={getMyLuLabUrl()}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <span>Manage in MyLuLab</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            Saved answers
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Pinned web results and AI summaries synced to your MyLuLab account.
          </p>
        </div>
        <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
          {filtered.length} saved
        </span>
      </div>

      {collections.length > 1 && (
        <div className="flex flex-wrap items-center gap-1.5 my-6">
          {collections.map((name) => {
            const active = selectedCollection === name;
            return (
              <button
                key={name}
                type="button"
                onClick={() => setSelectedCollection(name)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                  active
                    ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                    : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {name}
              </button>
            );
          })}
        </div>
      )}

      {loading ? (
        <div className="space-y-4 mt-6">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-28 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="py-16 text-center">
          <Bookmark className="w-8 h-8 text-slate-300 dark:text-slate-700 mx-auto mb-3" />
          <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
            No saved answers yet
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Click the bookmark icon on any web result or AI answer to save it here.
          </p>
        </div>
      ) : (
        <div className="space-y-5 mt-6">
          {filtered.map((item) => (
            <article
              key={item.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mb-1.5">
                    <span>{item.collection}</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.mode === 'ai' ? 'AI Mode' : 'Web'}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{formatRelativeDate(item.createdAt)}</span>
                  </div>
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">
                    {item.title}
                  </h2>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleCopy(item)}
                    className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    aria-label="Copy summary"
                  >
                    {copiedId === item.id ? (
                      <Check className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(item.id)}
                    className="p-2 rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                    aria-label="Delete saved answer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="mt-3 text-sm text-slate-700 dark:text-slate-300">
                <SafeMarkdown content={item.summary} />
              </div>

              {item.sourceUrl && (
                <a
                  href={item.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-indigo-700 dark:text-indigo-400 hover:underline"
                >
                  <span>{item.sourceDomain || item.sourceUrl}</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
