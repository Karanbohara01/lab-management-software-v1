import { useEffect, useState } from 'react';
import { KeyRound, Plus } from 'lucide-react';
import { SectionWorkspaceHeader } from '@/components/ui/SectionWorkspaceHeader';
import { useBackTarget } from '@/lib/navigation';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Combobox } from '@/components/ui/Combobox';
import { Tooltip } from '@/components/ui/Tooltip';
import { Modal, ModalCancelButton } from '@/components/ui/Modal';
import { useIsDirty } from '@/hooks/useUnsavedChanges';
import { Alert } from '@/components/ui/Alert';
import { SearchInput } from '@/components/ui/SearchInput';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { Pagination } from '@/components/ui/Pagination';
import { TableSkeleton, ErrorState, EmptyState } from '@/components/ui/PageState';
import { useListParams, useSearchInput } from '@/hooks/useListParams';
import { useQuery } from '@/hooks/useQuery';
import { useAuth } from '@/features/auth/useAuth';
import { PERMISSIONS } from '@/features/auth/permissions';
import { ApiError } from '@/types/api';
import { useToast } from '@/components/ui/toast';
import { formatDate } from '@/features/patients/format';
import { branchesApi, type Branch } from '@/features/branches/api';
import { doctorsApi } from '@/features/doctors/api';
import type { Doctor } from '@/features/doctors/types';
import { adminApi, type AppUserListItem } from './api';
import { useT } from '@/i18n';

const PAGE_SIZE = 20;
/** Lives in the URL, so the search and page survive leaving the page and coming back. */
const PARAMS = { q: '', page: 1 };

export function UsersPage() {
  const t = useT();
  const { back } = useBackTarget();
  const { hasPermission } = useAuth();
  const canWrite = hasPermission(PERMISSIONS.USER_WRITE);
  const toast = useToast();

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<AppUserListItem | null>(null);
  const [resetFor, setResetFor] = useState<AppUserListItem | null>(null);

  const { params, set } = useListParams(PARAMS);
  const [search, setSearch] = useSearchInput(params.q, (q) => set({ q }, { replace: true }));

  const roles = useQuery(() => adminApi.roles(), []);
  const branches = useQuery(() => branchesApi.list(true), []);
  const doctors = useQuery(() => doctorsApi.list({ activeOnly: true, size: 500 }), []);
  const { data, loading, error, refetch } = useQuery(
    () => adminApi.users({ query: params.q || undefined, page: params.page - 1, size: PAGE_SIZE }),
    [params.q, params.page],
    { cacheKey: `users:${params.q}:${params.page}` },
  );

  const toggleEnabled = async (u: AppUserListItem) => {
    try {
      await adminApi.setEnabled(u.id, !u.enabled);
      toast.success(u.enabled ? t('User disabled') : t('User enabled'));
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Action failed'));
    }
  };

  const columns: Column<AppUserListItem>[] = [
    { key: 'user', header: t('User'), cell: (u) => (
        <span>
          <span className="font-medium">{u.fullName}</span>
          <span className="ml-2 font-mono text-xs text-muted">{u.username}</span>
        </span>
      ) },
    { key: 'roles', header: t('Roles'), cell: (u) => (
        <span className="flex flex-wrap gap-1">
          {u.roles.map((r) => <Badge key={r} tone="neutral">{r.replace(/_/g, ' ')}</Badge>)}
        </span>
      ), hideOnMobile: true },
    { key: 'branch', header: t('Home branch'), cell: (u) => u.homeBranchName ?? <span className="text-muted">{t('All branches')}</span>, hideOnMobile: true },
    { key: 'doctor', header: t('Referring doctor'), cell: (u) => u.doctorName ?? <span className="text-muted">—</span>, hideOnMobile: true },
    { key: 'login', header: t('Last login'), cell: (u) => (u.lastLoginAt ? formatDate(u.lastLoginAt) : t('Never')), hideOnMobile: true },
    { key: 'status', header: t('Status'), cell: (u) => <Badge tone={u.enabled ? 'success' : 'neutral'}>{u.enabled ? t('Active') : t('Disabled')}</Badge> },
    ...(canWrite
      ? [{
          key: 'actions',
          header: '',
          cell: (u: AppUserListItem) => (
            <div className="flex justify-end gap-1">
              <Tooltip content={t('Reset password')}>
                <button
                  onClick={(e) => { e.stopPropagation(); setResetFor(u); }}
                  className="rounded p-1 text-muted hover:bg-surface-muted"
                  aria-label={t('Reset password for {username}', { username: u.username })}
                >
                  <KeyRound className="h-4 w-4" aria-hidden />
                </button>
              </Tooltip>
              <button
                onClick={(e) => { e.stopPropagation(); toggleEnabled(u); }}
                className="rounded px-2 py-0.5 text-xs text-muted hover:bg-surface-muted"
              >
                {u.enabled ? t('Disable') : t('Enable')}
              </button>
            </div>
          ),
        } as Column<AppUserListItem>]
      : []),
  ];

  return (
    <>
      <SectionWorkspaceHeader
        section="operations"
        active="control"
        back={back}
        title={t('Users')}
        description={t('Staff accounts and role assignments.')}
        actions={canWrite ? <Button onClick={() => { setEditing(null); setFormOpen(true); }}><Plus className="h-4 w-4" aria-hidden /> {t('New user')}</Button> : undefined}
      />

      <Card>
        <div className="border-b border-border p-4">
          <div className="max-w-sm">
            <SearchInput value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('Search name, username or email')} />
          </div>
        </div>
        {loading && !data ? (
          <TableSkeleton columns={columns.length} />
        ) : error ? (
          <ErrorState message={error} onRetry={refetch} />
        ) : data && data.content.length === 0 ? (
          <EmptyState title={t('No users')} message={t('Adjust the search.')} />
        ) : (
          data && (
            <>
              <DataTable
                columns={columns}
                rows={data.content}
                rowKey={(u) => u.id}
                onRowClick={canWrite ? (u) => { setEditing(u); setFormOpen(true); } : undefined}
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

      <UserFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        userId={editing?.id ?? null}
        roles={(roles.data ?? []).map((r) => r.name)}
        branches={branches.data ?? []}
        doctors={doctors.data?.content ?? []}
        onSaved={refetch}
      />
      <ResetPasswordModal user={resetFor} onClose={() => setResetFor(null)} />
    </>
  );
}

interface UserFormValues {
  username: string;
  email: string;
  fullName: string;
  phone: string;
  password: string;
  roleNames: string[];
  homeBranchId: string;
  doctorId: string;
}

const EMPTY_USER_FORM: UserFormValues = {
  username: '',
  email: '',
  fullName: '',
  phone: '',
  password: '',
  roleNames: [],
  homeBranchId: '',
  doctorId: '',
};

function UserFormModal({
  open,
  onClose,
  userId,
  roles,
  branches,
  doctors,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  userId: number | null;
  roles: string[];
  branches: Branch[];
  doctors: Doctor[];
  onSaved: () => void;
}) {
  const t = useT();
  const toast = useToast();
  const { user: currentUser } = useAuth();
  const lockedBranchId = currentUser?.homeBranchId ? String(currentUser.homeBranchId) : '';
  const [f, setF] = useState<UserFormValues>(EMPTY_USER_FORM);
  // The values the form was loaded with. Kept beside the live ones so "has this been edited?"
  // survives the asynchronous prefill, which a snapshot taken on open would miss.
  const [initial, setInitial] = useState<UserFormValues>(EMPTY_USER_FORM);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErr(null);
    const baseForm: UserFormValues = { ...EMPTY_USER_FORM, homeBranchId: lockedBranchId };
    setF(baseForm);
    setInitial(baseForm);
    if (!userId) return;
    let cancelled = false;
    adminApi.user(userId).then((u) => {
      if (cancelled) return;
      const loaded: UserFormValues = {
        username: u.username,
        email: u.email,
        fullName: u.fullName,
        phone: u.phone ?? '',
        password: '',
        roleNames: u.roles,
        homeBranchId: u.homeBranchId ? String(u.homeBranchId) : '',
        doctorId: u.doctorId ? String(u.doctorId) : '',
      };
      setF(loaded);
      setInitial(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, [open, userId]);

  const isDirty = useIsDirty(f, initial);

  const toggleRole = (r: string) =>
    setF((prev) => ({ ...prev, roleNames: prev.roleNames.includes(r) ? prev.roleNames.filter((x) => x !== r) : [...prev.roleNames, r] }));

  const isDoctorRole = f.roleNames.includes('DOCTOR');

  const submit = async () => {
    setBusy(true);
    setErr(null);
    try {
      const homeBranchId = f.homeBranchId ? Number(f.homeBranchId) : null;
      const doctorId = isDoctorRole && f.doctorId ? Number(f.doctorId) : null;
      if (userId) {
        await adminApi.updateUser(userId, {
          email: f.email.trim(),
          fullName: f.fullName.trim(),
          phone: f.phone || undefined,
          roleNames: f.roleNames,
          homeBranchId,
          doctorId,
        });
        toast.success(t('User updated'));
      } else {
        await adminApi.createUser({
          username: f.username.trim(),
          email: f.email.trim(),
          fullName: f.fullName.trim(),
          phone: f.phone || undefined,
          roleNames: f.roleNames,
          homeBranchId,
          doctorId,
          password: f.password,
        });
        toast.success(t('User created'));
      }
      onSaved();
      onClose();
    } catch (e) {
      // A validation 400's top-level message is a generic "Request validation failed" — the
      // actually useful detail (which field, why) is in fieldErrors, same as DoctorFormModal.
      if (e instanceof ApiError && e.fieldErrors.length > 0) {
        setErr(e.fieldErrors.map((fe) => `${fe.field}: ${fe.message}`).join('; '));
      } else {
        setErr(e instanceof ApiError ? e.message : t('Unable to save user'));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={userId ? t('Edit user') : t('New user')}
      size="lg"
      confirmClose={isDirty && !busy}
      footer={
        <>
          <ModalCancelButton />
          <Button onClick={submit} loading={busy} disabled={f.roleNames.length === 0 || (isDoctorRole && !f.doctorId)}>{userId ? t('Save') : t('Create user')}</Button>
        </>
      }
    >
      <div className="space-y-4">
        {err && <Alert tone="danger">{err}</Alert>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label={t('Username')} disabled={!!userId} value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} />
          <Input label={t('Full name')} value={f.fullName} onChange={(e) => setF({ ...f, fullName: e.target.value })} />
          <Input label={t('Email')} type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
          <Input label={t('Phone')} value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
          {!userId && (
            <Input
              label={t('Initial password')}
              type="password"
              hint={t('At least 8 characters')}
              value={f.password}
              onChange={(e) => setF({ ...f, password: e.target.value })}
            />
          )}
          <div>
            <Select
              label={t('Home branch')}
              placeholder={lockedBranchId ? undefined : t('All branches')}
              disabled={!!lockedBranchId}
              value={f.homeBranchId}
              onChange={(e) => setF({ ...f, homeBranchId: e.target.value })}
              options={branches.map((b) => ({ value: String(b.id), label: b.name }))}
            />
            <p className="mt-1 text-xs text-muted">
              {lockedBranchId
                ? t('Locked to your assigned branch.')
                : t('Leave blank for access to every branch (HQ / roaming staff).')}
            </p>
          </div>
        </div>
        <div>
          <p className="mb-1.5 text-sm font-medium text-foreground">{t('Roles')}</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {roles.map((r) => (
              <label key={r} className="flex items-center gap-2 text-sm text-foreground">
                <input type="checkbox" className="h-4 w-4 rounded border-input" checked={f.roleNames.includes(r)} onChange={() => toggleRole(r)} />
                {r.replace(/_/g, ' ')}
              </label>
            ))}
          </div>
        </div>
        {isDoctorRole && (
          <div>
            <Combobox
              label={t('Referring doctor')}
              placeholder={t('Search doctors…')}
              value={f.doctorId}
              onChange={(doctorId) => setF({ ...f, doctorId })}
              options={doctors.map((d) => ({ value: String(d.id), label: d.fullName }))}
            />
            <p className="mt-1 text-xs text-muted">
              {t('Required for the DOCTOR role — this login will only ever see orders and reports this doctor referred.')}
            </p>
          </div>
        )}
      </div>
    </Modal>
  );
}

function ResetPasswordModal({ user, onClose }: { user: AppUserListItem | null; onClose: () => void }) {
  const t = useT();
  const toast = useToast();
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    setPw('');
    setErr(null);
  }, [user]);

  const submit = async () => {
    if (!user) return;
    setBusy(true);
    setErr(null);
    try {
      await adminApi.resetPassword(user.id, pw);
      toast.success(t('Password reset for {username}', { username: user.username }));
      onClose();
    } catch (e) {
      if (e instanceof ApiError && e.fieldErrors.length > 0) {
        setErr(e.fieldErrors.map((fe) => `${fe.field}: ${fe.message}`).join('; '));
      } else {
        setErr(e instanceof ApiError ? e.message : t('Unable to reset password'));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={!!user}
      onClose={onClose}
      title={t('Reset password · {username}', { username: user?.username ?? '' })}
      footer={
        <>
          <Button variant="secondary" type="button" onClick={onClose} disabled={busy}>{t('Cancel')}</Button>
          <Button onClick={submit} loading={busy} disabled={pw.length < 8}>{t('Reset password')}</Button>
        </>
      }
    >
      <div className="space-y-3">
        {err && <Alert tone="danger">{err}</Alert>}
        <Input label={t('New password')} type="password" hint={t('At least 8 characters')} value={pw} onChange={(e) => setPw(e.target.value)} />
        <p className="text-xs text-muted">{t('Share the new password with the user through a secure channel.')}</p>
      </div>
    </Modal>
  );
}
