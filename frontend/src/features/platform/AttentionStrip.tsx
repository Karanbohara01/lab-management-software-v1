import type { ComponentType } from 'react';
import { Button } from '@/components/ui/Button';
import { useT, getLocale, LOCALE_TAG } from '@/i18n';
import { FlatPlatformAlertIcon, FlatPlatformTrialIcon } from './PlatformFlatIcons';
import { TRIAL_ENDING_WINDOW_DAYS } from './attention';
import type { UpcomingRenewal } from './types';

function names(renewals: UpcomingRenewal[]): string {
  return new Intl.ListFormat(LOCALE_TAG[getLocale()], { style: 'short', type: 'conjunction' }).format(
    renewals.map((r) => r.organizationName),
  );
}

/**
 * No tone prop: {@link FlatPlatformAlertIcon} and friends are flat multi-colour illustrations with
 * their palette baked into the SVG, so a text-colour class on them does nothing. Severity is
 * carried by the strip's amber edge and the wording instead.
 */
function Concern({
  icon: Icon,
  headline,
  detail,
  actionLabel,
  onAction,
}: {
  icon: ComponentType<{ className?: string }>;
  headline: string;
  detail?: string;
  actionLabel: string;
  onAction: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
      <Icon className="h-5 w-5 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-foreground">{headline}</p>
        {detail && <p className="truncate text-xs text-muted">{detail}</p>}
      </div>
      <Button variant="secondary" size="sm" onClick={onAction}>
        {actionLabel}
      </Button>
    </div>
  );
}

/**
 * What the operator has to deal with today, above everything they might merely want to know.
 *
 * <p>Renders nothing at all when nothing is wrong, rather than an "all clear" tile: a console that
 * is silent when healthy means the presence of this strip is itself the signal. Each concern ends
 * in the action that resolves it — the counts used to sit in the stat row with no way to act on
 * them, so finding the three past-due clinics meant reading every page of the table by hand.
 */
export function AttentionStrip({
  pastDueCount,
  endingTrials,
  onShowPastDue,
  onShowTrials,
}: {
  pastDueCount: number;
  endingTrials: UpcomingRenewal[];
  onShowPastDue: () => void;
  onShowTrials: () => void;
}) {
  const t = useT();
  if (pastDueCount === 0 && endingTrials.length === 0) return null;

  return (
    <section
      aria-label={t('Needs attention')}
      className="mb-5 overflow-hidden rounded-lg border border-warning/35 border-l-4 border-l-warning bg-surface shadow-card"
    >
      <div className="divide-y divide-border">
        {pastDueCount > 0 && (
          <Concern
            icon={FlatPlatformAlertIcon}
            headline={
              pastDueCount === 1
                ? t('1 clinic is past due on its subscription')
                : t('{count} clinics are past due on their subscriptions', { count: pastDueCount })
            }
            detail={t('They keep full access until you suspend them.')}
            actionLabel={t('Show past due')}
            onAction={onShowPastDue}
          />
        )}
        {endingTrials.length > 0 && (
          <Concern
            icon={FlatPlatformTrialIcon}
            headline={
              endingTrials.length === 1
                ? t('1 trial ends within {days} days', { days: TRIAL_ENDING_WINDOW_DAYS })
                : t('{count} trials end within {days} days', {
                    count: endingTrials.length,
                    days: TRIAL_ENDING_WINDOW_DAYS,
                  })
            }
            detail={endingTrials.length <= 3 ? names(endingTrials) : undefined}
            // "Show trial clinics", not "Show these" — the filter below narrows to every clinic on
            // trial, which is all the server can filter on. A button promising only the expiring
            // ones would be lying about where it lands you.
            actionLabel={t('Show trial clinics')}
            onAction={onShowTrials}
          />
        )}
      </div>
    </section>
  );
}
