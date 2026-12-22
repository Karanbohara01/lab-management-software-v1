import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useParams, useSearchParams } from 'react-router-dom';
import { BedDouble, Building2, Check, CreditCard, Plus, Sparkles, Stethoscope, Trash2, X, Zap } from 'lucide-react';
import { PageHeader } from '@/components/PageHeader';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Combobox } from '@/components/ui/Combobox';
import { Textarea } from '@/components/ui/Textarea';
import { Alert } from '@/components/ui/Alert';
import { LoadingState } from '@/components/ui/PageState';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useScrollToTopOnError } from '@/hooks/useScrollToTopOnError';
import { useUnsavedChanges } from '@/hooks/useUnsavedChanges';
import { readScoped, writeScoped } from '@/lib/userScopedStorage';
import { useBackTarget, useNavigateFrom } from '@/lib/navigation';
import { useToast } from '@/components/ui/toast';
import { ApiError } from '@/types/api';
import { formatMoney } from '@/lib/money';
import { patientsApi } from '@/features/patients/api';
import { PatientPicker } from '@/features/patients/PatientPicker';
import { doctorsApi } from '@/features/doctors/api';
import type { Doctor, ReferrerType } from '@/features/doctors/types';
import { DoctorFormModal } from '@/features/doctors/DoctorFormModal';
import { pathologyOpsApi } from '@/features/pathologyOps/api';
import type { LabB2bPartner, PartnerCatalogItem } from '@/features/pathologyOps/types';
import { testCatalogApi } from '@/features/catalog/api';
import { TestPicker } from '@/features/catalog/TestPicker';
import { branchesApi, type Branch } from '@/features/branches/api';
import { useAuth } from '@/features/auth/useAuth';
import { useModuleAccess } from '@/features/auth/useModuleAccess';
import { appointmentsApi } from '@/features/appointments/api';
import { ipdApi } from '@/features/ipd/api';
import type { IpdAdmission } from '@/features/ipd/types';
import { PERMISSIONS } from '@/features/auth/permissions';
import { invoicesApi } from '@/features/billing/api';
import type { PaymentMethod } from '@/features/billing/types';
import type { TestListItem } from '@/features/catalog/types';
import { useT } from '@/i18n';
import { readScopedJson, writeScopedJson } from '@/lib/userScopedStorage';
import { ordersApi } from './api';
import type { DiscountType, OrderPricing, OrderPriority } from './types';
import { PricingSummary } from './PricingSummary';
import { SpecimenCollectionGuide } from './SpecimenCollectionGuide';
import { OrderPrescriptionPicker } from './OrderPrescriptionPicker';
import type { SpecimenType } from '@/features/catalog/types';

/**
 * Base key for the front-desk's last few referrers; `userScopedStorage` appends the signed-in
 * user's id. Hoisted out of the component so the scoped base name is declared once, next to this
 * note: every clinic here shares one browser origin, so an unscoped key handed the next account
 * to sign in on a shared reception PC the previous lab's referrer shortlist.
 */
const RECENT_DOCTORS_KEY = 'lims:recent_referrers';

/** Just the fields the order builder shows for the selected patient. */
interface PickedPatient {
  id: number;
  mrn: string;
  fullName: string;
  phone: string | null;
}

interface Row {
  testId: number;
  testCode: string;
  testName: string;
  departmentName: string;
  unitPrice: number;
  quantity: number;
  lineDiscount: number;
  specimenType?: SpecimenType;
}

const ZERO_PRICING: OrderPricing = {
  subtotal: 0,
  discountType: 'NONE',
  discountValue: 0,
  discountAmount: 0,
  taxableAmount: 0,
  taxRate: 0,
  taxAmount: 0,
  totalAmount: 0,
};

export function OrderBuilderPage() {
  const t = useT();
  const { id } = useParams<{ id: string }>();
  const isEdit = !!id;
  const [searchParams] = useSearchParams();
  const navigate = useNavigateFrom();
  const location = useLocation();
  const { back } = useBackTarget();
  const toast = useToast();
  const { user, hasPermission } = useAuth();
  const { hasIpd } = useModuleAccess();
  const isBranchScoped = !!user?.homeBranchId;
  const canBill = hasPermission(PERMISSIONS.INVOICE_WRITE);
  const canAddReferrer = hasPermission(PERMISSIONS.DOCTOR_WRITE);

  const [loading, setLoading] = useState(
    isEdit || !!searchParams.get('patientId') || !!searchParams.get('appointmentId'),
  );
  const [patient, setPatient] = useState<PickedPatient | null>(null);
  const [activeIpd, setActiveIpd] = useState<IpdAdmission | null>(null);
  const [chargeToIpd, setChargeToIpd] = useState(() => searchParams.get('chargeToIpd') === '1');
  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchId, setBranchId] = useState('');
  const [referringDoctorId, setReferringDoctorId] = useState('');
  const [billToClientId, setBillToClientId] = useState('');
  const [prescriptionDocumentId, setPrescriptionDocumentId] = useState<number | null>(null);
  const [clinicalNotes, setClinicalNotes] = useState('');
  const [priority, setPriority] = useState<OrderPriority>('ROUTINE');
  const [rows, setRows] = useState<Row[]>([]);
  const [discountType, setDiscountType] = useState<DiscountType>('NONE');
  const [discountValue, setDiscountValue] = useState('0');
  const [taxRate, setTaxRate] = useState('0');
  const [pricing, setPricing] = useState<OrderPricing>(ZERO_PRICING);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  useScrollToTopOnError(formError);

  // Quick-add popular tests/profiles strip
  const [popularTests, setPopularTests] = useState<TestListItem[]>([]);

  // Express Front-Desk Billing Checkout state. `userScopedStorage` appends the signed-in user's
  // id: on a shared reception PC this used to be one global key, so the receptionist who works
  // with express checkout off handed it off to whoever signed in next.
  const EXPRESS_BILL_KEY = 'lims:express_checkout_pref';
  const [expressCheckout, setExpressCheckout] = useState(
    () => readScoped(EXPRESS_BILL_KEY) !== '0',
  );
  const [settleMode, setSettleMode] = useState<'FULL' | 'PARTIAL' | 'UNPAID'>('FULL');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('CASH');
  const [partialAmount, setPartialAmount] = useState('');
  const [payReference, setPayReference] = useState('');

  const toggleExpressCheckout = (checked: boolean) => {
    setExpressCheckout(checked);
    writeScoped(EXPRESS_BILL_KEY, checked ? '1' : '0');
  };

  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [quickReferrerOpen, setQuickReferrerOpen] = useState(false);
  const [quickReferrerType, setQuickReferrerType] = useState<ReferrerType>('CLIENT');
  const [recentDoctorIds, setRecentDoctorIds] = useState<number[]>(() =>
    readScopedJson<number[]>(RECENT_DOCTORS_KEY, []),
  );

  const recordRecentDoctor = (idStr: string) => {
    if (!idStr) return;
    const idNum = Number(idStr);
    if (!idNum) return;
    const updated = [idNum, ...recentDoctorIds.filter((id) => id !== idNum)].slice(0, 4);
    writeScopedJson(RECENT_DOCTORS_KEY, updated);
    setRecentDoctorIds(updated);
  };

  const recentDoctors = useMemo(() => {
    return recentDoctorIds
      .map((id) => doctors.find((d) => d.id === id))
      .filter((d): d is Doctor => !!d);
  }, [recentDoctorIds, doctors]);

  const selectedReferrer = useMemo(
    () => (referringDoctorId ? doctors.find((d) => String(d.id) === referringDoctorId) ?? null : null),
    [doctors, referringDoctorId],
  );

  // ---- institutional clients (contract rate cards) ------------------
  const [clients, setClients] = useState<LabB2bPartner[]>([]);
  const selectedClient = useMemo(
    () => (billToClientId ? clients.find((c) => String(c.id) === billToClientId) ?? null : null),
    [clients, billToClientId],
  );

  /**
   * Picking a referrer who belongs to a client proposes that client's rate card, because that is
   * nearly always the intent and forgetting it would silently bill a contracted hospital at
   * walk-in rates. Only ever a proposal: it is shown as a chip the user can clear back to
   * self-pay, and the server applies a rate card only when explicitly told to.
   */
  const applyReferrerClientDefault = (referrerIdStr: string) => {
    const referrer = referrerIdStr ? doctors.find((d) => String(d.id) === referrerIdStr) : null;
    setBillToClientId(referrer?.b2bPartnerId ? String(referrer.b2bPartnerId) : '');
  };

  const chooseReferrer = (idStr: string) => {
    setReferringDoctorId(idStr);
    applyReferrerClientDefault(idStr);
    recordRecentDoctor(idStr);
  };

  // ---- initial load -------------------------------------------------
  useEffect(() => {
    doctorsApi.list({ activeOnly: true, size: 200 }).then((res) => setDoctors(res.content));
    // Non-fatal: without the client list the builder still works, just self-pay only.
    pathologyOpsApi
      .listPartners()
      .then((list) => setClients(list.filter((c) => c.active)))
      .catch(() => setClients([]));
    testCatalogApi
      .list({ activeOnly: true, size: 14 })
      .then((res) => {
        // Surface profiles & common routine tests first for 1-click reception order entry
        const sorted = [...res.content].sort((a, b) => {
          if (a.type === 'PROFILE' && b.type !== 'PROFILE') return -1;
          if (b.type === 'PROFILE' && a.type !== 'PROFILE') return 1;
          return a.name.localeCompare(b.name);
        });
        setPopularTests(sorted.slice(0, 10));
      })
      .catch(() => setPopularTests([]));
  }, []);

  useEffect(() => {
    if (isBranchScoped) return;
    branchesApi.list(true).then(setBranches);
  }, [isBranchScoped]);

  useEffect(() => {
    if (!hasIpd || !patient?.id || isEdit) {
      setActiveIpd(null);
      setChargeToIpd(false);
      return;
    }
    let cancelled = false;
    ipdApi.admissions
      .byPatient(patient.id)
      .then((list) => {
        if (cancelled) return;
        const admitted = list.find((a) => a.status === 'ADMITTED') ?? null;
        setActiveIpd(admitted);
        if (!admitted) setChargeToIpd(false);
      })
      .catch(() => {
        if (!cancelled) setActiveIpd(null);
      });
    return () => {
      cancelled = true;
    };
  }, [hasIpd, patient?.id, isEdit]);

  useEffect(() => {
    async function bootstrap() {
      if (isEdit) {
        const order = await ordersApi.get(Number(id));
        if (order.status !== 'DRAFT') {
          navigate(`/app/orders/${order.id}`, { replace: true });
          return;
        }
        setPatient({
          id: order.patientId,
          mrn: order.patientMrn,
          fullName: order.patientName,
          phone: null,
        });
        setBranchId(String(order.branchId));
        setReferringDoctorId(order.referringDoctorId ? String(order.referringDoctorId) : '');
        // Kept as saved rather than re-derived from the referrer: an order already billed to a
        // client (or deliberately left self-pay) must reopen exactly as it was priced.
        setBillToClientId(order.billToClientId ? String(order.billToClientId) : '');
        setPrescriptionDocumentId(order.prescription?.id ?? null);
        setClinicalNotes(order.clinicalNotes ?? '');
        setPriority(order.priority ?? 'ROUTINE');
        setRows(
          order.items.map((it) => ({
            testId: it.testId,
            testCode: it.testCode,
            testName: it.testName,
            departmentName: it.departmentName,
            unitPrice: it.catalogPrice ?? it.unitPrice,
            quantity: it.quantity,
            lineDiscount: it.lineDiscount,
          })),
        );
        setDiscountType(order.pricing.discountType);
        setDiscountValue(String(order.pricing.discountValue));
        setTaxRate(String(order.pricing.taxRate));
      } else {
        const preset = searchParams.get('patientId');
        if (preset) {
          const p = await patientsApi.get(Number(preset));
          setPatient({
            id: p.id,
            mrn: p.mrn,
            fullName: p.fullName,
            phone: p.phone,
          });
          if (p.referringDoctorId) setReferringDoctorId(String(p.referringDoctorId));
        }

        // Converting a booked appointment: carry its expected tests across. The appointment
        // stores catalog references only (never a price), so current rates are read from the
        // catalog here — and the server re-prices authoritatively on save regardless.
        const appointmentId = searchParams.get('appointmentId');
        if (appointmentId) {
          const appt = await appointmentsApi.get(Number(appointmentId));
          if (appt.referringDoctorId) setReferringDoctorId(String(appt.referringDoctorId));
          if (appt.branchId) setBranchId(String(appt.branchId));
          if (appt.items.length > 0) {
            const tests = await Promise.all(appt.items.map((it) => testCatalogApi.get(it.testId)));
            setRows(
              appt.items.map((it, i) => ({
                testId: it.testId,
                testCode: it.testCode,
                testName: it.testName,
                departmentName: it.departmentName,
                unitPrice: tests[i]?.price ?? 0,
                quantity: it.quantity,
                lineDiscount: 0,
                specimenType: tests[i]?.specimenType,
              })),
            );
          }
        }
      }
      setLoading(false);
    }
    bootstrap().catch(() => {
      toast.error(t('Unable to load the order builder'));
      setLoading(false);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  /**
   * This form is plain state, so there's no `isDirty` to read: compare what's on screen against
   * the snapshot taken once loading finished (an empty form, the order being edited, or whatever
   * a patient/appointment preset filled in). Anything the user changed after that is unsaved work.
   */
  const snapshot = JSON.stringify({
    patient: patient?.id ?? null,
    branchId,
    referringDoctorId,
    billToClientId,
    prescriptionDocumentId,
    clinicalNotes,
    priority,
    rows,
    discountType,
    discountValue,
    taxRate,
  });
  const baseline = useRef<string | null>(null);
  useEffect(() => {
    if (!loading && baseline.current === null) baseline.current = snapshot;
  }, [loading, snapshot]);
  const isDirty = baseline.current !== null && snapshot !== baseline.current;
  const { allowNextNavigation, dialog: unsavedDialog } = useUnsavedChanges(isDirty);

  // ---- pricing preview (debounced) --------------------------------
  const priceInputs = useMemo(
    () => ({
      items: rows.map((r) => ({ testId: r.testId, quantity: r.quantity, lineDiscount: r.lineDiscount })),
      discountType,
      discountValue: Number(discountValue) || 0,
      taxRate: Number(taxRate) || 0,
      billToClientId: billToClientId ? Number(billToClientId) : null,
    }),
    [rows, discountType, discountValue, taxRate, billToClientId],
  );
  const debouncedInputs = useDebouncedValue(priceInputs, 350);

  useEffect(() => {
    if (debouncedInputs.items.length === 0) {
      setPricing({ ...ZERO_PRICING, discountType, taxRate: Number(taxRate) || 0 });
      return;
    }
    let cancelled = false;
    ordersApi
      .preview(debouncedInputs)
      .then((p) => {
        if (!cancelled) setPricing(p);
      })
      .catch(() => {
        /* preview failures are non-fatal; the server recomputes on save */
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedInputs]);

  /**
   * The selected client's price for every catalogue test, so the picker and the quick-add chips
   * can offer the price that will actually be charged.
   *
   * <p>Without this the chips show catalogue prices while the rows below charge contract rates —
   * you click NPR 400 and the line says NPR 780 — and the only way to learn the real price is to
   * add the test first, which is what made the form feel like it had to be filled in order.
   */
  const [clientPrices, setClientPrices] = useState<Map<number, PartnerCatalogItem>>(new Map());
  useEffect(() => {
    if (!billToClientId) {
      setClientPrices(new Map());
      return;
    }
    let cancelled = false;
    pathologyOpsApi
      .getClientPriceList(Number(billToClientId))
      .then((list) => {
        if (!cancelled) setClientPrices(new Map(list.map((i) => [i.id, i])));
      })
      .catch(() => {
        // Non-fatal: the server still prices the order correctly, the picker just shows catalogue.
        if (!cancelled) setClientPrices(new Map());
      });
    return () => {
      cancelled = true;
    };
  }, [billToClientId]);

  /** Billed contract rate for a test, falling back to catalogue price for self-pay. */
  const offerPriceFor = (testId: number, catalogPrice: number) =>
    clientPrices.get(testId)?.contractPrice ?? catalogPrice;

  /**
   * Prices as the server resolved them, keyed by test. The rows themselves only ever hold the
   * catalogue price they were picked at, so this is what the table renders once a client is
   * chosen — the rate-card formula stays server-side and is never reimplemented here.
   */
  const resolvedRates = useMemo(() => {
    const map = new Map<
      number,
      { unitPrice: number; catalogPrice: number; lineDiscount: number; lineTotal: number; b2bDiscount: number }
    >();
    for (const line of pricing.lines ?? []) {
      map.set(line.testId, {
        unitPrice: line.unitPrice,
        catalogPrice: line.catalogPrice,
        lineDiscount: line.lineDiscount ?? 0,
        lineTotal: line.lineTotal ?? line.unitPrice,
        b2bDiscount: line.b2bDiscount ?? 0,
      });
    }
    return map;
  }, [pricing.lines]);

  /**
   * The billed unit rate (contract price for B2B clients, catalogue price for self-pay).
   */
  const rateFor = (row: Row) =>
    resolvedRates.get(row.testId)?.unitPrice ??
    clientPrices.get(row.testId)?.contractPrice ??
    row.unitPrice;

  /** Per-line B2B wholesale discount (applied on the client ledger, not deducted from the bill). */
  const b2bLineDiscountFor = (row: Row) => {
    if (!billToClientId) return 0;
    const resolved = resolvedRates.get(row.testId);
    if (resolved) return resolved.b2bDiscount;
    return (clientPrices.get(row.testId)?.discountAmount ?? 0) * row.quantity;
  };

  /** Billed line total (contractPrice * qty - manualDiscount). */
  const lineTotalFor = (row: Row) => {
    const resolved = resolvedRates.get(row.testId);
    if (resolved) return resolved.lineTotal;
    return Math.max(0, rateFor(row) * row.quantity - row.lineDiscount);
  };

  const clientSavings = useMemo(
    () =>
      rows.reduce((sum, row) => {
        const resolved = resolvedRates.get(row.testId);
        if (!resolved) return sum;
        const netLedgerForLine = resolved.unitPrice * row.quantity - resolved.b2bDiscount;
        return sum + Math.max(0, resolved.catalogPrice * row.quantity - netLedgerForLine);
      }, 0),
    [rows, resolvedRates],
  );

  // ---- save -------------------------------------------------------
  const save = async (confirm: boolean) => {
    setFormError(null);
    if (!patient) return setFormError(t('Select a patient.'));
    if (rows.length === 0) return setFormError(t('Add at least one test.'));
    setSaving(true);
    try {
      const payload = {
        patientId: patient.id,
        branchId: !isBranchScoped && branchId ? Number(branchId) : undefined,
        referringDoctorId: referringDoctorId ? Number(referringDoctorId) : null,
        billToClientId: billToClientId ? Number(billToClientId) : null,
        prescriptionDocumentId: prescriptionDocumentId ?? null,
        clinicalNotes: clinicalNotes || undefined,
        priority,
        items: rows.map((r) => ({ testId: r.testId, quantity: r.quantity, lineDiscount: r.lineDiscount })),
        discountType,
        discountValue: Number(discountValue) || 0,
        taxRate: Number(taxRate) || 0,
        confirm,
        chargeToIpd: confirm && !!activeIpd && chargeToIpd ? true : undefined,
        ipdAdmissionId: confirm && !!activeIpd && chargeToIpd ? activeIpd.id : undefined,
      };
      const saved = isEdit
        ? await ordersApi.update(Number(id), payload)
        : await ordersApi.create(payload);

      // Booked from an appointment ("Convert to order")? Link the appointment to this order so
      // it moves to CONVERTED — best-effort: the order itself is already safely created either way.
      const appointmentId = searchParams.get('appointmentId');
      if (!isEdit && appointmentId) {
        try {
          await appointmentsApi.convert(Number(appointmentId), saved.id);
        } catch {
          toast.error(t('Order created, but the appointment could not be marked as converted'));
        }
      }

      // Express Front-Desk Checkout: atomically raise, issue, and collect payment on confirm
      let expressReady: {
        invoiceId: number;
        invoiceNumber: string | null;
        paidAmount: number;
        paymentMethod: PaymentMethod | null;
      } | undefined;

      const willExpressBill = confirm && canBill && expressCheckout && !(activeIpd && chargeToIpd);
      if (willExpressBill) {
        try {
          const draftInv = await invoicesApi.create(saved.id);
          const issuedInv = await invoicesApi.issue(draftInv.id);
          let paidAmt = 0;
          // A client-billed invoice is already a receivable on that client's account the moment it
          // is issued; taking cash from the patient here would charge for the same tests twice.
          if (!issuedInv.billToClientId) {
            if (settleMode === 'FULL' && issuedInv.totalAmount > 0) {
              paidAmt = issuedInv.totalAmount;
            } else if (settleMode === 'PARTIAL') {
              const parsed = Number(partialAmount);
              if (Number.isFinite(parsed) && parsed > 0) {
                paidAmt = Math.min(parsed, issuedInv.totalAmount);
              }
            }
          }
          if (paidAmt > 0) {
            await invoicesApi.recordPayment(issuedInv.id, {
              amount: paidAmt,
              method: payMethod,
              reference: payReference.trim() || undefined,
              note: 'Express front-desk checkout',
            });
          }
          expressReady = {
            invoiceId: issuedInv.id,
            invoiceNumber: issuedInv.invoiceNumber,
            paidAmount: paidAmt,
            paymentMethod: paidAmt > 0 ? payMethod : null,
          };
          toast.success(
            issuedInv.billToClientId
              ? t('Order {order} confirmed · Bill {bill} charged to {client}', {
                  order: saved.orderNumber,
                  bill: issuedInv.invoiceNumber ?? '',
                  client: issuedInv.billToClientName ?? '',
                })
              : paidAmt > 0
                ? t('Order {order} confirmed · Bill {bill} paid ({amount})', {
                    order: saved.orderNumber,
                    bill: issuedInv.invoiceNumber ?? '',
                    amount: formatMoney(paidAmt),
                  })
                : t('Order {order} confirmed · Invoice {bill} issued', {
                    order: saved.orderNumber,
                    bill: issuedInv.invoiceNumber ?? '',
                  }),
          );
        } catch (billErr) {
          toast.success(t('Order {number} confirmed', { number: saved.orderNumber }));
          toast.error(
            billErr instanceof ApiError
              ? t('Order confirmed, but express billing failed: {msg}', { msg: billErr.message })
              : t('Order confirmed, but invoice could not be raised automatically'),
          );
        }
      } else {
        toast.success(
          confirm
            ? t('Order {number} confirmed', { number: saved.orderNumber })
            : t('Draft {number} saved', { number: saved.orderNumber }),
        );
      }

      // The order is saved, so the unsaved-changes guard mustn't challenge this. Replace, so Back
      // from the order skips this builder and returns to wherever the user started.
      allowNextNavigation();
      const prevState =
        location.state && typeof location.state === 'object' ? (location.state as Record<string, unknown>) : {};
      navigate(`/app/orders/${saved.id}`, {
        replace: true,
        state: expressReady ? { ...prevState, expressReady } : location.state,
      });
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : t('Unable to save the order'));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingState label={t('Loading…')} />;

  return (
    <>
      {unsavedDialog}
      <PageHeader
        back={back}
        title={isEdit ? t('Edit draft order') : t('New lab order')}
        actions={
          // This form had no way out but the back link, which always went to the orders list even
          // when the user arrived from a patient or an appointment.
          <Button variant="secondary" type="button" onClick={() => navigate(back.href)}>
            {t('Cancel')}
          </Button>
        }
      />

      {formError && (
        <div className="mb-4">
          <Alert tone="danger">{formError}</Alert>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="min-w-0 space-y-4 lg:col-span-2">
          <Card>
            <CardHeader title={t('Patient')} />
            <CardBody>
              {patient ? (
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="font-medium text-foreground">
                      {patient.fullName}{' '}
                      <span className="font-mono text-xs text-muted">{patient.mrn}</span>
                    </p>
                    {patient.phone && <p className="text-sm text-muted">{patient.phone}</p>}
                  </div>
                  {!isEdit && (
                    <Button variant="ghost" size="sm" onClick={() => setPatient(null)}>
                      <X className="h-4 w-4" aria-hidden />
                      {t('Change')}
                    </Button>
                  )}
                </div>
              ) : (
                <PatientPicker onSelect={setPatient} />
              )}
              {patient && activeIpd && !isEdit && (
                <div className="mt-3 rounded-lg border border-indigo-200 bg-indigo-50/70 p-3 dark:border-indigo-900/60 dark:bg-indigo-950/30">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-indigo-900 dark:text-indigo-200">
                      <BedDouble className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                      <span>
                        {t('Active IPD Stay')}: {activeIpd.wardName} · {t('Bed')} {activeIpd.bedNumber} ({activeIpd.admissionNumber})
                      </span>
                    </div>
                    <label className="flex items-center gap-2 text-xs font-bold text-indigo-950 dark:text-indigo-100 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={chargeToIpd}
                        onChange={(e) => setChargeToIpd(e.target.checked)}
                        className="rounded border-indigo-400 text-indigo-600 focus:ring-indigo-500"
                      />
                      <span>{t('Post directly to IPD Folio on Confirm')}</span>
                    </label>
                  </div>
                </div>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t('Referral & notes')} />
            <CardBody className="space-y-4">
              {!isBranchScoped && (
                <Select
                  label={t('Branch')}
                  placeholder={t('Default branch')}
                  options={branches.map((b) => ({ value: String(b.id), label: b.name }))}
                  value={branchId}
                  onChange={(e) => setBranchId(e.target.value)}
                />
              )}
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-sm font-medium text-foreground">{t('Referring Doctor / Client')}</label>
                  {canAddReferrer && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setQuickReferrerType('DOCTOR');
                          setQuickReferrerOpen(true);
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2 py-0.5 text-xs font-medium text-foreground hover:border-primary/40 hover:bg-primary/5 transition-colors"
                      >
                        <Plus className="h-3 w-3" aria-hidden />
                        {t('Add Doctor')}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setQuickReferrerType('CLIENT');
                          setQuickReferrerOpen(true);
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-primary/30 bg-primary/5 px-2 py-0.5 text-xs font-medium text-primary hover:bg-primary/10 transition-colors"
                      >
                        <Building2 className="h-3 w-3" aria-hidden />
                        {t('Add Client')}
                      </button>
                    </div>
                  )}
                </div>
                <Combobox
                  placeholder={t('Search referring doctor or client (leave blank for self / walk-in)…')}
                  options={doctors.map((d) => ({
                    value: String(d.id),
                    label: d.fullName,
                    badge: d.referrerType === 'CLIENT' ? t('Client') : t('Doctor'),
                    description:
                      [
                        d.specialization,
                        d.contactPerson ? `${t('Contact')}: ${d.contactPerson}` : null,
                        d.commissionRate != null ? `${t('Comm')}: ${d.commissionRate}%` : null,
                        d.phone,
                      ]
                        .filter(Boolean)
                        .join(' · ') || undefined,
                  }))}
                  value={referringDoctorId}
                  onChange={chooseReferrer}
                />
                {selectedReferrer && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-surface-muted/40 px-2.5 py-1.5 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                      {selectedReferrer.referrerType === 'CLIENT' ? (
                        <Building2 className="h-3.5 w-3.5 text-primary" aria-hidden />
                      ) : (
                        <Stethoscope className="h-3.5 w-3.5 text-primary" aria-hidden />
                      )}
                      <span>
                        {selectedReferrer.referrerType === 'CLIENT' ? t('Referring Client') : t('Referring Doctor')}:{' '}
                        {selectedReferrer.fullName}
                      </span>
                    </span>
                    <span className="text-muted">
                      {selectedReferrer.commissionRate != null
                        ? t('Commission: {rate}% fallback / test rules', { rate: selectedReferrer.commissionRate })
                        : t('Commission: Catalog & tiered rules')}
                      {' · '}
                      {t('TDS {tds}%', { tds: selectedReferrer.tdsRate ?? 15 })}
                    </span>
                  </div>
                )}
                {recentDoctors.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1 text-xs">
                    <span className="text-muted">{t('Recent:')}</span>
                    {recentDoctors.map((doc) => (
                      <button
                        key={doc.id}
                        type="button"
                        onClick={() => chooseReferrer(String(doc.id))}
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 border text-xs font-medium transition-colors ${
                          referringDoctorId === String(doc.id)
                            ? 'border-primary bg-primary/10 text-primary'
                            : 'border-border bg-surface hover:bg-surface-muted text-foreground'
                        }`}
                      >
                        {doc.referrerType === 'CLIENT' && <Building2 className="h-3 w-3 opacity-75" aria-hidden />}
                        <span>{doc.fullName}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/*
                Who pays, kept separate from who referred: a contracted hospital's rate card
                prices the tests, while any commission still follows the referring doctor.
              */}
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-sm font-medium text-foreground">{t('Bill to')}</label>
                  {selectedClient && (
                    <button
                      type="button"
                      onClick={() => setBillToClientId('')}
                      className="text-xs font-medium text-muted underline-offset-2 hover:text-foreground hover:underline"
                    >
                      {t('Charge patient instead (self-pay)')}
                    </button>
                  )}
                </div>
                <Combobox
                  placeholder={t('Self-pay — patient charged catalogue price…')}
                  options={clients.map((c) => ({
                    value: String(c.id),
                    label: c.name,
                    badge: c.code,
                    description:
                      [
                        c.partnerType ? c.partnerType.replace(/_/g, ' ').toLowerCase() : null,
                        Number(c.discountPercent) > 0
                          ? t('{pct}% off catalogue', { pct: c.discountPercent })
                          : t('contract rates'),
                        c.city,
                      ]
                        .filter(Boolean)
                        .join(' · ') || undefined,
                  }))}
                  value={billToClientId}
                  onChange={setBillToClientId}
                />
                {selectedClient ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-primary/30 bg-primary/5 px-2.5 py-1.5 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                      <Building2 className="h-3.5 w-3.5 text-primary" aria-hidden />
                      <span>{t('Billing {client} at contract rates', { client: selectedClient.name })}</span>
                    </span>
                    <span className="text-muted">
                      {clientSavings > 0
                        ? t('Saves {amount} vs catalogue', { amount: formatMoney(clientSavings) })
                        : t('Rate card applied')}
                    </span>
                  </div>
                ) : (
                  <p className="text-xs text-muted">
                    {t('Patient pays the catalogue price. Pick a client to apply their agreed rates.')}
                  </p>
                )}
              </div>

              <Select
                label={t('Priority')}
                options={[
                  { value: 'ROUTINE', label: t('Routine') },
                  { value: 'URGENT', label: t('Urgent') },
                  { value: 'STAT', label: t('STAT — jumps the queue, tighter turnaround') },
                ]}
                value={priority}
                onChange={(e) => setPriority(e.target.value as OrderPriority)}
              />

              <OrderPrescriptionPicker
                patientId={patient?.id ?? null}
                selectedDocId={prescriptionDocumentId}
                onSelectDocId={setPrescriptionDocumentId}
              />

              <Textarea
                label={t('Clinical notes')}
                value={clinicalNotes}
                onChange={(e) => setClinicalNotes(e.target.value)}
              />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t('Tests')} description={t('Search the catalog and add the tests to order.')} />
            <CardBody className="space-y-4">
              {popularTests.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-muted">
                    <Sparkles className="h-3.5 w-3.5 text-primary" aria-hidden />
                    <span>{t('Quick-add common tests & panels:')}</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {popularTests.map((pt) => {
                      const added = rows.some((r) => r.testId === pt.id);
                      return (
                        <button
                          key={pt.id}
                          type="button"
                          onClick={() => {
                            if (added) {
                              setRows((prev) => prev.filter((r) => r.testId !== pt.id));
                            } else {
                              setRows((prev) => [
                                ...prev,
                                {
                                  testId: pt.id,
                                  testCode: pt.code,
                                  testName: pt.name,
                                  departmentName: pt.departmentName,
                                  unitPrice: pt.price,
                                  quantity: 1,
                                  lineDiscount: 0,
                                  specimenType: pt.specimenType,
                                },
                              ]);
                            }
                          }}
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                            added
                              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                              : 'border-border bg-surface hover:border-primary/40 hover:bg-primary/5 text-foreground'
                          }`}
                        >
                          {added && <Check className="h-3 w-3 shrink-0" aria-hidden />}
                          <span className="font-mono text-[11px] opacity-75">{pt.code}</span>
                          <span>{pt.name}</span>
                          {(() => {
                            // Show what this order will actually be charged, not the walk-in price.
                            const offer = offerPriceFor(pt.id, pt.price);
                            return offer === pt.price ? (
                              <span className="text-[11px] text-muted">· {formatMoney(pt.price)}</span>
                            ) : (
                              <span className="text-[11px]">
                                <span className="text-muted">· </span>
                                <span className="font-semibold text-primary">{formatMoney(offer)}</span>
                                <span className="ml-1 text-muted line-through">{formatMoney(pt.price)}</span>
                              </span>
                            );
                          })()}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <TestPicker
                priceFor={(test) => offerPriceFor(test.id, test.price)}
                existingIds={rows.map((r) => r.testId)}
                onAdd={(t) =>
                  setRows((prev) => [
                    ...prev,
                    {
                      testId: t.id,
                      testCode: t.code,
                      testName: t.name,
                      departmentName: t.departmentName,
                      unitPrice: t.price,
                      quantity: 1,
                      lineDiscount: 0,
                      specimenType: t.specimenType,
                    },
                  ])
                }
              />

              {rows.length === 0 ? (
                <p className="rounded-md border border-dashed border-border px-3 py-6 text-center text-sm text-muted">
                  {t('No tests added yet.')}
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border text-left text-label uppercase text-muted">
                        <th className="py-2 pr-3">{t('Test')}</th>
                        <th className="px-2 py-2 text-right">{t('Rate')}</th>
                        <th className="px-2 py-2 text-center">{t('Qty')}</th>
                        <th className="px-2 py-2 text-right">{t('Line disc.')}</th>
                        <th className="px-2 py-2 text-right">{t('Total')}</th>
                        <th className="py-2 pl-2" />
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((row, index) => (
                        <tr key={row.testId} className="border-b border-border last:border-0">
                          <td className="py-2 pr-3">
                            <span className="font-medium text-foreground">{row.testName}</span>
                            <span className="ml-1.5 font-mono text-xs text-muted">{row.testCode}</span>
                          </td>
                          <td className="px-2 py-2 text-right">
                            {(() => {
                              const rate = rateFor(row);
                              const b2bDisc = b2bLineDiscountFor(row);
                              const discounted = rate < row.unitPrice || b2bDisc > 0;
                              return (
                                <span className="inline-flex flex-col items-end leading-tight">
                                  <span className={discounted ? 'font-medium text-primary' : undefined}>
                                    {formatMoney(rate)}
                                  </span>
                                  {b2bDisc > 0 && (
                                    <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                                      Ledger −{formatMoney(b2bDisc)}
                                    </span>
                                  )}
                                  {rate < row.unitPrice && b2bDisc === 0 && (
                                    <span className="text-xs text-muted line-through">
                                      {formatMoney(row.unitPrice)}
                                    </span>
                                  )}
                                </span>
                              );
                            })()}
                          </td>
                          <td className="px-2 py-2">
                            <input
                              type="number"
                              min={1}
                              value={row.quantity}
                              onChange={(e) =>
                                setRows((prev) =>
                                  prev.map((r, i) =>
                                    i === index ? { ...r, quantity: Math.max(1, Number(e.target.value) || 1) } : r,
                                  ),
                                )
                              }
                              className="h-8 w-16 rounded-md border border-input bg-surface px-2 text-center"
                              aria-label={t('Quantity for {test}', { test: row.testName })}
                            />
                          </td>
                          <td className="px-2 py-2">
                            <input
                              type="number"
                              min={0}
                              step="any"
                              value={row.lineDiscount}
                              onChange={(e) =>
                                setRows((prev) =>
                                  prev.map((r, i) =>
                                    i === index ? { ...r, lineDiscount: Math.max(0, Number(e.target.value) || 0) } : r,
                                  ),
                                )
                              }
                              className="h-8 w-20 rounded-md border border-input bg-surface px-2 text-right"
                              aria-label={t('Line discount for {test}', { test: row.testName })}
                            />
                          </td>
                          <td className="px-2 py-2 text-right font-medium">
                            {formatMoney(lineTotalFor(row))}
                          </td>
                          <td className="py-2 pl-2 text-right">
                            <button
                              type="button"
                              onClick={() => setRows((prev) => prev.filter((_, i) => i !== index))}
                              className="text-muted hover:text-danger"
                              aria-label={t('Remove {test}', { test: row.testName })}
                            >
                              <Trash2 className="h-4 w-4" aria-hidden />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {rows.length > 0 && <SpecimenCollectionGuide items={rows} />}
            </CardBody>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader title={t('Discount & tax')} />
            <CardBody className="space-y-3">
              <Select
                label={t('Discount type')}
                options={[
                  { value: 'NONE', label: t('No discount') },
                  { value: 'PERCENT', label: t('Percentage (%)') },
                  { value: 'AMOUNT', label: t('Flat amount (NPR)') },
                ]}
                value={discountType}
                onChange={(e) => setDiscountType(e.target.value as DiscountType)}
              />
              {discountType !== 'NONE' && (
                <Input
                  label={discountType === 'PERCENT' ? t('Discount %') : t('Discount amount')}
                  type="number"
                  min={0}
                  step="any"
                  value={discountValue}
                  onChange={(e) => setDiscountValue(e.target.value)}
                />
              )}
              <Input
                label={t('Tax rate %')}
                type="number"
                min={0}
                step="any"
                hint={t('Most diagnostic services in Nepal are VAT-exempt — leave at 0 unless advised.')}
                value={taxRate}
                onChange={(e) => setTaxRate(e.target.value)}
              />
            </CardBody>
          </Card>

          {canBill && !(activeIpd && chargeToIpd) && (
            <Card>
              <CardHeader
                title={
                  <span className="inline-flex items-center gap-1.5">
                    <Zap className="h-4 w-4 text-primary" aria-hidden />
                    {t('Express front-desk billing')}
                  </span>
                }
                description={t('Issue invoice & collect payment in one click on confirm.')}
              />
              <CardBody className="space-y-3">
                <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-border bg-surface-muted/30 px-3 py-2 text-xs font-semibold text-foreground">
                  <input
                    type="checkbox"
                    checked={expressCheckout}
                    onChange={(e) => toggleExpressCheckout(e.target.checked)}
                    className="h-4 w-4 rounded border-input text-primary focus:ring-primary"
                  />
                  <span>
                    {selectedClient
                      ? t('Issue invoice on confirm')
                      : t('Issue invoice & collect payment on confirm')}
                  </span>
                </label>

                {expressCheckout && selectedClient && (
                  <div className="rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-xs text-foreground">
                    <p className="font-semibold">
                      {t('{client} is billed, not the patient', { client: selectedClient.name })}
                    </p>
                    <p className="mt-0.5 text-muted">
                      {t(
                        'The invoice is added to their account on confirm. Collect nothing at the desk — settle it from their statement.',
                      )}
                    </p>
                  </div>
                )}

                {expressCheckout && !selectedClient && (
                  <div className="space-y-3 pt-1">
                    <div className="grid grid-cols-3 gap-1.5 rounded-lg border border-border bg-surface-muted/40 p-1 text-xs">
                      {(
                        [
                          { id: 'FULL', label: t('Full Pay') },
                          { id: 'PARTIAL', label: t('Partial') },
                          { id: 'UNPAID', label: t('Due / Credit') },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setSettleMode(opt.id)}
                          className={`rounded-md py-1.5 font-semibold transition-colors ${
                            settleMode === opt.id
                              ? 'bg-primary text-white shadow-sm'
                              : 'text-muted hover:text-foreground'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    {settleMode !== 'UNPAID' && (
                      <>
                        <div>
                          <span className="mb-1.5 block text-xs font-medium text-muted">{t('Payment method')}</span>
                          <div className="grid grid-cols-2 gap-1.5">
                            {(
                              [
                                { id: 'CASH', label: t('Cash') },
                                { id: 'DIGITAL_WALLET', label: t('eSewa / Fonepay') },
                                { id: 'BANK_TRANSFER', label: t('Bank / IPS') },
                                { id: 'CARD', label: t('Card / POS') },
                              ] as const
                            ).map((m) => (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => setPayMethod(m.id)}
                                className={`flex items-center justify-center gap-1 rounded-md border px-2 py-1.5 text-xs font-medium transition-colors ${
                                  payMethod === m.id
                                    ? 'border-primary bg-primary/10 text-primary'
                                    : 'border-border bg-surface text-foreground hover:bg-surface-muted/50'
                                }`}
                              >
                                <CreditCard className="h-3 w-3 shrink-0" aria-hidden />
                                <span>{m.label}</span>
                              </button>
                            ))}
                          </div>
                        </div>

                        {settleMode === 'PARTIAL' && (
                          <Input
                            label={t('Amount received (NPR)')}
                            type="number"
                            min={0}
                            max={pricing.totalAmount || undefined}
                            step="any"
                            placeholder={String(pricing.totalAmount || 0)}
                            value={partialAmount}
                            onChange={(e) => setPartialAmount(e.target.value)}
                            hint={
                              pricing.totalAmount > 0
                                ? t('Remaining due: {due}', {
                                    due: formatMoney(
                                      Math.max(0, pricing.totalAmount - (Number(partialAmount) || 0)),
                                    ),
                                  })
                                : undefined
                            }
                          />
                        )}

                        {payMethod !== 'CASH' && (
                          <Input
                            label={t('Transaction / QR ref (optional)')}
                            placeholder={t('e.g. Fonepay #88412')}
                            value={payReference}
                            onChange={(e) => setPayReference(e.target.value)}
                          />
                        )}
                      </>
                    )}
                  </div>
                )}
              </CardBody>
            </Card>
          )}

          <Card>
            <CardHeader title={t('Order summary')} />
            <CardBody className="space-y-4">
              <PricingSummary pricing={pricing} />
              <div className="flex flex-col gap-2">
                <Button onClick={() => save(true)} loading={saving} disabled={rows.length === 0 || !patient}>
                  {canBill && expressCheckout && !(activeIpd && chargeToIpd)
                    ? settleMode === 'FULL'
                      ? t('Confirm, Bill & Pay {total}', { total: formatMoney(pricing.totalAmount) })
                      : settleMode === 'PARTIAL'
                        ? t('Confirm, Bill & Collect Partial')
                        : t('Confirm & Issue Invoice')
                    : t('Save & confirm')}
                </Button>
                <Button variant="secondary" onClick={() => save(false)} loading={saving}>
                  {t('Save as draft')}
                </Button>
              </div>
              <p className="text-xs text-muted">
                {t('Totals are recalculated and finalised by the server on save.')}
              </p>
            </CardBody>
          </Card>
        </div>
      </div>
      <DoctorFormModal
        open={quickReferrerOpen}
        onClose={() => setQuickReferrerOpen(false)}
        doctor={null}
        defaultType={quickReferrerType}
        onSaved={(saved) => {
          doctorsApi.list({ activeOnly: true, size: 200 }).then((res) => {
            setDoctors(res.content);
            if (saved) {
              const idStr = String(saved.id);
              setReferringDoctorId(idStr);
              recordRecentDoctor(idStr);
            }
          });
        }}
      />
    </>
  );
}

