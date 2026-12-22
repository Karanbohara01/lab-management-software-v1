import { useState } from 'react';
import {
  Activity,
  BedDouble,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  FlaskConical,
  Pill,
  Receipt,
  Scan,
  Stethoscope,
} from 'lucide-react';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Badge, type Tone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/PageState';
import { useQuery } from '@/hooks/useQuery';
import { formatMoney } from '@/lib/money';
import { useNavigateFrom } from '@/lib/navigation';
import { formatDateTime } from '@/features/patients/format';
import {
  encountersApi,
  type EncounterListItem,
  type EncounterStatus,
  type EncounterSummaryResponse,
  type EncounterType,
} from './api';

const TYPE_META: Record<EncounterType, { label: string; tone: Tone }> = {
  IPD: { label: 'Inpatient (IPD)', tone: 'critical' },
  OPD: { label: 'Outpatient (OPD)', tone: 'info' },
  EMERGENCY: { label: 'Emergency', tone: 'danger' },
  DAY_CARE: { label: 'Day Care', tone: 'warning' },
  DENTAL: { label: 'Dental', tone: 'success' },
  DERMATOLOGY: { label: 'Dermatology', tone: 'neutral' },
  LAB_ONLY: { label: 'Lab Only', tone: 'neutral' },
};

const STATUS_TONE: Record<EncounterStatus, Tone> = {
  OPEN: 'success',
  CLOSED: 'neutral',
  CANCELLED: 'danger',
};

function EncounterDetailPanel({ encounterId }: { encounterId: number }) {
  const navigate = useNavigateFrom();
  const { data, loading, error, refetch } = useQuery<EncounterSummaryResponse>(
    () => encountersApi.summary(encounterId),
    [encounterId],
  );

  if (loading && !data) {
    return <LoadingState label="Loading consolidated episode summary…" />;
  }
  if (error || !data) {
    return <ErrorState title="Could not load episode details" message={error ?? 'Unknown error'} onRetry={refetch} />;
  }

  return (
    <div className="space-y-4 border-t border-border bg-surface-muted/40 p-4">
      {(data.chiefComplaint || data.diagnosis || data.wardBed) && (
        <div className="grid gap-3 rounded-lg border border-border bg-surface p-3 sm:grid-cols-3">
          {data.wardBed && (
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">Ward / Bed</div>
              <div className="mt-0.5 text-sm font-medium text-foreground">{data.wardBed}</div>
            </div>
          )}
          {data.chiefComplaint && (
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">Chief Complaint</div>
              <div className="mt-0.5 text-sm text-foreground">{data.chiefComplaint}</div>
            </div>
          )}
          {data.diagnosis && (
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">Diagnosis</div>
              <div className="mt-0.5 text-sm font-medium text-foreground">{data.diagnosis}</div>
            </div>
          )}
        </div>
      )}

      {/* Consolidated Cross-Department Bill Rollup */}
      <div className="rounded-lg border border-border bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Receipt className="h-4 w-4 text-primary" aria-hidden />
            Consolidated Episode Bill
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs tabular-nums">
            <span>
              Billed: <strong className="text-foreground">{formatMoney(data.totalBilled)}</strong>
            </span>
            <span>
              Paid / Deposits: <strong className="text-success">{formatMoney(data.totalPaid)}</strong>
            </span>
            <span>
              Balance:{' '}
              <strong className={data.balanceDue > 0 ? 'text-danger' : 'text-success'}>
                {formatMoney(data.balanceDue)}
              </strong>
            </span>
          </div>
        </div>
        {data.departmentBreakdown.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-surface-muted/60 text-[11px] uppercase text-muted">
                <tr>
                  <th className="px-4 py-2">Department</th>
                  <th className="px-4 py-2 text-right">Items</th>
                  <th className="px-4 py-2 text-right">Billed</th>
                  <th className="px-4 py-2 text-right">Paid</th>
                  <th className="px-4 py-2 text-right">Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60 tabular-nums">
                {data.departmentBreakdown.map((row) => (
                  <tr key={row.department}>
                    <td className="px-4 py-2 font-medium text-foreground">{row.department}</td>
                    <td className="px-4 py-2 text-right text-muted">{row.itemCount}</td>
                    <td className="px-4 py-2 text-right font-medium">{formatMoney(row.billed)}</td>
                    <td className="px-4 py-2 text-right text-success">{formatMoney(row.paid)}</td>
                    <td className="px-4 py-2 text-right font-semibold">
                      <span className={row.balance > 0 ? 'text-danger' : 'text-muted'}>
                        {formatMoney(row.balance)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="px-4 py-3 text-xs text-muted">No billable charges posted to this episode yet.</p>
        )}
      </div>

      {/* Linked Clinical & Financial Work */}
      <div className="grid gap-3 md:grid-cols-2">
        {data.labOrders.length > 0 && (
          <div className="rounded-lg border border-border bg-surface p-3">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
              <FlaskConical className="h-3.5 w-3.5 text-primary" aria-hidden />
              Laboratory Orders ({data.labOrders.length})
            </div>
            <ul className="space-y-1.5 text-xs">
              {data.labOrders.map((lo) => (
                <li key={lo.id} className="flex items-start justify-between gap-2 rounded bg-surface-muted/40 px-2.5 py-1.5">
                  <div>
                    <button
                      type="button"
                      onClick={() => navigate(`/app/orders/${lo.id}`)}
                      className="font-mono font-semibold text-primary hover:underline"
                    >
                      {lo.orderNumber}
                    </button>
                    <div className="text-[11px] text-muted">{lo.testNames.join(', ') || 'Lab panel'}</div>
                  </div>
                  <div className="text-right tabular-nums">
                    <div className="font-medium">{formatMoney(lo.totalAmount)}</div>
                    {lo.billedToIpd ? (
                      <Badge tone="info" variant="subtle">IPD Folio</Badge>
                    ) : (
                      <Badge tone="neutral" variant="subtle">{lo.status}</Badge>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

        {data.radiologyOrders.length > 0 && (
          <div className="rounded-lg border border-border bg-surface p-3">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
              <Scan className="h-3.5 w-3.5 text-primary" aria-hidden />
              Radiology & Imaging ({data.radiologyOrders.length})
            </div>
            <ul className="space-y-1.5 text-xs">
              {data.radiologyOrders.map((ro) => (
                <li key={ro.id} className="flex items-start justify-between gap-2 rounded bg-surface-muted/40 px-2.5 py-1.5">
                  <div>
                    <span className="font-mono font-semibold text-foreground">{ro.orderNumber}</span>
                    <div className="text-[11px] text-muted">{ro.procedures.join(', ') || 'Imaging study'}</div>
                  </div>
                  <div className="text-right tabular-nums">
                    <div className="font-medium">{formatMoney(ro.totalAmount)}</div>
                    <Badge tone={ro.paymentStatus === 'PAID' ? 'success' : 'neutral'} variant="subtle">
                      {ro.paymentStatus}
                    </Badge>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

        {data.prescriptions.length > 0 && (
          <div className="rounded-lg border border-border bg-surface p-3">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
              <Pill className="h-3.5 w-3.5 text-primary" aria-hidden />
              Prescriptions ({data.prescriptions.length})
            </div>
            <ul className="space-y-1.5 text-xs">
              {data.prescriptions.map((rx) => (
                <li key={rx.id} className="flex items-start justify-between gap-2 rounded bg-surface-muted/40 px-2.5 py-1.5">
                  <div>
                    <span className="font-mono font-semibold text-foreground">{rx.prescriptionNumber}</span>
                    <div className="text-[11px] text-muted">
                      {rx.itemCount} item(s) · {rx.doctorName}
                    </div>
                  </div>
                  <Badge tone={rx.status === 'COMPLETED' ? 'success' : 'warning'} variant="subtle">
                    {rx.status}
                  </Badge>
                </li>
              ))}
            </ul>
          </div>
        )}

        {data.pharmacySales.length > 0 && (
          <div className="rounded-lg border border-border bg-surface p-3">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
              <Pill className="h-3.5 w-3.5 text-success" aria-hidden />
              Pharmacy Dispensing ({data.pharmacySales.length})
            </div>
            <ul className="space-y-1.5 text-xs">
              {data.pharmacySales.map((s) => (
                <li key={s.id} className="flex items-start justify-between gap-2 rounded bg-surface-muted/40 px-2.5 py-1.5">
                  <div>
                    <span className="font-mono font-semibold text-foreground">{s.invoiceNumber}</span>
                    <div className="text-[11px] text-muted">{s.paymentMethod}</div>
                  </div>
                  <div className="text-right tabular-nums">
                    <div className="font-medium">{formatMoney(s.netTotal)}</div>
                    <Badge tone={s.status === 'BILLED_TO_IPD' ? 'info' : 'success'} variant="subtle">
                      {s.status}
                    </Badge>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

        {data.invoices.length > 0 && (
          <div className="rounded-lg border border-border bg-surface p-3">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
              <Receipt className="h-3.5 w-3.5 text-primary" aria-hidden />
              IRD Tax Invoices ({data.invoices.length})
            </div>
            <ul className="space-y-1.5 text-xs">
              {data.invoices.map((inv) => (
                <li key={inv.id} className="flex items-start justify-between gap-2 rounded bg-surface-muted/40 px-2.5 py-1.5">
                  <div>
                    <button
                      type="button"
                      onClick={() => navigate(`/app/invoices/${inv.id}`)}
                      className="font-mono font-semibold text-primary hover:underline"
                    >
                      {inv.invoiceNumber || `Draft #${inv.id}`}
                    </button>
                    <div className="text-[11px] text-muted">
                      {inv.sourceModule} {inv.sourceReference ? `· ${inv.sourceReference}` : ''}
                    </div>
                  </div>
                  <div className="text-right tabular-nums">
                    <div className="font-medium">{formatMoney(inv.totalAmount)}</div>
                    <Badge tone={inv.balance <= 0 ? 'success' : 'warning'} variant="subtle">
                      {inv.balance <= 0 ? 'PAID' : `Due ${formatMoney(inv.balance)}`}
                    </Badge>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

        {data.ipdCharges.length > 0 && (
          <div className="rounded-lg border border-border bg-surface p-3 md:col-span-2">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
              <BedDouble className="h-3.5 w-3.5 text-primary" aria-hidden />
              IPD Folio Charges ({data.ipdCharges.length}) & Advance Deposits ({data.ipdDeposits.length})
            </div>
            <div className="max-h-56 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border text-[11px] text-muted">
                  <tr>
                    <th className="py-1 pr-3">Type</th>
                    <th className="py-1 pr-3">Description</th>
                    <th className="py-1 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50 tabular-nums">
                  {data.ipdCharges.map((c) => (
                    <tr key={c.id}>
                      <td className="py-1.5 pr-3 font-mono text-[11px] text-muted">{c.chargeType}</td>
                      <td className="py-1.5 pr-3 text-foreground">{c.description}</td>
                      <td className="py-1.5 text-right font-medium">{formatMoney(c.totalAmount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function PatientEncountersTab({ patientId }: { patientId: number }) {
  const { data, loading, error, refetch } = useQuery<EncounterListItem[]>(
    () => encountersApi.byPatient(patientId),
    [patientId],
  );
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const openCount = (data ?? []).filter((e) => e.status === 'OPEN').length;
  const totalBalance = (data ?? []).reduce((sum, e) => sum + (e.balanceDue ?? 0), 0);

  return (
    <Card>
      <CardHeader
        title="Encounters & Episodes of Care"
        description="Unified clinical timeline across OPD, Inpatient (IPD), Dental, Dermatology, Lab, Radiology, and Pharmacy with consolidated billing per episode."
        action={
          data && data.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {openCount > 0 && (
                <Badge tone="success" variant="subtle">
                  {openCount} Open Episode{openCount > 1 ? 's' : ''}
                </Badge>
              )}
              {totalBalance > 0 && (
                <Badge tone="danger" variant="subtle">
                  Total Due: {formatMoney(totalBalance)}
                </Badge>
              )}
            </div>
          ) : undefined
        }
      />
      <CardBody className="p-0">
        {loading && !data ? (
          <div className="p-6">
            <LoadingState label="Loading patient encounters…" />
          </div>
        ) : error ? (
          <div className="p-6">
            <ErrorState title="Could not load encounters" message={error} onRetry={refetch} />
          </div>
        ) : !data || data.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No clinical encounters recorded yet"
              message="Episodes are created automatically when this patient checks into OPD, IPD, Dental, or Dermatology."
            />
          </div>
        ) : (
          <div className="divide-y divide-border">
            {data.map((enc) => {
              const meta = TYPE_META[enc.type] ?? { label: enc.type, tone: 'neutral' as Tone };
              const isOpen = expandedId === enc.id;
              return (
                <div key={enc.id}>
                  <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 hover:bg-surface-muted/30">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={meta.tone} variant="subtle">
                          {meta.label}
                        </Badge>
                        <Badge tone={STATUS_TONE[enc.status]} variant="subtle">
                          {enc.status}
                        </Badge>
                        <span className="font-mono text-xs font-semibold text-foreground">
                          {enc.encounterNumber}
                        </span>
                        {enc.originReference && (
                          <span className="font-mono text-xs text-muted">({enc.originReference})</span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
                        <span className="inline-flex items-center gap-1">
                          <Activity className="h-3.5 w-3.5" aria-hidden />
                          {formatDateTime(enc.startedAt)}
                          {enc.endedAt ? ` → ${formatDateTime(enc.endedAt)}` : ' · Ongoing'}
                        </span>
                        {enc.doctorName && (
                          <span className="inline-flex items-center gap-1 text-foreground">
                            <Stethoscope className="h-3.5 w-3.5 text-muted" aria-hidden />
                            {enc.doctorName}
                            {enc.departmentName ? ` · ${enc.departmentName}` : ''}
                          </span>
                        )}
                        {enc.wardBed && (
                          <span className="inline-flex items-center gap-1">
                            <BedDouble className="h-3.5 w-3.5" aria-hidden />
                            {enc.wardBed}
                          </span>
                        )}
                      </div>
                      {enc.clinicalSummary && (
                        <p className="line-clamp-1 text-xs text-foreground">
                          <ClipboardList className="mr-1 inline h-3.5 w-3.5 text-muted" aria-hidden />
                          {enc.clinicalSummary}
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px] text-muted">
                        {enc.labOrderCount > 0 && <span>{enc.labOrderCount} Lab</span>}
                        {enc.radiologyOrderCount > 0 && <span>· {enc.radiologyOrderCount} Radiology</span>}
                        {enc.prescriptionCount > 0 && <span>· {enc.prescriptionCount} Rx</span>}
                        {enc.pharmacySaleCount > 0 && <span>· {enc.pharmacySaleCount} Pharmacy</span>}
                        {enc.invoiceCount > 0 && <span>· {enc.invoiceCount} Invoice</span>}
                      </div>
                    </div>

                    <div className="flex items-center gap-4">
                      <div className="text-right text-xs tabular-nums">
                        <div className="text-muted">
                          Billed <strong className="text-foreground">{formatMoney(enc.totalBilled)}</strong>
                        </div>
                        <div className={enc.balanceDue > 0 ? 'font-semibold text-danger' : 'text-success'}>
                          {enc.balanceDue > 0 ? `Due ${formatMoney(enc.balanceDue)}` : 'Settled'}
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setExpandedId(isOpen ? null : enc.id)}
                      >
                        {isOpen ? (
                          <>
                            Hide bill <ChevronUp className="h-3.5 w-3.5" aria-hidden />
                          </>
                        ) : (
                          <>
                            View episode <ChevronDown className="h-3.5 w-3.5" aria-hidden />
                          </>
                        )}
                      </Button>
                    </div>
                  </div>
                  {isOpen && <EncounterDetailPanel encounterId={enc.id} />}
                </div>
              );
            })}
          </div>
        )}
      </CardBody>
    </Card>
  );
}
