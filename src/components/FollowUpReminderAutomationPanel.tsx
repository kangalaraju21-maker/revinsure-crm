import { FormEvent, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Bell,
  BellRing,
  Cake,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  Clock,
  Heart,
  IndianRupee,
  MessageSquare,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  CustomerRecord,
  FollowUpCadence,
  LeadPriority,
  LeadRecord,
  LeadStage,
  PolicyPaymentRecord,
  PolicyRecord,
  PolicyStatus,
  addDaysToDateInput,
  completeFollowUpAndScheduleNext,
  computeNextRenewalDate,
  deletePolicyPaymentRecord,
  updateCustomerRecord,
  updateLeadRecord,
  updatePolicyPaymentRecord,
  updatePolicyRecord,
} from '../services/crmService';

interface FollowUpReminderAutomationPanelProps {
  user: User;
  leads: LeadRecord[];
  customers: CustomerRecord[];
  policies: PolicyRecord[];
  payments: PolicyPaymentRecord[];
  todayStr: string;
  isAdmin: boolean;
  canEdit: boolean;
  notifStatus: string;
  onEnableBrowserReminders: () => Promise<void>;
  onOpenCalendar: () => void;
  onOpenPaymentsTab: () => void;
  onOpenPoliciesTab: () => void;
  onSelectLead: (leadId: string) => void;
  onOpenWhatsAppForLead: (lead: LeadRecord) => void;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
  onAudit?: (action: string, entityName?: string, details?: string) => void;
}

type SectionView =
  | 'all'
  | 'daily_pending'
  | 'cadence'
  | 'celebrations'
  | 'premium_renewal'
  | 'maturity';

type CadenceFilter = 'all' | 'day_1' | 'day_3' | 'day_5' | 'day_7';

const CADENCE_META: Record<
  FollowUpCadence,
  { label: string; shortLabel: string; defaultDays: number; nextCadence: FollowUpCadence; nextDays: number; badgeClass: string }
> = {
  day_1: {
    label: 'Day 1 Follow-up',
    shortLabel: 'Day 1',
    defaultDays: 1,
    nextCadence: 'day_3',
    nextDays: 2,
    badgeClass: 'bg-accent/10 text-accent border border-accent/25',
  },
  day_3: {
    label: 'Day 3 Follow-up',
    shortLabel: 'Day 3',
    defaultDays: 3,
    nextCadence: 'day_5',
    nextDays: 2,
    badgeClass: 'bg-primary/10 text-primary border border-primary/25',
  },
  day_5: {
    label: 'Day 5 Follow-up',
    shortLabel: 'Day 5',
    defaultDays: 5,
    nextCadence: 'day_7',
    nextDays: 2,
    badgeClass: 'bg-success/10 text-success border border-success/25',
  },
  day_7: {
    label: 'Day 7 Follow-up',
    shortLabel: 'Day 7',
    defaultDays: 7,
    nextCadence: 'custom',
    nextDays: 7,
    badgeClass: 'bg-warning/10 text-warning border border-warning/25',
  },
  custom: {
    label: 'Custom Schedule',
    shortLabel: 'Custom',
    defaultDays: 3,
    nextCadence: 'custom',
    nextDays: 3,
    badgeClass: 'bg-muted text-foreground border border-border',
  },
};

const STAGE_LABELS: Record<LeadStage, string> = {
  new: 'New',
  contacted: 'Contacted',
  kyc_medical: 'KYC & Medical',
  quote_sent: 'Negotiation',
  issued: 'Closed · Issued',
  lost: 'Closed · Lost',
};

const POLICY_STATUS_LABELS: Record<PolicyStatus, string> = {
  active: 'Active',
  grace_period: 'Grace Period',
  lapsed: 'Lapsed',
  matured: 'Matured',
};

function sanitizeWhatsAppPhone(phone: string): string {
  const digits = phone.replace(/[^\d]/g, '');
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

function buildWhatsAppHref(phone: string, text: string): string {
  const clean = sanitizeWhatsAppPhone(phone);
  return `https://wa.me/${clean}?text=${encodeURIComponent(text)}`;
}

function getDaysBetween(fromStr: string, toStr: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fromStr) || !/^\d{4}-\d{2}-\d{2}$/.test(toStr)) {
    return null;
  }
  const a = new Date(`${fromStr}T00:00:00`).getTime();
  const b = new Date(`${toStr}T00:00:00`).getTime();
  return Math.round((b - a) / 86_400_000);
}

/**
 * Computes how many days until the next annual occurrence (MM-DD) relative to todayStr.
 * Returns null if dateStr is invalid.
 */
function getDaysUntilAnnualEvent(
  dateStr: string | undefined,
  todayStr: string
): { daysUntil: number; yearsCount: number; mmDd: string } | null {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const [evYear, evMonth, evDay] = dateStr.split('-').map(Number);
  const [tYear, tMonth, tDay] = todayStr.split('-').map(Number);
  if (!evMonth || !evDay || !tYear || !tMonth || !tDay) return null;

  const todayDt = new Date(tYear, tMonth - 1, tDay);
  let targetYear = tYear;
  let nextDt = new Date(targetYear, evMonth - 1, evDay);
  if (nextDt.getTime() < todayDt.getTime()) {
    targetYear += 1;
    nextDt = new Date(targetYear, evMonth - 1, evDay);
  }
  const daysUntil = Math.round(
    (nextDt.getTime() - todayDt.getTime()) / 86_400_000
  );
  const yearsCount = Math.max(0, targetYear - evYear);
  const mmDd = `${String(evMonth).padStart(2, '0')}-${String(evDay).padStart(2, '0')}`;
  return { daysUntil, yearsCount, mmDd };
}

export function FollowUpReminderAutomationPanel({
  user,
  leads,
  customers,
  policies,
  payments,
  todayStr,
  isAdmin,
  canEdit,
  notifStatus,
  onEnableBrowserReminders,
  onOpenCalendar,
  onOpenPaymentsTab,
  onOpenPoliciesTab,
  onSelectLead,
  onOpenWhatsAppForLead,
  onNotify,
  onError,
  onAudit,
}: FollowUpReminderAutomationPanelProps) {
  const [sectionView, setSectionView] = useState<SectionView>('all');
  const [cadenceFilter, setCadenceFilter] = useState<CadenceFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // Follow-up / Cadence Schedule & Edit Modal
  const [editingLead, setEditingLead] = useState<LeadRecord | null>(null);
  const [isScheduleModalOpen, setIsScheduleModalOpen] = useState(false);
  const [scheduleLeadId, setScheduleLeadId] = useState('');
  const [formCadence, setFormCadence] = useState<FollowUpCadence>('day_1');
  const [formNextDate, setFormNextDate] = useState(() => addDaysToDateInput(1));
  const [formReminderTime, setFormReminderTime] = useState('10:00');
  const [formReminderEnabled, setFormReminderEnabled] = useState(true);
  const [formPriority, setFormPriority] = useState<LeadPriority>('high');
  const [formReminderNote, setFormReminderNote] = useState('');
  const [savingLeadReminder, setSavingLeadReminder] = useState(false);

  // Customer Birthday / Anniversary Edit Modal
  const [isCelebrationModalOpen, setIsCelebrationModalOpen] = useState(false);
  const [editingCustomerId, setEditingCustomerId] = useState('');
  const [editDob, setEditDob] = useState('');
  const [editAnniversary, setEditAnniversary] = useState('');
  const [savingCelebration, setSavingCelebration] = useState(false);

  // Policy Reminder (Due / Renewal / Maturity) Edit Modal
  const [editingPolicyReminder, setEditingPolicyReminder] =
    useState<PolicyRecord | null>(null);
  const [editPolicyNextDue, setEditPolicyNextDue] = useState('');
  const [editPolicyPendingAmt, setEditPolicyPendingAmt] = useState('0');
  const [editPolicyMaturity, setEditPolicyMaturity] = useState('');
  const [editPolicyStatus, setEditPolicyStatus] =
    useState<PolicyStatus>('active');
  const [editPolicyNotes, setEditPolicyNotes] = useState('');
  const [savingPolicyReminder, setSavingPolicyReminder] = useState(false);

  const q = searchQuery.trim().toLowerCase();

  const activeLeads = useMemo(
    () => leads.filter((l) => l.stage !== 'issued' && l.stage !== 'lost'),
    [leads]
  );

  const filteredActiveLeads = useMemo(() => {
    if (!q) return activeLeads;
    return activeLeads.filter(
      (l) =>
        l.fullName.toLowerCase().includes(q) ||
        l.phone.toLowerCase().includes(q) ||
        l.planName.toLowerCase().includes(q) ||
        (l.reminderNote || '').toLowerCase().includes(q)
    );
  }, [activeLeads, q]);

  // 1-5: Daily Pending Follow-ups & Day 1 / Day 3 / Day 5 / Day 7 Buckets
  const dailyPendingList = useMemo(() => {
    return filteredActiveLeads
      .filter(
        (l) =>
          (Boolean(l.nextFollowUp) && (l.nextFollowUp as string) <= todayStr) ||
          (Boolean(l.reminderEnabled) && !l.nextFollowUp)
      )
      .sort((a, b) =>
        (a.nextFollowUp || todayStr).localeCompare(b.nextFollowUp || todayStr)
      );
  }, [filteredActiveLeads, todayStr]);

  const cadenceBuckets = useMemo(() => {
    const day_1 = filteredActiveLeads.filter(
      (l) => (l.followUpCadence || 'day_1') === 'day_1'
    );
    const day_3 = filteredActiveLeads.filter(
      (l) => l.followUpCadence === 'day_3'
    );
    const day_5 = filteredActiveLeads.filter(
      (l) => l.followUpCadence === 'day_5'
    );
    const day_7 = filteredActiveLeads.filter(
      (l) => l.followUpCadence === 'day_7'
    );
    return { day_1, day_3, day_5, day_7 };
  }, [filteredActiveLeads]);

  const visibleCadenceLeads = useMemo(() => {
    if (cadenceFilter === 'all') {
      return [
        ...cadenceBuckets.day_1,
        ...cadenceBuckets.day_3,
        ...cadenceBuckets.day_5,
        ...cadenceBuckets.day_7,
      ];
    }
    return cadenceBuckets[cadenceFilter];
  }, [cadenceBuckets, cadenceFilter]);

  // 6 & 7: Birthday Reminders & Anniversary Reminders
  const birthdayReminders = useMemo(() => {
    return customers
      .map((cust) => {
        const info = getDaysUntilAnnualEvent(cust.dateOfBirth, todayStr);
        if (!info) return null;
        return { cust, ...info };
      })
      .filter(
        (
          item
        ): item is {
          cust: CustomerRecord;
          daysUntil: number;
          yearsCount: number;
          mmDd: string;
        } => item !== null
      )
      .filter((item) => {
        if (!q) return true;
        return (
          item.cust.fullName.toLowerCase().includes(q) ||
          item.cust.phone.toLowerCase().includes(q) ||
          (item.cust.dateOfBirth || '').includes(q)
        );
      })
      .sort((a, b) => a.daysUntil - b.daysUntil);
  }, [customers, todayStr, q]);

  const anniversaryReminders = useMemo(() => {
    return customers
      .map((cust) => {
        const info = getDaysUntilAnnualEvent(cust.anniversaryDate, todayStr);
        if (!info) return null;
        return { cust, ...info };
      })
      .filter(
        (
          item
        ): item is {
          cust: CustomerRecord;
          daysUntil: number;
          yearsCount: number;
          mmDd: string;
        } => item !== null
      )
      .filter((item) => {
        if (!q) return true;
        return (
          item.cust.fullName.toLowerCase().includes(q) ||
          item.cust.phone.toLowerCase().includes(q) ||
          (item.cust.anniversaryDate || '').includes(q)
        );
      })
      .sort((a, b) => a.daysUntil - b.daysUntil);
  }, [customers, todayStr, q]);

  // 8: Premium Due Reminders (policies with pending dues or due within 30d + pending/overdue payments)
  const premiumDuePolicies = useMemo(() => {
    const cutoff = addDaysToDateInput(30);
    return policies
      .filter(
        (p) =>
          p.status !== 'matured' &&
          ((p.pendingPaymentAmount || 0) > 0 || p.nextDueDate <= cutoff)
      )
      .filter((p) => {
        if (!q) return true;
        return (
          p.policyNumber.toLowerCase().includes(q) ||
          p.customerName.toLowerCase().includes(q) ||
          p.planName.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate));
  }, [policies, q]);

  const pendingPaymentRecords = useMemo(() => {
    return payments
      .filter((pay) => pay.status === 'pending' || pay.status === 'overdue')
      .filter((pay) => {
        if (!q) return true;
        return (
          pay.policyNumber.toLowerCase().includes(q) ||
          pay.customerName.toLowerCase().includes(q) ||
          pay.receiptNumber.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  }, [payments, q]);

  // 9: Policy Renewal Reminders (grace period, lapsed, or due within 45d)
  const renewalReminderPolicies = useMemo(() => {
    const cutoff = addDaysToDateInput(45);
    return policies
      .filter(
        (p) =>
          p.status === 'grace_period' ||
          p.status === 'lapsed' ||
          (p.status === 'active' && p.nextDueDate <= cutoff)
      )
      .filter((p) => {
        if (!q) return true;
        return (
          p.policyNumber.toLowerCase().includes(q) ||
          p.customerName.toLowerCase().includes(q) ||
          (p.insuranceCompany || '').toLowerCase().includes(q) ||
          p.planName.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate));
  }, [policies, q]);

  // 10: Maturity Reminders (policies with maturityDate, sorted by upcoming/maturing soonest)
  const maturityReminderPolicies = useMemo(() => {
    return policies
      .filter((p) => Boolean(p.maturityDate))
      .filter((p) => {
        if (!q) return true;
        return (
          p.policyNumber.toLowerCase().includes(q) ||
          p.customerName.toLowerCase().includes(q) ||
          p.planName.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => (a.maturityDate || '').localeCompare(b.maturityDate || ''));
  }, [policies, q]);

  const kpiStats = useMemo(() => {
    const birthdaysSoon = birthdayReminders.filter((b) => b.daysUntil <= 30).length;
    const anniversariesSoon = anniversaryReminders.filter(
      (a) => a.daysUntil <= 30
    ).length;
    const maturitySoon = maturityReminderPolicies.filter((p) => {
      const d = getDaysBetween(todayStr, p.maturityDate || '');
      return d !== null && d <= 180;
    }).length;
    return {
      dailyPending: dailyPendingList.length,
      cadenceTotal:
        cadenceBuckets.day_1.length +
        cadenceBuckets.day_3.length +
        cadenceBuckets.day_5.length +
        cadenceBuckets.day_7.length,
      birthdaysSoon,
      anniversariesSoon,
      premiumAndRenewals:
        new Set([
          ...premiumDuePolicies.map((p) => p.id),
          ...renewalReminderPolicies.map((p) => p.id),
        ]).size + pendingPaymentRecords.length,
      maturitySoon,
      maturityTracked: maturityReminderPolicies.length,
    };
  }, [
    dailyPendingList.length,
    cadenceBuckets,
    birthdayReminders,
    anniversaryReminders,
    premiumDuePolicies,
    renewalReminderPolicies,
    pendingPaymentRecords.length,
    maturityReminderPolicies,
    todayStr,
  ]);

  // Actions: Advance / Complete Day 1, Day 3, Day 5, Day 7 Follow-up
  const handleRunCadenceStep = async (
    lead: LeadRecord,
    targetCadence: FollowUpCadence,
    daysAhead: number
  ) => {
    if (!canEdit) {
      onError('Only active CRM advisors or administrators can update reminders.');
      return;
    }
    setBusyKey(`lead-${lead.id}`);
    onError('');
    try {
      const nextDate = addDaysToDateInput(daysAhead);
      const label = CADENCE_META[targetCadence].label;
      await completeFollowUpAndScheduleNext(
        user,
        lead,
        {
          activityType: 'call',
          summary: `${label} logged for ${lead.fullName}; next follow-up scheduled for ${nextDate}.`,
          nextFollowUp: nextDate,
          reminderEnabled: true,
          reminderTime: lead.reminderTime || '10:00',
          reminderNote: lead.reminderNote || `${label} · ${lead.planName}`,
          followUpCadence: targetCadence,
        },
        isAdmin
      );
      onNotify(`${label} saved for ${lead.fullName} (Next: ${nextDate}).`);
      onAudit?.('Complete Follow-up', lead.fullName, `${label} -> ${nextDate}`);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Unable to update follow-up.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleClearLeadReminder = async (lead: LeadRecord) => {
    if (!canEdit) return;
    setBusyKey(`clear-${lead.id}`);
    onError('');
    try {
      await updateLeadRecord(
        user,
        lead,
        {
          nextFollowUp: '',
          reminderEnabled: false,
          reminderNote: '',
        },
        isAdmin
      );
      onNotify(`Cleared scheduled reminder for ${lead.fullName}.`);
      onAudit?.('Clear Reminder', lead.fullName, 'Removed follow-up reminder');
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Unable to clear reminder.');
    } finally {
      setBusyKey(null);
    }
  };

  const openScheduleOrEditModal = (lead?: LeadRecord) => {
    if (lead) {
      setEditingLead(lead);
      setScheduleLeadId(lead.id);
      const cad = lead.followUpCadence || 'day_1';
      setFormCadence(cad);
      setFormNextDate(
        lead.nextFollowUp || addDaysToDateInput(CADENCE_META[cad].defaultDays)
      );
      setFormReminderTime(lead.reminderTime || '10:00');
      setFormReminderEnabled(lead.reminderEnabled ?? true);
      setFormPriority(lead.priority || 'high');
      setFormReminderNote(lead.reminderNote || '');
    } else {
      setEditingLead(null);
      const firstLead = activeLeads[0];
      setScheduleLeadId(firstLead?.id || '');
      setFormCadence('day_1');
      setFormNextDate(addDaysToDateInput(1));
      setFormReminderTime('10:00');
      setFormReminderEnabled(true);
      setFormPriority('high');
      setFormReminderNote(
        firstLead ? `Day 1 Follow-up · ${firstLead.planName}` : ''
      );
    }
    setIsScheduleModalOpen(true);
  };

  const handleSaveLeadReminderModal = async (e: FormEvent) => {
    e.preventDefault();
    const targetLead =
      editingLead || leads.find((l) => l.id === scheduleLeadId) || null;
    if (!targetLead) {
      onError('Please choose a lead to schedule.');
      return;
    }
    setSavingLeadReminder(true);
    onError('');
    try {
      await updateLeadRecord(
        user,
        targetLead,
        {
          followUpCadence: formCadence,
          nextFollowUp: formNextDate,
          reminderEnabled: formReminderEnabled,
          reminderTime: formReminderTime,
          reminderNote: formReminderNote,
          priority: formPriority,
        },
        isAdmin
      );
      onNotify(
        `Saved ${CADENCE_META[formCadence].label} reminder for ${targetLead.fullName} on ${formNextDate}.`
      );
      onAudit?.(
        'Save Follow-up Reminder',
        targetLead.fullName,
        `${CADENCE_META[formCadence].label} · ${formNextDate}`
      );
      setIsScheduleModalOpen(false);
      setEditingLead(null);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Unable to save reminder.');
    } finally {
      setSavingLeadReminder(false);
    }
  };

  const openCelebrationEdit = (cust?: CustomerRecord) => {
    const target = cust || customers[0];
    setEditingCustomerId(target?.id || '');
    setEditDob(target?.dateOfBirth || '');
    setEditAnniversary(target?.anniversaryDate || '');
    setIsCelebrationModalOpen(true);
  };

  const handleSaveCelebration = async (e: FormEvent) => {
    e.preventDefault();
    const cust = customers.find((c) => c.id === editingCustomerId);
    if (!cust) {
      onError('Please select a customer.');
      return;
    }
    setSavingCelebration(true);
    onError('');
    try {
      await updateCustomerRecord(
        cust,
        {
          dateOfBirth: editDob,
          anniversaryDate: editAnniversary,
        },
        isAdmin
      );
      onNotify(`Updated Birthday / Anniversary dates for ${cust.fullName}.`);
      onAudit?.(
        'Update Celebration Reminder',
        cust.fullName,
        `DOB: ${editDob || '—'} · Anniv: ${editAnniversary || '—'}`
      );
      setIsCelebrationModalOpen(false);
    } catch (err: unknown) {
      onError(
        err instanceof Error ? err.message : 'Unable to update customer dates.'
      );
    } finally {
      setSavingCelebration(false);
    }
  };

  const handleClearCelebrationField = async (
    cust: CustomerRecord,
    field: 'dateOfBirth' | 'anniversaryDate'
  ) => {
    if (!canEdit) return;
    setBusyKey(`cel-${cust.id}-${field}`);
    onError('');
    try {
      await updateCustomerRecord(cust, { [field]: '' }, isAdmin);
      onNotify(
        `Removed ${field === 'dateOfBirth' ? 'Birthday' : 'Anniversary'} reminder for ${cust.fullName}.`
      );
      onAudit?.('Clear Celebration Reminder', cust.fullName, field);
    } catch (err: unknown) {
      onError(
        err instanceof Error ? err.message : 'Unable to remove reminder date.'
      );
    } finally {
      setBusyKey(null);
    }
  };

  const openPolicyReminderEdit = (pol: PolicyRecord) => {
    setEditingPolicyReminder(pol);
    setEditPolicyNextDue(pol.nextDueDate);
    setEditPolicyPendingAmt(String(pol.pendingPaymentAmount ?? 0));
    setEditPolicyMaturity(pol.maturityDate || '');
    setEditPolicyStatus(pol.status);
    setEditPolicyNotes(pol.notes || '');
  };

  const handleSavePolicyReminder = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingPolicyReminder) return;
    setSavingPolicyReminder(true);
    onError('');
    try {
      await updatePolicyRecord(
        user,
        editingPolicyReminder,
        {
          nextDueDate: editPolicyNextDue,
          pendingPaymentAmount: Math.max(0, Number(editPolicyPendingAmt) || 0),
          maturityDate: editPolicyMaturity.trim(),
          status: editPolicyStatus,
          notes: editPolicyNotes,
        },
        isAdmin
      );
      onNotify(
        `Updated renewal & maturity reminder for policy ${editingPolicyReminder.policyNumber}.`
      );
      onAudit?.(
        'Update Policy Reminder',
        editingPolicyReminder.policyNumber,
        `Due ${editPolicyNextDue}`
      );
      setEditingPolicyReminder(null);
    } catch (err: unknown) {
      onError(
        err instanceof Error ? err.message : 'Unable to update policy reminder.'
      );
    } finally {
      setSavingPolicyReminder(false);
    }
  };

  const handleQuickRenewPolicy = async (pol: PolicyRecord) => {
    if (!canEdit) return;
    setBusyKey(`renew-${pol.id}`);
    onError('');
    try {
      const nextDue = computeNextRenewalDate(
        pol.nextDueDate || todayStr,
        pol.paymentFrequency
      );
      await updatePolicyRecord(
        user,
        pol,
        {
          status: 'active',
          lastPaymentDate: todayStr,
          nextDueDate: nextDue,
          pendingPaymentAmount: 0,
        },
        isAdmin
      );
      onNotify(
        `Marked policy ${pol.policyNumber} renewed. Next due: ${nextDue}.`
      );
      onAudit?.('Record Policy Renewal', pol.policyNumber, `Next ${nextDue}`);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Unable to renew policy.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleMarkPaymentPaid = async (pay: PolicyPaymentRecord) => {
    if (!canEdit) return;
    setBusyKey(`pay-${pay.id}`);
    onError('');
    try {
      await updatePolicyPaymentRecord(
        pay,
        { status: 'paid', paymentDate: todayStr },
        isAdmin
      );
      onNotify(`Marked payment ${pay.receiptNumber} as Paid.`);
      onAudit?.('Mark Payment Paid', pay.receiptNumber, pay.customerName);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Unable to update payment.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeletePendingPayment = async (pay: PolicyPaymentRecord) => {
    if (!canEdit) return;
    setBusyKey(`delpay-${pay.id}`);
    onError('');
    try {
      await deletePolicyPaymentRecord(pay.id);
      onNotify(`Deleted payment reminder ${pay.receiptNumber}.`);
      onAudit?.('Delete Payment Reminder', pay.receiptNumber, pay.customerName);
    } catch (err: unknown) {
      onError(
        err instanceof Error ? err.message : 'Unable to delete payment reminder.'
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleMarkPolicyMatured = async (pol: PolicyRecord) => {
    if (!canEdit) return;
    setBusyKey(`mat-${pol.id}`);
    onError('');
    try {
      await updatePolicyRecord(user, pol, { status: 'matured' }, isAdmin);
      onNotify(`Marked policy ${pol.policyNumber} as Matured.`);
      onAudit?.('Mark Policy Matured', pol.policyNumber, pol.customerName);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Unable to update maturity.');
    } finally {
      setBusyKey(null);
    }
  };

  const showDailyPending =
    sectionView === 'all' || sectionView === 'daily_pending';
  const showCadence = sectionView === 'all' || sectionView === 'cadence';
  const showCelebrations =
    sectionView === 'all' || sectionView === 'celebrations';
  const showPremiumRenewal =
    sectionView === 'all' || sectionView === 'premium_renewal';
  const showMaturity = sectionView === 'all' || sectionView === 'maturity';

  return (
    <div className="space-y-6">
      {/* Header Toolbar */}
      <div className="bg-card border border-border rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-heading text-lg text-foreground flex items-center gap-2">
            <BellRing
              className="w-5 h-5 text-primary"
              aria-hidden="true"
            />
            <span>Follow-up &amp; Reminder Automation</span>
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5 tabular-nums">
            Day 1 / 3 / 5 / 7 Cadence · Daily Pending Follow-ups · Birthdays &amp;
            Anniversaries · Premium Due, Policy Renewal &amp; Maturity Alerts ({todayStr})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!canEdit || activeLeads.length === 0}
            onClick={() => openScheduleOrEditModal()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Schedule Follow-up</span>
          </button>
          <button
            type="button"
            onClick={onOpenCalendar}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-navy text-navy-foreground hover:opacity-95 cursor-pointer whitespace-nowrap shrink-0"
          >
            <CalendarDays className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Monthly Calendar</span>
          </button>
          <button
            type="button"
            onClick={() => void onEnableBrowserReminders()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md border border-border bg-background text-foreground hover:border-accent cursor-pointer whitespace-nowrap shrink-0"
          >
            <Bell className="w-3.5 h-3.5 text-accent" aria-hidden="true" />
            <span>
              {notifStatus === 'granted'
                ? 'Desktop Alerts Active'
                : 'Enable Desktop Alerts'}
            </span>
          </button>
        </div>
      </div>

      {/* 6-Card Executive Automation KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        <button
          type="button"
          onClick={() => setSectionView('daily_pending')}
          className="text-left bg-card border border-border rounded-lg p-4 hover:border-danger/60 transition-colors cursor-pointer"
        >
          <div className="text-xs font-semibold text-danger">
            Daily Pending
          </div>
          <div className="font-heading text-2xl text-foreground mt-1 tabular-nums">
            {kpiStats.dailyPending}
          </div>
          <div className="text-[11px] text-muted-foreground">
            Overdue + Due Today
          </div>
        </button>

        <button
          type="button"
          onClick={() => setSectionView('cadence')}
          className="text-left bg-card border border-border rounded-lg p-4 hover:border-primary/60 transition-colors cursor-pointer"
        >
          <div className="text-xs font-semibold text-primary">
            Day 1–7 Cadence
          </div>
          <div className="font-heading text-2xl text-foreground mt-1 tabular-nums">
            {kpiStats.cadenceTotal}
          </div>
          <div className="text-[11px] text-muted-foreground tabular-nums">
            D1:{cadenceBuckets.day_1.length} · D3:{cadenceBuckets.day_3.length} · D5:
            {cadenceBuckets.day_5.length} · D7:{cadenceBuckets.day_7.length}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setSectionView('celebrations')}
          className="text-left bg-card border border-border rounded-lg p-4 hover:border-accent/60 transition-colors cursor-pointer"
        >
          <div className="text-xs font-semibold text-accent">
            Birthdays (30d)
          </div>
          <div className="font-heading text-2xl text-foreground mt-1 tabular-nums">
            {kpiStats.birthdaysSoon}
          </div>
          <div className="text-[11px] text-muted-foreground tabular-nums">
            {birthdayReminders.length} total DOBs
          </div>
        </button>

        <button
          type="button"
          onClick={() => setSectionView('celebrations')}
          className="text-left bg-card border border-border rounded-lg p-4 hover:border-primary/60 transition-colors cursor-pointer"
        >
          <div className="text-xs font-semibold text-primary">
            Anniversaries (30d)
          </div>
          <div className="font-heading text-2xl text-foreground mt-1 tabular-nums">
            {kpiStats.anniversariesSoon}
          </div>
          <div className="text-[11px] text-muted-foreground tabular-nums">
            {anniversaryReminders.length} total tracked
          </div>
        </button>

        <button
          type="button"
          onClick={() => setSectionView('premium_renewal')}
          className="text-left bg-card border border-border rounded-lg p-4 hover:border-warning/60 transition-colors cursor-pointer"
        >
          <div className="text-xs font-semibold text-warning">
            Premium &amp; Renewals
          </div>
          <div className="font-heading text-2xl text-foreground mt-1 tabular-nums">
            {kpiStats.premiumAndRenewals}
          </div>
          <div className="text-[11px] text-muted-foreground">
            Dues &amp; Grace Alerts
          </div>
        </button>

        <button
          type="button"
          onClick={() => setSectionView('maturity')}
          className="text-left bg-card border border-border rounded-lg p-4 hover:border-success/60 transition-colors cursor-pointer"
        >
          <div className="text-xs font-semibold text-success">
            Maturity Alerts
          </div>
          <div className="font-heading text-2xl text-foreground mt-1 tabular-nums">
            {kpiStats.maturitySoon}
          </div>
          <div className="text-[11px] text-muted-foreground tabular-nums">
            {kpiStats.maturityTracked} tracked policies
          </div>
        </button>
      </div>

      {/* Filter Tabs + Search */}
      <div className="bg-card border border-border rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'all', label: 'All Automation' },
              { id: 'daily_pending', label: `Daily Pending (${dailyPendingList.length})` },
              { id: 'cadence', label: 'Day 1 / 3 / 5 / 7' },
              { id: 'celebrations', label: 'Birthdays & Anniversaries' },
              { id: 'premium_renewal', label: 'Premium Due & Renewal' },
              { id: 'maturity', label: `Maturity (${maturityReminderPolicies.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSectionView(tab.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                sectionView === tab.id
                  ? 'bg-navy text-navy-foreground'
                  : 'bg-muted text-muted-foreground hover:text-foreground'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative min-w-[220px] flex-1 sm:flex-initial">
          <Search
            className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search customer, lead, policy no..."
            className="w-full pl-8 pr-3 py-1.5 text-xs sm:text-sm bg-background border border-border rounded-md"
          />
        </div>
      </div>

      {/* SECTION A: Daily Pending Follow-ups */}
      {showDailyPending && (
        <div className="bg-card border border-border rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-border bg-muted/45 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-danger" aria-hidden="true" />
              <h3 className="font-heading text-base text-foreground">
                Daily Pending Follow-ups (Overdue &amp; Due Today)
              </h3>
            </div>
            <span className="text-xs font-semibold text-danger tabular-nums">
              {dailyPendingList.length} pending today
            </span>
          </div>

          {dailyPendingList.length === 0 ? (
            <div className="p-6 text-xs text-muted-foreground flex flex-wrap items-center justify-between gap-3">
              <span>
                All caught up! No overdue or due-today follow-ups pending right
                now.
              </span>
              {canEdit && activeLeads.length > 0 && (
                <button
                  type="button"
                  onClick={() => openScheduleOrEditModal()}
                  className="px-3 py-1.5 text-xs font-semibold rounded-md border border-border bg-background hover:border-accent cursor-pointer"
                >
                  Schedule Next Follow-up
                </button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-border">
              {dailyPendingList.map((lead) => {
                const cadence = lead.followUpCadence || 'day_1';
                const cMeta = CADENCE_META[cadence];
                const isOverdue =
                  Boolean(lead.nextFollowUp) &&
                  (lead.nextFollowUp as string) < todayStr;
                return (
                  <div
                    key={lead.id}
                    className="p-4 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 hover:bg-muted/30"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onSelectLead(lead.id)}
                          className="font-semibold text-sm text-foreground hover:text-primary hover:underline cursor-pointer text-left"
                        >
                          {lead.fullName}
                        </button>
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-semibold ${cMeta.badgeClass}`}
                        >
                          {cMeta.label}
                        </span>
                        <span
                          className={`text-xs font-semibold tabular-nums ${
                            isOverdue ? 'text-danger' : 'text-warning'
                          }`}
                        >
                          {isOverdue
                            ? `Overdue (${lead.nextFollowUp})`
                            : 'Due Today'}
                          {lead.reminderTime ? ` · ${lead.reminderTime}` : ''}
                        </span>
                      </div>
                      <div className="text-xs text-muted-foreground tabular-nums">
                        {lead.phone} · {lead.planName} ·{' '}
                        {STAGE_LABELS[lead.stage]}
                        {lead.reminderNote ? ` · "${lead.reminderNote}"` : ''}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {canEdit && (
                        <>
                          <button
                            type="button"
                            disabled={busyKey === `lead-${lead.id}`}
                            onClick={() =>
                              void handleRunCadenceStep(
                                lead,
                                cMeta.nextCadence,
                                cMeta.nextDays
                              )
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md bg-success text-success-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <CheckCircle2
                              className="w-3.5 h-3.5"
                              aria-hidden="true"
                            />
                            <span>
                              Done → {CADENCE_META[cMeta.nextCadence].shortLabel}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openScheduleOrEditModal(lead)}
                            aria-label={`Edit follow-up for ${lead.fullName}`}
                            className="p-1.5 rounded-md border border-border bg-background text-primary hover:border-primary/60 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            disabled={busyKey === `clear-${lead.id}`}
                            onClick={() => void handleClearLeadReminder(lead)}
                            aria-label={`Clear reminder for ${lead.fullName}`}
                            className="p-1.5 rounded-md border border-border bg-background text-danger hover:border-danger/60 hover:bg-danger/5 disabled:opacity-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => onOpenWhatsAppForLead(lead)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md border border-border bg-background hover:border-whatsapp text-whatsapp cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>WhatsApp</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SECTION B: Day 1, Day 3, Day 5, Day 7 Follow-up Cadence Automation */}
      {showCadence && (
        <div className="bg-card border border-border rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-border bg-muted/45 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-heading text-base text-foreground flex items-center gap-2">
                <Sparkles
                  className="w-4 h-4 text-primary"
                  aria-hidden="true"
                />
                <span>Day 1 · Day 3 · Day 5 · Day 7 Follow-up Automation</span>
              </h3>
              <p className="text-[11px] text-muted-foreground">
                Log a follow-up step to automatically advance the prospect to
                the next cadence touchpoint.
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'all', label: 'All Steps' },
                  {
                    id: 'day_1',
                    label: `Day 1 (${cadenceBuckets.day_1.length})`,
                  },
                  {
                    id: 'day_3',
                    label: `Day 3 (${cadenceBuckets.day_3.length})`,
                  },
                  {
                    id: 'day_5',
                    label: `Day 5 (${cadenceBuckets.day_5.length})`,
                  },
                  {
                    id: 'day_7',
                    label: `Day 7 (${cadenceBuckets.day_7.length})`,
                  },
                ] as const
              ).map((step) => (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => setCadenceFilter(step.id)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded cursor-pointer whitespace-nowrap shrink-0 ${
                    cadenceFilter === step.id
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-background border border-border text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {step.label}
                </button>
              ))}
            </div>
          </div>

          {visibleCadenceLeads.length === 0 ? (
            <div className="p-6 text-xs text-muted-foreground">
              No active leads currently assigned to this follow-up cadence step.
            </div>
          ) : (
            <div className="divide-y divide-border">
              {visibleCadenceLeads.map((lead) => {
                const cadence = lead.followUpCadence || 'day_1';
                const cMeta = CADENCE_META[cadence];
                return (
                  <div
                    key={lead.id}
                    className="p-4 sm:px-5 flex flex-col xl:flex-row xl:items-center justify-between gap-3 hover:bg-muted/30"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onSelectLead(lead.id)}
                          className="font-semibold text-sm text-foreground hover:text-primary hover:underline cursor-pointer text-left"
                        >
                          {lead.fullName}
                        </button>
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-semibold ${cMeta.badgeClass}`}
                        >
                          {cMeta.label}
                        </span>
                        <span className="text-xs text-muted-foreground tabular-nums">
                          {lead.phone} · {lead.planName}
                        </span>
                      </div>
                      <div className="text-xs text-muted-foreground tabular-nums">
                        Next Follow-up: {lead.nextFollowUp || 'Unscheduled'}
                        {lead.reminderTime ? ` at ${lead.reminderTime}` : ''}
                        {lead.lastFollowUpAt
                          ? ` · Last Follow-up: ${lead.lastFollowUpAt}`
                          : ''}
                        {lead.reminderNote ? ` · Note: ${lead.reminderNote}` : ''}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {canEdit &&
                        (['day_1', 'day_3', 'day_5', 'day_7'] as const).map(
                          (stepKey) => {
                            const meta = CADENCE_META[stepKey];
                            const isCurrent = cadence === stepKey;
                            return (
                              <button
                                key={stepKey}
                                type="button"
                                disabled={busyKey === `lead-${lead.id}`}
                                onClick={() =>
                                  void handleRunCadenceStep(
                                    lead,
                                    stepKey,
                                    meta.defaultDays
                                  )
                                }
                                className={`px-2.5 py-1.5 text-xs font-semibold rounded-md border cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                                  isCurrent
                                    ? 'bg-primary text-primary-foreground border-primary'
                                    : 'bg-background border-border text-foreground hover:border-primary/60 hover:text-primary'
                                }`}
                              >
                                {meta.label}
                              </button>
                            );
                          }
                        )}
                      {canEdit && (
                        <>
                          <button
                            type="button"
                            onClick={() => openScheduleOrEditModal(lead)}
                            aria-label={`Edit cadence for ${lead.fullName}`}
                            className="p-1.5 rounded-md border border-border bg-background text-primary hover:border-primary/60 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            disabled={busyKey === `clear-${lead.id}`}
                            onClick={() => void handleClearLeadReminder(lead)}
                            aria-label={`Clear reminder for ${lead.fullName}`}
                            className="p-1.5 rounded-md border border-border bg-background text-danger hover:border-danger/60 hover:bg-danger/5 disabled:opacity-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => onOpenWhatsAppForLead(lead)}
                        className="px-2.5 py-1.5 text-xs font-semibold rounded-md bg-whatsapp text-whatsapp-foreground hover:opacity-95 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        WhatsApp
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SECTION C: Birthday Reminders & Anniversary Reminders */}
      {showCelebrations && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Birthday Reminders */}
          <div className="bg-card border border-border rounded-lg p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
              <h3 className="font-heading text-base text-foreground flex items-center gap-2">
                <Cake className="w-4 h-4 text-accent" aria-hidden="true" />
                <span>Birthday Reminders</span>
              </h3>
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground tabular-nums">
                  {birthdayReminders.length} tracked
                </span>
                {canEdit && customers.length > 0 && (
                  <button
                    type="button"
                    onClick={() => openCelebrationEdit()}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded border border-border bg-background hover:border-primary/60 text-primary cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3 h-3" aria-hidden="true" />
                    <span>Add DOB</span>
                  </button>
                )}
              </div>
            </div>

            {birthdayReminders.length === 0 ? (
              <p className="text-xs text-muted-foreground py-2">
                No customer birth dates saved yet. Click &ldquo;Add DOB&rdquo;
                or update Customer Management to enable Birthday Reminders.
              </p>
            ) : (
              <div className="divide-y divide-border max-h-72 overflow-y-auto">
                {birthdayReminders.map(({ cust, daysUntil, yearsCount }) => {
                  const consentOk = cust.whatsappConsent !== false;
                  const waText = `Warm Birthday Wishes, ${cust.fullName}! Wishing you and your family health, joy, and financial security from REVINSURE Advisory Desk.`;
                  return (
                    <div
                      key={cust.id}
                      className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-foreground flex items-center gap-2">
                          <span className="truncate">{cust.fullName}</span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-semibold tabular-nums ${
                              daysUntil === 0
                                ? 'bg-primary text-primary-foreground'
                                : daysUntil <= 30
                                  ? 'bg-accent/10 text-accent'
                                  : 'bg-muted text-muted-foreground'
                            }`}
                          >
                            {daysUntil === 0
                              ? 'Today!'
                              : `In ${daysUntil}d`}
                          </span>
                        </div>
                        <div className="text-muted-foreground tabular-nums">
                          DOB: {cust.dateOfBirth} · Turning {yearsCount} ·{' '}
                          {cust.phone}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {consentOk ? (
                          <a
                            href={buildWhatsAppHref(
                              cust.whatsappNumber || cust.phone,
                              waText
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1 text-xs font-semibold rounded bg-whatsapp/10 border border-whatsapp/30 text-whatsapp hover:bg-whatsapp/15 whitespace-nowrap shrink-0"
                          >
                            Birthday Wish
                          </a>
                        ) : (
                          <span className="text-[11px] text-muted-foreground">
                            Opted out
                          </span>
                        )}
                        {canEdit && (
                          <>
                            <button
                              type="button"
                              onClick={() => openCelebrationEdit(cust)}
                              aria-label={`Edit birthday for ${cust.fullName}`}
                              className="p-1.5 rounded border border-border bg-background text-primary hover:border-primary/60 cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              disabled={
                                busyKey === `cel-${cust.id}-dateOfBirth`
                              }
                              onClick={() =>
                                void handleClearCelebrationField(
                                  cust,
                                  'dateOfBirth'
                                )
                              }
                              aria-label={`Remove birthday reminder for ${cust.fullName}`}
                              className="p-1.5 rounded border border-border bg-background text-danger hover:border-danger/60 hover:bg-danger/5 disabled:opacity-50 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" aria-hidden="true" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Anniversary Reminders */}
          <div className="bg-card border border-border rounded-lg p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
              <h3 className="font-heading text-base text-foreground flex items-center gap-2">
                <Heart className="w-4 h-4 text-primary" aria-hidden="true" />
                <span>Anniversary Reminders</span>
              </h3>
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground tabular-nums">
                  {anniversaryReminders.length} tracked
                </span>
                {canEdit && customers.length > 0 && (
                  <button
                    type="button"
                    onClick={() => openCelebrationEdit()}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded border border-border bg-background hover:border-primary/60 text-primary cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3 h-3" aria-hidden="true" />
                    <span>Add Anniversary</span>
                  </button>
                )}
              </div>
            </div>

            {anniversaryReminders.length === 0 ? (
              <p className="text-xs text-muted-foreground py-2">
                No customer anniversary dates saved yet. Click &ldquo;Add
                Anniversary&rdquo; to automate family protection wishes.
              </p>
            ) : (
              <div className="divide-y divide-border max-h-72 overflow-y-auto">
                {anniversaryReminders.map(({ cust, daysUntil, yearsCount }) => {
                  const consentOk = cust.whatsappConsent !== false;
                  const waText = `Happy Anniversary ${cust.fullName}! Wishing your family lifelong happiness, good health, and financial peace — REVINSURE Advisory Desk.`;
                  return (
                    <div
                      key={cust.id}
                      className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-foreground flex items-center gap-2">
                          <span className="truncate">{cust.fullName}</span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-semibold tabular-nums ${
                              daysUntil === 0
                                ? 'bg-primary text-primary-foreground'
                                : daysUntil <= 30
                                  ? 'bg-primary/10 text-primary'
                                  : 'bg-muted text-muted-foreground'
                            }`}
                          >
                            {daysUntil === 0
                              ? 'Today!'
                              : `In ${daysUntil}d`}
                          </span>
                        </div>
                        <div className="text-muted-foreground tabular-nums">
                          Anniversary: {cust.anniversaryDate} · {yearsCount} yrs ·{' '}
                          {cust.phone}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {consentOk ? (
                          <a
                            href={buildWhatsAppHref(
                              cust.whatsappNumber || cust.phone,
                              waText
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1 text-xs font-semibold rounded bg-whatsapp/10 border border-whatsapp/30 text-whatsapp hover:bg-whatsapp/15 whitespace-nowrap shrink-0"
                          >
                            Anniversary Wish
                          </a>
                        ) : (
                          <span className="text-[11px] text-muted-foreground">
                            Opted out
                          </span>
                        )}
                        {canEdit && (
                          <>
                            <button
                              type="button"
                              onClick={() => openCelebrationEdit(cust)}
                              aria-label={`Edit anniversary for ${cust.fullName}`}
                              className="p-1.5 rounded border border-border bg-background text-primary hover:border-primary/60 cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              disabled={
                                busyKey === `cel-${cust.id}-anniversaryDate`
                              }
                              onClick={() =>
                                void handleClearCelebrationField(
                                  cust,
                                  'anniversaryDate'
                                )
                              }
                              aria-label={`Remove anniversary reminder for ${cust.fullName}`}
                              className="p-1.5 rounded border border-border bg-background text-danger hover:border-danger/60 hover:bg-danger/5 disabled:opacity-50 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" aria-hidden="true" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION D: Premium Due Reminders & Policy Renewal Reminders */}
      {showPremiumRenewal && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Premium Due Reminders */}
          <div className="bg-card border border-border rounded-lg p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
              <h3 className="font-heading text-base text-foreground flex items-center gap-2">
                <IndianRupee
                  className="w-4 h-4 text-warning"
                  aria-hidden="true"
                />
                <span>Premium Due Reminders</span>
              </h3>
              <button
                type="button"
                onClick={onOpenPaymentsTab}
                className="text-xs font-semibold text-accent hover:underline cursor-pointer"
              >
                Open Payments Desk
              </button>
            </div>

            {premiumDuePolicies.length === 0 &&
            pendingPaymentRecords.length === 0 ? (
              <p className="text-xs text-muted-foreground py-2">
                No pending or upcoming (≤30 days) premium dues right now.
              </p>
            ) : (
              <div className="divide-y divide-border max-h-72 overflow-y-auto">
                {pendingPaymentRecords.map((pay) => (
                  <div
                    key={pay.id}
                    className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-foreground">
                        {pay.customerName} · {pay.policyNumber}
                        <span className="ml-2 px-1.5 py-0.5 rounded bg-danger/10 text-danger text-[10px] font-semibold">
                          {pay.status.toUpperCase()}
                        </span>
                      </div>
                      <div className="text-muted-foreground tabular-nums">
                        Receipt {pay.receiptNumber} · ₹
                        {pay.amount.toLocaleString('en-IN')} · Due {pay.dueDate}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <a
                        href={buildWhatsAppHref(
                          pay.phone,
                          `Namaste ${pay.customerName}, your premium payment of Rs. ${pay.amount.toLocaleString('en-IN')} for policy ${pay.policyNumber} (${pay.planName}) is due on ${pay.dueDate}. Reply for instant payment link.`
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1 text-xs font-semibold rounded bg-warning/10 border border-warning/30 text-warning hover:bg-warning/15 whitespace-nowrap"
                      >
                        Remind
                      </a>
                      {canEdit && (
                        <>
                          <button
                            type="button"
                            disabled={busyKey === `pay-${pay.id}`}
                            onClick={() => void handleMarkPaymentPaid(pay)}
                            className="px-2 py-1 text-xs font-semibold rounded bg-success text-success-foreground hover:opacity-95 cursor-pointer whitespace-nowrap"
                          >
                            Mark Paid
                          </button>
                          <button
                            type="button"
                            disabled={busyKey === `delpay-${pay.id}`}
                            onClick={() => void handleDeletePendingPayment(pay)}
                            aria-label={`Delete payment reminder ${pay.receiptNumber}`}
                            className="p-1.5 rounded border border-border bg-background text-danger hover:border-danger/60 hover:bg-danger/5 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" aria-hidden="true" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}

                {premiumDuePolicies.map((pol) => {
                  const daysLeft = getDaysBetween(todayStr, pol.nextDueDate);
                  const dueAmt =
                    (pol.pendingPaymentAmount || 0) > 0
                      ? Number(pol.pendingPaymentAmount)
                      : pol.annualPremium;
                  return (
                    <div
                      key={pol.id}
                      className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-foreground">
                          {pol.customerName} · {pol.policyNumber}
                        </div>
                        <div className="text-muted-foreground tabular-nums">
                          {pol.planName} · ₹{dueAmt.toLocaleString('en-IN')} ·
                          Due {pol.nextDueDate}
                          {daysLeft !== null &&
                            ` (${daysLeft < 0 ? `${Math.abs(daysLeft)}d overdue` : `${daysLeft}d left`})`}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <a
                          href={buildWhatsAppHref(
                            pol.phone,
                            `Namaste ${pol.customerName}, gentle premium due reminder for policy ${pol.policyNumber} (${pol.planName}) — Rs. ${dueAmt.toLocaleString('en-IN')} due on ${pol.nextDueDate}. Reply for instant payment link.`
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-1 text-xs font-semibold rounded bg-warning/10 border border-warning/30 text-warning hover:bg-warning/15 whitespace-nowrap"
                        >
                          Due Reminder
                        </a>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => openPolicyReminderEdit(pol)}
                            aria-label={`Edit premium due reminder for ${pol.policyNumber}`}
                            className="p-1.5 rounded border border-border bg-background text-primary hover:border-primary/60 cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Policy Renewal Reminders */}
          <div className="bg-card border border-border rounded-lg p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
              <h3 className="font-heading text-base text-foreground flex items-center gap-2">
                <RefreshCw
                  className="w-4 h-4 text-success"
                  aria-hidden="true"
                />
                <span>Policy Renewal Reminders</span>
              </h3>
              <button
                type="button"
                onClick={onOpenPoliciesTab}
                className="text-xs font-semibold text-accent hover:underline cursor-pointer"
              >
                Open Policy Register
              </button>
            </div>

            {renewalReminderPolicies.length === 0 ? (
              <p className="text-xs text-muted-foreground py-2">
                No policies in grace period, lapsed, or due for renewal within
                the next 45 days.
              </p>
            ) : (
              <div className="divide-y divide-border max-h-72 overflow-y-auto">
                {renewalReminderPolicies.map((pol) => (
                  <div
                    key={pol.id}
                    className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-foreground flex items-center gap-2">
                        <span className="truncate">
                          {pol.policyNumber} · {pol.customerName}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                            pol.status === 'lapsed'
                              ? 'bg-danger/10 text-danger'
                              : pol.status === 'grace_period'
                                ? 'bg-warning/10 text-warning'
                                : 'bg-success/10 text-success'
                          }`}
                        >
                          {POLICY_STATUS_LABELS[pol.status]}
                        </span>
                      </div>
                      <div className="text-muted-foreground tabular-nums">
                        {pol.insuranceCompany || 'Tata AIA Life Insurance'} ·
                        Renewal: {pol.nextDueDate} · ₹
                        {pol.annualPremium.toLocaleString('en-IN')}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <a
                        href={buildWhatsAppHref(
                          pol.phone,
                          `Namaste ${pol.customerName}, your policy ${pol.policyNumber} (${pol.planName}) is due for renewal on ${pol.nextDueDate}. Renew today to keep your protection & accrued bonuses active.`
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1 text-xs font-semibold rounded bg-whatsapp/10 border border-whatsapp/30 text-whatsapp hover:bg-whatsapp/15 whitespace-nowrap"
                      >
                        Renewal WA
                      </a>
                      {canEdit && (
                        <>
                          <button
                            type="button"
                            disabled={busyKey === `renew-${pol.id}`}
                            onClick={() => void handleQuickRenewPolicy(pol)}
                            className="px-2 py-1 text-xs font-semibold rounded bg-success text-success-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                          >
                            Renew
                          </button>
                          <button
                            type="button"
                            onClick={() => openPolicyReminderEdit(pol)}
                            aria-label={`Edit renewal reminder for ${pol.policyNumber}`}
                            className="p-1.5 rounded border border-border bg-background text-primary hover:border-primary/60 cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" aria-hidden="true" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION E: Maturity Reminders */}
      {showMaturity && (
        <div className="bg-card border border-border rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-border bg-muted/45 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-heading text-base text-foreground flex items-center gap-2">
              <CalendarClock
                className="w-4 h-4 text-success"
                aria-hidden="true"
              />
              <span>Maturity Reminders &amp; Benefit Payout Alerts</span>
            </h3>
            <span className="text-xs font-semibold text-success tabular-nums">
              {maturityReminderPolicies.length} policy maturity dates tracked
            </span>
          </div>

          {maturityReminderPolicies.length === 0 ? (
            <div className="p-6 text-xs text-muted-foreground">
              No policies with a Maturity Date recorded yet. Add Maturity Dates
              in Policy Management to automate payout and reinvestment
              reminders.
            </div>
          ) : (
            <div className="divide-y divide-border">
              {maturityReminderPolicies.map((pol) => {
                const daysToMat = getDaysBetween(
                  todayStr,
                  pol.maturityDate || ''
                );
                const isMaturingSoon =
                  daysToMat !== null && daysToMat <= 180;
                return (
                  <div
                    key={pol.id}
                    className="p-4 sm:px-5 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-muted/30"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-sm text-foreground tabular-nums">
                          {pol.policyNumber} · {pol.customerName}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-semibold tabular-nums ${
                            pol.status === 'matured'
                              ? 'bg-accent/10 text-accent'
                              : isMaturingSoon
                                ? 'bg-success/10 text-success'
                                : 'bg-muted text-muted-foreground'
                          }`}
                        >
                          {pol.status === 'matured'
                            ? 'Matured'
                            : daysToMat !== null && daysToMat <= 0
                              ? 'Maturity Reached'
                              : daysToMat !== null
                                ? `${daysToMat}d to Maturity`
                                : 'Tracked'}
                        </span>
                      </div>
                      <div className="text-xs text-muted-foreground tabular-nums">
                        {pol.insuranceCompany || 'Tata AIA Life Insurance'} ·{' '}
                        {pol.planName} · Cover ₹{pol.sumAssuredCrore} Cr ·
                        Maturity Date: {pol.maturityDate}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <a
                        href={buildWhatsAppHref(
                          pol.phone,
                          `Namaste ${pol.customerName}, your policy ${pol.policyNumber} (${pol.planName}) maturity date is ${pol.maturityDate}. Let's review your tax-free payout documentation and wealth reinvestment options.`
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1.5 text-xs font-semibold rounded-md bg-whatsapp/10 border border-whatsapp/30 text-whatsapp hover:bg-whatsapp/15 whitespace-nowrap shrink-0"
                      >
                        Maturity Wish / Alert
                      </a>
                      {canEdit && pol.status !== 'matured' && (
                        <button
                          type="button"
                          disabled={busyKey === `mat-${pol.id}`}
                          onClick={() => void handleMarkPolicyMatured(pol)}
                          className="px-2.5 py-1.5 text-xs font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                        >
                          Mark Matured
                        </button>
                      )}
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => openPolicyReminderEdit(pol)}
                          aria-label={`Edit maturity reminder for ${pol.policyNumber}`}
                          className="p-1.5 rounded-md border border-border bg-background text-primary hover:border-primary/60 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Modal 1: Schedule / Edit Day 1-7 Follow-up Reminder */}
      {isScheduleModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Schedule or Edit Follow-up Reminder"
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy/50 p-4"
        >
          <div className="w-full max-w-lg bg-card border border-border rounded-lg p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="font-heading text-lg text-foreground">
                {editingLead
                  ? `Edit Follow-up · ${editingLead.fullName}`
                  : 'Schedule Automated Follow-up Reminder'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setIsScheduleModalOpen(false);
                  setEditingLead(null);
                }}
                aria-label="Close modal"
                className="text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSaveLeadReminderModal} className="space-y-3">
              {!editingLead && (
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Select Active Lead *
                  </label>
                  <select
                    required
                    value={scheduleLeadId}
                    onChange={(e) => setScheduleLeadId(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                  >
                    {activeLeads.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.fullName} · {l.planName} ({STAGE_LABELS[l.stage]})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Follow-up Cadence Step
                  </label>
                  <select
                    value={formCadence}
                    onChange={(e) => {
                      const nextCad = e.target.value as FollowUpCadence;
                      setFormCadence(nextCad);
                      setFormNextDate(
                        addDaysToDateInput(CADENCE_META[nextCad].defaultDays)
                      );
                    }}
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                  >
                    {(Object.keys(CADENCE_META) as FollowUpCadence[]).map(
                      (k) => (
                        <option key={k} value={k}>
                          {CADENCE_META[k].label}
                        </option>
                      )
                    )}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Priority
                  </label>
                  <select
                    value={formPriority}
                    onChange={(e) =>
                      setFormPriority(e.target.value as LeadPriority)
                    }
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                  >
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Next Follow-up Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={formNextDate}
                    onChange={(e) => setFormNextDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Reminder Time
                  </label>
                  <input
                    type="time"
                    value={formReminderTime}
                    onChange={(e) => setFormReminderTime(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Reminder Note
                </label>
                <input
                  type="text"
                  maxLength={200}
                  value={formReminderNote}
                  onChange={(e) => setFormReminderNote(e.target.value)}
                  placeholder="Call back regarding illustration, KYC documents..."
                  className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={formReminderEnabled}
                  onChange={(e) => setFormReminderEnabled(e.target.checked)}
                  className="rounded accent-primary w-4 h-4"
                />
                <span>Enable timed desktop &amp; queue reminder</span>
              </label>

              <button
                type="submit"
                disabled={savingLeadReminder}
                className="w-full py-2.5 text-sm font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer"
              >
                {savingLeadReminder
                  ? 'Saving Reminder...'
                  : 'Save Follow-up Reminder'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal 2: Edit / Add Birthday & Anniversary Dates */}
      {isCelebrationModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Edit Birthday and Anniversary Reminders"
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy/50 p-4"
        >
          <div className="w-full max-w-md bg-card border border-border rounded-lg p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="font-heading text-lg text-foreground">
                Birthday &amp; Anniversary Reminder
              </h3>
              <button
                type="button"
                onClick={() => setIsCelebrationModalOpen(false)}
                aria-label="Close modal"
                className="text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSaveCelebration} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Customer *
                </label>
                <select
                  required
                  value={editingCustomerId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setEditingCustomerId(id);
                    const found = customers.find((c) => c.id === id);
                    setEditDob(found?.dateOfBirth || '');
                    setEditAnniversary(found?.anniversaryDate || '');
                  }}
                  className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                >
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.fullName} · {c.phone}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Date of Birth (Birthday Reminder)
                </label>
                <input
                  type="date"
                  value={editDob}
                  onChange={(e) => setEditDob(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Anniversary Date (Anniversary Reminder)
                </label>
                <input
                  type="date"
                  value={editAnniversary}
                  onChange={(e) => setEditAnniversary(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md tabular-nums"
                />
              </div>

              <button
                type="submit"
                disabled={savingCelebration}
                className="w-full py-2.5 text-sm font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer"
              >
                {savingCelebration ? 'Saving Dates...' : 'Save Reminder Dates'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal 3: Edit Policy Due / Renewal / Maturity Reminder */}
      {editingPolicyReminder && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Edit Policy Renewal and Maturity Reminder"
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy/50 p-4"
        >
          <div className="w-full max-w-md bg-card border border-border rounded-lg p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="font-heading text-lg text-foreground tabular-nums">
                Edit Reminder · {editingPolicyReminder.policyNumber}
              </h3>
              <button
                type="button"
                onClick={() => setEditingPolicyReminder(null)}
                aria-label="Close modal"
                className="text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSavePolicyReminder} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Next Renewal / Due Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={editPolicyNextDue}
                    onChange={(e) => setEditPolicyNextDue(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Pending Due (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={editPolicyPendingAmt}
                    onChange={(e) => setEditPolicyPendingAmt(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Maturity Date
                  </label>
                  <input
                    type="date"
                    value={editPolicyMaturity}
                    onChange={(e) => setEditPolicyMaturity(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Policy Status
                  </label>
                  <select
                    value={editPolicyStatus}
                    onChange={(e) =>
                      setEditPolicyStatus(e.target.value as PolicyStatus)
                    }
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                  >
                    {(Object.keys(POLICY_STATUS_LABELS) as PolicyStatus[]).map(
                      (st) => (
                        <option key={st} value={st}>
                          {POLICY_STATUS_LABELS[st]}
                        </option>
                      )
                    )}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Reminder / Servicing Notes
                </label>
                <input
                  type="text"
                  maxLength={500}
                  value={editPolicyNotes}
                  onChange={(e) => setEditPolicyNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                />
              </div>

              <button
                type="submit"
                disabled={savingPolicyReminder}
                className="w-full py-2.5 text-sm font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer"
              >
                {savingPolicyReminder
                  ? 'Saving...'
                  : 'Save Policy Reminder'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
