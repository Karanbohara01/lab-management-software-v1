import { SectionWorkspaceHeader } from '@/components/ui/SectionWorkspaceHeader';
import { useBackTarget } from '@/lib/navigation';
import { ErrorState, LoadingState } from '@/components/ui/PageState';
import { useQuery } from '@/hooks/useQuery';
import { useModuleAccess } from '@/features/auth/useModuleAccess';
import { communicationApi } from './api';
import { AutomationRuleCard } from './components/AutomationRuleCard';
import { useT } from '@/i18n';

export function AutomationRulesPage() {
  const t = useT();
  const { back } = useBackTarget();
  const { isSmsEventEnabled } = useModuleAccess();
  const { data: rules, loading, error, refetch } = useQuery(() => communicationApi.automationRules.list(), []);
  const { data: templates } = useQuery(() => communicationApi.templates.list(), []);
  const visibleRules = rules?.filter((rule) => isSmsEventEnabled(rule.eventType));

  return (
    <>
      <SectionWorkspaceHeader
        section="communication"
        active="automation"
        back={back}
        title={t('Automated notifications')}
        description={t('Every automated SMS is disabled by default — turn on only the ones this clinic wants to send.')}
      />

      {loading && !rules ? (
        <LoadingState />
      ) : error ? (
        <ErrorState message={error} onRetry={refetch} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {visibleRules?.map((rule) => (
            <AutomationRuleCard key={rule.eventType} rule={rule} templates={templates ?? []} onSaved={refetch} />
          ))}
        </div>
      )}
    </>
  );
}
