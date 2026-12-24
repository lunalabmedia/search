import { useState } from 'react';
import { Check, ExternalLink, Lock, Minus } from 'lucide-react';
import { useMyLuLab } from '../context/MyLuLabContext';
import { getMyLuLabUrl, PLAN_DEFINITIONS, PLAN_ORDER } from '../lib/plans';

export function PlansView() {
  const {
    profile,
    effectivePlan,
    hasLegacyGPremium,
    hasLegacyGLabs,
    gpassDiscount,
    activateEligiblePlus,
  } = useMyLuLab();
  const [switching, setSwitching] = useState(false);

  const canSwitchDirectly =
    profile?.subscriptionPlan === 'free' &&
    (profile?.canSwitchToPlus === true || profile?.plusGrantedByAdmin === true);

  const handleSwitch = async () => {
    setSwitching(true);
    try {
      await activateEligiblePlus();
    } finally {
      setSwitching(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10">
      <div className="max-w-2xl pb-8">
        <h1 className="font-display text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
          Plans &amp; perks
        </h1>
        <p className="text-sm sm:text-[15px] text-slate-600 dark:text-slate-400 mt-2 leading-relaxed">
          Your Luna Lab Search perks are synced from your unified MyLuLab membership. Plan switches stay locked unless enabled for your account in MyLuLab.
        </p>
      </div>

      {/* Legacy & Admin Grants Summary */}
      {(gpassDiscount || hasLegacyGPremium || hasLegacyGLabs || (profile?.plusGrantedByAdmin && profile.subscriptionPlan === 'free')) && (
        <div className="mb-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-2.5 text-sm">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Account entitlements &amp; legacy perks
          </h2>
          {profile?.plusGrantedByAdmin && profile.subscriptionPlan === 'free' && (
            <p className="text-slate-700 dark:text-slate-300">
              Admin-granted Luna Lab Plus access is active on your account, unlocking AI Mode and Plus perks.
            </p>
          )}
          {hasLegacyGPremium && (
            <p className="text-slate-700 dark:text-slate-300">
              Linked <span className="font-mono text-xs">gnet-gpremium</span> account detected — we recommend{' '}
              <strong className="font-medium text-slate-900 dark:text-slate-100">Luna Lab Plus</strong> for your migration.
            </p>
          )}
          {gpassDiscount && (
            <p className="text-slate-700 dark:text-slate-300">
              GPass discount tier (<span className="font-mono text-xs">{gpassDiscount.tier}</span>):{' '}
              <strong className="font-medium text-slate-900 dark:text-slate-100">{gpassDiscount.label}</strong>.
            </p>
          )}
          {hasLegacyGLabs && (
            <p className="text-slate-700 dark:text-slate-300">
              Linked <span className="font-mono text-xs">gnet-glabs</span> access grants experimental beta toggles in Search settings.
            </p>
          )}
        </div>
      )}

      {/* Plan Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
        {PLAN_ORDER.map((planId) => {
          const plan = PLAN_DEFINITIONS[planId];
          const isCurrent = effectivePlan === planId;
          const isRecommendedLegacy = hasLegacyGPremium && planId === 'plus' && !isCurrent;

          return (
            <div
              key={plan.id}
              className={`flex flex-col justify-between bg-white dark:bg-slate-900 rounded-2xl p-6 border ${
                isCurrent
                  ? 'border-indigo-700 dark:border-indigo-500'
                  : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {plan.tierLabel}
                  {isCurrent ? ' · Current plan' : isRecommendedLegacy ? ' · Recommended' : ''}
                </p>
                <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-50 mt-1">
                  {plan.name}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{plan.audience}</p>

                <ul className="mt-5 space-y-2.5 text-[13px] text-slate-700 dark:text-slate-300 leading-snug">
                  {plan.perks.map((perk) => (
                    <li key={perk} className="flex items-start gap-2">
                      <Check
                        className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <span>{perk}</span>
                    </li>
                  ))}
                  {!plan.aiModeIncluded && (
                    <li className="flex items-start gap-2 text-slate-500 dark:text-slate-400">
                      <Minus className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>AI Mode not included</span>
                    </li>
                  )}
                </ul>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800">
                {isCurrent ? (
                  <p className="text-xs font-medium text-indigo-700 dark:text-indigo-400 text-center py-2">
                    Active on your account
                  </p>
                ) : planId === 'plus' && canSwitchDirectly ? (
                  <button
                    type="button"
                    disabled={switching}
                    onClick={() => void handleSwitch()}
                    className="w-full px-4 py-2 text-xs font-medium bg-indigo-700 hover:bg-indigo-800 dark:bg-indigo-600 dark:hover:bg-indigo-500 text-white rounded-lg transition-colors disabled:opacity-60"
                  >
                    {switching ? 'Switching…' : 'Switch to Luna Lab Plus'}
                  </button>
                ) : (
                  <a
                    href={getMyLuLabUrl()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors"
                  >
                    <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Manage in MyLuLab</span>
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </a>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Feature Matrix Table */}
      <div className="mt-10 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-x-auto">
        <table className="w-full text-sm text-left min-w-[640px]">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
              <th className="py-3.5 px-5 font-medium">Capability</th>
              {PLAN_ORDER.map((id) => (
                <th key={id} className="py-3.5 px-4 font-medium text-slate-900 dark:text-slate-100">
                  {PLAN_DEFINITIONS[id].name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs sm:text-sm">
            <tr>
              <td className="py-3 px-5 text-slate-700 dark:text-slate-300">Ad-free web search</td>
              {PLAN_ORDER.map((id) => (
                <td key={id} className="py-3 px-4 text-emerald-700 dark:text-emerald-400 font-medium">
                  Included
                </td>
              ))}
            </tr>
            <tr>
              <td className="py-3 px-5 text-slate-700 dark:text-slate-300">AI Mode synthesis</td>
              {PLAN_ORDER.map((id) => (
                <td key={id} className="py-3 px-4 text-slate-700 dark:text-slate-300">
                  {PLAN_DEFINITIONS[id].aiModeIncluded ? 'Included' : 'Locked'}
                </td>
              ))}
            </tr>
            <tr>
              <td className="py-3 px-5 text-slate-700 dark:text-slate-300">Daily AI allowance</td>
              {PLAN_ORDER.map((id) => (
                <td key={id} className="py-3 px-4 text-slate-600 dark:text-slate-400">
                  {PLAN_DEFINITIONS[id].dailyAiLimit}
                </td>
              ))}
            </tr>
            <tr>
              <td className="py-3 px-5 text-slate-700 dark:text-slate-300">Cross-service search</td>
              {PLAN_ORDER.map((id) => (
                <td key={id} className="py-3 px-4 text-slate-700 dark:text-slate-300">
                  {PLAN_DEFINITIONS[id].crossServiceSearch ? 'Included' : '—'}
                </td>
              ))}
            </tr>
            <tr>
              <td className="py-3 px-5 text-slate-700 dark:text-slate-300">Saved collections</td>
              {PLAN_ORDER.map((id) => (
                <td key={id} className="py-3 px-4 text-slate-700 dark:text-slate-300">
                  {PLAN_DEFINITIONS[id].savedCollections ? 'Included' : '—'}
                </td>
              ))}
            </tr>
            <tr>
              <td className="py-3 px-5 text-slate-700 dark:text-slate-300">Studio filters &amp; history export</td>
              {PLAN_ORDER.map((id) => (
                <td key={id} className="py-3 px-4 text-slate-700 dark:text-slate-300">
                  {PLAN_DEFINITIONS[id].studioFilters ? 'Included' : '—'}
                </td>
              ))}
            </tr>
            <tr>
              <td className="py-3 px-5 text-slate-700 dark:text-slate-300">Member profiles</td>
              {PLAN_ORDER.map((id) => (
                <td key={id} className="py-3 px-4 text-slate-700 dark:text-slate-300 tabular-nums">
                  {PLAN_DEFINITIONS[id].maxMembers}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
