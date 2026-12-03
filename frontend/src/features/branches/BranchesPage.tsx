import { useState } from 'react';
import { Plus } from 'lucide-react';
import { SectionWorkspaceHeader } from '@/components/ui/SectionWorkspaceHeader';
import { useBackTarget } from '@/lib/navigation';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { TableSkeleton, ErrorState, EmptyState } from '@/components/ui/PageState';
import { useQuery } from '@/hooks/useQuery';
import { useAuth } from '@/features/auth/useAuth';
import { PERMISSIONS } from '@/features/auth/permissions';
import { branchesApi, type Branch } from './api';
import { BranchFormModal } from './BranchFormModal';
import { useT } from '@/i18n';

export function BranchesPage() {
  const t = useT();
  const { back } = useBackTarget();
  const { hasPermission } = useAuth();
  const canWrite = hasPermission(PERMISSIONS.BRANCH_WRITE);
  const [editing, setEditing] = useState<Branch | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const { data, loading, error, refetch } = useQuery(() => branchesApi.list(false), []);

  const columns: Column<Branch>[] = [
    { key: 'code', header: t('Code'), cell: (b) => <span className="font-mono text-xs">{b.code}</span> },
    { key: 'name', header: t('Name'), cell: (b) => <span className="font-medium">{b.name}</span> },
    { key: 'city', header: t('City'), cell: (b) => b.city ?? '—', hideOnMobile: true },
    { key: 'phone', header: t('Phone'), cell: (b) => b.phone ?? '—', hideOnMobile: true },
    {
      key: 'status',
      header: t('Status'),
      cell: (b) => <Badge tone={b.active ? 'success' : 'neutral'}>{t(b.active ? 'Active' : 'Inactive')}</Badge>,
    },
  ];

  return (
    <>
      <SectionWorkspaceHeader
        section="operations"
        active="control"
        back={back}
        title={t('Branches')}
        description={t("Locations and collection centers. Staff with a home branch see only that branch's orders, samples and invoices.")}
        actions={
          canWrite ? (
            <Button
              onClick={() => {
                setEditing(null);
                setModalOpen(true);
              }}
            >
              <Plus className="h-4 w-4" aria-hidden />
              {t('New branch')}
            </Button>
          ) : undefined
        }
      />

      <Card>
        {loading && !data ? (
          <TableSkeleton columns={columns.length} />
        ) : error ? (
          <ErrorState message={error} onRetry={refetch} />
        ) : data && data.length === 0 ? (
          <EmptyState title={t('No branches yet')} message={t('Create the first branch to enable branch-scoped operations.')} />
        ) : (
          data && (
            <DataTable
              columns={columns}
              rows={data}
              rowKey={(b) => b.id}
              onRowClick={
                canWrite
                  ? (b) => {
                      setEditing(b);
                      setModalOpen(true);
                    }
                  : undefined
              }
            />
          )
        )}
      </Card>

      <BranchFormModal open={modalOpen} onClose={() => setModalOpen(false)} branch={editing} onSaved={refetch} />
    </>
  );
}
