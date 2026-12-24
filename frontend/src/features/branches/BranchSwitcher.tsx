import { useEffect, useState } from 'react';
import { Building2, Check, ChevronDown, Lock } from 'lucide-react';
import { Tooltip } from '@/components/ui/Tooltip';
import { cn } from '@/lib/cn';
import { useAuth } from '@/features/auth/useAuth';
import { useT } from '@/i18n';
import { branchesApi, type Branch } from './api';
import { getActiveBranchId, setActiveBranchId } from './activeBranch';

/**
 * Lets a head-office user say which branch they are working at.
 *
 * <p>Only rendered for a user with no home branch. Staff pinned to one are confined to it by the
 * server, and showing them a control that silently does nothing is worse than showing none — they
 * would pick another site, see an unchanged screen, and have no way to tell why.
 *
 * <p>It is deliberately not just a filter. Before this existed, a user with access to every branch
 * fell through to "the first active branch" whenever they created something, so every order the
 * owner of a two-site lab raised was stamped with whichever branch had the lowest id, wherever
 * they actually were. The selection drives what gets written, not only what is listed, which is
 * why switching reloads rather than quietly re-rendering: half the screen holding data from the
 * previous branch is how a specimen ends up booked at the wrong site.
 */
export function BranchSwitcher() {
  const t = useT();
  const { user } = useAuth();
  const [branches, setBranches] = useState<Branch[]>([]);
  const [open, setOpen] = useState(false);
  const [activeId, setActiveId] = useState<number | null>(() => getActiveBranchId());

  const restricted = user?.homeBranchId != null;

  useEffect(() => {
    if (restricted) return;
    let cancelled = false;
    branchesApi
      .list(true)
      .then((rows) => {
        if (!cancelled) setBranches(rows);
      })
      .catch(() => {
        // A switcher that cannot list branches simply does not appear; the session keeps working
        // at whatever scope it already had.
      });
    return () => {
      cancelled = true;
    };
  }, [restricted]);

  // Staff pinned to a branch see a subtle read-only scope pill so they always know which branch
  // their dashboard, worklists, and new records are isolated to.
  if (restricted) {
    if (!user?.homeBranchName) return null;
    return (
      <Tooltip content={t('Scoped to branch: {branch}', { branch: user.homeBranchName })}>
        <div
          className="hidden items-center gap-1.5 rounded-lg border border-primary/20 bg-primary/[0.06] px-2.5 py-1.5 text-xs font-medium text-primary md:inline-flex"
          aria-label={t('Active branch: {branch}', { branch: user.homeBranchName })}
        >
          <Building2 className="h-3.5 w-3.5 shrink-0" aria-hidden />
          <span className="max-w-[11rem] truncate">{user.homeBranchName}</span>
          <Lock className="h-3 w-3 shrink-0 opacity-65" aria-hidden />
        </div>
      </Tooltip>
    );
  }

  // Single-branch labs get no switcher control at all.
  if (branches.length < 2) return null;

  const active = branches.find((b) => b.id === activeId) ?? null;

  function choose(branchId: number | null) {
    setActiveBranchId(branchId);
    setActiveId(branchId);
    setOpen(false);
    // Everything already on screen was fetched for the previous branch.
    window.location.reload();
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={cn(
          'flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-xs font-medium transition-colors sm:gap-2 sm:px-2.5',
          active
            ? 'border-primary/30 bg-primary/[0.07] text-primary hover:bg-primary/[0.11]'
            : 'border-border/80 bg-surface text-foreground hover:bg-surface-muted/60',
        )}
        title={t('Branch you are working at')}
      >
        <Building2 className={cn('h-3.5 w-3.5 shrink-0', active ? 'text-primary' : 'text-muted')} aria-hidden />
        <span className="max-w-[5.25rem] truncate sm:max-w-[9.5rem]">{active ? active.name : t('All branches')}</span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-70" aria-hidden />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} aria-hidden />
          <ul
            role="listbox"
            className="absolute right-0 z-40 mt-1 w-[min(16rem,calc(100vw-1.5rem))] overflow-hidden rounded-lg border border-border bg-surface shadow-lg"
          >
            <li>
              <button
                type="button"
                role="option"
                aria-selected={activeId == null}
                onClick={() => choose(null)}
                className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-surface-muted/60"
              >
                <span>{t('All branches')}</span>
                {activeId == null && <Check className="h-4 w-4" aria-hidden />}
              </button>
            </li>
            {branches.map((b) => (
              <li key={b.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={activeId === b.id}
                  onClick={() => choose(b.id)}
                  className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-surface-muted/60"
                >
                  <span className="min-w-0">
                    <span className="block truncate">{b.name}</span>
                    <span className="block truncate text-[11px] text-muted">{b.code}</span>
                  </span>
                  {activeId === b.id && <Check className="h-4 w-4 shrink-0" aria-hidden />}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
