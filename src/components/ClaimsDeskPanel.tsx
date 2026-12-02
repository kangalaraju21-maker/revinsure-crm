import { FormEvent, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  CalendarCheck2,
  Check,
  Copy,
  Eye,
  MessageSquareWarning,
  Pencil,
  Plus,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import { INSURANCE_PLANS } from '../data/insuranceData';
import {
  AppointmentChannel,
  AppointmentRecord,
  AppointmentStatus,
  ClaimRecord,
  ClaimStatus,
  ClaimType,
  createAppointmentRecord,
  createClaimRecord,
  createGrievanceRecord,
  deleteAppointmentRecord,
  deleteClaimRecord,
  deleteGrievanceRecord,
  GrievanceCategory,
  GrievancePriority,
  GrievanceRecord,
  GrievanceStatus,
  PolicyRecord,
  addDaysToDateInput,
  updateAppointmentRecord,
  updateClaimRecord,
  updateGrievanceRecord,
} from '../services/crmService';

interface ClaimsDeskPanelProps {
  user: User;
  policies: PolicyRecord[];
  claims: ClaimRecord[];
  grievances: GrievanceRecord[];
  appointments?: AppointmentRecord[];
  todayStr: string;
  isAdmin?: boolean;
  canEdit: boolean;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
  onAudit?: (
    action: string,
    module: string,
    entityName?: string,
    details?: string
  ) => void;
}

const CLAIM_TYPE_LABELS: Record<ClaimType, string> = {
  express_4hr: '4-Hr Express Claim (<= ₹1 Cr)',
  death: 'Death Claim',
  critical_illness: 'Critical Illness',
  maturity: 'Maturity Payout',
  rider: 'Accidental / Rider',
};

const CLAIM_STATUS_LABELS: Record<ClaimStatus, string> = {
  submitted: 'Submitted',
  under_review: 'Under Review',
  approved: 'Approved',
  settled: 'Settled',
};

const GRIEVANCE_CATEGORY_LABELS: Record<GrievanceCategory, string> = {
  billing: 'Billing & Premium Receipt',
  policy_servicing: 'Policy Servicing',
  nominee_update: 'Nominee Update',
  claim_delay: 'Claim Processing TAT',
  mis_selling: 'Product Clarification',
  portal_access: 'Portal & Document Access',
};

const GRIEVANCE_STATUS_LABELS: Record<GrievanceStatus, string> = {
  open: 'Open',
  in_progress: 'In Progress',
  resolved: 'Resolved',
  escalated: 'Escalated',
};

const APPT_CHANNELS: AppointmentChannel[] = [
  'Video KYC',
  'Phone Consultation',
  'Branch Visit',
  'Home Visit',
];

const APPT_STATUS_LABELS: Record<AppointmentStatus, string> = {
  scheduled: 'Scheduled',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

export function ClaimsDeskPanel({
  user,
  policies,
  claims,
  grievances,
  appointments = [],
  todayStr,
  isAdmin = false,
  canEdit,
  onNotify,
  onError,
  onAudit,
}: ClaimsDeskPanelProps) {
  const [subView, setSubView] = useState<
    'claims' | 'grievances' | 'appointments' | 'portal'
  >('claims');
  const [statusFilter, setStatusFilter] = useState<'all' | ClaimStatus>('all');
  const [grievanceFilter, setGrievanceFilter] = useState<
    'all' | GrievanceStatus
  >('all');
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editingClaim, setEditingClaim] = useState<ClaimRecord | null>(null);
  const [isAddGrievanceOpen, setIsAddGrievanceOpen] = useState(false);
  const [editingGrievance, setEditingGrievance] =
    useState<GrievanceRecord | null>(null);
  const [isAddApptOpen, setIsAddApptOpen] = useState(false);
  const [editingAppt, setEditingAppt] = useState<AppointmentRecord | null>(null);

  const [savingClaim, setSavingClaim] = useState(false);
  const [savingGrievance, setSavingGrievance] = useState(false);
  const [savingAppt, setSavingAppt] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [copiedPortalId, setCopiedPortalId] = useState<string | null>(null);

  // Add/Edit claim form state
  const [selectedPolicyId, setSelectedPolicyId] = useState('');
  const [claimNumber, setClaimNumber] = useState(
    () => `CLM-${Math.floor(10000 + Math.random() * 90000)}`
  );
  const [policyNumber, setPolicyNumber] = useState('');
  const [planName, setPlanName] = useState(INSURANCE_PLANS[0].name);
  const [customerName, setCustomerName] = useState('');
  const [claimantName, setClaimantName] = useState('');
  const [claimantRelation, setClaimantRelation] = useState('Spouse (Nominee)');
  const [claimantPhone, setClaimantPhone] = useState('');
  const [claimantEmail, setClaimantEmail] = useState('');
  const [claimType, setClaimType] = useState<ClaimType>('express_4hr');
  const [amountClaimed, setAmountClaimed] = useState('10000000');
  const [requiredDocsSummary, setRequiredDocsSummary] = useState(
    'Policy Bond, Claim Form A, KYC PAN/Aadhaar, Cancelled Cheque'
  );
  const [notes, setNotes] = useState('');

  // Add/Edit grievance form state
  const [grvPolicyId, setGrvPolicyId] = useState('');
  const [grvTicketNo, setGrvTicketNo] = useState(
    () => `GRV-${Math.floor(10000 + Math.random() * 90000)}`
  );
  const [grvPolicyNumber, setGrvPolicyNumber] = useState('');
  const [grvCustomerName, setGrvCustomerName] = useState('');
  const [grvPhone, setGrvPhone] = useState('');
  const [grvEmail, setGrvEmail] = useState('');
  const [grvCategory, setGrvCategory] =
    useState<GrievanceCategory>('policy_servicing');
  const [grvPriority, setGrvPriority] = useState<GrievancePriority>('medium');
  const [grvSubject, setGrvSubject] = useState('');
  const [grvDescription, setGrvDescription] = useState('');
  const [grvSlaDate, setGrvSlaDate] = useState(() => addDaysToDateInput(3));
  const [grvResolutionNotes, setGrvResolutionNotes] = useState('');

  // Add/Edit appointment form state
  const [apptName, setApptName] = useState('');
  const [apptPhone, setApptPhone] = useState('');
  const [apptEmail, setApptEmail] = useState('');
  const [apptDate, setApptDate] = useState(() => addDaysToDateInput(1));
  const [apptTime, setApptTime] = useState('11:00');
  const [apptChannel, setApptChannel] =
    useState<AppointmentChannel>('Video KYC');
  const [apptTopic, setApptTopic] = useState('Policy Review & KYC Verification');
  const [apptStatus, setApptStatus] = useState<AppointmentStatus>('scheduled');
  const [apptNotes, setApptNotes] = useState('');

  const filteredClaims = useMemo(() => {
    if (statusFilter === 'all') return claims;
    return claims.filter((c) => c.status === statusFilter);
  }, [claims, statusFilter]);

  const filteredGrievances = useMemo(() => {
    if (grievanceFilter === 'all') return grievances;
    return grievances.filter((g) => g.status === grievanceFilter);
  }, [grievances, grievanceFilter]);

  const metrics = useMemo(() => {
    const open = claims.filter((c) => c.status !== 'settled');
    const settled = claims.filter((c) => c.status === 'settled');
    const totalExposure = open.reduce((acc, c) => acc + c.amountClaimed, 0);
    const openGrievances = grievances.filter(
      (g) => g.status !== 'resolved'
    ).length;
    const upcomingAppts = appointments.filter(
      (a) => a.status === 'scheduled'
    ).length;
    return {
      openCount: open.length,
      settledCount: settled.length,
      totalExposure,
      openGrievances,
      upcomingAppts,
    };
  }, [claims, grievances, appointments]);

  const openAddClaim = () => {
    setEditingClaim(null);
    setSelectedPolicyId('');
    setClaimNumber(`CLM-${Math.floor(10000 + Math.random() * 90000)}`);
    setPolicyNumber('');
    setPlanName(INSURANCE_PLANS[0].name);
    setCustomerName('');
    setClaimantName('');
    setClaimantRelation('Spouse (Nominee)');
    setClaimantPhone('');
    setClaimantEmail('');
    setClaimType('express_4hr');
    setAmountClaimed('10000000');
    setRequiredDocsSummary(
      'Policy Bond, Claim Form A, KYC PAN/Aadhaar, Cancelled Cheque'
    );
    setNotes('');
    setIsAddOpen(true);
  };

  const openEditClaim = (clm: ClaimRecord) => {
    setEditingClaim(clm);
    setClaimNumber(clm.claimNumber);
    setPolicyNumber(clm.policyNumber);
    setPlanName(clm.planName);
    setCustomerName(clm.customerName);
    setClaimantName(clm.claimantName);
    setClaimantRelation(clm.claimantRelation);
    setClaimantPhone(clm.claimantPhone);
    setClaimantEmail(clm.claimantEmail);
    setClaimType(clm.claimType);
    setAmountClaimed(String(clm.amountClaimed));
    setRequiredDocsSummary(clm.requiredDocsSummary || '');
    setNotes(clm.notes || '');
    setIsAddOpen(true);
  };

  const openAddGrievance = () => {
    setEditingGrievance(null);
    setGrvPolicyId('');
    setGrvTicketNo(`GRV-${Math.floor(10000 + Math.random() * 90000)}`);
    setGrvPolicyNumber('');
    setGrvCustomerName('');
    setGrvPhone('');
    setGrvEmail('');
    setGrvCategory('policy_servicing');
    setGrvPriority('medium');
    setGrvSubject('');
    setGrvDescription('');
    setGrvSlaDate(addDaysToDateInput(3));
    setGrvResolutionNotes('');
    setIsAddGrievanceOpen(true);
  };

  const openEditGrievance = (grv: GrievanceRecord) => {
    setEditingGrievance(grv);
    setGrvTicketNo(grv.ticketNumber);
    setGrvPolicyNumber(grv.policyNumber || '');
    setGrvCustomerName(grv.customerName);
    setGrvPhone(grv.phone);
    setGrvEmail(grv.email);
    setGrvCategory(grv.category);
    setGrvPriority(grv.priority);
    setGrvSubject(grv.subject);
    setGrvDescription(grv.description);
    setGrvSlaDate(grv.slaDueDate);
    setGrvResolutionNotes(grv.resolutionNotes || '');
    setIsAddGrievanceOpen(true);
  };

  const openAddAppt = () => {
    setEditingAppt(null);
    setApptName('');
    setApptPhone('');
    setApptEmail('');
    setApptDate(addDaysToDateInput(1));
    setApptTime('11:00');
    setApptChannel('Video KYC');
    setApptTopic('Policy Review & KYC Verification');
    setApptStatus('scheduled');
    setApptNotes('');
    setIsAddApptOpen(true);
  };

  const openEditAppt = (appt: AppointmentRecord) => {
    setEditingAppt(appt);
    setApptName(appt.customerName);
    setApptPhone(appt.phone);
    setApptEmail(appt.email || '');
    setApptDate(appt.appointmentDate);
    setApptTime(appt.appointmentTime);
    setApptChannel(appt.channel);
    setApptTopic(appt.topic);
    setApptStatus(appt.status);
    setApptNotes(appt.notes || '');
    setIsAddApptOpen(true);
  };

  const handlePrefillPolicy = (polId: string) => {
    setSelectedPolicyId(polId);
    const pol = policies.find((p) => p.id === polId);
    if (!pol) return;
    setPolicyNumber(pol.policyNumber);
    setPlanName(pol.planName);
    setCustomerName(pol.customerName);
    setClaimantName(pol.nomineeName || pol.customerName);
    setClaimantRelation(pol.nomineeRelation || 'Nominee');
    setClaimantPhone(pol.phone);
    setClaimantEmail(pol.email);
    setAmountClaimed(String(Math.round(pol.sumAssuredCrore * 10_000_000)));
  };

  const handlePrefillGrievancePolicy = (polId: string) => {
    setGrvPolicyId(polId);
    const pol = policies.find((p) => p.id === polId);
    if (!pol) return;
    setGrvPolicyNumber(pol.policyNumber);
    setGrvCustomerName(pol.customerName);
    setGrvPhone(pol.phone);
    setGrvEmail(pol.email);
  };

  const handleSaveClaim = async (e: FormEvent) => {
    e.preventDefault();
    if (!canEdit) {
      onError('Only active CRM advisors or administrators can manage claims.');
      return;
    }
    setSavingClaim(true);
    onError('');
    try {
      if (editingClaim) {
        await updateClaimRecord(user, editingClaim, {
          claimantName,
          claimantRelation,
          claimantPhone,
          claimantEmail,
          claimType,
          amountClaimed: Number(amountClaimed),
          requiredDocsSummary,
          notes,
        });
        onNotify(`Updated claim case ${editingClaim.claimNumber}.`);
        onAudit?.('Update Claim', 'Claims', editingClaim.claimNumber, claimantName);
      } else {
        await createClaimRecord(user, {
          claimNumber,
          policyId: selectedPolicyId || undefined,
          policyNumber,
          planName,
          customerName,
          claimantName,
          claimantRelation,
          claimantPhone,
          claimantEmail,
          claimType,
          amountClaimed: Number(amountClaimed),
          submittedDate: todayStr,
          requiredDocsSummary,
          notes,
        });
        onNotify(`Logged claim case ${claimNumber} for ${claimantName}.`);
        onAudit?.('Create Claim', 'Claims', claimNumber, claimantName);
      }
      setIsAddOpen(false);
      setEditingClaim(null);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Unable to save claim.');
    } finally {
      setSavingClaim(false);
    }
  };

  const handleDeleteClaim = async (clm: ClaimRecord) => {
    setDeletingId(clm.id);
    onError('');
    try {
      await deleteClaimRecord(clm.id);
      onNotify(`Deleted claim ${clm.claimNumber}.`);
      onAudit?.('Delete Claim', 'Claims', clm.claimNumber);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Unable to delete claim.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleSaveGrievance = async (e: FormEvent) => {
    e.preventDefault();
    if (!canEdit) {
      onError('Only active CRM advisors or administrators can manage tickets.');
      return;
    }
    setSavingGrievance(true);
    onError('');
    try {
      if (editingGrievance) {
        await updateGrievanceRecord(user, editingGrievance, {
          category: grvCategory,
          priority: grvPriority,
          subject: grvSubject,
          description: grvDescription,
          slaDueDate: grvSlaDate,
          resolutionNotes: grvResolutionNotes,
        });
        onNotify(`Updated grievance ticket ${editingGrievance.ticketNumber}.`);
        onAudit?.(
          'Update Grievance',
          'Grievances',
          editingGrievance.ticketNumber,
          grvSubject
        );
      } else {
        await createGrievanceRecord(user, {
          ticketNumber: grvTicketNo,
          policyId: grvPolicyId || undefined,
          policyNumber: grvPolicyNumber || undefined,
          customerName: grvCustomerName,
          phone: grvPhone,
          email: grvEmail,
          category: grvCategory,
          priority: grvPriority,
          subject: grvSubject,
          description: grvDescription,
          slaDueDate: grvSlaDate,
        });
        onNotify(
          `Created grievance ticket ${grvTicketNo} for ${grvCustomerName}.`
        );
        onAudit?.('Create Grievance', 'Grievances', grvTicketNo, grvSubject);
      }
      setIsAddGrievanceOpen(false);
      setEditingGrievance(null);
    } catch (err: unknown) {
      onError(
        err instanceof Error ? err.message : 'Unable to save grievance ticket.'
      );
    } finally {
      setSavingGrievance(false);
    }
  };

  const handleDeleteGrievance = async (grv: GrievanceRecord) => {
    setDeletingId(grv.id);
    onError('');
    try {
      await deleteGrievanceRecord(grv.id);
      onNotify(`Deleted ticket ${grv.ticketNumber}.`);
      onAudit?.('Delete Grievance', 'Grievances', grv.ticketNumber);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Unable to delete ticket.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleSaveAppt = async (e: FormEvent) => {
    e.preventDefault();
    if (!canEdit) {
      onError('Only active CRM advisors or administrators can book appointments.');
      return;
    }
    setSavingAppt(true);
    onError('');
    try {
      if (editingAppt) {
        await updateAppointmentRecord(editingAppt, {
          customerName: apptName,
          phone: apptPhone,
          email: apptEmail,
          appointmentDate: apptDate,
          appointmentTime: apptTime,
          channel: apptChannel,
          topic: apptTopic,
          status: apptStatus,
          notes: apptNotes,
        });
        onNotify(`Updated appointment with ${apptName}.`);
        onAudit?.('Update Appointment', 'Appointments', apptName, apptDate);
      } else {
        await createAppointmentRecord(user, {
          customerName: apptName,
          phone: apptPhone,
          email: apptEmail,
          appointmentDate: apptDate,
          appointmentTime: apptTime,
          channel: apptChannel,
          topic: apptTopic,
          status: apptStatus,
          notes: apptNotes,
        });
        onNotify(`Booked ${apptChannel} appointment for ${apptName}.`);
        onAudit?.('Book Appointment', 'Appointments', apptName, `${apptDate} ${apptTime}`);
      }
      setIsAddApptOpen(false);
      setEditingAppt(null);
    } catch (err: unknown) {
      onError(
        err instanceof Error ? err.message : 'Unable to save appointment.'
      );
    } finally {
      setSavingAppt(false);
    }
  };

  const handleDeleteAppt = async (appt: AppointmentRecord) => {
    setDeletingId(appt.id);
    onError('');
    try {
      await deleteAppointmentRecord(appt.id);
      onNotify(`Removed appointment for ${appt.customerName}.`);
      onAudit?.('Delete Appointment', 'Appointments', appt.customerName);
    } catch (err: unknown) {
      onError(
        err instanceof Error ? err.message : 'Unable to delete appointment.'
      );
    } finally {
      setDeletingId(null);
    }
  };

  const handleAdvanceStatus = async (
    claim: ClaimRecord,
    nextStatus: ClaimStatus
  ) => {
    onError('');
    try {
      await updateClaimRecord(user, claim, { status: nextStatus });
      onNotify(
        `Updated claim ${claim.claimNumber} to ${CLAIM_STATUS_LABELS[nextStatus]}.`
      );
      onAudit?.('Update Claim Status', 'Claims', claim.claimNumber, nextStatus);
    } catch (err: unknown) {
      onError(
        err instanceof Error ? err.message : 'Unable to update claim status.'
      );
    }
  };

  const handleAdvanceGrievanceStatus = async (
    ticket: GrievanceRecord,
    nextStatus: GrievanceStatus
  ) => {
    onError('');
    try {
      await updateGrievanceRecord(user, ticket, { status: nextStatus });
      onNotify(
        `Updated ticket ${ticket.ticketNumber} to ${GRIEVANCE_STATUS_LABELS[nextStatus]}.`
      );
      onAudit?.(
        'Update Grievance Status',
        'Grievances',
        ticket.ticketNumber,
        nextStatus
      );
    } catch (err: unknown) {
      onError(
        err instanceof Error ? err.message : 'Unable to update grievance ticket.'
      );
    }
  };

  const handleCopyPortalSummary = async (pol: PolicyRecord) => {
    const summary = [
      `REVINSURE · Policyholder Summary`,
      `Policy No: ${pol.policyNumber}`,
      `Plan: ${pol.planName}`,
      `Holder: ${pol.customerName}`,
      `Sum Assured: ₹${pol.sumAssuredCrore} Crore`,
      `Annual Premium: ₹${pol.annualPremium.toLocaleString('en-IN')}`,
      `Next Renewal Due: ${pol.nextDueDate}`,
      `Nominee: ${pol.nomineeName} (${pol.nomineeRelation})`,
      `4-Hr Express Claim Helpline: +91 22 6279 0000`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(summary);
      setCopiedPortalId(pol.id);
      window.setTimeout(() => setCopiedPortalId(null), 2500);
    } catch {
      onNotify(`Prepared policyholder summary for ${pol.policyNumber}.`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-card border border-border rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-heading text-lg text-foreground flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-primary" aria-hidden="true" />
            <span>Claims, Grievances, Appointments &amp; Customer Portal</span>
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5 tabular-nums">
            {metrics.openCount} Open Claims · {metrics.openGrievances} Tickets ·{' '}
            {metrics.upcomingAppts} Upcoming Appointments · Self-Service Portal
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex flex-wrap bg-muted border border-border rounded-md p-0.5">
            <button
              type="button"
              onClick={() => setSubView('claims')}
              className={`px-3 py-1.5 text-xs font-semibold rounded cursor-pointer whitespace-nowrap shrink-0 ${
                subView === 'claims'
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Claims ({claims.length})
            </button>
            <button
              type="button"
              onClick={() => setSubView('grievances')}
              className={`px-3 py-1.5 text-xs font-semibold rounded cursor-pointer whitespace-nowrap shrink-0 ${
                subView === 'grievances'
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Grievances ({grievances.length})
            </button>
            <button
              type="button"
              onClick={() => setSubView('appointments')}
              className={`px-3 py-1.5 text-xs font-semibold rounded cursor-pointer whitespace-nowrap shrink-0 ${
                subView === 'appointments'
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Appointments ({appointments.length})
            </button>
            <button
              type="button"
              onClick={() => setSubView('portal')}
              className={`px-3 py-1.5 text-xs font-semibold rounded cursor-pointer whitespace-nowrap shrink-0 ${
                subView === 'portal'
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Customer Portal
            </button>
          </div>

          {subView === 'claims' && (
            <button
              type="button"
              disabled={!canEdit}
              onClick={openAddClaim}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Log Claim</span>
            </button>
          )}

          {subView === 'grievances' && (
            <button
              type="button"
              disabled={!canEdit}
              onClick={openAddGrievance}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Log Ticket</span>
            </button>
          )}

          {subView === 'appointments' && (
            <button
              type="button"
              disabled={!canEdit}
              onClick={openAddAppt}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Book Appointment</span>
            </button>
          )}
        </div>
      </div>

      {/* Executive KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-card border border-border rounded-lg p-4">
          <div className="text-xs font-semibold text-warning">
            Open Claims
          </div>
          <div className="font-heading text-2xl text-foreground mt-1 tabular-nums">
            {metrics.openCount}
          </div>
        </div>
        <div className="bg-card border border-border rounded-lg p-4">
          <div className="text-xs font-semibold text-primary">
            Open Claim Exposure
          </div>
          <div className="font-heading text-2xl text-foreground mt-1 tabular-nums">
            ₹{metrics.totalExposure.toLocaleString('en-IN')}
          </div>
        </div>
        <div className="bg-card border border-border rounded-lg p-4">
          <div className="text-xs font-semibold text-success">
            Settled Claims
          </div>
          <div className="font-heading text-2xl text-foreground mt-1 tabular-nums">
            {metrics.settledCount}
          </div>
        </div>
        <div className="bg-card border border-border rounded-lg p-4">
          <div className="text-xs font-semibold text-accent">
            Scheduled Appointments
          </div>
          <div className="font-heading text-2xl text-foreground mt-1 tabular-nums">
            {metrics.upcomingAppts}
          </div>
        </div>
      </div>

      {subView === 'claims' ? (
        <>
          <div className="flex flex-wrap gap-1.5">
            {(
              ['all', 'submitted', 'under_review', 'approved', 'settled'] as const
            ).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap shrink-0 ${
                  statusFilter === st
                    ? 'bg-navy text-navy-foreground'
                    : 'bg-card border border-border text-muted-foreground hover:text-foreground'
                }`}
              >
                {st === 'all' ? 'All Claims' : CLAIM_STATUS_LABELS[st]}
              </button>
            ))}
          </div>

          <div className="bg-card border border-border rounded-lg overflow-hidden">
            {filteredClaims.length === 0 ? (
              <div className="p-8 text-center space-y-3">
                <p className="text-sm font-semibold text-foreground">
                  No Claims Logged Yet
                </p>
                <p className="text-xs text-muted-foreground max-w-md mx-auto">
                  Log nominee or policyholder claim assistance cases to track KYC,
                  documents, and NEFT settlement progress.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="bg-muted border-b border-border text-xs font-semibold text-muted-foreground">
                      <th className="py-3 px-4">Claim &amp; Policy</th>
                      <th className="py-3 px-4">Claimant &amp; Docs</th>
                      <th className="py-3 px-4 text-right">Amount Claimed</th>
                      <th className="py-3 px-4">Workflow Stage</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {filteredClaims.map((clm) => {
                      const canModify =
                        canEdit &&
                        (isAdmin ||
                          clm.assignedToUid === user.uid ||
                          clm.createdByUid === user.uid);
                      return (
                        <tr key={clm.id} className="hover:bg-muted/35">
                          <td className="py-3 px-4">
                            <div className="font-semibold text-foreground tabular-nums">
                              {clm.claimNumber} · {clm.policyNumber}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {CLAIM_TYPE_LABELS[clm.claimType]} · {clm.planName}
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-semibold text-foreground">
                              {clm.claimantName} ({clm.claimantRelation})
                            </div>
                            <div className="text-xs text-muted-foreground tabular-nums">
                              {clm.claimantPhone} ·{' '}
                              {clm.requiredDocsSummary || 'Docs pending'}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right font-semibold text-foreground tabular-nums whitespace-nowrap">
                            ₹{clm.amountClaimed.toLocaleString('en-IN')}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <select
                              value={clm.status}
                              disabled={!canModify}
                              aria-label={`Stage for ${clm.claimNumber}`}
                              onChange={(e) =>
                                void handleAdvanceStatus(
                                  clm,
                                  e.target.value as ClaimStatus
                                )
                              }
                              className="px-2.5 py-1.5 text-xs font-semibold bg-background border border-border rounded-md"
                            >
                              {(
                                Object.keys(CLAIM_STATUS_LABELS) as ClaimStatus[]
                              ).map((st) => (
                                <option key={st} value={st}>
                                  {CLAIM_STATUS_LABELS[st]}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            {canModify && (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openEditClaim(clm)}
                                  aria-label={`Edit claim ${clm.claimNumber}`}
                                  className="p-1.5 rounded-md border border-border bg-background text-primary hover:border-primary/60 cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  disabled={deletingId === clm.id}
                                  onClick={() => void handleDeleteClaim(clm)}
                                  aria-label={`Delete claim ${clm.claimNumber}`}
                                  className="p-1.5 rounded-md border border-border bg-background text-danger hover:border-danger/60 hover:bg-danger/5 disabled:opacity-50 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      ) : subView === 'grievances' ? (
        <>
          <div className="flex flex-wrap gap-1.5">
            {(
              ['all', 'open', 'in_progress', 'escalated', 'resolved'] as const
            ).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setGrievanceFilter(st)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap shrink-0 ${
                  grievanceFilter === st
                    ? 'bg-navy text-navy-foreground'
                    : 'bg-card border border-border text-muted-foreground hover:text-foreground'
                }`}
              >
                {st === 'all' ? 'All Tickets' : GRIEVANCE_STATUS_LABELS[st]}
              </button>
            ))}
          </div>

          <div className="bg-card border border-border rounded-lg overflow-hidden">
            {filteredGrievances.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <MessageSquareWarning
                  className="w-7 h-7 text-warning mx-auto"
                  aria-hidden="true"
                />
                <p className="text-sm font-semibold text-foreground">
                  No Service or Grievance Tickets Logged
                </p>
                <p className="text-xs text-muted-foreground max-w-md mx-auto">
                  Track nominee updates, receipt corrections, and IRDAI TAT
                  escalation tickets directly against customer policies.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="bg-muted border-b border-border text-xs font-semibold text-muted-foreground">
                      <th className="py-3 px-4">Ticket &amp; Customer</th>
                      <th className="py-3 px-4">Subject &amp; Category</th>
                      <th className="py-3 px-4">SLA Due</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {filteredGrievances.map((grv) => {
                      const isLockedResolved =
                        !isAdmin && grv.status === 'resolved';
                      const canModify =
                        canEdit &&
                        !isLockedResolved &&
                        (isAdmin ||
                          grv.assignedToUid === user.uid ||
                          grv.createdByUid === user.uid);
                      const canDel =
                        canEdit &&
                        (isAdmin ||
                          grv.assignedToUid === user.uid ||
                          grv.createdByUid === user.uid);
                      return (
                        <tr key={grv.id} className="hover:bg-muted/35">
                          <td className="py-3 px-4">
                            <div className="font-semibold text-foreground tabular-nums">
                              {grv.ticketNumber} · {grv.customerName}
                            </div>
                            <div className="text-xs text-muted-foreground tabular-nums">
                              {grv.policyNumber || 'General Servicing'} ·{' '}
                              {grv.phone}
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-semibold text-foreground">
                              {grv.subject}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {GRIEVANCE_CATEGORY_LABELS[grv.category]} ·
                              Priority: {grv.priority}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-xs tabular-nums whitespace-nowrap">
                            <span
                              className={
                                grv.slaDueDate < todayStr &&
                                grv.status !== 'resolved'
                                  ? 'text-danger font-semibold'
                                  : 'text-muted-foreground'
                              }
                            >
                              {grv.slaDueDate}
                            </span>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <select
                              value={grv.status}
                              disabled={!canModify}
                              aria-label={`Status for ${grv.ticketNumber}`}
                              onChange={(e) =>
                                void handleAdvanceGrievanceStatus(
                                  grv,
                                  e.target.value as GrievanceStatus
                                )
                              }
                              className="px-2.5 py-1.5 text-xs font-semibold bg-background border border-border rounded-md disabled:opacity-60"
                            >
                              {(
                                Object.keys(
                                  GRIEVANCE_STATUS_LABELS
                                ) as GrievanceStatus[]
                              ).map((st) => (
                                <option key={st} value={st}>
                                  {GRIEVANCE_STATUS_LABELS[st]}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {canModify && (
                                <button
                                  type="button"
                                  onClick={() => openEditGrievance(grv)}
                                  aria-label={`Edit ticket ${grv.ticketNumber}`}
                                  className="p-1.5 rounded-md border border-border bg-background text-primary hover:border-primary/60 cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              )}
                              {canDel && (
                                <button
                                  type="button"
                                  disabled={deletingId === grv.id}
                                  onClick={() => void handleDeleteGrievance(grv)}
                                  aria-label={`Delete ticket ${grv.ticketNumber}`}
                                  className="p-1.5 rounded-md border border-border bg-background text-danger hover:border-danger/60 hover:bg-danger/5 disabled:opacity-50 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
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
          </div>
        </>
      ) : subView === 'appointments' ? (
        <div className="bg-card border border-border rounded-lg overflow-hidden">
          {appointments.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <CalendarCheck2
                className="w-8 h-8 text-primary mx-auto"
                aria-hidden="true"
              />
              <p className="text-sm font-semibold text-foreground">
                No Online Appointments Booked Yet
              </p>
              <p className="text-xs text-muted-foreground max-w-md mx-auto">
                Schedule Video KYC slots, Phone Consultations, or Branch/Home
                visits with automatic status tracking.
              </p>
              <button
                type="button"
                disabled={!canEdit}
                onClick={openAddAppt}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-primary text-primary-foreground cursor-pointer disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Book First Appointment</span>
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-muted border-b border-border text-xs font-semibold text-muted-foreground">
                    <th className="py-3 px-4">Customer</th>
                    <th className="py-3 px-4">Date &amp; Time</th>
                    <th className="py-3 px-4">Channel &amp; Topic</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {appointments.map((appt) => {
                    const canModify =
                      canEdit &&
                      (isAdmin ||
                        appt.assignedToUid === user.uid ||
                        appt.createdByUid === user.uid);
                    return (
                      <tr key={appt.id} className="hover:bg-muted/35">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-foreground">
                            {appt.customerName}
                          </div>
                          <div className="text-xs text-muted-foreground tabular-nums">
                            {appt.phone}
                            {appt.email ? ` · ${appt.email}` : ''}
                          </div>
                        </td>
                        <td className="py-3 px-4 tabular-nums whitespace-nowrap">
                          <div className="font-semibold text-foreground">
                            {appt.appointmentDate}
                          </div>
                          <div className="text-xs text-accent">
                            {appt.appointmentTime}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <span className="inline-block px-2 py-0.5 rounded-md text-[11px] font-semibold bg-primary/10 text-primary">
                            {appt.channel}
                          </span>
                          <div className="text-xs text-foreground mt-0.5">
                            {appt.topic}
                          </div>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                              appt.status === 'completed'
                                ? 'bg-success/10 text-success'
                                : appt.status === 'cancelled'
                                  ? 'bg-danger/10 text-danger'
                                  : 'bg-warning/10 text-warning'
                            }`}
                          >
                            {APPT_STATUS_LABELS[appt.status]}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          {canModify && (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditAppt(appt)}
                                aria-label={`Edit appointment ${appt.customerName}`}
                                className="p-1.5 rounded-md border border-border bg-background text-primary hover:border-primary/60 cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                disabled={deletingId === appt.id}
                                onClick={() => void handleDeleteAppt(appt)}
                                aria-label={`Delete appointment ${appt.customerName}`}
                                className="p-1.5 rounded-md border border-border bg-background text-danger hover:border-danger/60 hover:bg-danger/5 disabled:opacity-50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        /* Customer Portal Preview (Policyholder Self-Service View) */
        <div className="bg-card border border-border rounded-lg p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
            <div>
              <h3 className="font-heading text-base text-foreground flex items-center gap-2">
                <Eye className="w-4 h-4 text-primary" aria-hidden="true" />
                <span>Customer Portal Preview (Policyholder View)</span>
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Self-service policyholder view displaying active cover, next
                premium due, nominee details, and 4-Hour Express Claim support.
              </p>
            </div>
          </div>

          {policies.length === 0 ? (
            <div className="p-6 text-center text-xs text-muted-foreground">
              Add an issued policy under Policies to preview the live customer
              portal summary.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {policies.slice(0, 6).map((pol) => (
                <div
                  key={pol.id}
                  className="bg-background border border-border rounded-lg p-4 space-y-2 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-accent tabular-nums">
                      {pol.policyNumber}
                    </span>
                    <span className="capitalize px-2 py-0.5 rounded-md bg-success/10 text-success font-semibold">
                      {pol.status.replace('_', ' ')}
                    </span>
                  </div>
                  <div className="font-heading text-sm text-foreground">
                    {pol.planName}
                  </div>
                  <div className="text-muted-foreground space-y-1 tabular-nums">
                    <div>Policyholder: {pol.customerName}</div>
                    <div>Sum Assured: ₹{pol.sumAssuredCrore} Crore</div>
                    <div>
                      Annual Premium: ₹
                      {pol.annualPremium.toLocaleString('en-IN')}
                    </div>
                    <div>Next Renewal Due: {pol.nextDueDate}</div>
                    <div className="text-success font-medium">
                      Nominee: {pol.nomineeName} ({pol.nomineeRelation})
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopyPortalSummary(pol)}
                    className="w-full mt-2 inline-flex items-center justify-center gap-1.5 py-1.5 px-3 text-xs font-semibold rounded-md border border-border bg-card text-foreground hover:border-accent cursor-pointer"
                  >
                    {copiedPortalId === pol.id ? (
                      <Check
                        className="w-3.5 h-3.5 text-success"
                        aria-hidden="true"
                      />
                    ) : (
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>
                      {copiedPortalId === pol.id
                        ? 'Copied Summary'
                        : 'Copy Policyholder Summary'}
                    </span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Add / Edit Claim Modal */}
      {isAddOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editingClaim ? 'Edit Claim Case' : 'Log New Insurance Claim'}
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy/50 p-4"
        >
          <div className="w-full max-w-lg bg-card border border-border rounded-lg p-6 max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="font-heading text-lg text-foreground">
                {editingClaim
                  ? `Edit Claim · ${editingClaim.claimNumber}`
                  : 'Log Claim Assistance Case'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setIsAddOpen(false);
                  setEditingClaim(null);
                }}
                aria-label="Close modal"
                className="text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSaveClaim} className="space-y-3">
              {!editingClaim && policies.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Select Policy (optional)
                  </label>
                  <select
                    value={selectedPolicyId}
                    onChange={(e) => handlePrefillPolicy(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                  >
                    <option value="">Manual entry</option>
                    {policies.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.policyNumber} · {p.customerName} ({p.planName})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Claim Reference *
                  </label>
                  <input
                    type="text"
                    required
                    disabled={Boolean(editingClaim)}
                    value={claimNumber}
                    onChange={(e) => setClaimNumber(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md tabular-nums disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Policy Number *
                  </label>
                  <input
                    type="text"
                    required
                    disabled={Boolean(editingClaim)}
                    value={policyNumber}
                    onChange={(e) => setPolicyNumber(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md tabular-nums disabled:opacity-60"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Policyholder Name *
                  </label>
                  <input
                    type="text"
                    required
                    disabled={Boolean(editingClaim)}
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Claim Type
                  </label>
                  <select
                    value={claimType}
                    onChange={(e) => setClaimType(e.target.value as ClaimType)}
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                  >
                    {(Object.keys(CLAIM_TYPE_LABELS) as ClaimType[]).map(
                      (ct) => (
                        <option key={ct} value={ct}>
                          {CLAIM_TYPE_LABELS[ct]}
                        </option>
                      )
                    )}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Claimant Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={claimantName}
                    onChange={(e) => setClaimantName(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Claimant Relation *
                  </label>
                  <input
                    type="text"
                    required
                    value={claimantRelation}
                    onChange={(e) => setClaimantRelation(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Phone *
                  </label>
                  <input
                    type="tel"
                    required
                    value={claimantPhone}
                    onChange={(e) => setClaimantPhone(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={claimantEmail}
                    onChange={(e) => setClaimantEmail(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Amount Claimed (₹)
                  </label>
                  <input
                    type="number"
                    min="1000"
                    value={amountClaimed}
                    onChange={(e) => setAmountClaimed(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Required Documents Checklist
                </label>
                <input
                  type="text"
                  maxLength={300}
                  value={requiredDocsSummary}
                  onChange={(e) => setRequiredDocsSummary(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Processing Notes (optional)
                </label>
                <input
                  type="text"
                  maxLength={500}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                />
              </div>

              <button
                type="submit"
                disabled={savingClaim}
                className="w-full py-2.5 text-sm font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer"
              >
                {savingClaim
                  ? 'Saving Claim...'
                  : editingClaim
                    ? 'Save Claim Changes'
                    : 'Log Claim in CRM'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Grievance Ticket Modal */}
      {isAddGrievanceOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={
            editingGrievance
              ? 'Edit Service Ticket'
              : 'Log Service or Grievance Ticket'
          }
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy/50 p-4"
        >
          <div className="w-full max-w-lg bg-card border border-border rounded-lg p-6 max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="font-heading text-lg text-foreground">
                {editingGrievance
                  ? `Edit Ticket · ${editingGrievance.ticketNumber}`
                  : 'Log Grievance & Service Ticket'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setIsAddGrievanceOpen(false);
                  setEditingGrievance(null);
                }}
                aria-label="Close modal"
                className="text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSaveGrievance} className="space-y-3">
              {!editingGrievance && policies.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Link Policy (optional)
                  </label>
                  <select
                    value={grvPolicyId}
                    onChange={(e) =>
                      handlePrefillGrievancePolicy(e.target.value)
                    }
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                  >
                    <option value="">General Customer Query</option>
                    {policies.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.policyNumber} · {p.customerName}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Ticket Number *
                  </label>
                  <input
                    type="text"
                    required
                    disabled={Boolean(editingGrievance)}
                    value={grvTicketNo}
                    onChange={(e) => setGrvTicketNo(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md tabular-nums disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Customer Name *
                  </label>
                  <input
                    type="text"
                    required
                    disabled={Boolean(editingGrievance)}
                    value={grvCustomerName}
                    onChange={(e) => setGrvCustomerName(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md disabled:opacity-60"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Phone *
                  </label>
                  <input
                    type="tel"
                    required
                    disabled={Boolean(editingGrievance)}
                    value={grvPhone}
                    onChange={(e) => setGrvPhone(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md tabular-nums disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Email *
                  </label>
                  <input
                    type="email"
                    required
                    disabled={Boolean(editingGrievance)}
                    value={grvEmail}
                    onChange={(e) => setGrvEmail(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md disabled:opacity-60"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Category
                  </label>
                  <select
                    value={grvCategory}
                    onChange={(e) =>
                      setGrvCategory(e.target.value as GrievanceCategory)
                    }
                    className="w-full px-2.5 py-2 text-xs bg-background border border-border rounded-md"
                  >
                    {(
                      Object.keys(
                        GRIEVANCE_CATEGORY_LABELS
                      ) as GrievanceCategory[]
                    ).map((cat) => (
                      <option key={cat} value={cat}>
                        {GRIEVANCE_CATEGORY_LABELS[cat]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Priority
                  </label>
                  <select
                    value={grvPriority}
                    onChange={(e) =>
                      setGrvPriority(e.target.value as GrievancePriority)
                    }
                    className="w-full px-2.5 py-2 text-xs bg-background border border-border rounded-md"
                  >
                    <option value="high">High (24h SLA)</option>
                    <option value="medium">Medium (72h SLA)</option>
                    <option value="low">Low</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    SLA Due Date
                  </label>
                  <input
                    type="date"
                    value={grvSlaDate}
                    onChange={(e) => setGrvSlaDate(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs bg-background border border-border rounded-md tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Subject *
                </label>
                <input
                  type="text"
                  required
                  value={grvSubject}
                  onChange={(e) => setGrvSubject(e.target.value)}
                  placeholder="e.g. Update nominee name and download 80C certificate"
                  className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Description *
                </label>
                <textarea
                  rows={3}
                  required
                  value={grvDescription}
                  onChange={(e) => setGrvDescription(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                />
              </div>

              {editingGrievance && (
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Resolution Notes
                  </label>
                  <input
                    type="text"
                    maxLength={500}
                    value={grvResolutionNotes}
                    onChange={(e) => setGrvResolutionNotes(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={savingGrievance}
                className="w-full py-2.5 text-sm font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer"
              >
                {savingGrievance
                  ? 'Saving Ticket...'
                  : editingGrievance
                    ? 'Save Ticket Changes'
                    : 'Create Service Ticket'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Appointment Modal */}
      {isAddApptOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editingAppt ? 'Edit Appointment' : 'Book Online Appointment'}
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy/50 p-4"
        >
          <div className="w-full max-w-lg bg-card border border-border rounded-lg p-6 max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="font-heading text-lg text-foreground">
                {editingAppt
                  ? `Edit Appointment · ${editingAppt.customerName}`
                  : 'Book Customer Appointment'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setIsAddApptOpen(false);
                  setEditingAppt(null);
                }}
                aria-label="Close modal"
                className="text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSaveAppt} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Customer Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={apptName}
                    onChange={(e) => setApptName(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Phone *
                  </label>
                  <input
                    type="tel"
                    required
                    value={apptPhone}
                    onChange={(e) => setApptPhone(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={apptDate}
                    onChange={(e) => setApptDate(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs bg-background border border-border rounded-md tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Time Slot *
                  </label>
                  <input
                    type="time"
                    required
                    value={apptTime}
                    onChange={(e) => setApptTime(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs bg-background border border-border rounded-md tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Channel
                  </label>
                  <select
                    value={apptChannel}
                    onChange={(e) =>
                      setApptChannel(e.target.value as AppointmentChannel)
                    }
                    className="w-full px-2.5 py-2 text-xs bg-background border border-border rounded-md"
                  >
                    {APPT_CHANNELS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Email (optional)
                  </label>
                  <input
                    type="email"
                    value={apptEmail}
                    onChange={(e) => setApptEmail(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Status
                  </label>
                  <select
                    value={apptStatus}
                    onChange={(e) =>
                      setApptStatus(e.target.value as AppointmentStatus)
                    }
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                  >
                    {(Object.keys(APPT_STATUS_LABELS) as AppointmentStatus[]).map(
                      (st) => (
                        <option key={st} value={st}>
                          {APPT_STATUS_LABELS[st]}
                        </option>
                      )
                    )}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Consultation Topic *
                </label>
                <input
                  type="text"
                  required
                  value={apptTopic}
                  onChange={(e) => setApptTopic(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Notes (optional)
                </label>
                <input
                  type="text"
                  maxLength={400}
                  value={apptNotes}
                  onChange={(e) => setApptNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                />
              </div>

              <button
                type="submit"
                disabled={savingAppt}
                className="w-full py-2.5 text-sm font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer"
              >
                {savingAppt
                  ? 'Saving Appointment...'
                  : editingAppt
                    ? 'Save Appointment Changes'
                    : 'Confirm Appointment'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
