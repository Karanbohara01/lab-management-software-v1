import { useParams, Link } from 'react-router-dom';
import { ShieldCheck, AlertTriangle, Building2, User, Calendar, Microscope } from 'lucide-react';
import { httpClient } from '@/api/client';
import { councilRegistration, signatoryName } from '@/lib/signatory';
import { useQuery } from '@/hooks/useQuery';
import { Badge } from '@/components/ui/Badge';
import { LoadingState, ErrorState } from '@/components/ui/PageState';
import { BrandMark } from '@/components/brand/BrandMark';
import { adToBs } from '@/lib/nepaliDate';

interface PublicCaseVerification {
  valid: boolean;
  caseNumber: string;
  reportCategory: string;
  accessionNumber: string | null;
  maskedPatientName: string;
  patientAgeSex: string | null;
  specimenType: string;
  panelName: string | null;
  impression: string;
  pathologistName: string | null;
  pathologistQualification: string | null;
  pathologistCouncilNo: string | null;
  status: string;
  receiptDate: string | null;
  dispatchDate: string | null;
  finalizedAt: string | null;
  laboratoryName: string | null;
  laboratoryAddress: string | null;
  laboratoryPhone: string | null;
}

export function VerifyCasePage() {
  const { token } = useParams<{ token: string }>();

  const { data, loading, error } = useQuery(
    () =>
      token
        ? httpClient
            .get<PublicCaseVerification>(`/public/pathology-cases/${encodeURIComponent(token)}`)
            .then((r) => r.data)
        : Promise.resolve(null as unknown as PublicCaseVerification),
    [token],
  );

  const fmtDate = (iso: string | null) => {
    if (!iso) return '—';
    const bs = adToBs(iso);
    return bs ? `${bs.formatted} BS (${iso})` : iso;
  };

  return (
    <div className="min-h-screen bg-surface-muted/60 px-4 py-8 sm:py-12">
      <div className="mx-auto w-full max-w-2xl space-y-6">
        <header className="flex flex-col items-center gap-2 text-center">
          <Link to="/" aria-label="LIMS home">
            <BrandMark className="h-11 w-auto" />
          </Link>
          <h1 className="text-xl font-bold tracking-tight text-foreground">
            Pathology Case Verification
          </h1>
          <p className="text-xs text-muted-foreground">
            Histopathology, Immunohistochemistry (IHC) &amp; Molecular Pathology Authenticity Check
          </p>
        </header>

        {loading && !data ? (
          <div className="rounded-xl border border-border bg-surface p-10 text-center">
            <LoadingState label="Verifying case authenticity…" />
          </div>
        ) : error || !data?.valid ? (
          <div className="rounded-2xl border border-destructive/30 bg-surface p-6 shadow-md">
            <div className="flex items-center gap-3 text-destructive">
              <AlertTriangle className="h-6 w-6 shrink-0" />
              <div>
                <h2 className="text-base font-semibold">Case Not Verified</h2>
                <p className="text-xs opacity-90">
                  No matching pathology case was found for this verification link.
                </p>
              </div>
            </div>
            {error && <div className="mt-3"><ErrorState message={error} /></div>}
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-emerald-500/30 bg-surface shadow-md">
            <div className="flex items-center justify-between border-b border-emerald-500/20 bg-emerald-500/10 px-6 py-4 text-emerald-800 dark:text-emerald-300">
              <div className="flex items-center gap-3">
                <ShieldCheck className="h-6 w-6 text-emerald-600 dark:text-emerald-400" />
                <div>
                  <h2 className="text-base font-semibold">Verified Genuine Pathology Report</h2>
                  <p className="text-xs opacity-85">
                    {data.reportCategory} · Case #{data.caseNumber}
                  </p>
                </div>
              </div>
              <Badge tone={data.status === 'FINALIZED' ? 'success' : 'warning'}>{data.status}</Badge>
            </div>

            <div className="space-y-4 p-6 text-sm">
              {data.laboratoryName && (
                <div className="flex items-start gap-2.5 rounded-lg border border-border bg-surface-muted/30 p-3 text-xs">
                  <Building2 className="mt-0.5 h-4 w-4 text-primary shrink-0" />
                  <div>
                    <div className="font-semibold text-foreground">{data.laboratoryName}</div>
                    {(data.laboratoryAddress || data.laboratoryPhone) && (
                      <div className="text-muted">
                        {[data.laboratoryAddress, data.laboratoryPhone].filter(Boolean).join(' · ')}
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
                <div className="rounded-lg border border-border/70 p-3">
                  <div className="text-muted flex items-center gap-1.5">
                    <User className="h-3.5 w-3.5" /> Patient (Masked)
                  </div>
                  <div className="mt-1 font-semibold text-foreground">{data.maskedPatientName}</div>
                  {data.patientAgeSex && <div className="text-muted">{data.patientAgeSex}</div>}
                </div>
                <div className="rounded-lg border border-border/70 p-3">
                  <div className="text-muted flex items-center gap-1.5">
                    <Microscope className="h-3.5 w-3.5" /> Specimen / Panel
                  </div>
                  <div className="mt-1 font-semibold text-foreground">{data.panelName || data.specimenType}</div>
                  {data.panelName && <div className="text-muted">{data.specimenType}</div>}
                </div>
              </div>

              <div className="rounded-lg border-2 border-primary/30 bg-primary/5 p-3.5">
                <div className="text-[11px] font-bold uppercase tracking-wide text-primary">
                  Diagnosis / Final Impression
                </div>
                <p className="mt-1 font-semibold whitespace-pre-wrap text-foreground">{data.impression}</p>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs text-muted pt-1">
                <div className="flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5" />
                  <span>Receipt: {fmtDate(data.receiptDate)}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5" />
                  <span>Dispatch: {fmtDate(data.dispatchDate)}</span>
                </div>
              </div>

              {data.pathologistName && (
                <div className="border-t border-border pt-3 text-xs">
                  <span className="text-muted">Authorized Signatory: </span>
                  <span className="font-semibold text-foreground">{signatoryName(data.pathologistName)}</span>
                  {data.pathologistQualification && (
                    <span className="text-muted"> · {data.pathologistQualification}</span>
                  )}
                  {data.pathologistCouncilNo && (
                    <span className="font-mono text-muted"> ({councilRegistration(data.pathologistCouncilNo)})</span>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
