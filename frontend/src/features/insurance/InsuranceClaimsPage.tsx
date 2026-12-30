import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Modal } from '@/components/ui/Modal';
import { PatientPicker } from '@/features/patients/PatientPicker';
import type { PatientListItem } from '@/features/patients/types';
import { formatMoney } from '@/lib/money';
import { useToast } from '@/components/ui/toast';
import { ApiError } from '@/types/api';
import {
  insuranceApi,
  type InsuranceClaimRow,
  type InsuranceClaimStatus,
  type InsuranceClaimSummary,
  type InsuranceScheme,
} from './api';

function statusDot(status: InsuranceClaimStatus): { dot: string; label: string } {
  switch (status) {
    case 'SETTLED':
      return { dot: 'bg-emerald-500', label: 'Settled' };
    case 'APPROVED':
      return { dot: 'bg-sky-500', label: 'Approved' };
    case 'PARTIALLY_APPROVED':
      return { dot: 'bg-amber-500', label: 'Partial Appr.' };
    case 'SUBMITTED':
      return { dot: 'bg-primary', label: 'Submitted' };
    case 'REJECTED':
      return { dot: 'bg-rose-500', label: 'Rejected' };
    default:
      return { dot: 'bg-muted-foreground', label: 'Draft' };
  }
}

function schemeLabel(s: InsuranceScheme): string {
  if (s === 'HIB') return 'HIB (OpenIMIS)';
  if (s === 'SSF') return 'SSF Nepal';
  return 'Private';
}

export function InsuranceClaimsPage() {
  const toast = useToast();
  const [summary, setSummary] = useState<InsuranceClaimSummary | null>(null);
  const [claims, setClaims] = useState<InsuranceClaimRow[]>([]);
  const [loading, setLoading] = useState(true);

  const [schemeFilter, setSchemeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [query, setQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<number[]>([]);

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [patient, setPatient] = useState<PatientListItem | null>(null);
  const [schemeType, setSchemeType] = useState<InsuranceScheme>('HIB');
  const [policyNumber, setPolicyNumber] = useState('');
  const [claimCode, setClaimCode] = useState('');
  const [serviceDate, setServiceDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [department, setDepartment] = useState('OPD');
  const [diagnosisCode, setDiagnosisCode] = useState('');
  const [diagnosisName, setDiagnosisName] = useState('');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [totalBilled, setTotalBilled] = useState('');
  const [copayPercent, setCopayPercent] = useState('10');
  const [notes, setNotes] = useState('');

  // Settle / Status modal
  const [actionTarget, setActionTarget] = useState<InsuranceClaimRow | null>(null);
  const [nextStatus, setNextStatus] = useState<InsuranceClaimStatus>('APPROVED');
  const [actionAmount, setActionAmount] = useState('');
  const [actionRef, setActionRef] = useState('');
  const [actionReason, setActionReason] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [sum, rows] = await Promise.all([
        insuranceApi.summary(),
        insuranceApi.list({
          schemeType: schemeFilter || undefined,
          status: statusFilter || undefined,
          query: query.trim() || undefined,
        }),
      ]);
      setSummary(sum);
      setClaims(rows);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to load insurance claims');
    } finally {
      setLoading(false);
    }
  }, [schemeFilter, statusFilter, query, toast]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const billedNum = parseFloat(totalBilled || '0') || 0;
  const copayPctNum = Math.min(100, Math.max(0, parseFloat(copayPercent || '0') || 0));
  const copayAmtPreview = Math.round(billedNum * copayPctNum) / 100;
  const claimedAmtPreview = Math.max(0, billedNum - copayAmtPreview);

  const handleCreate = async () => {
    if (!patient) {
      toast.error('Select a patient');
      return;
    }
    if (!policyNumber.trim()) {
      toast.error('Enter the HIB Policy Number or SSF ID');
      return;
    }
    if (billedNum <= 0) {
      toast.error('Enter a positive total billed amount');
      return;
    }
    setSaving(true);
    try {
      await insuranceApi.create({
        schemeType,
        policyNumber: policyNumber.trim(),
        claimCode: claimCode.trim() || undefined,
        patientId: patient.id,
        patientName: patient.fullName,
        patientMrn: patient.mrn,
        patientPhone: patient.phone,
        serviceDate,
        department,
        diagnosisCode: diagnosisCode.trim() || undefined,
        diagnosisName: diagnosisName.trim() || undefined,
        invoiceNumber: invoiceNumber.trim() || undefined,
        totalBilled: billedNum,
        copayPercent: copayPctNum,
        notes: notes.trim() || undefined,
      });
      toast.success('Insurance claim created');
      setCreateOpen(false);
      setPatient(null);
      setPolicyNumber('');
      setClaimCode('');
      setDiagnosisCode('');
      setDiagnosisName('');
      setInvoiceNumber('');
      setTotalBilled('');
      setNotes('');
      await loadAll();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Could not create claim');
    } finally {
      setSaving(false);
    }
  };

  const handleBatchSubmit = async () => {
    if (selectedIds.length === 0) return;
    const batch = `BATCH-${new Date().toISOString().slice(0, 7).replace('-', '')}`;
    try {
      await insuranceApi.batchSubmit(batch, selectedIds);
      toast.success(`Batch-submitted ${selectedIds.length} claims under ${batch}`);
      setSelectedIds([]);
      await loadAll();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Batch submit failed');
    }
  };

  const openActionModal = (c: InsuranceClaimRow, targetStatus: InsuranceClaimStatus) => {
    setActionTarget(c);
    setNextStatus(targetStatus);
    setActionAmount(String(c.approvedAmount > 0 ? c.approvedAmount : c.claimedAmount));
    setActionRef(c.settlementReference ?? '');
    setActionReason(c.rejectionReason ?? '');
  };

  const handleStatusUpdate = async () => {
    if (!actionTarget) return;
    setUpdatingStatus(true);
    try {
      const amt = parseFloat(actionAmount || '0') || 0;
      await insuranceApi.updateStatus(actionTarget.id, {
        status: nextStatus,
        approvedAmount: nextStatus === 'APPROVED' || nextStatus === 'PARTIALLY_APPROVED' ? amt : undefined,
        settledAmount: nextStatus === 'SETTLED' ? amt : undefined,
        settlementReference: actionRef.trim() || undefined,
        rejectionReason: actionReason.trim() || undefined,
      });
      toast.success(`Claim ${actionTarget.claimNumber} marked ${nextStatus}`);
      setActionTarget(null);
      await loadAll();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to update claim status');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleExportCsv = () => {
    const q = (v: string | number | null | undefined) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const header = [
      'Claim #',
      'Scheme',
      'Policy / SSF ID',
      'OpenIMIS Claim Code',
      'Patient',
      'MRN',
      'Service Date',
      'Department',
      'ICD-10',
      'Diagnosis',
      'Invoice #',
      'Total Billed',
      'Copay %',
      'Patient Copay',
      'Claimed Amount',
      'Approved Amount',
      'Settled Amount',
      'Status',
      'Batch #',
      'Settlement Ref',
    ];
    const lines = [
      header.map(q).join(','),
      ...claims.map((c) =>
        [
          c.claimNumber,
          c.schemeType,
          c.policyNumber,
          c.claimCode,
          c.patientName,
          c.patientMrn,
          c.serviceDate,
          c.department,
          c.diagnosisCode,
          c.diagnosisName,
          c.invoiceNumber,
          c.totalBilled,
          c.copayPercent,
          c.patientCopayAmount,
          c.claimedAmount,
          c.approvedAmount,
          c.settledAmount,
          c.status,
          c.batchNumber,
          c.settlementReference,
        ]
          .map(q)
          .join(','),
      ),
    ];
    const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nepal-hib-ssf-claims-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground">
            SSF &amp; Nepal HIB (OpenIMIS) Insurance Claims
          </h1>
          <p className="mt-0.5 text-xs text-muted">
            Manage Health Insurance Board (10% copay), Social Security Fund (20% copay), and private insurer claims, monthly batches, and receivables.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="ghost" onClick={() => void loadAll()} className="gap-1.5 text-muted">
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </Button>
          <Button size="sm" variant="secondary" onClick={handleExportCsv} disabled={claims.length === 0} className="gap-1.5">
            <Download className="h-3.5 w-3.5" />
            Export OpenIMIS / SSF CSV
          </Button>
          {selectedIds.length > 0 && (
            <Button size="sm" variant="secondary" onClick={() => void handleBatchSubmit()} className="gap-1.5">
              <Send className="h-3.5 w-3.5" />
              Batch Submit ({selectedIds.length})
            </Button>
          )}
          <Button size="sm" onClick={() => setCreateOpen(true)} className="gap-1.5">
            <Plus className="h-3.5 w-3.5" />
            New Insurance Claim
          </Button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">Total Claimed (Receivable)</div>
          <div className="mt-1 font-mono text-xl font-bold text-foreground tabular-nums">
            {formatMoney(summary?.totalClaimed ?? 0)}
          </div>
          <div className="mt-0.5 text-xs text-muted">
            HIB: {summary?.hibCount ?? 0} · SSF: {summary?.ssfCount ?? 0} · Pvt: {summary?.privateCount ?? 0}
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">Pending Settlement</div>
          <div className="mt-1 font-mono text-xl font-bold text-foreground tabular-nums">
            {formatMoney(summary?.pendingReceivable ?? 0)}
          </div>
          <div className="mt-0.5 text-xs text-muted">
            {summary?.draftCount ?? 0} draft · {summary?.submittedCount ?? 0} submitted
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">Settled &amp; Received</div>
          <div className="mt-1 font-mono text-xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {formatMoney(summary?.totalSettled ?? 0)}
          </div>
          <div className="mt-0.5 text-xs text-muted">{summary?.settledCount ?? 0} claims settled</div>
        </Card>
        <Card className="p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">Patient Copay Collected</div>
          <div className="mt-1 font-mono text-xl font-bold text-foreground tabular-nums">
            {formatMoney(summary?.totalPatientCopay ?? 0)}
          </div>
          <div className="mt-0.5 text-xs text-muted">of {formatMoney(summary?.totalBilled ?? 0)} billed</div>
        </Card>
      </div>

      {/* Filters */}
      <Card className="p-3.5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Input
            placeholder="Search claim #, patient, policy ID, batch…"
            leadingIcon={<Search className="h-4 w-4" />}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <Select
            value={schemeFilter}
            onChange={(e) => setSchemeFilter(e.target.value)}
            options={[
              { value: '', label: 'All Schemes (HIB / SSF / Private)' },
              { value: 'HIB', label: 'Nepal HIB (OpenIMIS · 10% Copay)' },
              { value: 'SSF', label: 'Social Security Fund (SSF · 20% Copay)' },
              { value: 'PRIVATE_INSURANCE', label: 'Private Health Insurance' },
            ]}
          />
          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            options={[
              { value: '', label: 'All Claim Statuses' },
              { value: 'DRAFT', label: 'Draft' },
              { value: 'SUBMITTED', label: 'Submitted' },
              { value: 'APPROVED', label: 'Approved' },
              { value: 'PARTIALLY_APPROVED', label: 'Partially Approved' },
              { value: 'SETTLED', label: 'Settled' },
              { value: 'REJECTED', label: 'Rejected' },
            ]}
          />
        </div>
      </Card>

      {/* Claims Table */}
      <Card className="overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-muted">Loading insurance claims…</div>
        ) : claims.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <ShieldCheck className="mx-auto h-8 w-8 text-muted" />
            <div className="text-sm font-medium text-foreground">No insurance claims recorded yet</div>
            <p className="text-xs text-muted">
              Record a Nepal HIB (OpenIMIS) or SSF insured patient claim to auto-split patient copay vs. insurer receivable.
            </p>
            <div className="pt-1">
              <Button size="sm" onClick={() => setCreateOpen(true)}>
                <Plus className="h-3.5 w-3.5" /> New Insurance Claim
              </Button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-surface-muted/40 text-[11px] font-medium uppercase tracking-wider text-muted">
                <tr>
                  <th className="w-9 px-3 py-3" />
                  <th className="whitespace-nowrap px-3 py-3">Claim / Scheme</th>
                  <th className="whitespace-nowrap px-3 py-3">Patient &amp; Policy ID</th>
                  <th className="px-3 py-3">Dept &amp; ICD-10</th>
                  <th className="whitespace-nowrap px-3 py-3 text-right">Billed / Copay</th>
                  <th className="whitespace-nowrap px-3 py-3 text-right">Claimed / Settled</th>
                  <th className="whitespace-nowrap px-3 py-3">Status</th>
                  <th className="whitespace-nowrap px-3 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {claims.map((c) => {
                  const st = statusDot(c.status);
                  const checked = selectedIds.includes(c.id);
                  return (
                    <tr key={c.id} className="hover:bg-surface-muted/30">
                      <td className="px-3 py-3">
                        {c.status === 'DRAFT' && (
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setSelectedIds((prev) =>
                                e.target.checked ? [...prev, c.id] : prev.filter((id) => id !== c.id),
                              )
                            }
                            className="h-4 w-4 rounded border-border accent-primary"
                          />
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3">
                        <div className="font-mono font-semibold text-foreground">{c.claimNumber}</div>
                        <div className="text-[11px] text-muted">
                          {schemeLabel(c.schemeType)} · {c.serviceDate}
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="font-medium text-foreground">{c.patientName}</div>
                        <div className="text-[11px] text-muted">
                          Policy: <span className="font-mono text-foreground">{c.policyNumber}</span>
                          {c.claimCode ? ` · Code: ${c.claimCode}` : ''}
                        </div>
                      </td>
                      <td className="max-w-[200px] px-3 py-3">
                        <div className="font-medium text-foreground">{c.department}</div>
                        <div className="truncate text-[11px] text-muted">
                          {c.diagnosisCode ? `${c.diagnosisCode} · ` : ''}
                          {c.diagnosisName || '—'}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-right font-mono tabular-nums">
                        <div className="font-semibold text-foreground">{formatMoney(c.totalBilled)}</div>
                        <div className="text-[11px] text-muted">
                          Copay {c.copayPercent}% ({formatMoney(c.patientCopayAmount)})
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-right font-mono tabular-nums">
                        <div className="font-semibold text-foreground">{formatMoney(c.claimedAmount)}</div>
                        {c.settledAmount > 0 && (
                          <div className="text-[11px] text-emerald-600 dark:text-emerald-400">
                            Settled: {formatMoney(c.settledAmount)}
                          </div>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3">
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 py-0.5 text-[11px] font-medium text-foreground">
                          <span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} />
                          {st.label}
                        </span>
                        {c.batchNumber && <div className="mt-0.5 font-mono text-[10px] text-muted">{c.batchNumber}</div>}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          {c.status === 'DRAFT' && (
                            <Button size="sm" variant="primary" onClick={() => openActionModal(c, 'SUBMITTED')}>
                              Submit
                            </Button>
                          )}
                          {c.status === 'SUBMITTED' && (
                            <>
                              <Button size="sm" variant="primary" onClick={() => openActionModal(c, 'APPROVED')}>
                                Approve
                              </Button>
                              <Button size="sm" variant="ghost" onClick={() => openActionModal(c, 'REJECTED')}>
                                Reject
                              </Button>
                            </>
                          )}
                          {(c.status === 'APPROVED' || c.status === 'PARTIALLY_APPROVED') && (
                            <Button size="sm" variant="primary" onClick={() => openActionModal(c, 'SETTLED')}>
                              Settle
                            </Button>
                          )}
                          {c.status === 'SETTLED' && <CheckCircle2 className="h-4 w-4 text-emerald-500" />}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* New Insurance Claim Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New SSF / Nepal HIB Insurance Claim"
        description="Auto-splits patient copay (10% HIB / 20% SSF) vs. insurer receivable."
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button loading={saving} onClick={() => void handleCreate()}>
              Create Claim
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {patient ? (
            <div className="flex items-center justify-between rounded-lg border border-border bg-surface-muted/40 px-3 py-2 text-sm">
              <div>
                <div className="font-semibold text-foreground">{patient.fullName}</div>
                <div className="text-xs text-muted">
                  MRN {patient.mrn}
                  {patient.phone ? ` · ${patient.phone}` : ''}
                </div>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setPatient(null)}>
                Change
              </Button>
            </div>
          ) : (
            <PatientPicker onSelect={setPatient} />
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Select
              label="Insurance Scheme"
              value={schemeType}
              onChange={(e) => {
                const v = e.target.value as InsuranceScheme;
                setSchemeType(v);
                setCopayPercent(v === 'SSF' ? '20' : v === 'HIB' ? '10' : '0');
              }}
              options={[
                { value: 'HIB', label: 'Nepal HIB (OpenIMIS · 10%)' },
                { value: 'SSF', label: 'Social Security Fund (SSF · 20%)' },
                { value: 'PRIVATE_INSURANCE', label: 'Private Health Insurance' },
              ]}
            />
            <Input
              label="Policy / SSF ID *"
              placeholder="e.g. 012345678"
              value={policyNumber}
              onChange={(e) => setPolicyNumber(e.target.value)}
            />
            <Input
              label="OpenIMIS Claim Code"
              placeholder="Optional claim code"
              value={claimCode}
              onChange={(e) => setClaimCode(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Input label="Service Date" type="date" value={serviceDate} onChange={(e) => setServiceDate(e.target.value)} />
            <Select
              label="Department"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              options={[
                { value: 'OPD', label: 'OPD' },
                { value: 'IPD', label: 'IPD' },
                { value: 'LAB', label: 'Pathology Lab' },
                { value: 'RADIOLOGY', label: 'Radiology' },
                { value: 'PHARMACY', label: 'Pharmacy' },
                { value: 'PHYSIOTHERAPY', label: 'Physiotherapy' },
                { value: 'DENTAL', label: 'Dental' },
                { value: 'DERMATOLOGY', label: 'Dermatology' },
              ]}
            />
            <Input
              label="Invoice # (Optional)"
              placeholder="INV-2083/84-..."
              value={invoiceNumber}
              onChange={(e) => setInvoiceNumber(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="ICD-10 Code"
              placeholder="e.g. J06.9 / M54.5"
              value={diagnosisCode}
              onChange={(e) => setDiagnosisCode(e.target.value)}
            />
            <Input
              label="Diagnosis Name"
              placeholder="e.g. Lumbar Disc Prolapse / Acute URI"
              value={diagnosisName}
              onChange={(e) => setDiagnosisName(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Total Billed Amount (NPR) *"
              type="number"
              min={0}
              step="any"
              placeholder="e.g. 5000"
              value={totalBilled}
              onChange={(e) => setTotalBilled(e.target.value)}
            />
            <Input
              label="Patient Copay (%)"
              type="number"
              min={0}
              max={100}
              step="any"
              value={copayPercent}
              onChange={(e) => setCopayPercent(e.target.value)}
            />
          </div>

          {billedNum > 0 && (
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-border bg-surface-muted/40 p-3 text-xs">
              <div>
                <div className="text-muted">Patient Copay ({copayPctNum}%)</div>
                <div className="mt-0.5 font-mono text-sm font-bold text-foreground">{formatMoney(copayAmtPreview)}</div>
              </div>
              <div>
                <div className="text-muted">Insurer Claimed Receivable ({100 - copayPctNum}%)</div>
                <div className="mt-0.5 font-mono text-sm font-bold text-primary">{formatMoney(claimedAmtPreview)}</div>
              </div>
            </div>
          )}

          <Input
            label="Notes"
            placeholder="Optional clinical or claim notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>
      </Modal>

      {/* Claim Status Transition Modal */}
      <Modal
        open={actionTarget != null}
        onClose={() => setActionTarget(null)}
        title={`Update Claim ${actionTarget?.claimNumber ?? ''}`}
        description={`Transition claim status to ${nextStatus}`}
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setActionTarget(null)}>
              Cancel
            </Button>
            <Button loading={updatingStatus} onClick={() => void handleStatusUpdate()}>
              Confirm {nextStatus}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {(nextStatus === 'APPROVED' || nextStatus === 'PARTIALLY_APPROVED' || nextStatus === 'SETTLED') && (
            <Input
              label={nextStatus === 'SETTLED' ? 'Settled Amount Received (NPR)' : 'Approved Amount (NPR)'}
              type="number"
              min={0}
              step="any"
              value={actionAmount}
              onChange={(e) => setActionAmount(e.target.value)}
            />
          )}
          {nextStatus === 'SETTLED' && (
            <Input
              label="Bank / ConnectIPS Settlement Reference"
              placeholder="e.g. HIB-NEFT-208309"
              value={actionRef}
              onChange={(e) => setActionRef(e.target.value)}
            />
          )}
          {nextStatus === 'REJECTED' && (
            <Input
              label="Rejection Reason"
              placeholder="e.g. Missing ICD-10 / Expired policy"
              value={actionReason}
              onChange={(e) => setActionReason(e.target.value)}
            />
          )}
        </div>
      </Modal>
    </div>
  );
}
