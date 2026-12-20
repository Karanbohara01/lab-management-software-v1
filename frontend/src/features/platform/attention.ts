import type { UpcomingRenewal } from './types';

/** A trial inside this many days is close enough that letting it lapse is a lost clinic. */
export const TRIAL_ENDING_WINDOW_DAYS = 7;

/**
 * The renewals that are trials about to run out, soonest first.
 *
 * <p>Derived from the renewals the dashboard already returns rather than a new endpoint — the
 * platform dashboard's `upcomingRenewals` covers the next 30 days, which is a superset of this.
 */
export function trialsEndingSoon(renewals: UpcomingRenewal[]): UpcomingRenewal[] {
  const cutoff = Date.now() + TRIAL_ENDING_WINDOW_DAYS * 24 * 60 * 60 * 1000;
  return renewals
    .filter((r) => r.status === 'TRIALING' && new Date(r.currentPeriodEnd).getTime() <= cutoff)
    .sort((a, b) => new Date(a.currentPeriodEnd).getTime() - new Date(b.currentPeriodEnd).getTime());
}
