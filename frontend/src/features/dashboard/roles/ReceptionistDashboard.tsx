import { useAuth } from '@/features/auth/useAuth';
import { PERMISSIONS } from '@/features/auth/permissions';
import { formatMoney } from '@/lib/money';
import { FlatFollowUpIcon } from '@/features/opd/OpdFlatIcons';
import { DashboardHeader } from '../components/DashboardHeader';
import {
  FlatDashDuesIcon,
  FlatDashNewOrderIcon,
  FlatDashOrdersIcon,
  FlatDashPatientsIcon,
} from '../components/DashboardFlatIcons';
import { HospitalCareFlow } from '../components/HospitalCareFlow';
import { StatTileRow } from '../components/StatTile';
import { TodaysAppointments } from '../components/queues/TodaysAppointments';
import { DraftOrders } from '../components/queues/DraftOrders';
import { OutstandingInvoices } from '../components/queues/OutstandingInvoices';
import { useNavigateFrom } from '@/lib/navigation';
import type { RoleDashboardProps } from './types';

/** Front desk: registration, order intake and billing — where every visit begins. */
export function ReceptionistDashboard({ summary, lastUpdated, refreshing, onRefresh }: RoleDashboardProps) {
  const navigate = useNavigateFrom();
  const { hasPermission } = useAuth();

  return (
    <>
      <DashboardHeader
        subtitle="Registrations, draft orders and billing waiting on the front desk."
        lastUpdated={lastUpdated}
        refreshing={refreshing}
        onRefresh={onRefresh}
        primaryAction={
          hasPermission(PERMISSIONS.PATIENT_WRITE)
            ? { label: 'Register patient', icon: FlatDashNewOrderIcon, onClick: () => navigate('/app/patients/new') }
            : undefined
        }
      />

      <HospitalCareFlow />

      <StatTileRow
        stats={[
          { label: "Today's patients", value: summary.todayPatients, icon: FlatDashPatientsIcon },
          { label: "Today's appointments", value: summary.todayAppointments, icon: FlatFollowUpIcon },
          { label: "Today's orders", value: summary.todayOrders, icon: FlatDashOrdersIcon },
          {
            label: 'Outstanding balance',
            value: formatMoney(summary.outstandingBalance),
            icon: FlatDashDuesIcon,
            tone: summary.outstandingBalance > 0 ? 'warning' : 'neutral',
          },
        ]}
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <TodaysAppointments />
        <DraftOrders />
        <OutstandingInvoices />
      </div>
    </>
  );
}
