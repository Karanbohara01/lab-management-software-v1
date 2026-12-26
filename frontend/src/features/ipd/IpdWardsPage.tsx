import React, { useEffect, useMemo, useState } from 'react';
import { Building2, Layers, Pencil, Plus } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useT } from '@/i18n';
import { useToast } from '@/components/ui/toast';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Button } from '@/components/ui/Button';
import { ipdApi } from './api';
import { IpdHeader } from './IpdHeader';
import { IpdBedIllustration } from './IpdBedIllustration';
import type {
  IpdWard,
  IpdBed,
  IpdStats,
  WardCategory,
  BedType,
  WardRequest,
  BedRequest,
} from './types';

function padBedNumber(num: number): string {
  return num < 10 ? `0${num}` : String(num);
}

export function IpdWardsPage() {
  const t = useT();
  const toast = useToast();

  const [stats, setStats] = useState<IpdStats | null>(null);
  const [wards, setWards] = useState<IpdWard[]>([]);
  const [beds, setBeds] = useState<IpdBed[]>([]);
  const [loading, setLoading] = useState(true);

  // Modals
  const [isWardModalOpen, setIsWardModalOpen] = useState(false);
  const [editingWardId, setEditingWardId] = useState<number | null>(null);
  const [isBedModalOpen, setIsBedModalOpen] = useState(false);
  const [editingBedId, setEditingBedId] = useState<number | null>(null);
  const [bedModalMode, setBedModalMode] = useState<'SINGLE' | 'BULK'>('SINGLE');
  const [submittingBeds, setSubmittingBeds] = useState(false);

  // Create Ward Form
  const [wardForm, setWardForm] = useState<WardRequest>({
    code: '',
    name: '',
    category: 'GENERAL_MALE',
    floorNumber: '1st Floor',
    inChargeNurse: '',
    contactExt: '',
    totalBeds: 6,
  });

  // Single Bed Form
  const [bedForm, setBedForm] = useState<BedRequest>({
    wardId: 0,
    bedNumber: '',
    roomNumber: '',
    bedType: 'STANDARD',
    dailyRate: 1500,
  });

  // Bulk Bed Series Form
  const [bulkForm, setBulkForm] = useState({
    prefix: 'BED-',
    startNumber: 1,
    count: 5,
    roomNumber: '',
    bedType: 'STANDARD' as BedType,
    dailyRate: 1500,
  });

  const loadData = async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const [statsData, wardsData, bedsData] = await Promise.all([
        ipdApi.stats(),
        ipdApi.wards.list(),
        ipdApi.beds.list(),
      ]);
      setStats(statsData);
      setWards(wardsData);
      setBeds(bedsData);
    } catch (err) {
      console.error('Failed to load wards:', err);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const handleOpenCreateWard = () => {
    setEditingWardId(null);
    setWardForm({
      code: '',
      name: '',
      category: 'GENERAL_MALE',
      floorNumber: '1st Floor',
      inChargeNurse: '',
      contactExt: '',
      totalBeds: 6,
    });
    setIsWardModalOpen(true);
  };

  const handleOpenEditWard = (ward: IpdWard) => {
    setEditingWardId(ward.id);
    setWardForm({
      code: ward.code,
      name: ward.name,
      category: ward.category,
      floorNumber: ward.floorNumber || '',
      inChargeNurse: ward.inChargeNurse || '',
      contactExt: ward.contactExt || '',
      totalBeds: ward.totalBeds,
    });
    setIsWardModalOpen(true);
  };

  const handleSaveWard = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingWardId != null) {
        await ipdApi.wards.update(editingWardId, wardForm);
        toast.success(t('Ward details updated.'));
      } else {
        await ipdApi.wards.create(wardForm);
        toast.success(t('Ward created successfully.'));
      }
      setIsWardModalOpen(false);
      setEditingWardId(null);
      await loadData(true);
    } catch (err) {
      console.error(err);
      toast.error(editingWardId != null ? t('Failed to update ward.') : t('Failed to create ward.'));
    }
  };

  const handleOpenEditBed = (bed: IpdBed) => {
    setEditingBedId(bed.id);
    setBedModalMode('SINGLE');
    setBedForm({
      wardId: bed.wardId,
      bedNumber: bed.bedNumber,
      roomNumber: bed.roomNumber || '',
      bedType: bed.bedType,
      dailyRate: bed.dailyRate,
    });
    setIsBedModalOpen(true);
  };

  const handleOpenBedModal = (ward: IpdWard, mode: 'SINGLE' | 'BULK' = 'SINGLE') => {
    const existingWardBeds = beds.filter((b) => b.wardId === ward.id);
    const nextNum = existingWardBeds.length + 1;
    const defaultPrefix = `${ward.code.replace(/\s+/g, '-').toUpperCase()}-`;
    const defaultType: BedType =
      ward.category === 'ICU' || ward.category === 'CCU' || ward.category === 'NICU'
        ? 'ICU_VENTILATOR'
        : ward.category === 'DELUXE_CABIN'
        ? 'ELECTRIC_CABIN'
        : 'STANDARD';
    const defaultRate = defaultType === 'ICU_VENTILATOR' ? 5000 : defaultType === 'ELECTRIC_CABIN' ? 3500 : 1500;

    setEditingBedId(null);
    setBedModalMode(mode);
    setBedForm({
      wardId: ward.id,
      bedNumber: `${defaultPrefix}${padBedNumber(nextNum)}`,
      roomNumber: '',
      bedType: defaultType,
      dailyRate: defaultRate,
    });
    setBulkForm({
      prefix: defaultPrefix,
      startNumber: nextNum,
      count: 4,
      roomNumber: '',
      bedType: defaultType,
      dailyRate: defaultRate,
    });
    setIsBedModalOpen(true);
  };

  const bulkPreviewNumbers = useMemo(() => {
    const safeCount = Math.max(1, Math.min(30, Number(bulkForm.count) || 1));
    const start = Math.max(1, Number(bulkForm.startNumber) || 1);
    return Array.from({ length: safeCount }, (_, i) => `${bulkForm.prefix}${padBedNumber(start + i)}`);
  }, [bulkForm.prefix, bulkForm.startNumber, bulkForm.count]);

  const handleSubmitBeds = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bedForm.wardId || submittingBeds) return;

    try {
      setSubmittingBeds(true);
      if (editingBedId != null) {
        await ipdApi.beds.update(editingBedId, bedForm);
        toast.success(t('Updated bed {bed} (NPR {rate}/day).', { bed: bedForm.bedNumber, rate: bedForm.dailyRate }));
      } else if (bedModalMode === 'SINGLE') {
        await ipdApi.beds.create(bedForm);
        toast.success(t('Bed {bed} added to ward.', { bed: bedForm.bedNumber }));
      } else {
        let created = 0;
        let failed = 0;
        for (const num of bulkPreviewNumbers) {
          try {
            await ipdApi.beds.create({
              wardId: bedForm.wardId,
              bedNumber: num,
              roomNumber: bulkForm.roomNumber || undefined,
              bedType: bulkForm.bedType,
              dailyRate: bulkForm.dailyRate,
            });
            created++;
          } catch {
            failed++;
          }
        }
        if (created > 0 && failed === 0) {
          toast.success(t('Added {count} beds to ward.', { count: created }));
        } else if (created > 0) {
          toast.info(t('Added {created} bed(s); {failed} skipped (may already exist).', { created, failed }));
        } else {
          toast.error(t('Could not add beds. Check if bed identifiers already exist.'));
        }
      }
      setIsBedModalOpen(false);
      await loadData(true);
    } catch (err) {
      console.error(err);
      toast.error(t('Failed to add bed.'));
    } finally {
      setSubmittingBeds(false);
    }
  };

  const activeWardName = wards.find((w) => w.id === bedForm.wardId)?.name;

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <IpdHeader stats={stats} />

      <main className="flex-1 p-4 lg:p-6 space-y-5">
        {/* Actions Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm sm:text-base font-semibold text-foreground">{t('Hospital Wards & Bed Tariffs')}</h2>
            <p className="text-xs text-muted-foreground">
              {t('Configure inpatient wards, equipment tiers, daily bed tariffs, and bulk-provision bed bays')}
            </p>
          </div>
          <button
            type="button"
            onClick={handleOpenCreateWard}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground font-semibold text-xs shadow-xs cursor-pointer transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
            {t('Add New Ward')}
          </button>
        </div>

        {/* Wards Directory */}
        {loading ? (
          <div className="space-y-4">
            {[0, 1].map((idx) => (
              <div key={idx} className="rounded-xl border border-border bg-surface p-5 space-y-4 animate-pulse">
                <div className="h-6 w-56 rounded bg-surface-muted" />
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <div key={i} className="h-28 rounded-xl bg-surface-muted/60" />
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : wards.length === 0 ? (
          <div className="p-14 bg-surface rounded-xl border border-border text-center text-muted-foreground">
            <Building2 className="h-8 w-8 mx-auto mb-2 text-muted-foreground/40" />
            <p className="text-sm font-semibold text-foreground">{t('No hospital wards configured yet')}</p>
            <p className="text-xs text-muted-foreground mt-1">
              {t('Create your first ward to start provisioning beds and daily tariffs.')}
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {wards.map((ward) => {
              const wardBeds = beds.filter((b) => b.wardId === ward.id);
              const occRate = ward.totalBeds > 0 ? Math.round((ward.occupiedBedsCount / ward.totalBeds) * 100) : 0;

              return (
                <section key={ward.id} className="bg-surface rounded-xl border border-border overflow-hidden">
                  <div className="px-4 lg:px-5 py-3.5 bg-surface-muted/40 border-b border-border flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold font-mono bg-surface border border-border text-foreground uppercase">
                        {ward.code}
                      </span>
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-foreground truncate">{ward.name}</h3>
                        <p className="text-[11px] text-muted-foreground truncate">
                          {ward.category.replace(/_/g, ' ')}
                          {ward.floorNumber ? ` · ${ward.floorNumber}` : ''}
                          {ward.contactExt ? ` · Ext ${ward.contactExt}` : ''}
                          {ward.inChargeNurse ? ` · ${t('In-charge')}: ${ward.inChargeNurse}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="text-xs text-muted-foreground tabular-nums mr-1">
                        <strong className="text-foreground font-semibold">{ward.occupiedBedsCount}</strong> /{' '}
                        {ward.totalBeds} {t('occupied')} ({occRate}%)
                      </span>
                      <button
                        type="button"
                        onClick={() => handleOpenEditWard(ward)}
                        className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-border bg-surface hover:bg-surface-muted text-foreground font-medium text-xs cursor-pointer transition-colors"
                      >
                        <Pencil className="h-3 w-3 text-muted-foreground" />
                        {t('Edit Ward')}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenBedModal(ward, 'SINGLE')}
                        className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-border bg-surface hover:bg-surface-muted text-foreground font-medium text-xs cursor-pointer transition-colors"
                      >
                        <Plus className="h-3.5 w-3.5 text-muted-foreground" />
                        {t('Add Bed')}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenBedModal(ward, 'BULK')}
                        className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-border bg-surface hover:bg-primary hover:border-primary hover:text-primary-foreground text-foreground font-medium text-xs cursor-pointer transition-colors"
                      >
                        <Layers className="h-3.5 w-3.5" />
                        {t('Bulk Add')}
                      </button>
                    </div>
                  </div>

                  {/* Beds Grid (Clean Monochrome Cards with 3/4 Bed Miniatures) */}
                  <div className="p-4">
                    {wardBeds.length === 0 ? (
                      <p className="py-6 text-center text-xs text-muted-foreground">
                        {t('No beds provisioned in this ward yet. Use Add Bed or Bulk Add above.')}
                      </p>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
                        {wardBeds.map((b) => {
                          const dotClass =
                            b.status === 'OCCUPIED'
                              ? 'bg-primary'
                              : b.status === 'VACANT'
                              ? 'bg-emerald-500'
                              : b.status === 'RESERVED'
                              ? 'bg-sky-500'
                              : 'bg-amber-500';
                          return (
                            <div
                              key={b.id}
                              className="group relative p-3 rounded-xl border border-border bg-surface flex flex-col justify-between gap-2 text-xs hover:border-foreground/25 transition-colors"
                            >
                              <div className="flex items-center justify-between gap-1.5">
                                <span className="font-semibold text-foreground truncate">{b.bedNumber}</span>
                                <div className="flex items-center gap-1 shrink-0">
                                  <span className={cn('h-1.5 w-1.5 rounded-full', dotClass)} title={b.status} />
                                  <button
                                    type="button"
                                    onClick={() => handleOpenEditBed(b)}
                                    title={t('Edit bed tariff & type')}
                                    className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-surface-muted transition-colors cursor-pointer"
                                  >
                                    <Pencil className="h-3 w-3" />
                                  </button>
                                </div>
                              </div>

                              <div className="flex items-center justify-center py-0.5">
                                <IpdBedIllustration status={b.status} bedType={b.bedType} size="compact" />
                              </div>

                              <div className="text-[10px] text-muted-foreground space-y-0.5 text-center">
                                <p className="truncate">
                                  {b.bedType.replace(/_/g, ' ')}
                                  {b.roomNumber ? ` · Rm ${b.roomNumber}` : ''}
                                </p>
                                <p className="font-mono font-semibold text-foreground tabular-nums">
                                  NPR {b.dailyRate.toLocaleString()}/d
                                </p>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </main>

      {/* CREATE OR EDIT WARD MODAL */}
      <Modal
        open={isWardModalOpen}
        onClose={() => setIsWardModalOpen(false)}
        title={editingWardId != null ? t('Edit Hospital Ward') : t('Create New Hospital Ward')}
        description={t('Configure ward name, category, floor level, contact extension, and nurse-in-charge.')}
        size="md"
        footer={
          <>
            <Button variant="secondary" type="button" onClick={() => setIsWardModalOpen(false)}>
              {t('Cancel')}
            </Button>
            <Button type="submit" form="create-ward-form">
              {editingWardId != null ? t('Save Changes') : t('Create Ward')}
            </Button>
          </>
        }
      >
        <form id="create-ward-form" onSubmit={handleSaveWard} className="space-y-4">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <Input
              label={`${t('Ward Code')} *`}
              required
              placeholder="e.g. ICU-A / SURG-M"
              value={wardForm.code}
              onChange={(e) => setWardForm({ ...wardForm, code: e.target.value })}
            />
            <Input
              label={`${t('Ward Name')} *`}
              required
              placeholder="e.g. Intensive Care Unit"
              value={wardForm.name}
              onChange={(e) => setWardForm({ ...wardForm, name: e.target.value })}
            />
            <Select
              label={t('Ward Category')}
              value={wardForm.category}
              onChange={(e) => setWardForm({ ...wardForm, category: e.target.value as WardCategory })}
              options={[
                { value: 'GENERAL_MALE', label: 'General Male Ward' },
                { value: 'GENERAL_FEMALE', label: 'General Female Ward' },
                { value: 'ICU', label: 'Intensive Care Unit (ICU)' },
                { value: 'CCU', label: 'Coronary Care Unit (CCU)' },
                { value: 'NICU', label: 'Neonatal ICU (NICU)' },
                { value: 'POST_OP', label: 'Post-Operative Recovery' },
                { value: 'SEMI_PRIVATE', label: 'Semi-Private Room' },
                { value: 'DELUXE_CABIN', label: 'Deluxe Private Cabin' },
                { value: 'EMERGENCY_OBSERVATION', label: 'Emergency Observation' },
              ]}
            />
            <Input
              label={t('Target Bed Capacity')}
              type="number"
              min="0"
              value={wardForm.totalBeds ?? 0}
              onChange={(e) => setWardForm({ ...wardForm, totalBeds: Number(e.target.value) })}
            />
            <Input
              label={t('Floor / Level')}
              value={wardForm.floorNumber || ''}
              onChange={(e) => setWardForm({ ...wardForm, floorNumber: e.target.value })}
            />
            <Input
              label={t('Nurse-in-Charge')}
              placeholder="Sr. Nurse Name"
              value={wardForm.inChargeNurse || ''}
              onChange={(e) => setWardForm({ ...wardForm, inChargeNurse: e.target.value })}
            />
          </div>
        </form>
      </Modal>

      {/* ADD OR EDIT BEDS MODAL */}
      <Modal
        open={isBedModalOpen}
        onClose={() => setIsBedModalOpen(false)}
        title={
          editingBedId != null
            ? `${t('Edit Bed & Tariff')} — ${bedForm.bedNumber}`
            : activeWardName
            ? `${t('Provision Beds')} — ${activeWardName}`
            : t('Add Bed to Ward')
        }
        description={
          editingBedId != null
            ? t('Tariff updates apply to future daily bed postings without modifying past folio charges.')
            : t('Add one bed or generate a numbered series with a shared equipment tier and daily tariff.')
        }
        size="md"
        footer={
          <>
            <Button variant="secondary" type="button" onClick={() => setIsBedModalOpen(false)}>
              {t('Cancel')}
            </Button>
            <Button type="submit" form="create-bed-form" disabled={submittingBeds}>
              {submittingBeds
                ? t('Saving...')
                : editingBedId != null
                ? t('Save Tariff')
                : bedModalMode === 'SINGLE'
                ? t('Add Bed')
                : t('Create {count} Beds', { count: bulkPreviewNumbers.length })}
            </Button>
          </>
        }
      >
        <form id="create-bed-form" onSubmit={handleSubmitBeds} className="space-y-4">
          {/* Mode Toggle (hidden when editing an existing bed) */}
          {editingBedId == null && (
            <div className="inline-flex rounded-lg border border-border bg-surface-muted/70 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setBedModalMode('SINGLE')}
                className={cn(
                  'px-3 py-1 rounded-md font-medium transition-colors cursor-pointer',
                  bedModalMode === 'SINGLE'
                    ? 'bg-surface text-foreground font-semibold shadow-xs border border-border/80'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {t('Single Bed')}
              </button>
              <button
                type="button"
                onClick={() => setBedModalMode('BULK')}
                className={cn(
                  'px-3 py-1 rounded-md font-medium transition-colors cursor-pointer',
                  bedModalMode === 'BULK'
                    ? 'bg-surface text-foreground font-semibold shadow-xs border border-border/80'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {t('Bulk Series')}
              </button>
            </div>
          )}

          {bedModalMode === 'SINGLE' ? (
            <>
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <Input
                  label={`${t('Bed Number / Identifier')} *`}
                  required
                  placeholder="e.g. ICU-08 / BED-10"
                  value={bedForm.bedNumber}
                  onChange={(e) => setBedForm({ ...bedForm, bedNumber: e.target.value })}
                />
                <Input
                  label={t('Room Number (Optional)')}
                  placeholder="e.g. 204"
                  value={bedForm.roomNumber || ''}
                  onChange={(e) => setBedForm({ ...bedForm, roomNumber: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <Select
                  label={t('Bed Type')}
                  value={bedForm.bedType}
                  onChange={(e) => setBedForm({ ...bedForm, bedType: e.target.value as BedType })}
                  options={[
                    { value: 'STANDARD', label: 'Standard Ward Bed' },
                    { value: 'FOWLER', label: 'Fowler Bed' },
                    { value: 'ICU_VENTILATOR', label: 'ICU Ventilator Bed' },
                    { value: 'OXYGEN_ATTACHED', label: 'Oxygen Attached Bed' },
                    { value: 'ELECTRIC_CABIN', label: 'Electric Cabin Bed' },
                  ]}
                />
                <Input
                  label={t('Daily Rate (NPR)')}
                  type="number"
                  min="0"
                  value={bedForm.dailyRate || 0}
                  onChange={(e) => setBedForm({ ...bedForm, dailyRate: Number(e.target.value) })}
                />
              </div>
            </>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-3">
                <Input
                  label={`${t('Prefix')} *`}
                  required
                  placeholder="ICU-"
                  value={bulkForm.prefix}
                  onChange={(e) => setBulkForm({ ...bulkForm, prefix: e.target.value })}
                />
                <Input
                  label={t('Start #')}
                  type="number"
                  min="1"
                  value={bulkForm.startNumber}
                  onChange={(e) => setBulkForm({ ...bulkForm, startNumber: Number(e.target.value) })}
                />
                <Input
                  label={t('Count (max 30)')}
                  type="number"
                  min="1"
                  max="30"
                  value={bulkForm.count}
                  onChange={(e) => setBulkForm({ ...bulkForm, count: Number(e.target.value) })}
                />
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <Select
                  label={t('Bed Type')}
                  value={bulkForm.bedType}
                  onChange={(e) => setBulkForm({ ...bulkForm, bedType: e.target.value as BedType })}
                  options={[
                    { value: 'STANDARD', label: 'Standard Ward Bed' },
                    { value: 'FOWLER', label: 'Fowler Bed' },
                    { value: 'ICU_VENTILATOR', label: 'ICU Ventilator Bed' },
                    { value: 'OXYGEN_ATTACHED', label: 'Oxygen Attached Bed' },
                    { value: 'ELECTRIC_CABIN', label: 'Electric Cabin Bed' },
                  ]}
                />
                <Input
                  label={t('Daily Rate (NPR)')}
                  type="number"
                  min="0"
                  value={bulkForm.dailyRate || 0}
                  onChange={(e) => setBulkForm({ ...bulkForm, dailyRate: Number(e.target.value) })}
                />
              </div>

              {/* Live Series Preview */}
              <div className="rounded-lg border border-border bg-surface-muted/40 p-3 space-y-1.5">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground block">
                  {t('Beds to be created ({count})', { count: bulkPreviewNumbers.length })}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {bulkPreviewNumbers.map((code) => (
                    <span
                      key={code}
                      className="px-2 py-0.5 rounded-md border border-border bg-surface font-mono text-[11px] font-semibold text-foreground"
                    >
                      {code}
                    </span>
                  ))}
                </div>
              </div>
            </>
          )}
        </form>
      </Modal>
    </div>
  );
}
