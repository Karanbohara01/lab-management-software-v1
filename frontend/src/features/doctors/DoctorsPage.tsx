import { useState } from 'react';
import { Building2, Plus, Stethoscope } from 'lucide-react';
import { SectionWorkspaceHeader } from '@/components/ui/SectionWorkspaceHeader';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { SearchInput } from '@/components/ui/SearchInput';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { Pagination } from '@/components/ui/Pagination';
import { TableSkeleton, ErrorState, EmptyState } from '@/components/ui/PageState';
import { useListParams, useSearchInput } from '@/hooks/useListParams';
import { useQuery } from '@/hooks/useQuery';
import { useAuth } from '@/features/auth/useAuth';
import { useModuleAccess } from '@/features/auth/useModuleAccess';
import { PERMISSIONS } from '@/features/auth/permissions';
import { doctorsApi } from './api';
import type { Doctor, ReferrerType } from './types';
import { DoctorFormModal } from './DoctorFormModal';
import { useT } from '@/i18n';

const PAGE_SIZE = 20;
/** Lives in the URL, so returning to the list lands on the same search and page. */
const PARAMS = { q: '', page: 1, type: '' };

export function DoctorsPage() {
  const t = useT();
  const { hasPermission } = useAuth();
  const { hasAnyHospitalModule } = useModuleAccess();
  const canWrite = hasPermission(PERMISSIONS.DOCTOR_WRITE);

  const { params, set } = useListParams(PARAMS);
  const [search, setSearch] = useSearchInput(params.q, (q) => set({ q }, { replace: true }));
  const [editing, setEditing] = useState<Doctor | null>(null);
  const [defaultCreateType, setDefaultCreateType] = useState<ReferrerType>('DOCTOR');
  const [modalOpen, setModalOpen] = useState(false);

  const typeFilter = (params.type === 'DOCTOR' || params.type === 'CLIENT' ? params.type : undefined) as
    | ReferrerType
    | undefined;

  const { data, loading, error, refetch } = useQuery(
    () =>
      doctorsApi.list({
        query: params.q || undefined,
        activeOnly: false,
        referrerType: typeFilter,
        page: params.page - 1,
        size: PAGE_SIZE,
      }),
    [params.q, params.page, typeFilter],
    { cacheKey: `doctors:${params.q}:${params.page}:${typeFilter ?? 'ALL'}` },
  );

  const columns: Column<Doctor>[] = [
    {
      key: 'name',
      header: t('Referrer'),
      cell: (d) => (
        <div className="flex items-center gap-2">
          <span className="font-medium text-foreground">{d.fullName}</span>
          <Badge tone={d.referrerType === 'CLIENT' ? 'info' : 'neutral'}>
            {d.referrerType === 'CLIENT' ? t('Client') : t('Doctor')}
          </Badge>
        </div>
      ),
    },
    {
      key: 'spec',
      header: t('Category / Specialty'),
      cell: (d) => (
        <div>
          <div>{d.specialization ?? '—'}</div>
          {d.contactPerson && <div className="text-[11px] text-muted">{t('Contact')}: {d.contactPerson}</div>}
        </div>
      ),
    },
    { key: 'nmc', header: t('NMC / Reg no.'), cell: (d) => d.nmcNumber ?? '—', hideOnMobile: true },
    { key: 'pan', header: t('PAN'), cell: (d) => <span className="font-mono text-xs">{d.panNumber ?? '—'}</span>, hideOnMobile: true },
    {
      key: 'comm',
      header: t('Comm / TDS'),
      cell: (d) => (
        <span className="text-xs">
          {d.commissionRate != null ? `${d.commissionRate}%` : '—'}
          <span className="text-muted"> · TDS {d.tdsRate ?? 15}%</span>
        </span>
      ),
      hideOnMobile: true,
    },
    { key: 'phone', header: t('Phone'), cell: (d) => d.phone ?? '—', hideOnMobile: true },
    {
      key: 'status',
      header: t('Status'),
      cell: (d) => <Badge tone={d.active ? 'success' : 'neutral'}>{t(d.active ? 'Active' : 'Inactive')}</Badge>,
    },
  ];

  const openCreate = (kind: ReferrerType) => {
    setEditing(null);
    setDefaultCreateType(kind);
    setModalOpen(true);
  };
  const openEdit = (d: Doctor) => {
    setEditing(d);
    setDefaultCreateType(d.referrerType ?? 'DOCTOR');
    setModalOpen(true);
  };

  return (
    <>
      <SectionWorkspaceHeader
        section="frontDesk"
        active="doctors"
        title={t(hasAnyHospitalModule ? 'Doctors & Referring Clients' : 'Referring Doctors & Clients')}
        description={t(
          hasAnyHospitalModule
            ? 'Hospital consultants, visiting physicians, clinics, and external referring partners.'
            : 'Physicians, clinics, hospitals, and collection centers who refer patients to the laboratory.',
        )}
        actions={
          canWrite ? (
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => openCreate('CLIENT')}>
                <Building2 className="h-4 w-4" aria-hidden />
                {t('Add Referring Client')}
              </Button>
              <Button onClick={() => openCreate('DOCTOR')}>
                <Plus className="h-4 w-4" aria-hidden />
                {t('Add Doctor')}
              </Button>
            </div>
          ) : undefined
        }
      />

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4">
          <div className="w-full max-w-sm">
            <SearchInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('Search by name, clinic, contact, or specialty')}
            />
          </div>
          <div className="inline-flex rounded-lg border border-border bg-surface-muted/40 p-1 text-xs">
            {(
              [
                { value: '', label: t('All Referrers'), icon: null },
                { value: 'DOCTOR', label: t('Doctors'), icon: Stethoscope },
                { value: 'CLIENT', label: t('Referring Clients'), icon: Building2 },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const active = params.type === opt.value;
              return (
                <button
                  key={opt.value || 'ALL'}
                  type="button"
                  onClick={() => set({ type: opt.value, page: 1 })}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 font-medium transition-colors ${
                    active ? 'bg-primary text-white shadow-sm' : 'text-muted hover:text-foreground'
                  }`}
                >
                  {Icon && <Icon className="h-3.5 w-3.5" aria-hidden />}
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {loading && !data ? (
          <TableSkeleton columns={columns.length} />
        ) : error ? (
          <ErrorState message={error} onRetry={refetch} />
        ) : data && data.content.length === 0 ? (
          <EmptyState
            title={t('No referrers found')}
            message={params.q ? t('Try a different search.') : t('Add a referring doctor or referring client.')}
            action={
              canWrite && !params.q ? (
                <div className="flex gap-2">
                  <Button variant="secondary" onClick={() => openCreate('CLIENT')}>{t('Add Referring Client')}</Button>
                  <Button onClick={() => openCreate('DOCTOR')}>{t('Add Doctor')}</Button>
                </div>
              ) : undefined
            }
          />
        ) : (
          data && (
            <>
              <DataTable
                columns={columns}
                rows={data.content}
                rowKey={(d) => d.id}
                onRowClick={canWrite ? openEdit : undefined}
              />
              <Pagination
                page={data.page}
                totalPages={data.totalPages}
                totalElements={data.totalElements}
                onPageChange={(p) => set({ page: p + 1 })}
              />
            </>
          )
        )}
      </Card>

      <DoctorFormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        doctor={editing}
        defaultType={defaultCreateType}
        onSaved={refetch}
      />
    </>
  );
}
