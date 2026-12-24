import { ArrowRight, X } from 'lucide-react';
import { useState } from 'react';
import { useMyLuLab } from '../context/MyLuLabContext';
import { getMyLuLabUrl } from '../lib/plans';

export function LegacyBanner({ onOpenPlans }: { onOpenPlans: () => void }) {
  const { hasLegacyNeedsUpdate, hasLegacyGPremium, gpassDiscount } = useMyLuLab();
  const [dismissed, setDismissed] = useState(false);

  if (!hasLegacyNeedsUpdate || dismissed) {
    return null;
  }

  return (
    <div className="bg-amber-50/90 dark:bg-amber-950/35 border-b border-amber-200/80 dark:border-amber-900/60">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-[13px] text-amber-950 dark:text-amber-100">
        <div className="flex flex-wrap items-center gap-2 leading-relaxed">
          <span className="font-medium">Update to Luna Lab Media:</span>
          <span>
            Your linked madebyG / GNet account needs a quick update.
            {hasLegacyGPremium && ' Because you had gnet-gpremium, we recommend Luna Lab Plus.'}
            {gpassDiscount && ` GPass perk active (${gpassDiscount.tier}: ${gpassDiscount.label}).`}
          </span>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenPlans}
            className="inline-flex items-center gap-1 font-medium text-amber-900 dark:text-amber-200 underline underline-offset-2 hover:opacity-80 whitespace-nowrap"
          >
            <span>Compare plans</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <a
            href={getMyLuLabUrl()}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-amber-900 dark:text-amber-200 hover:underline whitespace-nowrap"
          >
            Update in MyLuLab
          </a>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            className="p-1 text-amber-800/70 dark:text-amber-300/70 hover:text-amber-950 dark:hover:text-amber-100"
            aria-label="Dismiss migration notice"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
