import { useState, useMemo } from 'react';
import { useQuery } from '@/hooks/useQuery';
import { pharmacyApi } from './api';
import type { CreatePharmacyWholesalerRequest, CreatePharmacyResellerRequest } from './types';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/toast';
import { useT } from '@/i18n';
import {
  FaPlus,
  FaBuilding,
  FaTruckRampBox,
  FaPhone,
  FaEnvelope,
  FaLocationDot,
  FaShieldHalved,
  FaMagnifyingGlass,
  FaCreditCard,
  FaWhatsapp,
  FaCalendarDays,
  FaPercent,
  FaTableList,
  FaTableCellsLarge,
  FaCheck,
  FaXmark,
  FaFileInvoiceDollar,
} from 'react-icons/fa6';
import { PharmacyHeader } from './PharmacyHeader';

export function PharmacyWholesalersPage() {
  const t = useT();
  const toast = useToast();
  const [activeTab, setActiveTab] = useState<'WHOLESALERS' | 'RESELLERS'>('WHOLESALERS');
  const [viewMode, setViewMode] = useState<'GRID' | 'TABLE'>('GRID');
  const [search, setSearch] = useState('');

  const { data: wholesalers, loading: wLoading, refetch: wRefetch } = useQuery(() => pharmacyApi.wholesalers.list(), []);
  const { data: resellers, loading: rLoading, refetch: rRefetch } = useQuery(() => pharmacyApi.resellers.list(), []);

  // Wholesaler modal state
  const [isWModalOpen, setIsWModalOpen] = useState(false);
  const [wForm, setWForm] = useState<CreatePharmacyWholesalerRequest>({
    name: '',
    contactPerson: '',
    phone: '',
    email: '',
    address: '',
    panVatNumber: '',
    ddaRegistrationNo: '',
    creditPeriodDays: 30,
  });

  // Reseller modal state
  const [isRModalOpen, setIsRModalOpen] = useState(false);
  const [rForm, setRForm] = useState<CreatePharmacyResellerRequest>({
    name: '',
    contactPerson: '',
    phone: '',
    email: '',
    address: '',
    panVatNumber: '',
    discountPercentage: 0,
    creditLimit: 100000,
  });

  const filteredWholesalers = useMemo(() => {
    if (!wholesalers) return [];
    if (!search.trim()) return wholesalers;
    const q = search.toLowerCase();
    return wholesalers.filter(
      (w) =>
        w.name.toLowerCase().includes(q) ||
        (w.contactPerson && w.contactPerson.toLowerCase().includes(q)) ||
        (w.panVatNumber && w.panVatNumber.includes(q)) ||
        (w.ddaRegistrationNo && w.ddaRegistrationNo.toLowerCase().includes(q)) ||
        (w.address && w.address.toLowerCase().includes(q))
    );
  }, [wholesalers, search]);

  const filteredResellers = useMemo(() => {
    if (!resellers) return [];
    if (!search.trim()) return resellers;
    const q = search.toLowerCase();
    return resellers.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        (r.contactPerson && r.contactPerson.toLowerCase().includes(q)) ||
        (r.phone && r.phone.includes(q)) ||
        (r.address && r.address.toLowerCase().includes(q))
    );
  }, [resellers, search]);

  // Derived KPI Stats
  const totalWholesalers = wholesalers?.length || 0;
  const certifiedDdaCount = wholesalers?.filter((w) => !!w.ddaRegistrationNo).length || 0;
  const avgCreditDays = totalWholesalers > 0
    ? Math.round((wholesalers || []).reduce((acc, w) => acc + (w.creditPeriodDays || 0), 0) / totalWholesalers)
    : 30;
  const totalResellers = resellers?.length || 0;
  const totalReceivables = (resellers || []).reduce((acc, r) => acc + (r.currentBalance || 0), 0);

  const handleWSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await pharmacyApi.wholesalers.create(wForm);
      toast.success(t('Wholesaler / Distributor created successfully'));
      setIsWModalOpen(false);
      setWForm({
        name: '',
        contactPerson: '',
        phone: '',
        email: '',
        address: '',
        panVatNumber: '',
        ddaRegistrationNo: '',
        creditPeriodDays: 30,
      });
      wRefetch();
    } catch (err: any) {
      toast.error(err?.message || t('Failed to create wholesaler'));
    }
  };

  const handleRSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await pharmacyApi.resellers.create(rForm);
      toast.success(t('Reseller account created successfully'));
      setIsRModalOpen(false);
      setRForm({
        name: '',
        contactPerson: '',
        phone: '',
        email: '',
        address: '',
        panVatNumber: '',
        discountPercentage: 0,
        creditLimit: 100000,
      });
      rRefetch();
    } catch (err: any) {
      toast.error(err?.message || t('Failed to create reseller'));
    }
  };

  const formatPhoneForWhatsApp = (rawPhone?: string) => {
    if (!rawPhone) return '';
    const clean = rawPhone.replace(/[^0-9]/g, '');
    if (clean.length === 10 && clean.startsWith('9')) {
      return `977${clean}`;
    }
    return clean;
  };

  return (
    <div className="space-y-4">
      {/* Shared Pharmacy Sub-Navigation */}
      <PharmacyHeader />

      {/* Top Banner & Quick Action */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border/80 bg-surface p-4 shadow-2xs">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-sm ring-2 ring-primary/20">
            <FaBuilding className="h-6 w-6" />
          </div>
          <div>
            <h2 className="flex items-center gap-2 text-base font-extrabold tracking-tight text-foreground sm:text-lg">
              {t('Wholesalers & Resellers Directory')}
            </h2>
            <p className="mt-0.5 text-xs text-muted leading-relaxed">
              {t(
                'Procurement drug distributors (DDA licensed suppliers & credit terms) and institutional wholesale clients (Reseller clinics).'
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {activeTab === 'WHOLESALERS' ? (
            <Button
              onClick={() => setIsWModalOpen(true)}
              className="h-8 rounded-xl text-xs font-bold gap-1.5 shadow-sm active:scale-95 cursor-pointer"
            >
              <FaPlus className="h-3 w-3" />
              <span>{t('Add Wholesaler')}</span>
            </Button>
          ) : (
            <Button
              onClick={() => setIsRModalOpen(true)}
              className="h-8 rounded-xl text-xs font-bold gap-1.5 shadow-sm active:scale-95 cursor-pointer"
            >
              <FaPlus className="h-3 w-3" />
              <span>{t('Add Reseller Account')}</span>
            </Button>
          )}
        </div>
      </div>

      {/* Modern Flaticon KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {/* Card 1: Wholesaler Suppliers */}
        <div className="relative overflow-hidden rounded-2xl border border-border/80 bg-surface p-4 shadow-2xs hover:shadow-xs transition">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-muted uppercase tracking-wider">
              {t('Wholesale Suppliers')}
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 border border-blue-200/80 text-blue-600 dark:bg-blue-950/50 dark:border-blue-800/50 dark:text-blue-300 shadow-2xs">
              <FaTruckRampBox className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-black tracking-tight text-foreground">
            {totalWholesalers}
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-xs text-muted">
            <FaShieldHalved className="h-3 w-3 text-emerald-500" />
            <span>{t('{num} verified DDA certified', { num: certifiedDdaCount })}</span>
          </div>
        </div>

        {/* Card 2: Avg Credit Period */}
        <div className="relative overflow-hidden rounded-2xl border border-border/80 bg-surface p-4 shadow-2xs hover:shadow-xs transition">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-muted uppercase tracking-wider">
              {t('Avg Credit Term')}
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 border border-indigo-200/80 text-indigo-600 dark:bg-indigo-950/50 dark:border-indigo-800/50 dark:text-indigo-300 shadow-2xs">
              <FaCalendarDays className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-black tracking-tight text-foreground">
            {avgCreditDays} <span className="text-sm font-semibold text-muted">{t('Days')}</span>
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-xs text-muted">
            <span>{t('Standard supplier repayment window')}</span>
          </div>
        </div>

        {/* Card 3: Institutional Resellers */}
        <div className="relative overflow-hidden rounded-2xl border border-border/80 bg-surface p-4 shadow-2xs hover:shadow-xs transition">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-muted uppercase tracking-wider">
              {t('Reseller Clients')}
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-purple-50 border border-purple-200/80 text-purple-600 dark:bg-purple-950/50 dark:border-purple-800/50 dark:text-purple-300 shadow-2xs">
              <FaBuilding className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-black tracking-tight text-foreground">
            {totalResellers}
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-xs text-muted">
            <FaPercent className="h-3 w-3 text-purple-500" />
            <span>{t('Sub-clinics & bulk wholesale buyers')}</span>
          </div>
        </div>

        {/* Card 4: Receivables from Resellers */}
        <div className="relative overflow-hidden rounded-2xl border border-border/80 bg-surface p-4 shadow-2xs hover:shadow-xs transition">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-muted uppercase tracking-wider">
              {t('Credit Receivables')}
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 border border-amber-200/80 text-amber-600 dark:bg-amber-950/50 dark:border-amber-800/50 dark:text-amber-300 shadow-2xs">
              <FaCreditCard className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-black tracking-tight text-foreground">
            Rs. {totalReceivables.toLocaleString()}
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-xs text-muted">
            <FaFileInvoiceDollar className="h-3 w-3 text-amber-500" />
            <span>{t('Outstanding ledger from reseller accounts')}</span>
          </div>
        </div>
      </div>

      {/* Segmented Tab Switcher, Search Bar & Grid/Table Toggle */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-border/80 bg-surface p-3 shadow-2xs">
        <div className="inline-flex rounded-xl border border-border bg-surface-muted/60 p-1">
          <button
            onClick={() => setActiveTab('WHOLESALERS')}
            className={`flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
              activeTab === 'WHOLESALERS'
                ? 'bg-primary text-primary-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <FaTruckRampBox className="h-3.5 w-3.5" />
            <span>{t('Suppliers / Wholesalers')}</span>
            <span className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${activeTab === 'WHOLESALERS' ? 'bg-primary-foreground/20 text-primary-foreground' : 'bg-surface text-muted'}`}>
              {wholesalers?.length || 0}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('RESELLERS')}
            className={`flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
              activeTab === 'RESELLERS'
                ? 'bg-primary text-primary-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <FaBuilding className="h-3.5 w-3.5" />
            <span>{t('Reseller Clients')}</span>
            <span className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${activeTab === 'RESELLERS' ? 'bg-primary-foreground/20 text-primary-foreground' : 'bg-surface text-muted'}`}>
              {resellers?.length || 0}
            </span>
          </button>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="relative flex-1 sm:w-72">
            <FaMagnifyingGlass className="absolute left-3 top-2.5 h-3.5 w-3.5 text-muted pointer-events-none" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                activeTab === 'WHOLESALERS'
                  ? t('Search supplier, PAN, DDA...')
                  : t('Search reseller clinic, contact...')
              }
              className="pl-9 text-xs h-8 rounded-xl"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-2 text-muted hover:text-foreground"
              >
                <FaXmark className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="inline-flex rounded-xl border border-border bg-surface-muted/60 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('GRID')}
              title={t('Card Grid View')}
              className={`p-1.5 rounded-lg transition cursor-pointer ${
                viewMode === 'GRID' ? 'bg-surface text-foreground shadow-2xs font-bold' : 'text-muted hover:text-foreground'
              }`}
            >
              <FaTableCellsLarge className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('TABLE')}
              title={t('Data Table View')}
              className={`p-1.5 rounded-lg transition cursor-pointer ${
                viewMode === 'TABLE' ? 'bg-surface text-foreground shadow-2xs font-bold' : 'text-muted hover:text-foreground'
              }`}
            >
              <FaTableList className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Wholesalers Tab View */}
      {activeTab === 'WHOLESALERS' && (
        <>
          {wLoading && !wholesalers ? (
            <div className="py-16 text-center text-muted">
              <div className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
              <p className="mt-2 text-xs font-semibold">{t('Loading wholesalers...')}</p>
            </div>
          ) : filteredWholesalers.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border p-12 text-center text-muted space-y-2 bg-surface">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 dark:bg-blue-950/40">
                <FaTruckRampBox className="h-6 w-6" />
              </div>
              <p className="font-bold text-sm text-foreground">{t('No wholesalers found')}</p>
              <p className="text-xs text-muted max-w-sm mx-auto">
                {t('Add your first pharmaceutical distributor to manage purchase orders, invoices, and stock receipts.')}
              </p>
              <Button onClick={() => setIsWModalOpen(true)} className="mt-3 h-8 text-xs font-bold gap-1.5 rounded-xl">
                <FaPlus className="h-3 w-3" />
                {t('Add Wholesaler')}
              </Button>
            </div>
          ) : viewMode === 'GRID' ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredWholesalers.map((w) => {
                const waPhone = formatPhoneForWhatsApp(w.phone);
                const waText = encodeURIComponent(`नमस्ते ${w.name}, Hospital Pharmacy बाट औषधि खरिद/स्टक सोधपुछको लागि सम्पर्क गर्दैछौँ।`);

                return (
                  <div
                    key={w.id}
                    className="group relative flex flex-col justify-between rounded-2xl border border-border/80 bg-surface p-4 shadow-2xs hover:border-primary/50 hover:shadow-md transition space-y-3"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="font-extrabold text-sm text-foreground group-hover:text-primary transition">
                            {w.name}
                          </h3>
                          <div className="text-xs text-muted mt-0.5">
                            {w.contactPerson ? `${t('Contact:')} ${w.contactPerson}` : t('Pharmaceutical Supplier')}
                          </div>
                        </div>

                        <span className="shrink-0 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[10px] font-extrabold text-blue-800 dark:border-blue-900/50 dark:bg-blue-950/40 dark:text-blue-300">
                          {w.creditPeriodDays} {t('Days Credit')}
                        </span>
                      </div>

                      {/* Badges: DDA & PAN */}
                      <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11px]">
                        {w.ddaRegistrationNo ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 border border-emerald-200/80 px-2 py-0.5 font-bold text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-800/40 dark:text-emerald-300">
                            <FaShieldHalved className="h-2.5 w-2.5 text-emerald-600" />
                            DDA: {w.ddaRegistrationNo}
                          </span>
                        ) : (
                          <span className="rounded-md border border-border bg-surface-muted px-2 py-0.5 text-[10px] text-muted font-medium">
                            No DDA Listed
                          </span>
                        )}

                        {w.panVatNumber && (
                          <span className="rounded-md border border-border bg-surface-muted px-2 py-0.5 font-mono text-[10px] text-muted font-bold">
                            PAN: {w.panVatNumber}
                          </span>
                        )}
                      </div>

                      {/* Address */}
                      {w.address && (
                        <div className="mt-2 flex items-center gap-1.5 text-xs text-muted">
                          <FaLocationDot className="h-3 w-3 shrink-0 text-muted/70" />
                          <span className="truncate">{w.address}</span>
                        </div>
                      )}
                    </div>

                    {/* Quick Communication Actions Footer */}
                    <div className="flex items-center justify-between border-t border-border/60 pt-2.5 text-xs">
                      {w.phone ? (
                        <div className="flex items-center gap-2">
                          <a
                            href={`tel:${w.phone}`}
                            className="flex items-center gap-1 font-bold text-primary hover:underline text-xs"
                          >
                            <FaPhone className="h-3 w-3" />
                            <span>{w.phone}</span>
                          </a>

                          {waPhone && (
                            <a
                              href={`https://wa.me/${waPhone}?text=${waText}`}
                              target="_blank"
                              rel="noreferrer"
                              title={t('WhatsApp Order Inquiry')}
                              className="inline-flex items-center gap-1 rounded-md bg-emerald-50 border border-emerald-200/80 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 hover:bg-emerald-100 transition dark:bg-emerald-950/50 dark:border-emerald-800/60 dark:text-emerald-300"
                            >
                              <FaWhatsapp className="h-3 w-3 text-emerald-600" />
                              <span>WhatsApp</span>
                            </a>
                          )}
                        </div>
                      ) : (
                        <span className="text-muted text-[11px]">{t('No phone registered')}</span>
                      )}

                      {w.email && (
                        <a
                          href={`mailto:${w.email}`}
                          className="rounded-lg p-1.5 text-muted hover:bg-surface-muted hover:text-foreground transition"
                          title={w.email}
                        >
                          <FaEnvelope className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-border/80 bg-surface shadow-2xs">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-surface-muted/50 text-[11px] font-bold uppercase tracking-wider text-muted">
                  <tr>
                    <th className="py-3 px-3.5">{t('Distributor / Company')}</th>
                    <th className="py-3 px-3">{t('Contact Person')}</th>
                    <th className="py-3 px-3">{t('DDA Certification')}</th>
                    <th className="py-3 px-3">{t('PAN / VAT')}</th>
                    <th className="py-3 px-3">{t('Credit Period')}</th>
                    <th className="py-3 px-3">{t('Location')}</th>
                    <th className="py-3 px-3.5 text-right">{t('Contact')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {filteredWholesalers.map((w) => {
                    const waPhone = formatPhoneForWhatsApp(w.phone);
                    const waText = encodeURIComponent(`नमस्ते ${w.name}, Hospital Pharmacy बाट सम्पर्क गर्दैछौँ।`);

                    return (
                      <tr key={w.id} className="hover:bg-surface-muted/40 transition">
                        <td className="py-3 px-3.5 font-extrabold text-foreground">{w.name}</td>
                        <td className="py-3 px-3 text-muted">{w.contactPerson || '-'}</td>
                        <td className="py-3 px-3">
                          {w.ddaRegistrationNo ? (
                            <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
                              <FaShieldHalved className="h-2.5 w-2.5 text-emerald-600" />
                              {w.ddaRegistrationNo}
                            </span>
                          ) : (
                            <span className="text-[10px] text-muted italic">{t('Unlisted')}</span>
                          )}
                        </td>
                        <td className="py-3 px-3 font-mono text-[11px] text-muted">{w.panVatNumber || '-'}</td>
                        <td className="py-3 px-3">
                          <span className="rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-800 dark:border-blue-900/50 dark:bg-blue-950/40 dark:text-blue-300">
                            {w.creditPeriodDays} {t('Days')}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-muted truncate max-w-[160px]">{w.address || '-'}</td>
                        <td className="py-3 px-3.5 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {w.phone && (
                              <a
                                href={`tel:${w.phone}`}
                                className="rounded-md border border-border p-1 text-muted hover:text-foreground hover:bg-surface-muted"
                                title={w.phone}
                              >
                                <FaPhone className="h-3 w-3" />
                              </a>
                            )}
                            {waPhone && (
                              <a
                                href={`https://wa.me/${waPhone}?text=${waText}`}
                                target="_blank"
                                rel="noreferrer"
                                className="rounded-md border border-emerald-200 bg-emerald-50 p-1 text-emerald-700 hover:bg-emerald-100"
                                title="WhatsApp"
                              >
                                <FaWhatsapp className="h-3 w-3" />
                              </a>
                            )}
                            {w.email && (
                              <a
                                href={`mailto:${w.email}`}
                                className="rounded-md border border-border p-1 text-muted hover:text-foreground hover:bg-surface-muted"
                                title={w.email}
                              >
                                <FaEnvelope className="h-3 w-3" />
                              </a>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {/* Resellers Tab View */}
      {activeTab === 'RESELLERS' && (
        <>
          {rLoading && !resellers ? (
            <div className="py-16 text-center text-muted">
              <div className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
              <p className="mt-2 text-xs font-semibold">{t('Loading resellers...')}</p>
            </div>
          ) : filteredResellers.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border p-12 text-center text-muted space-y-2 bg-surface">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-purple-50 text-purple-600 dark:bg-purple-950/40">
                <FaBuilding className="h-6 w-6" />
              </div>
              <p className="font-bold text-sm text-foreground">{t('No reseller accounts found')}</p>
              <p className="text-xs text-muted max-w-sm mx-auto">
                {t('Add sub-clinics, external pharmacies or health posts for institutional pricing and credit terms.')}
              </p>
              <Button onClick={() => setIsRModalOpen(true)} className="mt-3 h-8 text-xs font-bold gap-1.5 rounded-xl">
                <FaPlus className="h-3 w-3" />
                {t('Add Reseller Account')}
              </Button>
            </div>
          ) : viewMode === 'GRID' ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredResellers.map((r) => {
                const creditPct = r.creditLimit > 0 ? Math.min(100, Math.round(((r.currentBalance || 0) / r.creditLimit) * 100)) : 0;
                const isHighCredit = creditPct >= 80;
                const waPhone = formatPhoneForWhatsApp(r.phone);
                const waText = encodeURIComponent(`नमस्ते ${r.name}, Hospital Pharmacy बाट तपाईंको एकाउन्ट/अर्डर सम्बन्धमा सम्पर्क गर्दैछौँ।`);

                return (
                  <div
                    key={r.id}
                    className="group relative flex flex-col justify-between rounded-2xl border border-border/80 bg-surface p-4 shadow-2xs hover:border-primary/50 hover:shadow-md transition space-y-3"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="font-extrabold text-sm text-foreground group-hover:text-primary transition">
                            {r.name}
                          </h3>
                          <div className="text-xs text-muted mt-0.5">
                            {r.contactPerson ? `${t('Attn:')} ${r.contactPerson}` : t('Institutional Wholesale Client')}
                          </div>
                        </div>

                        {r.discountPercentage > 0 && (
                          <span className="shrink-0 rounded-full border border-purple-200 bg-purple-50 px-2.5 py-0.5 text-[10px] font-extrabold text-purple-800 dark:border-purple-900/50 dark:bg-purple-950/40 dark:text-purple-300">
                            {r.discountPercentage}% {t('Off MRP')}
                          </span>
                        )}
                      </div>

                      {/* Credit Limit & Utilization Bar */}
                      <div className="mt-3 rounded-xl border border-border bg-surface-muted/40 p-2.5 text-xs space-y-1.5">
                        <div className="flex justify-between items-center text-[11px]">
                          <span className="text-muted font-medium">{t('Credit Outstanding:')}</span>
                          <span className={`font-bold ${isHighCredit ? 'text-danger' : 'text-foreground'}`}>
                            Rs. {(r.currentBalance || 0).toLocaleString()} / Rs. {r.creditLimit.toLocaleString()}
                          </span>
                        </div>

                        {/* Progress bar */}
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-border">
                          <div
                            className={`h-full rounded-full transition-all ${
                              isHighCredit ? 'bg-danger' : 'bg-primary'
                            }`}
                            style={{ width: `${creditPct}%` }}
                          />
                        </div>
                      </div>

                      {r.address && (
                        <div className="mt-2.5 flex items-center gap-1.5 text-xs text-muted">
                          <FaLocationDot className="h-3 w-3 shrink-0 text-muted/70" />
                          <span className="truncate">{r.address}</span>
                        </div>
                      )}
                    </div>

                    {/* Contact footer */}
                    <div className="flex items-center justify-between border-t border-border/60 pt-2.5 text-xs">
                      {r.phone ? (
                        <div className="flex items-center gap-2">
                          <a
                            href={`tel:${r.phone}`}
                            className="flex items-center gap-1 font-bold text-primary hover:underline text-xs"
                          >
                            <FaPhone className="h-3 w-3" />
                            <span>{r.phone}</span>
                          </a>

                          {waPhone && (
                            <a
                              href={`https://wa.me/${waPhone}?text=${waText}`}
                              target="_blank"
                              rel="noreferrer"
                              title={t('WhatsApp Inquiry')}
                              className="inline-flex items-center gap-1 rounded-md bg-emerald-50 border border-emerald-200/80 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 hover:bg-emerald-100 transition dark:bg-emerald-950/50 dark:border-emerald-800/60 dark:text-emerald-300"
                            >
                              <FaWhatsapp className="h-3 w-3 text-emerald-600" />
                              <span>WhatsApp</span>
                            </a>
                          )}
                        </div>
                      ) : (
                        <span className="text-muted text-[11px]">{t('No phone')}</span>
                      )}

                      {r.panVatNumber && (
                        <span className="font-mono text-[10px] text-muted font-bold">
                          PAN: {r.panVatNumber}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-border/80 bg-surface shadow-2xs">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-surface-muted/50 text-[11px] font-bold uppercase tracking-wider text-muted">
                  <tr>
                    <th className="py-3 px-3.5">{t('Reseller Client')}</th>
                    <th className="py-3 px-3">{t('Contact Person')}</th>
                    <th className="py-3 px-3">{t('Discount')}</th>
                    <th className="py-3 px-3">{t('Outstanding Credit')}</th>
                    <th className="py-3 px-3">{t('Credit Limit')}</th>
                    <th className="py-3 px-3">{t('Location')}</th>
                    <th className="py-3 px-3.5 text-right">{t('Contact')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {filteredResellers.map((r) => {
                    const waPhone = formatPhoneForWhatsApp(r.phone);
                    const waText = encodeURIComponent(`नमस्ते ${r.name}, Hospital Pharmacy बाट सम्पर्क गर्दैछौँ।`);

                    return (
                      <tr key={r.id} className="hover:bg-surface-muted/40 transition">
                        <td className="py-3 px-3.5 font-extrabold text-foreground">{r.name}</td>
                        <td className="py-3 px-3 text-muted">{r.contactPerson || '-'}</td>
                        <td className="py-3 px-3">
                          {r.discountPercentage > 0 ? (
                            <span className="rounded-md border border-purple-200 bg-purple-50 px-2 py-0.5 text-[10px] font-extrabold text-purple-800 dark:border-purple-900/50 dark:bg-purple-950/40 dark:text-purple-300">
                              {r.discountPercentage}%
                            </span>
                          ) : (
                            <span className="text-muted">-</span>
                          )}
                        </td>
                        <td className="py-3 px-3 font-bold text-foreground">
                          Rs. {(r.currentBalance || 0).toLocaleString()}
                        </td>
                        <td className="py-3 px-3 font-semibold text-muted">
                          Rs. {r.creditLimit.toLocaleString()}
                        </td>
                        <td className="py-3 px-3 text-muted truncate max-w-[160px]">{r.address || '-'}</td>
                        <td className="py-3 px-3.5 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {r.phone && (
                              <a
                                href={`tel:${r.phone}`}
                                className="rounded-md border border-border p-1 text-muted hover:text-foreground hover:bg-surface-muted"
                                title={r.phone}
                              >
                                <FaPhone className="h-3 w-3" />
                              </a>
                            )}
                            {waPhone && (
                              <a
                                href={`https://wa.me/${waPhone}?text=${waText}`}
                                target="_blank"
                                rel="noreferrer"
                                className="rounded-md border border-emerald-200 bg-emerald-50 p-1 text-emerald-700 hover:bg-emerald-100"
                                title="WhatsApp"
                              >
                                <FaWhatsapp className="h-3 w-3" />
                              </a>
                            )}
                            {r.email && (
                              <a
                                href={`mailto:${r.email}`}
                                className="rounded-md border border-border p-1 text-muted hover:text-foreground hover:bg-surface-muted"
                                title={r.email}
                              >
                                <FaEnvelope className="h-3 w-3" />
                              </a>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {/* Wholesaler Modal */}
      {isWModalOpen && (
        <Modal
          open={true}
          onClose={() => setIsWModalOpen(false)}
          title={t('Add Wholesaler / Distributor')}
          description={t('Register a pharmaceutical distributor with DDA certification and payment credit terms.')}
          size="md"
        >
          <form onSubmit={handleWSubmit} className="space-y-3 p-2 text-xs">
            <div>
              <label className="font-bold text-foreground block mb-1">
                {t('Wholesaler / Company Name *')}
              </label>
              <Input
                required
                value={wForm.name}
                onChange={(e) => setWForm({ ...wForm, name: e.target.value })}
                placeholder="e.g. Nepal Medicos Wholesalers Pvt. Ltd."
                className="h-8 rounded-xl"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-bold text-foreground block mb-1">
                  {t('Contact Person')}
                </label>
                <Input
                  value={wForm.contactPerson || ''}
                  onChange={(e) => setWForm({ ...wForm, contactPerson: e.target.value })}
                  placeholder="Manager / Sales Rep"
                  className="h-8 rounded-xl"
                />
              </div>

              <div>
                <label className="font-bold text-foreground block mb-1">
                  {t('Phone Number')}
                </label>
                <Input
                  value={wForm.phone || ''}
                  onChange={(e) => setWForm({ ...wForm, phone: e.target.value })}
                  placeholder="01-4433221 / 9801234567"
                  className="h-8 rounded-xl"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-bold text-foreground block mb-1">
                  {t('DDA Registration No.')}
                </label>
                <Input
                  value={wForm.ddaRegistrationNo || ''}
                  onChange={(e) => setWForm({ ...wForm, ddaRegistrationNo: e.target.value })}
                  placeholder="e.g. DDA-2081/KTM-44"
                  className="h-8 rounded-xl font-mono"
                />
              </div>

              <div>
                <label className="font-bold text-foreground block mb-1">
                  {t('PAN / VAT Number')}
                </label>
                <Input
                  value={wForm.panVatNumber || ''}
                  onChange={(e) => setWForm({ ...wForm, panVatNumber: e.target.value })}
                  placeholder="9-digit PAN"
                  className="font-mono h-8 rounded-xl"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-bold text-foreground block mb-1">
                  {t('Credit Period (Days)')}
                </label>
                <Input
                  type="number"
                  min="0"
                  value={wForm.creditPeriodDays}
                  onChange={(e) => setWForm({ ...wForm, creditPeriodDays: parseInt(e.target.value) || 0 })}
                  className="h-8 rounded-xl"
                />
              </div>

              <div>
                <label className="font-bold text-foreground block mb-1">
                  {t('Email Address')}
                </label>
                <Input
                  type="email"
                  value={wForm.email || ''}
                  onChange={(e) => setWForm({ ...wForm, email: e.target.value })}
                  placeholder="orders@distributor.com"
                  className="h-8 rounded-xl"
                />
              </div>
            </div>

            <div>
              <label className="font-bold text-foreground block mb-1">
                {t('Warehouse / Office Address')}
              </label>
              <Input
                value={wForm.address || ''}
                onChange={(e) => setWForm({ ...wForm, address: e.target.value })}
                placeholder="e.g. Tripureshwor, Kathmandu"
                className="h-8 rounded-xl"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-border">
              <Button type="button" variant="secondary" onClick={() => setIsWModalOpen(false)} className="h-8 text-xs font-bold rounded-xl">
                {t('Cancel')}
              </Button>
              <Button type="submit" className="h-8 text-xs font-bold rounded-xl gap-1.5">
                <FaCheck className="h-3 w-3" />
                {t('Save Wholesaler')}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Reseller Modal */}
      {isRModalOpen && (
        <Modal
          open={true}
          onClose={() => setIsRModalOpen(false)}
          title={t('Add Reseller Account')}
          description={t('Register a sub-clinic or institutional customer with custom discount and credit limits.')}
          size="md"
        >
          <form onSubmit={handleRSubmit} className="space-y-3 p-2 text-xs">
            <div>
              <label className="font-bold text-foreground block mb-1">
                {t('Reseller / Clinic Name *')}
              </label>
              <Input
                required
                value={rForm.name}
                onChange={(e) => setRForm({ ...rForm, name: e.target.value })}
                placeholder="e.g. City Health Post, LifeCare Polyclinic"
                className="h-8 rounded-xl"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-bold text-foreground block mb-1">
                  {t('Contact Person')}
                </label>
                <Input
                  value={rForm.contactPerson || ''}
                  onChange={(e) => setRForm({ ...rForm, contactPerson: e.target.value })}
                  placeholder="In-charge / Doctor"
                  className="h-8 rounded-xl"
                />
              </div>

              <div>
                <label className="font-bold text-foreground block mb-1">
                  {t('Phone Number')}
                </label>
                <Input
                  value={rForm.phone || ''}
                  onChange={(e) => setRForm({ ...rForm, phone: e.target.value })}
                  placeholder="9801234567"
                  className="h-8 rounded-xl"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-bold text-foreground block mb-1">
                  {t('Discount on MRP (%)')}
                </label>
                <Input
                  type="number"
                  min="0"
                  max="100"
                  value={rForm.discountPercentage}
                  onChange={(e) => setRForm({ ...rForm, discountPercentage: parseFloat(e.target.value) || 0 })}
                  placeholder="e.g. 10"
                  className="h-8 rounded-xl"
                />
              </div>

              <div>
                <label className="font-bold text-foreground block mb-1">
                  {t('Credit Limit (Rs.)')}
                </label>
                <Input
                  type="number"
                  min="0"
                  value={rForm.creditLimit}
                  onChange={(e) => setRForm({ ...rForm, creditLimit: parseFloat(e.target.value) || 0 })}
                  placeholder="100000"
                  className="h-8 rounded-xl"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-bold text-foreground block mb-1">
                  {t('PAN / VAT Number')}
                </label>
                <Input
                  value={rForm.panVatNumber || ''}
                  onChange={(e) => setRForm({ ...rForm, panVatNumber: e.target.value })}
                  placeholder="9-digit PAN"
                  className="h-8 rounded-xl font-mono"
                />
              </div>

              <div>
                <label className="font-bold text-foreground block mb-1">
                  {t('Email Address')}
                </label>
                <Input
                  type="email"
                  value={rForm.email || ''}
                  onChange={(e) => setRForm({ ...rForm, email: e.target.value })}
                  placeholder="clinic@polyclinic.com"
                  className="h-8 rounded-xl"
                />
              </div>
            </div>

            <div>
              <label className="font-bold text-foreground block mb-1">
                {t('Address')}
              </label>
              <Input
                value={rForm.address || ''}
                onChange={(e) => setRForm({ ...rForm, address: e.target.value })}
                placeholder="e.g. Pulchowk, Lalitpur"
                className="h-8 rounded-xl"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-border">
              <Button type="button" variant="secondary" onClick={() => setIsRModalOpen(false)} className="h-8 text-xs font-bold rounded-xl">
                {t('Cancel')}
              </Button>
              <Button type="submit" className="h-8 text-xs font-bold rounded-xl gap-1.5">
                <FaCheck className="h-3 w-3" />
                {t('Save Reseller Account')}
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

export default PharmacyWholesalersPage;
