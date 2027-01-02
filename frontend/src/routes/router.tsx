import type { ReactNode } from 'react';
import { createBrowserRouter, Navigate } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { ProtectedRoute } from './ProtectedRoute';
import { RequirePermission } from './RequirePermission';
import { lazyPage } from './lazyPage';
import { handleFor } from './appRoutes';
import { PERMISSIONS } from '@/features/auth/permissions';
import { LoginPage } from '@/pages/LoginPage';
import { ForgotPasswordPage } from '@/pages/ForgotPasswordPage';
import { ResetPasswordPage } from '@/pages/ResetPasswordPage';
import { ForbiddenPage, NotFoundPage } from '@/pages/ErrorPages';

const P = PERMISSIONS;

/**
 * A child route of `/app`, lazily loaded and optionally permission-gated. Each one also carries
 * its navigation metadata from appRoutes.ts as `handle` — the title and the page it sits under,
 * which is what the breadcrumbs, the browser tab and the fallback "Back to …" target read.
 */
function route(path: string, element: ReactNode, anyOf?: string[]) {
  return {
    path,
    element: anyOf ? <RequirePermission anyOf={anyOf}>{element}</RequirePermission> : element,
    handle: handleFor(`/app/${path}`),
  };
}

export const router = createBrowserRouter([
  { path: '/', element: lazyPage(() => import('@/features/marketing/LandingPage'), 'LandingPage') },
  // Solutions used to be its own page; it's a section of the landing page again. Keep the old URL working.
  { path: '/solutions', element: <Navigate to="/#solutions" replace /> },
  { path: '/blog', element: lazyPage(() => import('@/features/marketing/blog/BlogIndexPage'), 'BlogIndexPage') },
  { path: '/blog/:slug', element: lazyPage(() => import('@/features/marketing/blog/BlogPostPage'), 'BlogPostPage') },
  { path: '/login', element: <LoginPage /> },
  { path: '/forgot-password', element: <ForgotPasswordPage /> },
  { path: '/reset-password', element: <ResetPasswordPage /> },
  { path: '/signup', element: lazyPage(() => import('@/features/signup/SignupPage'), 'SignupPage') },
  {
    path: '/verify/:token',
    element: lazyPage(() => import('@/features/reports/VerifyReportPage'), 'VerifyReportPage'),
  },
  {
    path: '/verify-case/:token',
    element: lazyPage(() => import('@/features/reports/VerifyCasePage'), 'VerifyCasePage'),
  },
  {
    path: '/portal/:token',
    element: lazyPage(() => import('@/features/portal/PatientPortalPage'), 'PatientPortalPage'),
  },
  {
    path: '/portal/:token/reports/:reportId',
    element: lazyPage(() => import('@/features/portal/PortalReportPage'), 'PortalReportPage'),
  },
  {
    path: '/portal/:token/invoices/:invoiceId',
    element: lazyPage(() => import('@/features/portal/PortalInvoicePage'), 'PortalInvoicePage'),
  },
  {
    path: '/partner-portal/:token',
    element: lazyPage(() => import('@/features/portal/PartnerPortalPage'), 'PartnerPortalPage'),
  },
  {
    path: '/med-guide',
    element: lazyPage(() => import('@/features/pharmacy/MedicationGuidePage'), 'MedicationGuidePage'),
  },
  {
    path: '/app',
    element: (
      <ProtectedRoute>
        <AppShell />
      </ProtectedRoute>
    ),
    children: [
      { index: true, element: lazyPage(() => import('@/pages/DashboardPage'), 'DashboardPage'), handle: handleFor('/app') },
      route('help', lazyPage(() => import('@/features/help/HelpPage'), 'HelpPage')),
      route('support', lazyPage(() => import('@/features/inquiries/ClinicSupportPage'), 'ClinicSupportPage'), [P.INQUIRY_READ]),
      route('support/:id', lazyPage(() => import('@/features/inquiries/ClinicTicketDetailPage'), 'ClinicTicketDetailPage'), [P.INQUIRY_READ]),

      route('patients', lazyPage(() => import('@/features/patients/PatientsPage'), 'PatientsPage'), [P.PATIENT_READ]),
      route('patients/new', lazyPage(() => import('@/features/patients/RegisterPatientPage'), 'RegisterPatientPage'), [P.PATIENT_WRITE]),
      route('patients/import', lazyPage(() => import('@/features/patientImport/ImportPatientsPage'), 'ImportPatientsPage'), [P.PATIENT_IMPORT]),
      route('patients/:id', lazyPage(() => import('@/features/patients/PatientDetailPage'), 'PatientDetailPage'), [P.PATIENT_READ]),
      route('patients/:id/edit', lazyPage(() => import('@/features/patients/RegisterPatientPage'), 'RegisterPatientPage'), [P.PATIENT_WRITE]),
      route('doctors', lazyPage(() => import('@/features/doctors/DoctorsPage'), 'DoctorsPage'), [P.DOCTOR_READ]),
      route('departments', lazyPage(() => import('@/features/departments/DepartmentsPage'), 'DepartmentsPage'), [P.DEPARTMENT_READ]),
      route('branches', lazyPage(() => import('@/features/branches/BranchesPage'), 'BranchesPage'), [P.BRANCH_READ]),
      route('tests', lazyPage(() => import('@/features/catalog/TestCatalogPage'), 'TestCatalogPage'), [P.TEST_CATALOG_READ]),
      route('parameters', lazyPage(() => import('@/features/catalog/parameterMaster/ParameterMasterPage'), 'ParameterMasterPage'), [P.TEST_CATALOG_READ]),
      route('reflex-rules', lazyPage(() => import('@/features/catalog/ReflexRulesPage'), 'ReflexRulesPage'), [P.TEST_CATALOG_READ]),

      route('orders', lazyPage(() => import('@/features/orders/OrdersPage'), 'OrdersPage'), [P.LAB_ORDER_READ]),
      route('orders/new', lazyPage(() => import('@/features/orders/OrderBuilderPage'), 'OrderBuilderPage'), [P.LAB_ORDER_WRITE]),
      route('orders/:id', lazyPage(() => import('@/features/orders/OrderDetailPage'), 'OrderDetailPage'), [P.LAB_ORDER_READ]),
      route('orders/:id/edit', lazyPage(() => import('@/features/orders/OrderBuilderPage'), 'OrderBuilderPage'), [P.LAB_ORDER_WRITE]),

      route('appointments', lazyPage(() => import('@/features/appointments/AppointmentsPage'), 'AppointmentsPage'), [P.APPOINTMENT_READ]),
      route('appointments/:id', lazyPage(() => import('@/features/appointments/AppointmentDetailPage'), 'AppointmentDetailPage'), [P.APPOINTMENT_READ]),

      route('samples', lazyPage(() => import('@/features/samples/SamplesPage'), 'SamplesPage'), [P.SAMPLE_READ]),
      route('samples/:id', lazyPage(() => import('@/features/samples/SampleDetailPage'), 'SampleDetailPage'), [P.SAMPLE_READ]),
      route('samples/:id/label', lazyPage(() => import('@/features/samples/SampleLabelPage'), 'SampleLabelPage'), [P.SAMPLE_READ]),

      route('results', lazyPage(() => import('@/features/results/ResultsQueuePage'), 'ResultsQueuePage'), [P.RESULT_READ]),
      route('results/:id', lazyPage(() => import('@/features/results/ResultEntryPage'), 'ResultEntryPage'), [P.RESULT_READ]),

      route('qc', lazyPage(() => import('@/features/qc/QcPage'), 'QcPage'), [P.RESULT_READ]),

      route('reports', lazyPage(() => import('@/features/reports/ReportsPage'), 'ReportsPage'), [P.REPORT_READ]),
      route('reports/:id', lazyPage(() => import('@/features/reports/ReportViewPage'), 'ReportViewPage'), [P.REPORT_READ]),

      route('radiology', lazyPage(() => import('@/features/radiology/RadiologyQueuePage'), 'RadiologyQueuePage'), [P.RADIOLOGY_READ]),
      route('radiology/studies', lazyPage(() => import('@/features/radiology/RadiologyStudiesPage'), 'RadiologyStudiesPage'), [P.RADIOLOGY_READ, P.RADIOLOGY_ACQUIRE]),
      route('radiology/reporting', lazyPage(() => import('@/features/radiology/RadiologyReportingPage'), 'RadiologyReportingPage'), [P.RADIOLOGY_READ, P.RADIOLOGY_REPORT, P.RADIOLOGY_VERIFY]),
      route('radiology/templates', lazyPage(() => import('@/features/radiology/RadiologyTemplatesPage'), 'RadiologyTemplatesPage'), [P.RADIOLOGY_READ]),
      route('radiology/catalog', lazyPage(() => import('@/features/radiology/RadiologyCatalogPage'), 'RadiologyCatalogPage'), [P.RADIOLOGY_READ]),

      route('ipd', lazyPage(() => import('@/features/ipd/IpdBedCensusPage'), 'IpdBedCensusPage'), [P.IPD_READ]),
      route('ipd/rounds', lazyPage(() => import('@/features/ipd/IpdNursingRoundsPage'), 'IpdNursingRoundsPage'), [P.IPD_READ]),
      route('ipd/admissions', lazyPage(() => import('@/features/ipd/IpdAdmissionsPage'), 'IpdAdmissionsPage'), [P.IPD_READ]),
      route('ipd/patient/:admissionId', lazyPage(() => import('@/features/ipd/IpdPatientWorkspacePage'), 'IpdPatientWorkspacePage'), [P.IPD_READ]),
      route('ipd/discharge', lazyPage(() => import('@/features/ipd/IpdDischargePage'), 'IpdDischargePage'), [P.IPD_READ]),
      route('ipd/wards', lazyPage(() => import('@/features/ipd/IpdWardsPage'), 'IpdWardsPage'), [P.IPD_READ]),

      route('opd', lazyPage(() => import('@/features/opd/OpdQueuePage'), 'OpdQueuePage'), [P.OPD_READ]),
      route('opd/triage', lazyPage(() => import('@/features/opd/OpdTriagePage'), 'OpdTriagePage'), [P.OPD_READ]),
      route('opd/doctor-desk', lazyPage(() => import('@/features/opd/OpdDoctorDeskPage'), 'OpdDoctorDeskPage'), [P.OPD_READ]),
      route('opd/consult/:visitId', lazyPage(() => import('@/features/opd/OpdConsultationPage'), 'OpdConsultationPage'), [P.OPD_READ]),
      route('opd/display', lazyPage(() => import('@/features/opd/OpdQueueDisplayPage'), 'OpdQueueDisplayPage'), [P.OPD_READ]),

      route('dermatology', lazyPage(() => import('@/features/dermatology/DermatologyQueuePage'), 'DermatologyQueuePage'), [P.DERMATOLOGY_READ]),
      route('dermatology/visit/:visitId', lazyPage(() => import('@/features/dermatology/DermatologyEmrPage'), 'DermatologyEmrPage'), [P.DERMATOLOGY_READ]),
      route('dermatology/procedures', lazyPage(() => import('@/features/dermatology/DermatologyProceduresPage'), 'DermatologyProceduresPage'), [P.DERMATOLOGY_READ]),
      route('dermatology/gallery', lazyPage(() => import('@/features/dermatology/DermatologyGalleryPage'), 'DermatologyGalleryPage'), [P.DERMATOLOGY_READ]),
      route('dermatology/catalog', lazyPage(() => import('@/features/dermatology/DermatologyCatalogPage'), 'DermatologyCatalogPage'), [P.DERMATOLOGY_READ]),
      route('dental', lazyPage(() => import('@/features/dental/DentalQueuePage'), 'DentalQueuePage'), [P.DENTAL_READ]),
      route('dental/visit/:visitId', lazyPage(() => import('@/features/dental/DentalEmrPage'), 'DentalEmrPage'), [P.DENTAL_READ]),
      route('dental/treatments', lazyPage(() => import('@/features/dental/DentalTreatmentsPage'), 'DentalTreatmentsPage'), [P.DENTAL_READ]),
      route('dental/labs', lazyPage(() => import('@/features/dental/DentalLabCasesPage'), 'DentalLabCasesPage'), [P.DENTAL_READ]),
      route('dental/payouts', lazyPage(() => import('@/features/dental/DentalPayoutsPage'), 'DentalPayoutsPage'), [P.DENTAL_READ]),
      route('dental/catalog', lazyPage(() => import('@/features/dental/DentalCatalogPage'), 'DentalCatalogPage'), [P.DENTAL_READ]),

      route('physiotherapy', lazyPage(() => import('@/features/physiotherapy/PhysioWorkspacePage'), 'PhysioWorkspacePage'), [P.PHYSIO_READ]),
      route('physiotherapy/plans', lazyPage(() => import('@/features/physiotherapy/PhysioWorkspacePage'), 'PhysioWorkspacePage'), [P.PHYSIO_READ]),
      route('physiotherapy/sessions', lazyPage(() => import('@/features/physiotherapy/PhysioWorkspacePage'), 'PhysioWorkspacePage'), [P.PHYSIO_READ]),
      route('physiotherapy/catalog', lazyPage(() => import('@/features/physiotherapy/PhysioWorkspacePage'), 'PhysioWorkspacePage'), [P.PHYSIO_READ]),
      route('physiotherapy/payouts', lazyPage(() => import('@/features/physiotherapy/PhysioWorkspacePage'), 'PhysioWorkspacePage'), [P.PHYSIO_READ]),

      route('ivf', lazyPage(() => import('@/features/ivf/IvfWorkspacePage'), 'IvfWorkspacePage'), [P.IVF_READ]),
      route('ivf/stimulation', lazyPage(() => import('@/features/ivf/IvfWorkspacePage'), 'IvfWorkspacePage'), [P.IVF_READ]),
      route('ivf/embryology', lazyPage(() => import('@/features/ivf/IvfWorkspacePage'), 'IvfWorkspacePage'), [P.IVF_READ]),
      route('ivf/andrology', lazyPage(() => import('@/features/ivf/IvfWorkspacePage'), 'IvfWorkspacePage'), [P.IVF_READ]),
      route('ivf/cryo', lazyPage(() => import('@/features/ivf/IvfWorkspacePage'), 'IvfWorkspacePage'), [P.IVF_READ]),
      route('ivf/consents', lazyPage(() => import('@/features/ivf/IvfWorkspacePage'), 'IvfWorkspacePage'), [P.IVF_READ]),

      route('hmis-report', lazyPage(() => import('@/features/hmis/HmisMonthlyReportPage'), 'HmisMonthlyReportPage'), [P.REPORT_READ, P.OPD_READ, P.IPD_READ, P.PHYSIO_READ, P.DENTAL_READ, P.DERMATOLOGY_READ, P.REPORTING_READ]),

      route('billing-counter', lazyPage(() => import('@/features/billing/BillingCounterPage'), 'BillingCounterPage'), [P.INVOICE_READ]),
      route('invoices', lazyPage(() => import('@/features/billing/InvoicesPage'), 'InvoicesPage'), [P.INVOICE_READ]),
      route('invoices/:id', lazyPage(() => import('@/features/billing/InvoiceDetailPage'), 'InvoiceDetailPage'), [P.INVOICE_READ]),
      route('refunds', lazyPage(() => import('@/features/billing/RefundsPage'), 'RefundsPage'), [P.PAYMENT_READ]),
      route('sales-book', lazyPage(() => import('@/features/billing/SalesBookPage'), 'SalesBookPage'), [P.INVOICE_READ]),
      route('master-bill', lazyPage(() => import('@/features/billing/MasterBillPage'), 'MasterBillPage'), [P.INVOICE_READ]),
      route('corrections', lazyPage(() => import('@/features/billing/CorrectionsReportPage'), 'CorrectionsReportPage'), [P.INVOICE_READ]),
      route('commission', lazyPage(() => import('@/features/commission/CommissionPage'), 'CommissionPage'), [P.COMMISSION_READ]),
      route('revenue', lazyPage(() => import('@/features/revenue/RevenueDashboardPage'), 'RevenueDashboardPage'), [P.REPORTING_READ]),
      route('revenue/report', lazyPage(() => import('@/features/revenue/RevenueReportPage'), 'RevenueReportPage'), [P.REPORTING_READ]),
      route('accounting', lazyPage(() => import('@/features/accounting/AccountingPage'), 'AccountingPage'), [P.ACCOUNTING_READ]),
      route('accounting/journals', lazyPage(() => import('@/features/accounting/AccountingPage'), 'AccountingPage'), [P.ACCOUNTING_READ]),
      route('accounting/expenses', lazyPage(() => import('@/features/accounting/AccountingPage'), 'AccountingPage'), [P.ACCOUNTING_READ]),
      route('accounting/coa', lazyPage(() => import('@/features/accounting/AccountingPage'), 'AccountingPage'), [P.ACCOUNTING_READ]),
      route('accounting/reports', lazyPage(() => import('@/features/accounting/AccountingPage'), 'AccountingPage'), [P.ACCOUNTING_READ]),
      route('hr', lazyPage(() => import('@/features/hr/HrPage'), 'HrPage'), [P.HR_READ]),
      route('hr/attendance', lazyPage(() => import('@/features/hr/HrPage'), 'HrPage'), [P.HR_READ]),
      route('hr/payroll', lazyPage(() => import('@/features/hr/HrPage'), 'HrPage'), [P.HR_READ, P.HR_PAYROLL_MANAGE]),
      route('pathology/analyzers', lazyPage(() => import('@/features/pathologyOps/PathologySuitePage'), 'PathologySuitePage'), [P.RESULT_READ]),
      route('pathology/home-collection', lazyPage(() => import('@/features/pathologyOps/PathologySuitePage'), 'PathologySuitePage'), [P.SAMPLE_READ]),
      route('pathology/outsource', lazyPage(() => import('@/features/pathologyOps/PathologySuitePage'), 'PathologySuitePage'), [P.SAMPLE_READ, P.LAB_ORDER_READ]),
      route('pathology/whatsapp', lazyPage(() => import('@/features/pathologyOps/PathologySuitePage'), 'PathologySuitePage'), [P.REPORT_READ]),
      route('pathology/histopathology', lazyPage(() => import('@/features/pathologyOps/PathologySuitePage'), 'PathologySuitePage'), [P.REPORT_READ]),
      route('pathology/ihc', lazyPage(() => import('@/features/pathologyOps/PathologySuitePage'), 'PathologySuitePage'), [P.REPORT_READ]),
      route('pathology/molecular', lazyPage(() => import('@/features/pathologyOps/PathologySuitePage'), 'PathologySuitePage'), [P.REPORT_READ]),

      route('ird', lazyPage(() => import('@/features/ird/IrdSubmissionsPage'), 'IrdSubmissionsPage'), [P.IRD_SUBMISSION_READ]),
      route('ird/:id', lazyPage(() => import('@/features/ird/IrdSubmissionDetailPage'), 'IrdSubmissionDetailPage'), [P.IRD_SUBMISSION_READ]),
      route('insurance-claims', lazyPage(() => import('@/features/insurance/InsuranceClaimsPage'), 'InsuranceClaimsPage'), [P.INVOICE_READ, P.REPORTING_READ, P.ACCOUNTING_READ]),

      route('inventory', lazyPage(() => import('@/features/inventory/InventoryPage'), 'InventoryPage'), [P.INVENTORY_READ]),
      route('inventory/:id', lazyPage(() => import('@/features/inventory/InventoryItemDetailPage'), 'InventoryItemDetailPage'), [P.INVENTORY_READ]),
      route('suppliers', lazyPage(() => import('@/features/inventory/SuppliersPage'), 'SuppliersPage'), [P.INVENTORY_READ]),
      route('purchase-orders', lazyPage(() => import('@/features/inventory/PurchaseOrdersPage'), 'PurchaseOrdersPage'), [P.INVENTORY_READ]),
      route('purchase-orders/:id', lazyPage(() => import('@/features/inventory/PurchaseOrderDetailPage'), 'PurchaseOrderDetailPage'), [P.INVENTORY_READ]),

      route('pharmacy', lazyPage(() => import('@/features/pharmacy/PharmacyMobileHomePage'), 'PharmacyMobileHomePage'), [P.PHARMACY_READ, P.PHARMACY_DISPENSE, P.PHARMACY_PURCHASE, P.PHARMACY_CATALOG, P.PHARMACY_WARD_INDENT, P.PHARMACY_NARCOTICS, P.PHARMACY_MANAGE]),
      route('pharmacy/pos', lazyPage(() => import('@/features/pharmacy/PharmacyPosPage'), 'PharmacyPosPage'), [P.PHARMACY_DISPENSE, P.PHARMACY_MANAGE]),
      route('pharmacy/sales', lazyPage(() => import('@/features/pharmacy/PharmacySalesPage'), 'PharmacySalesPage'), [P.PHARMACY_DISPENSE, P.PHARMACY_PURCHASE, P.PHARMACY_MANAGE]),
      route('pharmacy/prescriptions', lazyPage(() => import('@/features/pharmacy/PharmacyPrescriptionsPage'), 'PharmacyPrescriptionsPage'), [P.PHARMACY_DISPENSE, P.PHARMACY_MANAGE, P.PHARMACY_READ]),
      route('pharmacy/ward-indents', lazyPage(() => import('@/features/pharmacy/PharmacyWardIndentsPage'), 'PharmacyWardIndentsPage'), [P.PHARMACY_WARD_INDENT, P.PHARMACY_DISPENSE, P.PHARMACY_MANAGE, P.PHARMACY_READ]),
      route('pharmacy/medicines', lazyPage(() => import('@/features/pharmacy/PharmacyMedicinesPage'), 'PharmacyMedicinesPage'), [P.PHARMACY_CATALOG, P.PHARMACY_MANAGE, P.PHARMACY_READ]),
      route('pharmacy/purchases', lazyPage(() => import('@/features/pharmacy/PharmacyPurchasesPage'), 'PharmacyPurchasesPage'), [P.PHARMACY_PURCHASE, P.PHARMACY_MANAGE]),
      route('pharmacy/transfers', lazyPage(() => import('@/features/pharmacy/PharmacyStockTransfersPage'), 'PharmacyStockTransfersPage'), [P.PHARMACY_PURCHASE, P.PHARMACY_MANAGE]),
      route('pharmacy/reorder', lazyPage(() => import('@/features/pharmacy/PharmacyReorderPage'), 'PharmacyReorderPage'), [P.PHARMACY_PURCHASE, P.PHARMACY_MANAGE]),
      route('pharmacy/wholesalers', lazyPage(() => import('@/features/pharmacy/PharmacyWholesalersPage'), 'PharmacyWholesalersPage'), [P.PHARMACY_PURCHASE, P.PHARMACY_MANAGE]),
      route('pharmacy/expiry', lazyPage(() => import('@/features/pharmacy/PharmacyExpiryPage'), 'PharmacyExpiryPage'), [P.PHARMACY_CATALOG, P.PHARMACY_PURCHASE, P.PHARMACY_DISPENSE, P.PHARMACY_MANAGE]),
      route('pharmacy/returns', lazyPage(() => import('@/features/pharmacy/PharmacyReturnsPage'), 'PharmacyReturnsPage'), [P.PHARMACY_PURCHASE, P.PHARMACY_DISPENSE, P.PHARMACY_MANAGE]),
      route('pharmacy/refills', lazyPage(() => import('@/features/pharmacy/PharmacyRefillsPage'), 'PharmacyRefillsPage'), [P.PHARMACY_DISPENSE, P.PHARMACY_MANAGE]),
      route('pharmacy/narcotics', lazyPage(() => import('@/features/pharmacy/PharmacyNarcoticsPage'), 'PharmacyNarcoticsPage'), [P.PHARMACY_NARCOTICS, P.PHARMACY_MANAGE]),

      route('communication', lazyPage(() => import('@/features/communication/CommunicationDashboardPage'), 'CommunicationDashboardPage'), [P.COMMUNICATION_READ]),
      route('communication/send', lazyPage(() => import('@/features/communication/SendSmsPage'), 'SendSmsPage'), [P.COMMUNICATION_SEND]),
      route('communication/campaigns', lazyPage(() => import('@/features/communication/SmsCampaignsPage'), 'SmsCampaignsPage'), [P.COMMUNICATION_CAMPAIGN_MANAGE]),
      route('communication/campaigns/new', lazyPage(() => import('@/features/communication/CampaignBuilderPage'), 'CampaignBuilderPage'), [P.COMMUNICATION_CAMPAIGN_MANAGE]),
      route('communication/campaigns/:id', lazyPage(() => import('@/features/communication/CampaignDetailPage'), 'CampaignDetailPage'), [P.COMMUNICATION_CAMPAIGN_MANAGE]),
      route('communication/templates', lazyPage(() => import('@/features/communication/SmsTemplatesPage'), 'SmsTemplatesPage'), [P.COMMUNICATION_TEMPLATE_MANAGE]),
      route('communication/automation', lazyPage(() => import('@/features/communication/AutomationRulesPage'), 'AutomationRulesPage'), [P.COMMUNICATION_AUTOMATION_MANAGE]),
      route('communication/history', lazyPage(() => import('@/features/communication/SmsHistoryPage'), 'SmsHistoryPage'), [P.COMMUNICATION_READ]),
      route('communication/delivery-reports', lazyPage(() => import('@/features/communication/DeliveryReportsPage'), 'DeliveryReportsPage'), [P.COMMUNICATION_READ]),
      route('communication/opt-outs', lazyPage(() => import('@/features/communication/OptOutsPage'), 'OptOutsPage'), [P.COMMUNICATION_SEND]),
      route('communication/config', lazyPage(() => import('@/features/communication/SmsConfigPage'), 'SmsConfigPage'), [P.COMMUNICATION_CONFIG_MANAGE]),

      route('admin', lazyPage(() => import('@/features/admin/ControlCenterPage'), 'ControlCenterPage'), [P.SETTINGS_READ]),
      route('platform', lazyPage(() => import('@/features/platform/PlatformPage'), 'PlatformPage'), [P.PLATFORM_MANAGE]),
      route('platform/ops', lazyPage(() => import('@/features/platform/PlatformOpsPage'), 'PlatformOpsPage'), [P.PLATFORM_MANAGE]),
      route('platform/plans', lazyPage(() => import('@/features/platform/PlansPage'), 'PlansPage'), [P.PLATFORM_MANAGE]),
      route('platform/master-tests', lazyPage(() => import('@/features/catalog/masterCatalog/MasterCatalogPage'), 'MasterCatalogPage'), [P.PLATFORM_MANAGE]),
      route('platform/billing', lazyPage(() => import('@/features/platform/billing/PlatformBillingPage'), 'PlatformBillingPage'), [P.PLATFORM_MANAGE]),
      route('platform/roles', lazyPage(() => import('@/features/platform/PlatformRolesPage'), 'PlatformRolesPage'), [P.PLATFORM_MANAGE]),
      route('platform/leadership', lazyPage(() => import('@/features/platform/LeadershipPage'), 'LeadershipPage'), [P.PLATFORM_MANAGE]),
      route('platform/inquiries', lazyPage(() => import('@/features/inquiries/PlatformInquiriesPage'), 'PlatformInquiriesPage'), [P.PLATFORM_MANAGE]),
      route('users', lazyPage(() => import('@/features/admin/UsersPage'), 'UsersPage'), [P.USER_READ]),
      route('roles', lazyPage(() => import('@/features/admin/RolesPage'), 'RolesPage'), [P.ROLE_READ]),
      route('audit', lazyPage(() => import('@/features/admin/AuditPage'), 'AuditPage'), [P.AUDIT_READ]),
      route('analytics', lazyPage(() => import('@/features/analytics/AnalyticsPage'), 'AnalyticsPage'), [P.REPORTING_READ]),
      route('settings', lazyPage(() => import('@/features/settings/LaboratorySettingsPage'), 'LaboratorySettingsPage'), [P.SETTINGS_READ]),
      route('settings/billing', lazyPage(() => import('@/features/settings/billing/SubscriptionBillingPage'), 'SubscriptionBillingPage'), [P.SETTINGS_READ]),
      route('settings/billing/:invoiceId', lazyPage(() => import('@/features/settings/billing/SubscriptionBillingPage'), 'SubscriptionBillingPage'), [P.SETTINGS_READ]),
      route('backups', lazyPage(() => import('@/features/backups/BackupsPage'), 'BackupsPage'), [P.BACKUP_READ]),
      route('notifications', lazyPage(() => import('@/features/notifications/NotificationsPage'), 'NotificationsPage'), [P.NOTIFICATION_READ]),

      { path: 'forbidden', element: <ForbiddenPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
]);
