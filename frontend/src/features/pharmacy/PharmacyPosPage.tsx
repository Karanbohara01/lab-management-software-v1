import { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useQuery } from '@/hooks/useQuery';
import { pharmacyApi } from './api';
import { doctorsApi } from '@/features/doctors/api';
import { patientsApi } from '@/features/patients/api';
import { ipdApi } from '@/features/ipd/api';
import type { IpdAdmission } from '@/features/ipd/types';
import type { PharmacyItem, SaleReceipt, DispenseItemRequest, Prescription, DrugSafetyCheckResponse } from './types';
import type { PatientListItem } from '@/features/patients/types';
import { PatientPicker } from '@/features/patients/PatientPicker';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/toast';
import { useT } from '@/i18n';
import { ApiError } from '@/types/api';
import {
  Search,
  ShoppingCart,
  Trash2,
  Printer,
  Plus,
  Minus,
  User,
  Stethoscope,
  RotateCcw,
  CreditCard,
  QrCode,
  Banknote,
  Building,
  Clock,
  MapPin,
  ClipboardList,
  AlertTriangle,
  ShieldAlert,
  ShieldCheck,
  Scan,
  Volume2,
  VolumeX,
  PauseCircle,
  PlayCircle,
  Zap,
  Tag,
  BedDouble,
  LayoutGrid,
  List,
  ChevronDown,
  ChevronUp,
  Sparkles,
  CheckCircle2,
  Receipt,
  Percent,
  ScanLine,
} from 'lucide-react';
import { SPRING_SNAPPY, isTestEnv } from '@/components/ui/motion';
import { PharmacyHeader } from './PharmacyHeader';
import { PharmacyCameraScannerModal } from './PharmacyCameraScannerModal';
import {
  PharmacyCardGridSkeleton,
  PharmacyEmptyState,
  PharmacyPageMotion,
} from './PharmacyUi';
import {
  FlatCapsuleIcon,
  FlatPosRegisterIcon,
  FlatRxClipboardIcon,
} from './PharmacyFlatIcons';
import { PharmacyReceiptPrint } from './PharmacyReceiptPrint';
import { PharmacyThermalLabelModal } from './PharmacyThermalLabelModal';
import type { PharmacyThermalLabelData } from './PharmacyThermalLabel';
import { playScanSuccessSound, playScanErrorSound, playCheckoutDingSound } from './posAudio';

type PosPaymentMethod = 'CASH' | 'QR_FONEPAY' | 'CARD' | 'CREDIT';

interface HeldCart {
  id: string;
  heldAt: string;
  customerName: string;
  customerPhone?: string;
  selectedPatientId?: number;
  doctorName: string;
  paymentMethod: PosPaymentMethod;
  cart: CartLine[];
  subtotal: number;
  grandTotal: number;
}

interface CartLine {
  item: PharmacyItem;
  unitType: 'PACK' | 'UNIT';
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  dosageInstruction: string;
}

const DOSAGE_PRESETS = [
  '1-0-1 After Food',
  '1-1-1 After Food',
  '1-0-0 Before Food',
  '0-0-1 At Bedtime',
  'SOS (As Needed)',
  'Apply Twice Daily',
];

export function PharmacyPosPage() {
  const t = useT();
  const toast = useToast();
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [catalogView, setCatalogView] = useState<'grid' | 'list'>('grid');
  const [highlightedIdx, setHighlightedIdx] = useState(0);
  const [showCustomerEditor, setShowCustomerEditor] = useState(false);
  const [showExtras, setShowExtras] = useState(false);
  const [showShiftSummary, setShowShiftSummary] = useState(false);
  const [editingDosageId, setEditingDosageId] = useState<number | null>(null);
  const [mobilePane, setMobilePane] = useState<'catalog' | 'cart'>('catalog');
  const [cameraScanOpen, setCameraScanOpen] = useState(false);

  // Live shift summary telemetry
  const { data: posStats, refetch: refetchPosStats } = useQuery(
    () => pharmacyApi.stats().catch(() => null),
    []
  );

  // Recent sales & quick filtered counter report
  const [recentRange, setRecentRange] = useState<'TODAY' | '7D' | 'ALL'>('TODAY');
  const [recentPayMode, setRecentPayMode] = useState<'ALL' | 'CASH' | 'QR_FONEPAY' | 'CARD' | 'CREDIT'>('ALL');
  const {
    data: recentSalesPage,
    loading: recentSalesLoading,
    refetch: refetchRecentSales,
  } = useQuery(() => pharmacyApi.dispense.listSales({ size: 100 }).catch(() => null), []);

  const filteredRecentSales = useMemo(() => {
    const list = recentSalesPage?.content ?? [];
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startOf7d = startOfToday - 6 * 24 * 60 * 60 * 1000;
    return list.filter((s) => {
      if (recentPayMode !== 'ALL' && s.paymentMethod !== recentPayMode) return false;
      if (recentRange === 'ALL') return true;
      const ts = new Date(s.createdAt).getTime();
      if (Number.isNaN(ts)) return false;
      return recentRange === 'TODAY' ? ts >= startOfToday : ts >= startOf7d;
    });
  }, [recentSalesPage, recentRange, recentPayMode]);

  const recentSalesTotals = useMemo(() => {
    let total = 0;
    let cash = 0;
    let digital = 0;
    let credit = 0;
    for (const s of filteredRecentSales) {
      total += s.netTotal;
      if (s.paymentMethod === 'CASH') cash += s.netTotal;
      else if (s.paymentMethod === 'CREDIT') credit += s.netTotal;
      else digital += s.netTotal;
    }
    return { total, cash, digital, credit, count: filteredRecentSales.length };
  }, [filteredRecentSales]);

  // Load items
  const { data: itemsPage, loading: itemsLoading, refetch: refetchItems } = useQuery(
    () => pharmacyApi.items.list({ query: search, size: 60 }),
    [search]
  );

  // Load doctors for prescription attribution
  const { data: doctorsData } = useQuery(
    () => doctorsApi.list({ activeOnly: true, size: 100 }),
    []
  );

  const [searchParams, setSearchParams] = useSearchParams();
  const [cart, setCart] = useState<CartLine[]>([]);
  const [customerName, setCustomerName] = useState('Walk-in Customer');
  const [customerPhone, setCustomerPhone] = useState('');
  const [selectedPatientId, setSelectedPatientId] = useState<number | undefined>(undefined);
  const [activeIpd, setActiveIpd] = useState<IpdAdmission | null>(null);
  const [chargeToIpd, setChargeToIpd] = useState(false);
  const [doctorName, setDoctorName] = useState('');
  const [activeRxNumber, setActiveRxNumber] = useState<string | null>(null);
  const [isPatientModalOpen, setIsPatientModalOpen] = useState(false);
  const [isRxModalOpen, setIsRxModalOpen] = useState(false);

  // Load pending prescriptions for the quick pull modal
  const { data: pendingRxData } = useQuery(
    () => pharmacyApi.prescriptions.list({ status: 'PENDING', size: 50 }),
    [isRxModalOpen]
  );

  const applyPrescriptionToCart = useCallback(
    (rx: Prescription) => {
      setActiveRxNumber(rx.prescriptionNumber);
      setCustomerName(rx.patientName);
      if (rx.patientPhone) setCustomerPhone(rx.patientPhone);
      if (rx.patientId) setSelectedPatientId(rx.patientId);
      if (rx.doctorName) setDoctorName(rx.doctorName);
      setMobilePane('cart');

      // Map prescribed items to cart lines matching available inventory
      if (itemsPage?.content) {
        const newCartLines: CartLine[] = [];
        for (const prescItem of rx.items) {
          const med = itemsPage.content.find((i) => i.id === prescItem.itemId);
          if (med) {
            const unitType = prescItem.unitType || 'UNIT';
            const unitPrice =
              unitType === 'PACK' ? med.latestMrpPerPack || 0 : med.latestUnitMrp || 0;
            const quantity = prescItem.quantityPrescribed || 1;
            newCartLines.push({
              item: med,
              unitType,
              quantity,
              unitPrice,
              totalPrice: quantity * unitPrice,
              dosageInstruction: prescItem.dosage || prescItem.instructions || '1-0-1 After Food',
            });
          }
        }
        if (newCartLines.length > 0) {
          setCart(newCartLines);
          toast.success(
            t('Loaded {count} prescribed items from Rx #{num}', {
              count: newCartLines.length,
              num: rx.prescriptionNumber,
            })
          );
        }
      }
    },
    [itemsPage, t, toast]
  );

  // Auto-load if rx or patientId query param is present
  useEffect(() => {
    const rxParam = searchParams.get('rx');
    if (rxParam && itemsPage?.content) {
      pharmacyApi.prescriptions
        .getByNumber(rxParam)
        .then((rx) => applyPrescriptionToCart(rx))
        .catch(() => toast.error(t('Could not load prescription #{num}', { num: rxParam })));
    }
  }, [searchParams, itemsPage, applyPrescriptionToCart, t, toast]);

  useEffect(() => {
    const pidParam = searchParams.get('patientId');
    if (!pidParam) return;
    const pid = Number(pidParam);
    if (!pid || Number.isNaN(pid)) return;
    const wantIpd = searchParams.get('chargeToIpd') === '1';

    patientsApi
      .get(pid)
      .then((p) => {
        setCustomerName(p.fullName);
        setCustomerPhone(p.phone || '');
        setSelectedPatientId(p.id);
        setChargeToIpd(wantIpd);
        setSearchParams({}, { replace: true });
      })
      .catch(() => {
        /* ignore invalid patientId */
      });
  }, [searchParams, setSearchParams]);

  // Detect active IPD stay whenever selected patient changes
  useEffect(() => {
    if (!selectedPatientId) {
      setActiveIpd(null);
      setChargeToIpd(false);
      return;
    }
    let cancelled = false;
    ipdApi.admissions
      .byPatient(selectedPatientId)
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
  }, [selectedPatientId]);

  const [paymentMethod, setPaymentMethod] = useState<PosPaymentMethod>('CASH');
  const [tenderAmount, setTenderAmount] = useState<number | string>('');
  const [refillDays, setRefillDays] = useState<number>(0);
  const [discountInput, setDiscountInput] = useState<string>('');
  const [enableRefillReminder, setEnableRefillReminder] = useState(false);
  const [receipt, setReceipt] = useState<SaleReceipt | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Hardware Barcode Scanner & Fast Counter Mode State
  const [isSoundEnabled, setIsSoundEnabled] = useState(true);
  const [isFastCounterMode, setIsFastCounterMode] = useState(false);
  const [heldCarts, setHeldCarts] = useState<HeldCart[]>([]);
  const [isHeldModalOpen, setIsHeldModalOpen] = useState(false);
  const [lastScannedCode, setLastScannedCode] = useState<string | null>(null);

  // Clinical Safety & DDI Alert Engine State
  const [safetyResult, setSafetyResult] = useState<DrugSafetyCheckResponse | null>(null);
  const [overrideSevereWarning, setOverrideSevereWarning] = useState(false);
  const [_isSafetyChecking, setIsSafetyChecking] = useState(false);

  // Bedside Thermal Medication Label Generator Modal State
  const [labelModalItems, setLabelModalItems] = useState<PharmacyThermalLabelData[] | null>(null);

  const handlePrintCartLineLabel = (line: CartLine) => {
    const labelItem: PharmacyThermalLabelData = {
      patientName: customerName.trim() || 'Walk-in Patient',
      patientMrn: selectedPatientId ? `MRN-${selectedPatientId}` : 'WALKIN',
      doctorName: doctorName.trim() || undefined,
      drugName: `${line.item.name} ${line.item.strength || ''}`.trim(),
      genericName: line.item.genericName || undefined,
      dosageForm: String(line.item.dosageForm || 'Tab'),
      dispensedQty: `${line.quantity} ${line.unitType === 'PACK' ? 'Packs' : 'Tabs'}`,
      batchNumber: line.item.barcode || 'CURRENT_LOT',
      expiryDate: '12/2026',
      dispenseDate: new Date().toISOString().split('T')[0],
      instructionsEn: line.dosageInstruction?.trim() || '1 Tablet Twice Daily After Meals',
      instructionsNp: 'बिहान-बेलुका १-१ चक्की खानापछि',
      advisoryNote: line.item.isNarcotic ? 'Schedule Controlled Medicine (विशेष निगरानी)' : undefined,
    };
    setLabelModalItems([labelItem]);
  };

  const handlePrintReceiptLabels = () => {
    if (!receipt || !receipt.items) return;
    const items: PharmacyThermalLabelData[] = receipt.items.map((it) => ({
      patientName: receipt.customerName || customerName.trim() || 'Walk-in Patient',
      patientMrn: receipt.patientId ? `MRN-${receipt.patientId}` : (selectedPatientId ? `MRN-${selectedPatientId}` : 'WALKIN'),
      doctorName: receipt.doctorName || doctorName.trim() || undefined,
      drugName: it.itemName,
      genericName: it.genericName || undefined,
      dispensedQty: it.quantity,
      batchNumber: it.batchNumber || 'NA',
      expiryDate: it.expiryDate || 'NA',
      dispenseDate: (receipt.createdAt || new Date().toISOString()).split('T')[0],
      instructionsEn: it.dosageInstruction || '1 Tablet Twice Daily After Meals',
      instructionsNp: 'बिहान-बेलुका १-१ चक्की खानापछि',
    }));
    setLabelModalItems(items);
  };

  // Real-time Clinical Drug-Drug Interaction (DDI) & Allergy Check
  useEffect(() => {
    if (cart.length === 0) {
      setSafetyResult(null);
      setOverrideSevereWarning(false);
      return;
    }

    const itemIds = cart.map((c) => c.item.id);
    setIsSafetyChecking(true);
    pharmacyApi.safety
      .check({ itemIds, patientId: selectedPatientId })
      .then((res) => {
        setSafetyResult(res);
        if (!res.hasSevereContraindication) {
          setOverrideSevereWarning(false);
        }
      })
      .catch(() => {})
      .finally(() => setIsSafetyChecking(false));
  }, [cart, selectedPatientId]);

  const filteredItems = useMemo(() => {
    if (!itemsPage?.content) return [];
    let list = itemsPage.content;
    if (selectedCategory !== 'ALL') {
      list = list.filter((item) => item.category === selectedCategory);
    }
    if (inStockOnly) {
      list = list.filter((item) => item.totalStockUnits > 0);
    }
    return list;
  }, [itemsPage, selectedCategory, inStockOnly]);

  // Keep keyboard-highlighted search item in bounds
  useEffect(() => {
    setHighlightedIdx(0);
  }, [search, selectedCategory, inStockOnly]);

  const pendingRxCount = pendingRxData?.totalElements ?? pendingRxData?.content?.length ?? 0;

  const findGenericSubstitute = useCallback(
    (genericName: string) => {
      setSelectedCategory('ALL');
      setInStockOnly(true);
      setSearch(genericName);
      searchInputRef.current?.focus();
      toast.success(t('Showing in-stock substitutes for {generic}', { generic: genericName }));
    },
    [t, toast]
  );

  const addToCart = useCallback((item: PharmacyItem) => {
    if (item.totalStockUnits <= 0) {
      if (isSoundEnabled) playScanErrorSound();
      toast.error(t('Item is out of stock!'));
      return;
    }

    if (isSoundEnabled) playScanSuccessSound();
    setCart((prev) => {
      const existing = prev.find((c) => c.item.id === item.id);
      if (existing) {
        const nextQty = existing.quantity + 1;
        const lineTotal = nextQty * existing.unitPrice;
        return prev.map((c) => (c.item.id === item.id ? { ...c, quantity: nextQty, totalPrice: lineTotal } : c));
      }

      const unitType: 'PACK' | 'UNIT' = item.packSize > 1 && item.totalStockPacks > 0 ? 'PACK' : 'UNIT';
      const unitPrice = unitType === 'PACK' ? (item.latestMrpPerPack || 0) : (item.latestUnitMrp || 0);

      return [
        ...prev,
        {
          item,
          unitType,
          quantity: 1,
          unitPrice,
          totalPrice: unitPrice,
          dosageInstruction: '1-0-1 After Food',
        },
      ];
    });
  }, [isSoundEnabled, t, toast]);

  const updateLineUnit = (itemId: number, unitType: 'PACK' | 'UNIT') => {
    setCart((prev) =>
      prev.map((line) => {
        if (line.item.id !== itemId) return line;
        const unitPrice = unitType === 'PACK' ? (line.item.latestMrpPerPack || 0) : (line.item.latestUnitMrp || 0);
        return {
          ...line,
          unitType,
          unitPrice,
          totalPrice: unitPrice * line.quantity,
        };
      })
    );
  };

  const updateLineQty = (itemId: number, qty: number) => {
    if (qty <= 0) return;
    setCart((prev) =>
      prev.map((line) => (line.item.id === itemId ? { ...line, quantity: qty, totalPrice: line.unitPrice * qty } : line))
    );
  };

  const incrementQty = (itemId: number) => {
    setCart((prev) =>
      prev.map((line) =>
        line.item.id === itemId
          ? { ...line, quantity: line.quantity + 1, totalPrice: line.unitPrice * (line.quantity + 1) }
          : line
      )
    );
  };

  const decrementQty = (itemId: number) => {
    setCart((prev) =>
      prev
        .map((line) => {
          if (line.item.id !== itemId) return line;
          if (line.quantity <= 1) return null;
          return {
            ...line,
            quantity: line.quantity - 1,
            totalPrice: line.unitPrice * (line.quantity - 1),
          };
        })
        .filter((l): l is CartLine => l !== null)
    );
  };

  const updateLineDosage = (itemId: number, dosage: string) => {
    setCart((prev) => prev.map((line) => (line.item.id === itemId ? { ...line, dosageInstruction: dosage } : line)));
  };

  const removeFromCart = (itemId: number) => {
    setCart((prev) => prev.filter((c) => c.item.id !== itemId));
  };

  const clearCart = () => {
    if (cart.length === 0) return;
    if (confirm(t('Clear all medicines from the current bill?'))) {
      setCart([]);
      setTenderAmount('');
    }
  };

  const handleSelectPatient = (patient: PatientListItem) => {
    setCustomerName(patient.fullName);
    setCustomerPhone(patient.phone || '');
    setSelectedPatientId(patient.id);
    setIsPatientModalOpen(false);
    toast.success(t('Patient #{mrn} loaded', { mrn: patient.mrn }));
  };

  const resetToWalkIn = () => {
    setCustomerName('Walk-in Customer');
    setCustomerPhone('');
    setSelectedPatientId(undefined);
    setActiveIpd(null);
    setChargeToIpd(false);
    setDoctorName('');
    setActiveRxNumber(null);
  };

  const subtotal = useMemo(() => cart.reduce((acc, c) => acc + c.totalPrice, 0), [cart]);

  // Bill-level discount entered at the counter (rupees), clamped to the subtotal. The server
  // spreads it across lines proportionally and recomputes VAT on the discounted base; the
  // preview below mirrors that so the on-screen total matches the printed receipt.
  const discountAmount = useMemo(() => {
    const parsed = parseFloat(discountInput);
    if (!Number.isFinite(parsed) || parsed <= 0) return 0;
    return Math.min(Math.round(parsed * 100) / 100, subtotal);
  }, [discountInput, subtotal]);
  const discountRatio = subtotal > 0 ? discountAmount / subtotal : 0;

  const vatTotal = useMemo(() => {
    return cart.reduce((acc, c) => {
      if (c.item.isVatApplicable && c.item.vatPercentage > 0) {
        const discountedLine = c.totalPrice * (1 - discountRatio);
        return acc + (discountedLine * c.item.vatPercentage) / 100;
      }
      return acc;
    }, 0);
  }, [cart, discountRatio]);

  const grandTotal = Math.max(0, subtotal - discountAmount + vatTotal);

  // Tender cash calculations
  const parsedTender = typeof tenderAmount === 'number' ? tenderAmount : parseFloat(tenderAmount) || 0;
  const changeDue = Math.max(0, parsedTender - grandTotal);

  const handleCheckout = async () => {
    if (cart.length === 0) {
      toast.error(t('Cart is empty. Please add items to dispense.'));
      return;
    }

    if (safetyResult?.hasSevereContraindication && !overrideSevereWarning) {
      toast.error(t('Severe drug contraindication detected! Pharmacist authorization override is required to dispense.'));
      return;
    }

    try {
      setIsSubmitting(true);
      const itemsPayload: DispenseItemRequest[] = cart.map((c) => ({
        itemId: c.item.id,
        unitType: c.unitType,
        quantity: c.quantity,
        dosageInstruction: c.dosageInstruction,
      }));

      const postToIpd = !!(activeIpd && chargeToIpd);
      const effectiveMethod = postToIpd ? 'CREDIT' : paymentMethod;
      const res = await pharmacyApi.dispense.checkout({
        saleType: 'RETAIL',
        customerName: customerName.trim() || 'Walk-in Customer',
        customerPhone: customerPhone.trim() || undefined,
        patientId: selectedPatientId,
        doctorName: doctorName.trim() || undefined,
        paymentMethod: effectiveMethod,
        paidAmount: postToIpd || effectiveMethod === 'CREDIT' ? 0 : grandTotal,
        chargeToIpd: postToIpd || undefined,
        ipdAdmissionId: postToIpd ? activeIpd!.id : undefined,
        refillReminderDays: enableRefillReminder && refillDays > 0 ? refillDays : undefined,
        discountAmount: discountAmount > 0 ? discountAmount : undefined,
        items: itemsPayload,
      });

      setReceipt(res);
      setCart([]);
      setTenderAmount('');
      setDiscountInput('');

      // Auto-schedule chronic refill tracking and SMS reminders if selected
      if (enableRefillReminder && refillDays > 0 && customerPhone.trim()) {
        try {
          for (const c of cart) {
            await pharmacyApi.refills.create({
              patientId: selectedPatientId || undefined,
              patientName: customerName.trim() || 'Walk-in Customer',
              patientPhone: customerPhone.trim(),
              saleId: res.id,
              invoiceNumber: res.invoiceNumber,
              itemId: c.item.id,
              itemName: c.item.name,
              dispensedQuantity: c.quantity,
              unitType: c.unitType,
              dosageInstruction: c.dosageInstruction,
              courseDays: refillDays,
              notes: 'POS checkout chronic refill scheduled',
            });
          }
        } catch {
          // non-blocking
        }
      }

      if (activeRxNumber) {
        try {
          await pharmacyApi.prescriptions.markDispensed(activeRxNumber);
        } catch {
          // non-blocking
        }
        setActiveRxNumber(null);
      }
      toast.success(t('Bill #{inv} dispensed successfully!', { inv: res.invoiceNumber }));
      if (isSoundEnabled) playCheckoutDingSound();
      refetchItems();
      refetchPosStats();
      refetchRecentSales();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to complete sale'));
    } finally {
      setIsSubmitting(false);
    }
  };

  // Cart Hold & Recall
  const handleHoldCart = useCallback(() => {
    if (cart.length === 0) {
      toast.error(t('Cart is empty, nothing to hold'));
      return;
    }
    const newHold: HeldCart = {
      id: `HOLD-${Math.floor(1000 + Math.random() * 9000)}`,
      heldAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      customerName: customerName.trim() || 'Walk-in Customer',
      customerPhone: customerPhone.trim() || undefined,
      selectedPatientId,
      doctorName: doctorName.trim() || '',
      paymentMethod,
      cart: [...cart],
      subtotal,
      grandTotal,
    };
    setHeldCarts((prev) => [newHold, ...prev]);
    setCart([]);
    setCustomerName('Walk-in Customer');
    setCustomerPhone('');
    setSelectedPatientId(undefined);
    setTenderAmount('');
    toast.success(t('Cart held ({id}). Counter cleared for next patient!', { id: newHold.id }));
  }, [cart, customerName, customerPhone, selectedPatientId, doctorName, paymentMethod, subtotal, grandTotal, t, toast]);

  const handleRecallCart = (held: HeldCart) => {
    setCart(held.cart);
    setCustomerName(held.customerName);
    setCustomerPhone(held.customerPhone || '');
    setSelectedPatientId(held.selectedPatientId);
    setDoctorName(held.doctorName);
    setPaymentMethod(held.paymentMethod);
    setHeldCarts((prev) => prev.filter((h) => h.id !== held.id));
    setIsHeldModalOpen(false);
    toast.success(t('Held cart ({id}) restored to counter!', { id: held.id }));
  };

  // Hardware Barcode Scanner & GS1 Wedge Resolver
  const handleBarcodeScanned = useCallback(
    (code: string) => {
      setLastScannedCode(code);
      const clean = code.trim().toLowerCase();

      // Look in currently loaded catalog
      const items = itemsPage?.content || [];
      const found = items.find(
        (it) =>
          (it.barcode && it.barcode.trim().toLowerCase() === clean) ||
          it.name.trim().toLowerCase() === clean
      );

      if (found) {
        if (found.totalStockUnits <= 0) {
          if (isSoundEnabled) playScanErrorSound();
          toast.error(t('{name} is OUT OF STOCK!', { name: found.name }));
        } else {
          addToCart(found);
          toast.success(t('Scanned: {name} (+1)', { name: found.name }));
        }
      } else {
        // Fallback: search backend for exact barcode or name
        pharmacyApi.items
          .list({ query: code, size: 5 })
          .then((res) => {
            const remoteItem =
              res.content?.find(
                (it) =>
                  (it.barcode && it.barcode.trim().toLowerCase() === clean) ||
                  it.name.trim().toLowerCase() === clean
              ) || res.content?.[0];

            if (remoteItem) {
              if (remoteItem.totalStockUnits <= 0) {
                if (isSoundEnabled) playScanErrorSound();
                toast.error(t('{name} is OUT OF STOCK!', { name: remoteItem.name }));
              } else {
                addToCart(remoteItem);
                toast.success(t('Scanned: {name} (+1)', { name: remoteItem.name }));
              }
            } else {
              if (isSoundEnabled) playScanErrorSound();
              toast.error(t('Barcode "{code}" not found in catalogue', { code }));
            }
          })
          .catch(() => {
            if (isSoundEnabled) playScanErrorSound();
            toast.error(t('Barcode "{code}" not found', { code }));
          });
      }
    },
    [itemsPage, isSoundEnabled, addToCart, t, toast]
  );

  // Auto-handle barcode forwarded from Pharmacy Mobile Home Hub (?scan=CODE)
  useEffect(() => {
    const scanParam = searchParams.get('scan');
    if (!scanParam || !itemsPage) return;
    handleBarcodeScanned(scanParam);
    const next = new URLSearchParams(searchParams);
    next.delete('scan');
    setSearchParams(next, { replace: true });
  }, [searchParams, itemsPage, handleBarcodeScanned, setSearchParams]);

  // Global Keyboard Shortcuts & Hardware Barcode Scanner Wedge Listener
  useEffect(() => {
    let buffer = '';
    let lastKeyTime = Date.now();

    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      // Function hotkeys
      if (e.key === 'F2') {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
        return;
      }
      if (e.key === 'F4') {
        e.preventDefault();
        setPaymentMethod((prev) => {
          if (prev === 'CASH') return 'QR_FONEPAY';
          if (prev === 'QR_FONEPAY') return 'CARD';
          if (prev === 'CARD') return 'CREDIT';
          return 'CASH';
        });
        return;
      }
      if (e.key === 'F7') {
        e.preventDefault();
        setIsSoundEnabled((prev) => !prev);
        return;
      }
      if (e.key === 'F8') {
        e.preventDefault();
        setIsFastCounterMode((prev) => !prev);
        return;
      }
      if (e.key === 'F9') {
        e.preventDefault();
        handleCheckout();
        return;
      }
      if (e.key === 'F10') {
        e.preventDefault();
        handleHoldCart();
        return;
      }

      // Barcode Wedge Detection:
      const target = e.target as HTMLElement;
      const isInput = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA');

      const currentTime = Date.now();
      const timeDiff = currentTime - lastKeyTime;
      lastKeyTime = currentTime;

      if (e.key === 'Enter') {
        const scanned = buffer.trim();
        buffer = '';
        if (scanned.length >= 3) {
          if (isInput) {
            (target as HTMLInputElement).blur();
          }
          handleBarcodeScanned(scanned);
        }
        return;
      }

      // If user typed slowly (>180ms between keystrokes), it's manual typing, reset buffer
      if (timeDiff > 180) {
        buffer = '';
      }

      if (e.key.length === 1) {
        buffer += e.key;
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [handleBarcodeScanned, handleCheckout, handleHoldCart]);

  return (
    <PharmacyPageMotion>
      {/* Shared Pharmacy Sub-Navigation */}
      <PharmacyHeader />

      {/* POS Toolbar & Hotkeys Header (on mobile, collapses into a sleek 1-row quick-action pill bar) */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl sm:rounded-xl border border-border bg-surface px-3 py-2 sm:px-4 sm:py-2.5 shadow-card" data-print-hide>
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="hidden sm:flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-surface-muted/60 shrink-0">
            <FlatPosRegisterIcon className="h-5 w-5" />
          </span>
          <span className="hidden sm:inline text-sm font-bold text-foreground truncate">
            {t('Counter Billing & Dispensing Desk')}
          </span>
          <Badge tone="info" variant="subtle" className="hidden sm:inline-flex">
            {t('FEFO Auto-Batch')}
          </Badge>

          {/* Hardware Scanner Active Badge */}
          <span className="hidden md:inline-flex items-center gap-1.5 rounded-full border border-success/25 bg-success/10 px-2.5 py-0.5 text-[11px] font-semibold text-success">
            <Scan className="h-3 w-3 animate-pulse" />
            <span>{lastScannedCode ? `Last: ${lastScannedCode}` : t('Scanner Ready')}</span>
          </span>

          {/* Live Shift Counter Summary Pill (now tappable on mobile too!) */}
          {posStats && (
            <button
              type="button"
              onClick={() => setShowShiftSummary((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-muted/70 px-2.5 py-1 sm:py-0.5 text-[11px] font-semibold text-foreground hover:border-primary/40 hover:bg-primary/5 transition-colors cursor-pointer tabular-nums"
              title={t("Today's pharmacy shift summary")}
            >
              <Receipt className="h-3 w-3 text-primary" />
              <span>
                {t('Today')}: Rs. {(posStats.todaySalesAmount ?? 0).toLocaleString()}
              </span>
              {showShiftSummary ? <ChevronUp className="h-3 w-3 text-muted" /> : <ChevronDown className="h-3 w-3 text-muted" />}
            </button>
          )}
        </div>

        {/* Action Controls & Hotkeys */}
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-xs">
          {/* Quick Pull Rx button directly in toolbar on mobile */}
          <button
            type="button"
            onClick={() => setIsRxModalOpen(true)}
            className="flex lg:hidden items-center gap-1 rounded-lg border border-warning/30 bg-warning/15 px-2.5 py-1.5 text-xs font-bold text-warning active:bg-warning/25 transition-colors cursor-pointer"
          >
            <ClipboardList className="h-3.5 w-3.5" />
            <span>{t('Pull Rx')}</span>
            {pendingRxCount > 0 && (
              <span className="ml-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-warning px-1 font-mono text-[10px] font-extrabold text-white tabular-nums">
                {pendingRxCount}
              </span>
            )}
          </button>

          {/* Sound Toggle (F7) */}
          <button
            type="button"
            onClick={() => setIsSoundEnabled(!isSoundEnabled)}
            title={t('Toggle Scanner Sound Chime (F7)')}
            className={`hidden sm:flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-semibold transition-colors cursor-pointer ${
              isSoundEnabled
                ? 'border-primary/25 bg-primary/10 text-primary'
                : 'border-border bg-surface-muted text-muted hover:text-foreground'
            }`}
          >
            {isSoundEnabled ? <Volume2 className="h-3.5 w-3.5 text-primary" /> : <VolumeX className="h-3.5 w-3.5 text-muted" />}
            <span className="font-mono text-[10px]">F7</span>
          </button>

          {/* Fast Counter Mode (F8) */}
          <button
            type="button"
            onClick={() => setIsFastCounterMode(!isFastCounterMode)}
            title={t('Toggle Fast Counter Express Mode (F8)')}
            className={`hidden md:flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
              isFastCounterMode
                ? 'border-warning bg-warning text-warning-foreground shadow-sm'
                : 'border-border bg-surface-muted text-muted hover:text-foreground'
            }`}
          >
            <Zap className="h-3.5 w-3.5" />
            <span>{t('Fast Counter')}</span>
            <span className="font-mono text-[10px] opacity-80">F8</span>
          </button>

          {/* Hold Cart (F10) */}
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={cart.length === 0}
            onClick={handleHoldCart}
            className="h-8 sm:h-7 text-xs gap-1 font-semibold"
          >
            <PauseCircle className="h-3.5 w-3.5 text-warning" />
            <span className="sm:hidden">{t('Hold')}</span>
            <span className="hidden sm:inline">{t('Hold (F10)')}</span>
          </Button>

          {/* Recall Held Carts */}
          {heldCarts.length > 0 && (
            <button
              type="button"
              onClick={() => setIsHeldModalOpen(true)}
              className="flex items-center gap-1.5 rounded-lg border border-primary/30 bg-primary/10 px-2.5 py-1.5 sm:py-1 text-xs font-bold text-primary hover:bg-primary/15 transition-colors cursor-pointer"
            >
              <PlayCircle className="h-3.5 w-3.5" />
              <span>{t('Recall ({n})', { n: heldCarts.length })}</span>
            </button>
          )}

          {/* Hotkey Guide */}
          <div className="hidden xl:flex items-center gap-1.5 pl-2 text-[11px] text-muted border-l border-border">
            <span className="rounded bg-surface-muted px-1.5 py-0.5 font-mono font-bold text-foreground">F2</span>
            <span>Search</span>
            <span className="text-border">·</span>
            <span className="rounded bg-surface-muted px-1.5 py-0.5 font-mono font-bold text-foreground">F4</span>
            <span>Payment</span>
            <span className="text-border">·</span>
            <span className="rounded bg-surface-muted px-1.5 py-0.5 font-mono font-bold text-foreground">F9</span>
            <span>Dispense</span>
          </div>
        </div>
      </div>

      {/* Expandable Today's Shift Summary Strip */}
      {showShiftSummary && posStats && (
        <div
          data-print-hide
          className="grid grid-cols-2 gap-2.5 rounded-xl border border-primary/20 bg-primary/[0.03] px-4 py-2.5 text-xs sm:grid-cols-4"
        >
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">{t("Today's Sales")}</p>
            <p className="font-mono text-sm font-extrabold text-primary tabular-nums">
              Rs. {(posStats.todaySalesAmount ?? 0).toLocaleString()}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">{t('Pending e-Rx')}</p>
            <p className="font-mono text-sm font-extrabold text-warning tabular-nums">{pendingRxCount}</p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">{t('Low Stock Items')}</p>
            <p className="font-mono text-sm font-extrabold text-foreground tabular-nums">{posStats.lowStockCount ?? 0}</p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">{t('Expiring (30d)')}</p>
            <p className="font-mono text-sm font-extrabold text-danger tabular-nums">{posStats.expiringIn30DaysCount ?? 0}</p>
          </div>
        </div>
      )}

      {/* Mobile / Tablet Pane Switcher (< lg): native app segmented control */}
      <div
        className="sticky top-14 z-20 grid grid-cols-2 gap-1.5 rounded-2xl border border-border bg-surface/95 p-1.5 shadow-card backdrop-blur-md lg:hidden"
        data-print-hide
      >
        <button
          type="button"
          onClick={() => setMobilePane('catalog')}
          className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl text-xs font-bold transition-all active:scale-[0.98] ${
            mobilePane === 'catalog'
              ? 'bg-primary text-primary-foreground shadow-sm'
              : 'text-muted-foreground hover:bg-surface-muted hover:text-foreground'
          }`}
        >
          <Search className="h-4 w-4" aria-hidden />
          <span>{t('Medicines')}</span>
        </button>
        <button
          type="button"
          onClick={() => setMobilePane('cart')}
          className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl text-xs font-bold transition-all active:scale-[0.98] ${
            mobilePane === 'cart'
              ? 'bg-primary text-primary-foreground shadow-sm'
              : 'text-muted-foreground hover:bg-surface-muted hover:text-foreground'
          }`}
        >
          <ShoppingCart className="h-4 w-4" aria-hidden />
          <span>
            {t('Cart')} ({cart.length})
          </span>
          {cart.length > 0 && (
            <span
              className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-extrabold tabular-nums ${
                mobilePane === 'cart' ? 'bg-white/20 text-white' : 'bg-primary/10 text-primary'
              }`}
            >
              Rs.{Math.round(grandTotal)}
            </span>
          )}
        </button>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start pb-20 lg:pb-0" data-print-hide>
        {/* Left Side: Product Catalog & Search (Responsive based on Fast Counter Mode) */}
        <div
          className={`space-y-4 ${isFastCounterMode ? 'lg:col-span-5' : 'lg:col-span-7'} ${
            mobilePane === 'cart' ? 'hidden lg:block' : 'block'
          }`}
        >
          {isFastCounterMode && (
            <div className="rounded-xl border border-dashed border-success/50 bg-success/10 p-2.5 text-xs font-semibold text-success flex items-center justify-center gap-2">
              <Scan className="h-4 w-4 animate-pulse" />
              <span>{t('FAST COUNTER ACTIVE: Barcode scanner will auto-add medicines to bill without clicking')}</span>
            </div>
          )}
          {/* Search bar & Category chips */}
          <div className="rounded-xl border border-border bg-surface p-3 shadow-card space-y-2.5">
            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <Search className="absolute left-3.5 top-3 h-4 w-4 text-muted" />
                <Input
                  ref={searchInputRef}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (filteredItems.length === 0) return;
                    if (e.key === 'ArrowDown') {
                      e.preventDefault();
                      setHighlightedIdx((prev) => Math.min(prev + 1, filteredItems.length - 1));
                    } else if (e.key === 'ArrowUp') {
                      e.preventDefault();
                      setHighlightedIdx((prev) => Math.max(prev - 1, 0));
                    } else if (e.key === 'Enter' && search.trim().length > 0) {
                      const target = filteredItems[highlightedIdx] ?? filteredItems[0];
                      if (target && target.totalStockUnits > 0) {
                        e.preventDefault();
                        e.stopPropagation();
                        addToCart(target);
                        searchInputRef.current?.select();
                      }
                    }
                  }}
                  placeholder={t('Search brand, generic, barcode, or rack… (F2 · ↑↓ · Enter)')}
                  className="pl-10 pr-8 text-sm h-10"
                  autoFocus
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    aria-label={t('Clear search')}
                    className="absolute right-2.5 top-2.5 rounded p-1 text-xs text-muted hover:bg-surface-muted hover:text-foreground cursor-pointer"
                  >
                    ✕
                  </button>
                )}
              </div>

              {/* Phone Camera Barcode Scanner button */}
              <button
                type="button"
                onClick={() => setCameraScanOpen(true)}
                className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-primary/30 bg-primary/10 px-2.5 text-xs font-bold text-primary transition-transform active:scale-95 hover:bg-primary/15 cursor-pointer"
                title={t('Scan medicine barcode with phone camera')}
                aria-label={t('Scan barcode')}
              >
                <ScanLine className="h-4 w-4" />
                <span className="hidden sm:inline">{t('Scan')}</span>
              </button>

              {/* In-Stock-Only quick filter */}
              <button
                type="button"
                onClick={() => setInStockOnly((v) => !v)}
                className={`inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                  inStockOnly
                    ? 'border-success/40 bg-success/10 text-success'
                    : 'border-border bg-surface-muted/60 text-muted-foreground hover:bg-surface-muted hover:text-foreground'
                }`}
                title={t('Hide out-of-stock medicines')}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t('In Stock')}</span>
              </button>

              {/* Grid / Compact List view switcher */}
              <div className="hidden sm:inline-flex h-10 shrink-0 items-center rounded-lg border border-border bg-surface-muted/50 p-0.5">
                <button
                  type="button"
                  onClick={() => setCatalogView('grid')}
                  aria-label={t('Card grid view')}
                  title={t('Card grid view')}
                  className={`flex h-8 w-8 items-center justify-center rounded-md transition-colors cursor-pointer ${
                    catalogView === 'grid'
                      ? 'bg-surface text-primary shadow-xs'
                      : 'text-muted hover:text-foreground'
                  }`}
                >
                  <LayoutGrid className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setCatalogView('list')}
                  aria-label={t('Compact list view')}
                  title={t('Compact list view')}
                  className={`flex h-8 w-8 items-center justify-center rounded-md transition-colors cursor-pointer ${
                    catalogView === 'list'
                      ? 'bg-surface text-primary shadow-xs'
                      : 'text-muted hover:text-foreground'
                  }`}
                >
                  <List className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="touch-scroll no-scrollbar flex items-center gap-1.5 overflow-x-auto pt-0.5 sm:flex-wrap">
              {[
                { id: 'ALL', label: t('All Products') },
                { id: 'ALLOPATHIC', label: t('Allopathic / Rx') },
                { id: 'SKINCARE', label: t('Skincare & Derm (13% VAT)') },
                { id: 'SURGICAL', label: t('Surgical / Devices') },
                { id: 'AYURVEDIC', label: t('Ayurvedic') },
                { id: 'NUTRACEUTICAL', label: t('Nutraceuticals') },
              ].map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`shrink-0 whitespace-nowrap rounded-lg border px-3 py-1.5 sm:py-1 text-xs font-semibold transition-colors cursor-pointer ${
                    selectedCategory === cat.id
                      ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                      : 'border-border bg-surface-muted/70 text-muted-foreground hover:bg-surface-muted hover:text-foreground'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          {/* Medicines Grid or Compact List */}
          <div className={catalogView === 'list' ? 'space-y-1.5' : 'grid grid-cols-1 gap-3 sm:grid-cols-2'}>
            {itemsLoading && !itemsPage ? (
              <PharmacyCardGridSkeleton
                count={6}
                columnsClass="col-span-full grid grid-cols-1 gap-3 sm:grid-cols-2"
              />
            ) : filteredItems.length === 0 ? (
              <div className="col-span-full rounded-xl border border-dashed border-border bg-surface">
                <PharmacyEmptyState
                  icon={<FlatCapsuleIcon className="h-8 w-8" />}
                  title={t('No matching medicines or products found')}
                  subtitle={t('Try adjusting your search query or category filter.')}
                />
              </div>
            ) : catalogView === 'list' ? (
              filteredItems.map((item, idx) => {
                const isOutOfStock = item.totalStockUnits <= 0;
                const isLowStock = !isOutOfStock && item.totalStockUnits < item.minStockLevel;
                const inCartLine = cart.find((c) => c.item.id === item.id);
                const isHighlighted = search.trim().length > 0 && idx === highlightedIdx;

                return (
                  <div
                    key={item.id}
                    onClick={() => !isOutOfStock && addToCart(item)}
                    className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-xs transition-colors ${
                      isOutOfStock
                        ? 'border-border/50 bg-surface-muted/40 opacity-75'
                        : isHighlighted
                          ? 'border-primary bg-primary/[0.06] ring-1 ring-primary/30 cursor-pointer'
                          : inCartLine
                            ? 'border-primary/50 bg-primary/[0.03] cursor-pointer'
                            : 'border-border bg-surface hover:border-primary/40 hover:bg-surface-muted/30 cursor-pointer'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-foreground truncate">{item.name}</span>
                        {item.isVatApplicable && (
                          <span className="shrink-0 rounded bg-warning/15 px-1.5 py-0.5 text-[10px] font-bold text-warning">
                            13% VAT
                          </span>
                        )}
                        {item.rackLocation && (
                          <span className="hidden md:inline-flex shrink-0 items-center gap-0.5 text-[10px] text-muted">
                            <MapPin className="h-2.5 w-2.5" />
                            {item.rackLocation}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] tabular-nums">
                        {item.genericName && <span className="truncate text-muted">{item.genericName}</span>}
                        {isOutOfStock ? (
                          <span className="font-bold text-danger">● {t('Out of Stock')}</span>
                        ) : isLowStock ? (
                          <span className="font-semibold text-warning">
                            ● {item.totalStockPacks} {item.packUnit} ({item.totalStockUnits} {item.dispensingUnit})
                          </span>
                        ) : (
                          <span className="font-medium text-success">
                            ✓ {item.totalStockPacks} {item.packUnit}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="shrink-0 text-right tabular-nums">
                      <div className="font-bold text-foreground">
                        Rs. {(item.packSize > 1 ? item.latestMrpPerPack || 0 : item.latestUnitMrp || 0).toFixed(2)}
                      </div>
                      <div className="text-[10px] text-muted">
                        / {item.packSize > 1 ? item.packUnit : item.dispensingUnit}
                      </div>
                    </div>

                    <div className="shrink-0" onClick={(e) => e.stopPropagation()}>
                      {isOutOfStock ? (
                        item.genericName ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => findGenericSubstitute(item.genericName!)}
                            className="h-7 gap-1 px-2 text-[11px] font-semibold text-primary"
                          >
                            <Sparkles className="h-3 w-3" />
                            {t('Substitutes')}
                          </Button>
                        ) : (
                          <span className="text-[11px] font-semibold text-muted">{t('Empty')}</span>
                        )
                      ) : inCartLine ? (
                        <div className="inline-flex items-center rounded-lg border border-primary/40 bg-primary/5">
                          <button
                            type="button"
                            onClick={() => decrementQty(item.id)}
                            className="flex h-7 w-7 items-center justify-center rounded-l-lg text-primary hover:bg-primary/10 cursor-pointer"
                            aria-label={t('Decrease quantity')}
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="min-w-[22px] text-center font-mono text-xs font-extrabold tabular-nums text-primary">
                            {inCartLine.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => incrementQty(item.id)}
                            className="flex h-7 w-7 items-center justify-center rounded-r-lg text-primary hover:bg-primary/10 cursor-pointer"
                            aria-label={t('Increase quantity')}
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                      ) : (
                        <Button size="sm" onClick={() => addToCart(item)} className="h-7 px-2.5 text-xs">
                          <Plus className="mr-1 h-3 w-3" />
                          {t('Add')}
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })
            ) : (
              filteredItems.map((item, idx) => {
                const isOutOfStock = item.totalStockUnits <= 0;
                const isLowStock = !isOutOfStock && item.totalStockUnits < item.minStockLevel;
                const inCartLine = cart.find((c) => c.item.id === item.id);
                const isHighlighted = search.trim().length > 0 && idx === highlightedIdx;
                const skipMotion = isTestEnv();

                return (
                  <motion.div
                    key={item.id}
                    whileHover={!isOutOfStock && !skipMotion ? { y: -2 } : undefined}
                    whileTap={!isOutOfStock && !skipMotion ? { scale: 0.985 } : undefined}
                    transition={SPRING_SNAPPY}
                    onClick={() => !isOutOfStock && addToCart(item)}
                    className={`group relative flex flex-col justify-between rounded-xl border p-3.5 transition-colors duration-150 ${
                      isOutOfStock
                        ? 'border-border/60 bg-surface-muted/40 opacity-80'
                        : isHighlighted
                          ? 'border-primary bg-primary/[0.06] ring-2 ring-primary/25 shadow-card cursor-pointer'
                          : inCartLine
                            ? 'border-primary/60 bg-primary/[0.03] ring-1 ring-primary/15 shadow-card cursor-pointer'
                            : 'border-border bg-surface hover:border-primary/50 hover:shadow-md cursor-pointer'
                    }`}
                  >
                    <div>
                      {/* Top status badges */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1 min-w-0">
                          <h4 className="font-bold text-sm text-foreground truncate group-hover:text-primary transition-colors">
                            {item.name}
                          </h4>
                          {item.genericName && (
                            <p className="text-xs text-muted truncate">{item.genericName}</p>
                          )}
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {inCartLine && (
                            <Badge tone="info" variant="subtle">
                              {t('In Cart')} ×{inCartLine.quantity}
                            </Badge>
                          )}
                          {item.isVatApplicable ? (
                            <span className="rounded-md border border-warning/25 bg-warning/15 px-2 py-0.5 text-[10px] font-bold text-warning">
                              13% VAT
                            </span>
                          ) : (
                            <span className="rounded-md border border-border bg-surface-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                              0% Exempt
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Stock info and rack location */}
                      <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs tabular-nums">
                        {isOutOfStock ? (
                          <span className="inline-flex items-center gap-1 font-bold text-danger">
                            ● {t('Out of Stock')}
                          </span>
                        ) : isLowStock ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-warning">
                            ● {item.totalStockPacks} {item.packUnit} ({item.totalStockUnits} {item.dispensingUnit})
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-medium text-success">
                            ✓ {item.totalStockPacks} {item.packUnit} ({item.totalStockUnits} {item.dispensingUnit})
                          </span>
                        )}

                        {item.rackLocation && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-muted">
                            <MapPin className="h-3 w-3" />
                            {item.rackLocation}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Bottom Pricing & Action */}
                    <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-border pt-2.5 text-xs">
                      <div className="tabular-nums min-w-0">
                        {item.packSize > 1 ? (
                          <>
                            <span className="font-bold text-foreground">
                              Rs. {(item.latestMrpPerPack || 0).toFixed(2)}
                            </span>
                            <span className="text-[11px] text-muted">
                              {' '}
                              / {item.packUnit} (Rs. {(item.latestUnitMrp || 0).toFixed(2)}/{item.dispensingUnit})
                            </span>
                          </>
                        ) : (
                          <span className="font-bold text-foreground">
                            Rs. {(item.latestUnitMrp || 0).toFixed(2)} / {item.dispensingUnit}
                          </span>
                        )}
                      </div>

                      {isOutOfStock ? (
                        item.genericName ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={(e) => {
                              e.stopPropagation();
                              findGenericSubstitute(item.genericName!);
                            }}
                            className="h-8 sm:h-7 shrink-0 gap-1 px-2.5 text-[11px] font-semibold text-primary"
                          >
                            <Sparkles className="h-3 w-3" />
                            {t('Substitutes')}
                          </Button>
                        ) : (
                          <span className="text-[11px] font-semibold text-muted">{t('Out')}</span>
                        )
                      ) : inCartLine ? (
                        <div
                          className="inline-flex shrink-0 items-center rounded-lg border border-primary/40 bg-primary/5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => decrementQty(item.id)}
                            className="flex h-8 w-8 items-center justify-center rounded-l-lg text-primary hover:bg-primary/10 cursor-pointer"
                            aria-label={t('Decrease quantity')}
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="min-w-[26px] text-center font-mono text-xs font-extrabold tabular-nums text-primary">
                            {inCartLine.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => incrementQty(item.id)}
                            className="flex h-8 w-8 items-center justify-center rounded-r-lg text-primary hover:bg-primary/10 cursor-pointer"
                            aria-label={t('Increase quantity')}
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <Button
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            addToCart(item);
                          }}
                          className="h-8 sm:h-7 shrink-0 text-xs px-3 sm:px-2.5"
                        >
                          <Plus className="mr-1 h-3.5 w-3.5" />
                          {t('Add')}
                        </Button>
                      )}
                    </div>
                  </motion.div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Side: App-Grade Split-Scroll Dispensing Counter + Live Recent Sales & Filtered Report */}
        <div
          className={`space-y-3 lg:sticky lg:top-4 ${isFastCounterMode ? 'lg:col-span-7' : 'lg:col-span-5'} ${
            mobilePane === 'catalog' ? 'hidden lg:block' : 'block'
          }`}
        >
          <div className="flex flex-col overflow-hidden rounded-xl border border-border bg-surface shadow-card lg:max-h-[calc(100vh-14rem)]">
            {/* TOP PINNED: Compact Customer & Prescriber Bar */}
            <div className="shrink-0 space-y-2 border-b border-border bg-surface-muted/30 px-3.5 py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setShowCustomerEditor((v) => !v)}
                  className="flex min-w-0 flex-1 items-center gap-2 rounded-lg text-left hover:text-primary transition-colors cursor-pointer"
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                    <User className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-xs font-bold text-foreground">
                        {customerName.trim() || t('Walk-in Customer')}
                      </span>
                      {showCustomerEditor ? (
                        <ChevronUp className="h-3.5 w-3.5 shrink-0 text-muted" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted" />
                      )}
                    </div>
                    <p className="truncate text-[11px] text-muted">
                      {customerPhone ? `${customerPhone}` : t('Walk-in')}
                      {doctorName ? ` · Dr. ${doctorName}` : ''}
                    </p>
                  </div>
                </button>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setIsRxModalOpen(true)}
                    className="inline-flex items-center gap-1 rounded-md border border-warning/30 bg-warning/15 px-2 py-1 text-[11px] font-bold text-warning hover:bg-warning/25 transition-colors cursor-pointer"
                  >
                    <ClipboardList className="h-3.5 w-3.5" />
                    <span>{t('Pull Rx')}</span>
                    {pendingRxCount > 0 && (
                      <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-warning px-1 font-mono text-[10px] font-extrabold text-white tabular-nums">
                        {pendingRxCount}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsPatientModalOpen(true)}
                    className="inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2 py-1 text-[11px] font-semibold text-primary hover:border-primary/40 hover:bg-primary/5 transition-colors cursor-pointer"
                  >
                    <User className="h-3 w-3" />
                    <span>{t('Patient')}</span>
                  </button>

                  {(selectedPatientId || activeRxNumber || customerPhone || doctorName) && (
                    <button
                      type="button"
                      onClick={resetToWalkIn}
                      className="rounded-md px-1.5 py-1 text-[11px] font-medium text-muted hover:bg-surface-muted hover:text-foreground cursor-pointer"
                      title={t('Reset to walk-in customer')}
                    >
                      ✕
                    </button>
                  )}
                </div>
              </div>

              {activeRxNumber && (
                <div className="flex items-center justify-between rounded-lg border border-warning/30 bg-warning/10 px-2.5 py-1 text-xs">
                  <span className="flex items-center gap-1.5 font-bold text-foreground">
                    <ClipboardList className="h-3.5 w-3.5 text-warning" />
                    Rx: {activeRxNumber}
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveRxNumber(null)}
                    className="text-[11px] font-semibold text-warning hover:underline cursor-pointer"
                  >
                    {t('Detach')}
                  </button>
                </div>
              )}

              {showCustomerEditor && (
                <div className="space-y-2 border-t border-border/70 pt-2">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <Input
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder={t('Customer Name')}
                      className="text-xs h-8"
                    />
                    <Input
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder={t('Phone Number')}
                      className="text-xs h-8"
                    />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Stethoscope className="h-3.5 w-3.5 shrink-0 text-muted" />
                    <select
                      value={doctorName}
                      onChange={(e) => setDoctorName(e.target.value)}
                      className="h-8 w-full rounded-md border border-input bg-surface px-2.5 text-xs text-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-ring"
                    >
                      <option value="">{t('— Self / OPD Walk-in (No Doctor) —')}</option>
                      {doctorsData?.content?.map((d) => (
                        <option key={d.id} value={d.fullName}>
                          Dr. {d.fullName} {d.specialization ? `(${d.specialization})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {/* Cart count & Clear row */}
              <div className="flex items-center justify-between pt-0.5">
                <div className="flex items-center gap-1.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-muted">{t('Dispense Items')}</h3>
                  <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-bold text-primary tabular-nums">
                    {cart.length}
                  </span>
                </div>
                {cart.length > 0 && (
                  <button
                    type="button"
                    onClick={clearCart}
                    className="flex items-center gap-1 text-[11px] text-danger hover:underline font-semibold cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    {t('Clear Cart')}
                  </button>
                )}
              </div>
            </div>

            {/* MIDDLE SCROLLABLE: Line Items + Clinical Safety Alerts */}
            <div className="min-h-[150px] flex-1 space-y-2 overflow-y-auto p-3">
              {cart.length === 0 ? (
                <div className="flex min-h-[150px] flex-col items-center justify-center rounded-lg border border-dashed border-border text-center text-muted">
                  <FlatPosRegisterIcon className="h-8 w-8 mb-1.5 opacity-80" />
                  <p className="text-xs font-medium text-foreground">{t('No items in counter cart')}</p>
                  <p className="text-[11px] text-muted">{t('Search (F2), scan barcode, or tap medicines to dispense')}</p>
                </div>
              ) : (
                <AnimatePresence mode="popLayout">
                  {cart.map((line) => {
                    const isEditingDose = editingDosageId === line.item.id;
                    return (
                      <motion.div
                        key={line.item.id}
                        layout
                        initial={isTestEnv() ? false : { opacity: 0, x: 10, scale: 0.98 }}
                        animate={{ opacity: 1, x: 0, scale: 1 }}
                        exit={isTestEnv() ? undefined : { opacity: 0, x: -12, scale: 0.96 }}
                        transition={SPRING_SNAPPY}
                        className="rounded-lg border border-border bg-surface-muted/35 p-2.5 text-xs space-y-1.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-foreground truncate">{line.item.name}</span>
                              {line.item.isVatApplicable && (
                                <span className="shrink-0 text-[10px] font-bold text-warning">13% VAT</span>
                              )}
                            </div>
                            {line.item.genericName && (
                              <div className="text-[10px] text-muted truncate">{line.item.genericName}</div>
                            )}
                          </div>

                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              title={t('Print Bedside Thermal Label')}
                              onClick={() => handlePrintCartLineLabel(line)}
                              className="text-muted hover:text-primary transition-colors p-1 rounded hover:bg-surface-muted cursor-pointer"
                            >
                              <Tag className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              title={t('Remove item')}
                              onClick={() => removeFromCart(line.item.id)}
                              className="text-muted hover:text-danger transition-colors p-1 rounded hover:bg-surface-muted cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Compact Controls Row: Unit Switcher + Stepper + Total */}
                        <div className="flex items-center justify-between gap-2">
                          {line.item.packSize > 1 ? (
                            <div className="inline-flex rounded-md border border-border bg-surface p-0.5">
                              <button
                                type="button"
                                onClick={() => updateLineUnit(line.item.id, 'PACK')}
                                className={`rounded px-1.5 py-0.5 text-[10px] font-semibold transition-colors cursor-pointer ${
                                  line.unitType === 'PACK'
                                    ? 'bg-primary text-primary-foreground shadow-xs'
                                    : 'text-muted hover:text-foreground'
                                }`}
                              >
                                {line.item.packUnit} ({line.item.packSize})
                              </button>
                              <button
                                type="button"
                                onClick={() => updateLineUnit(line.item.id, 'UNIT')}
                                className={`rounded px-1.5 py-0.5 text-[10px] font-semibold transition-colors cursor-pointer ${
                                  line.unitType === 'UNIT'
                                    ? 'bg-primary text-primary-foreground shadow-xs'
                                    : 'text-muted hover:text-foreground'
                                }`}
                              >
                                {line.item.dispensingUnit}
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] text-muted">{line.item.packUnit}</span>
                          )}

                          <div className="flex items-center gap-2">
                            <div className="flex items-center rounded-lg border border-input bg-surface">
                              <button
                                type="button"
                                onClick={() => decrementQty(line.item.id)}
                                className="flex h-8 w-7 sm:h-6 sm:w-6 items-center justify-center text-muted hover:bg-surface-muted hover:text-foreground transition-colors rounded-l-lg cursor-pointer"
                              >
                                <Minus className="h-3 w-3" />
                              </button>
                              <input
                                type="number"
                                min="1"
                                value={line.quantity}
                                onChange={(e) => updateLineQty(line.item.id, parseInt(e.target.value) || 1)}
                                className="w-10 sm:w-9 text-center font-bold text-xs bg-transparent border-0 focus:outline-none tabular-nums"
                              />
                              <button
                                type="button"
                                onClick={() => incrementQty(line.item.id)}
                                className="flex h-8 w-7 sm:h-6 sm:w-6 items-center justify-center text-muted hover:bg-surface-muted hover:text-foreground transition-colors rounded-r-lg cursor-pointer"
                              >
                                <Plus className="h-3 w-3" />
                              </button>
                            </div>

                            <span className="font-bold text-foreground min-w-[66px] text-right tabular-nums">
                              Rs. {line.totalPrice.toFixed(2)}
                            </span>
                          </div>
                        </div>

                        {/* Compact Clickable Dosage Chip (expands preset pills on click) */}
                        <div className="pt-0.5">
                          <button
                            type="button"
                            onClick={() => setEditingDosageId(isEditingDose ? null : line.item.id)}
                            className="inline-flex items-center gap-1 rounded-full border border-border bg-surface px-2 py-0.5 text-[10px] font-medium text-muted-foreground hover:border-primary/40 hover:text-foreground transition-colors cursor-pointer"
                          >
                            <span>{t('Dose:')}</span>
                            <span className="font-semibold text-foreground">{line.dosageInstruction}</span>
                            <ChevronDown className="h-2.5 w-2.5" />
                          </button>

                          {isEditingDose && (
                            <div className="mt-1.5 flex flex-wrap gap-1">
                              {DOSAGE_PRESETS.map((preset) => (
                                <button
                                  key={preset}
                                  type="button"
                                  onClick={() => {
                                    updateLineDosage(line.item.id, preset);
                                    setEditingDosageId(null);
                                  }}
                                  className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold transition-colors cursor-pointer ${
                                    line.dosageInstruction === preset
                                      ? 'border-primary bg-primary text-primary-foreground'
                                      : 'border-border bg-surface text-muted-foreground hover:border-primary/40 hover:text-foreground'
                                  }`}
                                >
                                  {preset}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              )}

              {/* Clinical Safety & Drug-Drug Interaction (DDI) Guardrail Banner */}
              {cart.length > 0 && safetyResult && (
                <div className="space-y-2 pt-1">
                  {safetyResult.hasSevereContraindication && (
                    <div className="rounded-xl border-2 border-danger/60 bg-danger/10 p-3 text-xs text-foreground space-y-2">
                      <div className="flex items-center gap-2 font-bold text-danger">
                        <ShieldAlert className="h-4 w-4 shrink-0 animate-pulse" />
                        <span>{t('CRITICAL DRUG CONTRAINDICATION DETECTED')}</span>
                      </div>

                      <div className="space-y-1.5 divide-y divide-danger/20 text-[11px]">
                        {safetyResult.interactions
                          .filter((i) => i.severity === 'SEVERE_CONTRAINDICATED')
                          .map((alert, idx) => (
                            <div key={idx} className="pt-1.5 space-y-1">
                              <div className="font-bold text-foreground flex items-center justify-between">
                                <span>
                                  {alert.drugAName} ↔ {alert.drugBName}
                                </span>
                                <Badge tone="danger">{t('Contraindicated')}</Badge>
                              </div>
                              <p className="font-semibold text-danger">{alert.interactionTitle}</p>
                              <p className="text-muted-foreground">{alert.clinicalEffect}</p>
                              <div className="rounded bg-surface p-1.5 font-medium text-foreground border border-danger/25">
                                <span className="font-bold">{t('Advice:')} </span>
                                {alert.recommendation}
                              </div>
                            </div>
                          ))}
                      </div>

                      <div className="border-t border-danger/25 pt-2">
                        <label className="flex items-start gap-2 cursor-pointer font-bold text-foreground">
                          <input
                            type="checkbox"
                            checked={overrideSevereWarning}
                            onChange={(e) => setOverrideSevereWarning(e.target.checked)}
                            className="mt-0.5 rounded border-danger accent-danger"
                          />
                          <span>
                            {t('Authorized Pharmacist Override: Confirmed with Prescribing Doctor & Patient Monitored')}
                          </span>
                        </label>
                      </div>
                    </div>
                  )}

                  {safetyResult.hasAllergyWarning && (
                    <div className="rounded-xl border border-danger/40 bg-danger/10 p-2.5 text-xs text-foreground space-y-1">
                      <div className="flex items-center gap-2 font-bold text-danger">
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                        <span>{t('Patient Known Drug Allergy Alert')}</span>
                      </div>
                      {safetyResult.allergies.map((allergy, idx) => (
                        <div key={idx} className="text-[11px] pl-6">
                          <span className="font-bold">{allergy.itemName}</span> {t('matches known allergy')}{' '}
                          <span className="font-mono font-bold text-danger">[{allergy.allergenGeneric}]</span>.{' '}
                          {allergy.reactionDetails || ''}
                        </div>
                      ))}
                    </div>
                  )}

                  {!safetyResult.hasSevereContraindication &&
                    safetyResult.interactions.some((i) => i.severity === 'MODERATE_MONITOR') && (
                      <div className="rounded-xl border border-warning/35 bg-warning/10 p-2.5 text-xs text-foreground space-y-1">
                        <div className="flex items-center gap-2 font-bold text-warning">
                          <AlertTriangle className="h-4 w-4 shrink-0" />
                          <span>{t('Moderate Interaction · Patient Counseling Advised')}</span>
                        </div>
                        {safetyResult.interactions
                          .filter((i) => i.severity === 'MODERATE_MONITOR')
                          .map((alert, idx) => (
                            <div key={idx} className="text-[11px] pl-6 space-y-0.5">
                              <span className="font-bold">
                                {alert.drugAName} ↔ {alert.drugBName}:
                              </span>{' '}
                              {alert.recommendation}
                            </div>
                          ))}
                      </div>
                    )}

                  {!safetyResult.hasSevereContraindication &&
                    !safetyResult.hasAllergyWarning &&
                    safetyResult.interactions.length === 0 && (
                      <div className="flex items-center gap-1.5 rounded-lg border border-success/25 bg-success/10 px-2.5 py-1 text-[11px] font-semibold text-success">
                        <ShieldCheck className="h-3.5 w-3.5" />
                        <span>{t('Clinical Safety Verified · 0 Known Contraindications')}</span>
                      </div>
                    )}
                </div>
              )}
            </div>

            {/* BOTTOM PINNED CHECKOUT FOOTER — Always visible without scrolling */}
            <div className="shrink-0 space-y-2.5 border-t border-border bg-surface-muted/35 p-3.5">
              {/* Collapsible Discount & Refill SMS Extras */}
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={() => setShowExtras((v) => !v)}
                  className="inline-flex items-center gap-1 font-semibold text-muted-foreground hover:text-primary transition-colors cursor-pointer"
                >
                  <Percent className="h-3 w-3" />
                  <span>
                    {discountAmount > 0 || enableRefillReminder
                      ? `${t('Discount')}${discountAmount > 0 ? ` Rs.${discountAmount}` : ''}${enableRefillReminder ? ` · ${t('Refill')} ${refillDays}d` : ''}`
                      : t('Add discount / SMS refill reminder')}
                  </span>
                  {showExtras ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                </button>
                <div className="flex items-center gap-2 text-muted tabular-nums">
                  <span>{t('Sub')}: Rs.{subtotal.toFixed(0)}</span>
                  {vatTotal > 0 && <span className="font-semibold text-warning">+VAT Rs.{vatTotal.toFixed(2)}</span>}
                </div>
              </div>

              {showExtras && (
                <div className="space-y-2 rounded-lg border border-border bg-surface p-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="pos-discount" className="font-medium text-muted">
                      {t('Discount (Rs.)')}
                    </label>
                    <input
                      id="pos-discount"
                      type="number"
                      min={0}
                      max={subtotal}
                      step="0.01"
                      value={discountInput}
                      onChange={(e) => setDiscountInput(e.target.value)}
                      placeholder="0.00"
                      className="w-24 rounded-lg border border-border bg-surface px-2 py-1 text-right text-xs tabular-nums text-foreground focus:border-primary focus:outline-none"
                    />
                  </div>
                  <label className="flex items-center gap-2 cursor-pointer font-medium text-foreground">
                    <input
                      type="checkbox"
                      checked={enableRefillReminder}
                      onChange={(e) => setEnableRefillReminder(e.target.checked)}
                      className="rounded border-input accent-primary"
                    />
                    <span className="flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-primary" />
                      {t('Send SMS Refill Reminder')}
                    </span>
                  </label>
                  {enableRefillReminder && (
                    <div className="flex items-center gap-2 pl-5">
                      <span className="text-muted">{t('Course:')}</span>
                      <Input
                        type="number"
                        min="1"
                        className="w-16 text-center py-0.5 text-xs h-7"
                        value={refillDays}
                        onChange={(e) => setRefillDays(parseInt(e.target.value) || 0)}
                      />
                      <span className="text-muted">{t('days')}</span>
                    </div>
                  )}
                </div>
              )}

              {/* Active IPD Stay Banner */}
              {activeIpd && (
                <div className="rounded-lg border border-primary/25 bg-primary/5 px-2.5 py-2 text-xs space-y-1">
                  <div className="flex items-center gap-1.5 font-semibold text-primary">
                    <BedDouble className="h-3.5 w-3.5" />
                    <span>
                      {t('Active IPD')}: {activeIpd.wardName} · {t('Bed')} {activeIpd.bedNumber}
                    </span>
                  </div>
                  <label className="flex items-center gap-2 cursor-pointer font-semibold text-foreground">
                    <input
                      type="checkbox"
                      checked={chargeToIpd}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setChargeToIpd(checked);
                        if (checked) setPaymentMethod('CREDIT');
                      }}
                      className="rounded border-input accent-primary"
                    />
                    <span>{t('Post directly to IPD Folio (Bill on Discharge)')}</span>
                  </label>
                </div>
              )}

              {/* Compact 4-Mode Payment Selector */}
              <div className="grid grid-cols-4 gap-1.5 text-xs">
                {([
                  { id: 'CASH', label: t('Cash'), icon: Banknote },
                  { id: 'QR_FONEPAY', label: t('Fonepay'), icon: QrCode },
                  { id: 'CARD', label: t('Card'), icon: CreditCard },
                  { id: 'CREDIT', label: t('Credit'), icon: Building },
                ] as const).map((mode) => {
                  const Icon = mode.icon;
                  const isSelected = paymentMethod === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => setPaymentMethod(mode.id)}
                      className={`flex items-center justify-center gap-1 rounded-lg border py-1.5 font-bold transition-colors cursor-pointer ${
                        isSelected
                          ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                          : 'border-border bg-surface text-muted-foreground hover:bg-surface-muted hover:text-foreground'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span className="text-[11px]">{mode.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Compact Cash Tender Strip + Instant Change Callout */}
              {!(activeIpd && chargeToIpd) && paymentMethod === 'CASH' && grandTotal > 0 && (
                <div className="rounded-lg border border-success/25 bg-success/5 px-2.5 py-2 text-xs space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <div className="flex flex-wrap flex-1 gap-1">
                      <button
                        type="button"
                        onClick={() => setTenderAmount(Math.ceil(grandTotal))}
                        className="rounded border border-success/35 bg-surface px-2 py-0.5 text-[10px] font-bold text-success hover:bg-success/10 transition-colors cursor-pointer"
                      >
                        {t('Exact')}
                      </button>
                      {[100, 500, 1000, 2000].map((note) => (
                        <button
                          key={note}
                          type="button"
                          onClick={() => setTenderAmount(note)}
                          className="rounded border border-success/35 bg-surface px-1.5 py-0.5 text-[10px] font-bold text-success hover:bg-success/10 transition-colors cursor-pointer tabular-nums"
                        >
                          {note}
                        </button>
                      ))}
                    </div>
                    <input
                      type="number"
                      min={0}
                      value={tenderAmount}
                      onChange={(e) => setTenderAmount(e.target.value)}
                      placeholder={t('Cash')}
                      className="w-20 rounded-md border border-success/35 bg-surface px-2 py-1 text-right font-mono text-xs font-bold tabular-nums text-foreground focus:border-success focus:outline-none"
                    />
                  </div>
                  {parsedTender > 0 && (
                    <div className="flex items-center justify-between border-t border-success/20 pt-1 font-bold tabular-nums">
                      <span className="text-[11px] text-foreground">{t('Return Change:')}</span>
                      <span className="font-mono text-sm font-extrabold text-success">
                        Rs. {changeDue.toFixed(2)}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Primary Pinned Checkout Button */}
              <Button
                onClick={handleCheckout}
                loading={isSubmitting}
                variant={safetyResult?.hasSevereContraindication && !overrideSevereWarning ? 'danger' : 'primary'}
                disabled={
                  cart.length === 0 ||
                  isSubmitting ||
                  (safetyResult?.hasSevereContraindication === true && !overrideSevereWarning)
                }
                className="w-full h-11 text-sm font-bold shadow-sm tabular-nums"
              >
                {!isSubmitting && <Printer className="mr-2 h-4 w-4" />}
                {isSubmitting
                  ? t('Processing Dispense...')
                  : safetyResult?.hasSevereContraindication && !overrideSevereWarning
                    ? t('Awaiting Pharmacist Clinical Override...')
                    : `${t('Dispense & Print')} (F9) · Rs. ${grandTotal.toFixed(2)}`}
              </Button>
            </div>
          </div>

          {/* Live Recent Sales & Filtered Counter Report */}
          <div className="overflow-hidden rounded-xl border border-border bg-surface shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/80 px-3.5 py-2.5">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-foreground">{t('Recent Sales')}</span>
                <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                  Rs. {recentSalesTotals.total.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
                <span className="text-[11px] text-muted-foreground tabular-nums">
                  ({recentSalesTotals.count})
                </span>
              </div>
              <Link
                to="/app/pharmacy/sales"
                className="text-[11px] font-semibold text-primary hover:underline"
              >
                {t('Filtered Report →')}
              </Link>
            </div>

            {/* Quick Date & Payment Filters */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 bg-surface-muted/30 px-3.5 py-2">
              <div className="inline-flex rounded-lg border border-border/80 bg-surface p-0.5">
                {(['TODAY', '7D', 'ALL'] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRecentRange(r)}
                    className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                      recentRange === r
                        ? 'bg-primary text-primary-foreground'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {r === 'TODAY' ? t('Today') : r === '7D' ? t('7 Days') : t('All')}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1">
                {(['ALL', 'CASH', 'QR_FONEPAY', 'CARD', 'CREDIT'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setRecentPayMode(m)}
                    className={`rounded-md border px-2 py-0.5 text-[10px] font-medium transition-colors cursor-pointer ${
                      recentPayMode === m
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-border/70 bg-surface text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {m === 'ALL' ? t('All') : m === 'QR_FONEPAY' ? 'Fonepay' : m}
                  </button>
                ))}
              </div>
            </div>

            {/* Filtered Breakdown Strip */}
            <div className="grid grid-cols-3 divide-x divide-border/60 border-b border-border/60 bg-surface-muted/15 text-center">
              <div className="px-2 py-2">
                <span className="block text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                  {t('Cash')}
                </span>
                <span className="font-mono text-xs font-semibold tabular-nums text-foreground">
                  Rs. {recentSalesTotals.cash.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                </span>
              </div>
              <div className="px-2 py-2">
                <span className="block text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                  {t('QR / Card')}
                </span>
                <span className="font-mono text-xs font-semibold tabular-nums text-foreground">
                  Rs. {recentSalesTotals.digital.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                </span>
              </div>
              <div className="px-2 py-2">
                <span className="block text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                  {t('Credit')}
                </span>
                <span className="font-mono text-xs font-semibold tabular-nums text-warning">
                  Rs. {recentSalesTotals.credit.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                </span>
              </div>
            </div>

            {/* Recent Sales List */}
            <div className="max-h-56 divide-y divide-border/60 overflow-y-auto">
              {recentSalesLoading && !recentSalesPage ? (
                <div className="px-3.5 py-5 text-center text-xs text-muted-foreground">
                  {t('Loading recent sales…')}
                </div>
              ) : filteredRecentSales.length === 0 ? (
                <div className="px-3.5 py-5 text-center text-xs text-muted-foreground">
                  {t('No sales match this filter.')}
                </div>
              ) : (
                filteredRecentSales.slice(0, 12).map((sale) => (
                  <div
                    key={sale.id}
                    className="flex items-center justify-between gap-2 px-3.5 py-2 text-xs transition-colors hover:bg-surface-muted/40"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[11px] font-semibold text-primary">
                          {sale.invoiceNumber}
                        </span>
                        <span className="truncate font-medium text-foreground">{sale.customerName}</span>
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-muted-foreground tabular-nums">
                        <span>
                          {new Date(sale.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                        <span>·</span>
                        <span>{sale.paymentMethod === 'QR_FONEPAY' ? 'Fonepay' : sale.paymentMethod}</span>
                        <span>·</span>
                        <span>{sale.items.length} {sale.items.length === 1 ? 'item' : 'items'}</span>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="font-mono text-xs font-semibold tabular-nums text-foreground">
                        Rs. {sale.netTotal.toFixed(2)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setReceipt(sale)}
                        title={t('View & Reprint Receipt')}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-border/80 bg-surface text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary cursor-pointer"
                      >
                        <Printer className="h-3.5 w-3.5" aria-hidden />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Patient Search & Lookup Modal */}
      {isPatientModalOpen && (
        <Modal
          open={true}
          onClose={() => setIsPatientModalOpen(false)}
          title={t('Lookup Hospital Patient')}
          description={t('Search registered patient records to link this prescription sale.')}
          size="md"
        >
          <div className="p-2 space-y-4">
            <PatientPicker onSelect={handleSelectPatient} />
          </div>
        </Modal>
      )}

      {/* Pull Doctor Rx Modal */}
      {isRxModalOpen && (
        <Modal
          open={true}
          onClose={() => setIsRxModalOpen(false)}
          title={t('Select Doctor E-Prescription (Pending Dispense)')}
          size="lg"
        >
          <div className="space-y-3">
            <p className="text-xs text-muted">
              {t('Select an active outpatient prescription to populate patient details and prescribed medicines automatically.')}
            </p>

            <div className="max-h-[60vh] overflow-y-auto space-y-2">
              {pendingRxData?.content && pendingRxData.content.length > 0 ? (
                pendingRxData.content.map((rx) => (
                  <div
                    key={rx.id}
                    className="flex items-center justify-between p-3 rounded-lg border border-border hover:border-primary/60 bg-surface hover:bg-surface-muted/50 transition-colors cursor-pointer"
                    onClick={() => {
                      applyPrescriptionToCart(rx);
                      setIsRxModalOpen(false);
                    }}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-primary">{rx.prescriptionNumber}</span>
                        <span className="text-xs font-semibold text-foreground">{rx.patientName}</span>
                        {rx.patientMrn && <span className="text-[11px] text-muted font-mono">({rx.patientMrn})</span>}
                      </div>
                      <div className="text-[11px] text-muted flex items-center gap-2 mt-1">
                        <span>Dr. {rx.doctorName}</span>
                        <span>·</span>
                        <span>{new Date(rx.createdAt).toLocaleDateString()}</span>
                        <span>·</span>
                        <span className="font-bold text-foreground">{rx.items.length} items</span>
                      </div>
                    </div>

                    <Button size="sm" className="h-7 text-xs gap-1 font-semibold">
                      <ShoppingCart className="h-3 w-3" />
                      {t('Load to Cart')}
                    </Button>
                  </div>
                ))
              ) : (
                <PharmacyEmptyState
                  icon={<FlatRxClipboardIcon className="h-8 w-8" />}
                  title={t('No pending doctor prescriptions')}
                  subtitle={t('All prescriptions have already been dispensed or none are logged.')}
                />
              )}
            </div>
          </div>
        </Modal>
      )}

      {/* Dedicated Printable Receipt Layout (Rendered only on print via #pharmacy-receipt-print) */}
      {receipt && (
        <div className="hidden print:block">
          <PharmacyReceiptPrint receipt={receipt} isPrintDocument={true} />
        </div>
      )}

      {/* Thermal / A4 Print Receipt Modal */}
      {receipt && (
        <Modal
          open={true}
          onClose={() => setReceipt(null)}
          title={t('Dispense Receipt #{inv}', { inv: receipt.invoiceNumber })}
          size="lg"
        >
          <div className="space-y-4">
            <div className="max-h-[65vh] overflow-auto rounded-lg border border-border bg-surface-muted p-3 shadow-inner">
              <PharmacyReceiptPrint receipt={receipt} />
            </div>

            <div className="flex flex-wrap gap-2 pt-2" data-print-hide>
              <Button
                variant="secondary"
                className="min-w-[8.5rem] flex-1"
                onClick={() => window.print()}
              >
                <Printer className="h-4 w-4" />
                {t('Print Receipt')}
              </Button>
              <Button
                variant="secondary"
                className="min-w-[8.5rem] flex-1 font-semibold"
                onClick={handlePrintReceiptLabels}
              >
                <Tag className="h-4 w-4 text-primary" />
                {t('Print Labels')}
              </Button>
              <Button
                className="min-w-[10rem] flex-1"
                onClick={() => {
                  setReceipt(null);
                  setTimeout(() => searchInputRef.current?.focus(), 60);
                }}
              >
                {t('Done (Next Customer)')}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Held Carts Recall Modal */}
      {isHeldModalOpen && (
        <Modal
          open={true}
          onClose={() => setIsHeldModalOpen(false)}
          title={t('Held Customer Carts Queue')}
          description={t('Select a previously held cart to restore it to the counter.')}
        >
          <div className="space-y-2.5 pt-2">
            {heldCarts.length === 0 ? (
              <p className="text-center text-xs text-muted py-6">{t('No customer carts currently on hold.')}</p>
            ) : (
              heldCarts.map((held) => (
                <div
                  key={held.id}
                  className="flex items-center justify-between rounded-xl border border-border bg-surface p-3 shadow-card hover:border-primary/50 transition-colors"
                >
                  <div>
                    <div className="flex items-center gap-2 font-bold text-foreground text-xs">
                      <span className="font-mono text-primary">{held.id}</span>
                      <span>·</span>
                      <span>{held.customerName}</span>
                      {held.customerPhone && <span className="text-muted font-normal">({held.customerPhone})</span>}
                    </div>
                    <div className="text-[11px] text-muted mt-0.5">
                      {held.heldAt} · {held.cart.length} items · Mode: {held.paymentMethod}
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="font-bold text-foreground text-xs tabular-nums">
                      Rs. {held.grandTotal.toFixed(2)}
                    </span>
                    <Button
                      size="sm"
                      onClick={() => handleRecallCart(held)}
                      className="h-7 text-xs font-semibold gap-1"
                    >
                      <PlayCircle className="h-3.5 w-3.5" />
                      {t('Restore')}
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        </Modal>
      )}

      {/* Sticky Floating Mobile Checkout Bar (shown when browsing catalog with items in cart) */}
      {mobilePane === 'catalog' && cart.length > 0 && (
        <div
          data-print-hide
          className="fixed inset-x-3 bottom-[74px] z-20 sm:bottom-4 lg:hidden"
        >
          <button
            type="button"
            onClick={() => {
              setMobilePane('cart');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="flex w-full items-center justify-between gap-3 rounded-2xl bg-primary px-4 py-3 text-primary-foreground shadow-xl ring-1 ring-primary-foreground/15 active:scale-[0.98] transition-transform"
          >
            <div className="flex items-center gap-2.5 text-left">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 font-mono text-xs font-extrabold tabular-nums">
                {cart.reduce((sum, l) => sum + l.quantity, 0)}
              </span>
              <div>
                <p className="text-xs font-bold leading-tight">
                  {cart.length} {t('items in cart')}
                </p>
                <p className="font-mono text-sm font-extrabold tabular-nums leading-tight">
                  Rs. {grandTotal.toFixed(2)}
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 rounded-xl bg-white/15 px-3 py-1.5 text-xs font-bold">
              {t('Checkout')} →
            </span>
          </button>
        </div>
      )}

      {/* Phone Camera Barcode Scanner Sheet */}
      <PharmacyCameraScannerModal
        open={cameraScanOpen}
        onClose={() => setCameraScanOpen(false)}
        onDetected={handleBarcodeScanned}
        title={t('Scan Medicine to Add to Bill')}
        subtitle={t('Point rear camera at strip/box barcode or QR code')}
      />

      {/* Bedside & POS Thermal Medication Label Modal */}
      {labelModalItems && (
        <PharmacyThermalLabelModal
          open={Boolean(labelModalItems)}
          onClose={() => setLabelModalItems(null)}
          initialItems={labelModalItems}
        />
      )}
    </PharmacyPageMotion>
  );
}

export default PharmacyPosPage;
