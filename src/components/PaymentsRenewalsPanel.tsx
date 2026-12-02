import { FormEvent, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  Download,
  Edit3,
  Plus,
  Printer,
  Receipt,
  Search,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import {
  addDaysToDateInput,
  createPolicyPaymentRecord,
  deletePolicyPaymentRecord,
  PaymentMode,
  PaymentRecordStatus,
  PolicyPaymentRecord,
  PolicyRecord,
  updatePolicyPaymentRecord,
} from '../services/crmService';

interface PaymentsRenewalsPanelProps {
  user: User;
  payments: PolicyPaymentRecord[];
  policies: PolicyRecord[];
  todayStr: string;
  isAdmin: boolean;
  canEdit: boolean;
  onNotify: (message: string) => void;
  onError: (message: string) => void;
  onAudit?: (action: string, entityName?: string, details?: string) => void;
}

const PAYMENT_MODES: PaymentMode[] = [
  'UPI',
  'NRE / NetBanking',
  'Card',
  'Auto-Debit / NACH',
  'Cheque',
];

export function PaymentsRenewalsPanel({
  user,
  payments,
  policies,
  todayStr,
  isAdmin,
  canEdit,
  onNotify,
  onError,
  onAudit,
}: PaymentsRenewalsPanelProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | PaymentRecordStatus>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPayment, setEditingPayment] = useState<PolicyPaymentRecord | null>(null);
  const [receiptModal, setReceiptModal] = useState<PolicyPaymentRecord | null>(null);

  // Form fields
  const [selectedPolicyId, setSelectedPolicyId] = useState('');
  const [receiptNumber, setReceiptNumber] = useState('');
  const [policyNumber, setPolicyNumber] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [insuranceCompany, setInsuranceCompany] = useState('Tata AIA Life Insurance');
  const [planName, setPlanName] = useState('');
  const [amount, setAmount] = useState('18000');
  const [dueDate, setDueDate] = useState(todayStr);
  const [paymentDate, setPaymentDate] = useState(todayStr);
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('UPI');
  const [status, setStatus] = useState<PaymentRecordStatus>('paid');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const in30Days = addDaysToDateInput(30);
  const in90Days = addDaysToDateInput(90);

  const stats = useMemo(() => {
    const paidTotal = payments
      .filter((p) => p.status === 'paid')
      .reduce((acc, p) => acc + (p.amount || 0), 0);
    const pendingPaymentsTotal = payments
      .filter((p) => p.status === 'pending')
      .reduce((acc, p) => acc + (p.amount || 0), 0);
    const overduePaymentsTotal = payments
      .filter((p) => p.status === 'overdue' || (p.status === 'pending' && p.dueDate < todayStr))
      .reduce((acc, p) => acc + (p.amount || 0), 0);
    const upcomingRenewals = policies.filter(
      (pol) => pol.status !== 'matured' && pol.nextDueDate <= in30Days
    );
    const lapseRiskPolicies = policies.filter(
      (pol) =>
        pol.status === 'grace_period' ||
        pol.status === 'lapsed' ||
        (pol.status === 'active' && pol.nextDueDate < todayStr)
    );
    const maturityQueue = policies.filter(
      (pol) =>
        pol.status === 'matured' ||
        (pol.maturityDate && pol.maturityDate <= in90Days)
    );
    return {
      paidTotal,
      pendingPaymentsTotal,
      overduePaymentsTotal,
      upcomingRenewals,
      lapseRiskPolicies,
      maturityQueue,
    };
  }, [payments, policies, todayStr, in30Days, in90Days]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return payments.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (!q) return true;
      return (
        p.receiptNumber.toLowerCase().includes(q) ||
        p.customerName.toLowerCase().includes(q) ||
        p.policyNumber.toLowerCase().includes(q) ||
        p.planName.toLowerCase().includes(q) ||
        p.paymentMode.toLowerCase().includes(q)
      );
    });
  }, [payments, searchQuery, statusFilter]);

  const openCreateFromPolicy = (pol?: PolicyRecord) => {
    setEditingPayment(null);
    const rand = Math.floor(1000 + Math.random() * 9000);
    setReceiptNumber(`REV-RCP-${new Date().getFullYear()}-${rand}`);
    if (pol) {
      setSelectedPolicyId(pol.id);
      setPolicyNumber(pol.policyNumber);
      setCustomerName(pol.customerName);
      setPhone(pol.phone);
      setInsuranceCompany(pol.insuranceCompany || 'Tata AIA Life Insurance');
      setPlanName(pol.planName);
      setAmount(String(pol.pendingPaymentAmount || pol.annualPremium));
      setDueDate(pol.nextDueDate || todayStr);
      setStatus(pol.nextDueDate < todayStr ? 'overdue' : 'paid');
    } else {
      setSelectedPolicyId('');
      setPolicyNumber('');
      setCustomerName('');
      setPhone('');
      setInsuranceCompany('Tata AIA Life Insurance');
      setPlanName('Sampoorna Raksha Supreme');
      setAmount('18000');
      setDueDate(todayStr);
      setStatus('paid');
    }
    setPaymentDate(todayStr);
    setPaymentMode('UPI');
    setNotes('');
    setModalOpen(true);
  };

  const openEditModal = (p: PolicyPaymentRecord) => {
    setEditingPayment(p);
    setSelectedPolicyId(p.policyId || '');
    setReceiptNumber(p.receiptNumber);
    setPolicyNumber(p.policyNumber);
    setCustomerName(p.customerName);
    setPhone(p.phone);
    setInsuranceCompany(p.insuranceCompany || 'Tata AIA Life Insurance');
    setPlanName(p.planName);
    setAmount(String(p.amount));
    setDueDate(p.dueDate);
    setPaymentDate(p.paymentDate || '');
    setPaymentMode(p.paymentMode);
    setStatus(p.status);
    setNotes(p.notes || '');
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    setSaving(true);
    onError('');
    try {
      if (editingPayment) {
        await updatePolicyPaymentRecord(
          editingPayment,
          {
            receiptNumber,
            customerName,
            planName,
            amount: Number(amount),
            dueDate,
            paymentDate: status === 'paid' ? paymentDate || todayStr : paymentDate,
            paymentMode,
            status,
            notes,
          },
          isAdmin
        );
        onAudit?.('Update Payment', receiptNumber, `Updated status to ${status}`);
        onNotify(`Updated payment receipt ${receiptNumber}.`);
      } else {
        await createPolicyPaymentRecord(user, {
          receiptNumber,
          policyId: selectedPolicyId || undefined,
          policyNumber,
          customerName,
          phone,
          insuranceCompany,
          planName,
          amount: Number(amount),
          dueDate,
          paymentDate: status === 'paid' ? paymentDate || todayStr : undefined,
          paymentMode,
          status,
          notes,
        });
        onAudit?.(
          'Record Payment',
          receiptNumber,
          `₹${Number(amount).toLocaleString('en-IN')} (${status})`
        );
        onNotify(`Saved payment record ${receiptNumber} for ${customerName}.`);
      }
      setModalOpen(false);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Unable to save payment record.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (p: PolicyPaymentRecord) => {
    if (!isAdmin && p.assignedToUid !== user.uid && p.createdByUid !== user.uid) {
      onError('Only an admin or assigned advisor can delete this payment record.');
      return;
    }
    setDeletingId(p.id);
    onError('');
    try {
      await deletePolicyPaymentRecord(p.id);
      if (receiptModal?.id === p.id) setReceiptModal(null);
      onAudit?.('Delete Payment', p.receiptNumber, 'Deleted payment record');
      onNotify(`Deleted payment record ${p.receiptNumber}.`);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Unable to delete payment record.');
    } finally {
      setDeletingId(null);
    }
  };

  const downloadReceiptTxt = (p: PolicyPaymentRecord) => {
    const body = [
      'REVINSURE INSURANCE ADVISORY — PREMIUM PAYMENT RECEIPT',
      '======================================================',
      `Receipt Number   : ${p.receiptNumber}`,
      `Policy Number    : ${p.policyNumber}`,
      `Customer Name    : ${p.customerName}`,
      `Phone            : ${p.phone}`,
      `Insurance Company: ${p.insuranceCompany || 'Tata AIA Life Insurance'}`,
      `Plan Name        : ${p.planName}`,
      `Amount           : INR ${p.amount.toLocaleString('en-IN')}`,
      `Payment Mode     : ${p.paymentMode}`,
      `Due Date         : ${p.dueDate}`,
      `Payment Date     : ${p.paymentDate || 'Pending'}`,
      `Status           : ${p.status.toUpperCase()}`,
      `Notes            : ${p.notes || '—'}`,
      '======================================================',
      'Generated via REVINSURE Advisor CRM · www.revinsure.co.in',
    ].join('\n');
    const blob = new Blob([body], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${p.receiptNumber}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="space-y-6">
      {/* Executive Header */}
      <div className="bg-card border border-border rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-heading text-lg text-foreground flex items-center gap-2">
            <Wallet className="w-5 h-5 text-primary" aria-hidden="true" />
            <span>Payments, Receipts &amp; Renewal Management</span>
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Track premium collections, overdue dues, printable receipts, policy lapse risks &amp;
            maturity schedules.
          </p>
        </div>
        <button
          type="button"
          disabled={!canEdit}
          onClick={() => openCreateFromPolicy()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Record Premium Payment</span>
        </button>
      </div>

      {/* 4 Executive KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-card border border-border rounded-lg p-4">
          <div className="text-xs font-semibold text-success">Premium Collected</div>
          <div className="text-2xl font-heading text-foreground mt-1 tabular-nums">
            ₹{stats.paidTotal.toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-muted-foreground mt-0.5 tabular-nums">
            {payments.filter((p) => p.status === 'paid').length} paid receipts
          </div>
        </div>
        <div className="bg-card border border-border rounded-lg p-4">
          <div className="text-xs font-semibold text-warning">Upcoming &amp; Pending Due</div>
          <div className="text-2xl font-heading text-foreground mt-1 tabular-nums">
            ₹{stats.pendingPaymentsTotal.toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-muted-foreground mt-0.5 tabular-nums">
            {stats.upcomingRenewals.length} policies due in 30d
          </div>
        </div>
        <div className="bg-card border border-border rounded-lg p-4">
          <div className="text-xs font-semibold text-danger flex items-center gap-1">
            <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Overdue &amp; Lapse Risk</span>
          </div>
          <div className="text-2xl font-heading text-foreground mt-1 tabular-nums">
            ₹{stats.overduePaymentsTotal.toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-muted-foreground mt-0.5 tabular-nums">
            {stats.lapseRiskPolicies.length} policy lapse alert(s)
          </div>
        </div>
        <div className="bg-card border border-border rounded-lg p-4">
          <div className="text-xs font-semibold text-accent flex items-center gap-1">
            <CalendarClock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Maturity Tracking (90d)</span>
          </div>
          <div className="text-2xl font-heading text-foreground mt-1 tabular-nums">
            {stats.maturityQueue.length}
          </div>
          <div className="text-[11px] text-muted-foreground mt-0.5">
            Payout &amp; reinvestment check-ins
          </div>
        </div>
      </div>

      {/* Policy Lapse & Upcoming Renewals Quick Action Queue */}
      {(stats.lapseRiskPolicies.length > 0 || stats.upcomingRenewals.length > 0) && (
        <div className="bg-card border border-warning/30 rounded-lg overflow-hidden">
          <div className="px-5 py-3 bg-warning/5 border-b border-warning/25 flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold text-foreground uppercase tracking-wide">
              Upcoming Renewals &amp; Lapse Risk Alerts ({stats.upcomingRenewals.length})
            </h3>
            <span className="text-[11px] text-warning font-medium">
              Click Record Payment to generate instant receipt
            </span>
          </div>
          <div className="divide-y divide-border">
            {stats.upcomingRenewals.slice(0, 5).map((pol) => {
              const overdue = pol.nextDueDate < todayStr || pol.status === 'lapsed';
              return (
                <div
                  key={pol.id}
                  className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <div className="font-bold text-foreground">
                      {pol.customerName}{' '}
                      <span className="font-normal text-muted-foreground">
                        · {pol.policyNumber} · {pol.planName}
                      </span>
                    </div>
                    <div className="text-muted-foreground tabular-nums mt-0.5">
                      Due: <strong className={overdue ? 'text-danger' : 'text-warning'}>{pol.nextDueDate}</strong> ·
                      Premium ₹{(pol.pendingPaymentAmount || pol.annualPremium).toLocaleString('en-IN')} ·{' '}
                      <span className="uppercase font-semibold">{pol.status.replace('_', ' ')}</span>
                    </div>
                  </div>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => openCreateFromPolicy(pol)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-semibold rounded-md bg-success text-success-foreground hover:opacity-95 cursor-pointer whitespace-nowrap"
                    >
                      <CreditCard className="w-3 h-3" aria-hidden="true" />
                      <span>Collect &amp; Issue Receipt</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Search & Status Filters */}
      <div className="bg-card border border-border rounded-lg p-4 flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[220px]">
          <Search
            className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by receipt #, policy #, customer name, plan or mode..."
            aria-label="Search payments"
            className="w-full pl-9 pr-3 py-2 text-sm bg-background border border-border rounded-md"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'all', label: 'All Payments' },
              { id: 'paid', label: 'Paid' },
              { id: 'pending', label: 'Upcoming / Pending' },
              { id: 'overdue', label: 'Overdue' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                statusFilter === tab.id
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-muted text-muted-foreground hover:text-foreground'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Payments History Table */}
      {filtered.length === 0 ? (
        <div className="bg-card border border-border rounded-lg p-8 text-center space-y-3">
          <h3 className="font-heading text-base text-foreground">
            {payments.length === 0
              ? 'No Payment Records Logged Yet'
              : 'No Payments Match Selected Filter'}
          </h3>
          <p className="text-xs text-muted-foreground max-w-md mx-auto">
            Log premium collections, generate printable payment receipts, and monitor overdue
            installments across all insurers.
          </p>
          {canEdit && (
            <button
              type="button"
              onClick={() => openCreateFromPolicy()}
              className="px-4 py-2 text-xs font-semibold rounded-md bg-primary text-primary-foreground cursor-pointer"
            >
              Record First Payment
            </button>
          )}
        </div>
      ) : (
        <div className="bg-card border border-border rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-muted border-b border-border text-xs font-semibold text-muted-foreground">
                  <th className="py-3 px-4">Receipt &amp; Policy</th>
                  <th className="py-3 px-4">Customer &amp; Insurer</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4">Mode &amp; Dates</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border text-xs">
                {filtered.map((p) => {
                  const statusStyle =
                    p.status === 'paid'
                      ? 'bg-success/10 text-success border-success/20'
                      : p.status === 'overdue'
                        ? 'bg-danger/10 text-danger border-danger/20'
                        : 'bg-warning/10 text-warning border-warning/20';
                  return (
                    <tr key={p.id} className="hover:bg-muted/30">
                      <td className="py-3 px-4">
                        <div className="font-bold text-foreground tabular-nums">
                          {p.receiptNumber}
                        </div>
                        <div className="text-muted-foreground tabular-nums">
                          Policy: {p.policyNumber}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-foreground">{p.customerName}</div>
                        <div className="text-muted-foreground">
                          {p.planName} · {p.insuranceCompany || 'Tata AIA'}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-foreground tabular-nums whitespace-nowrap">
                        ₹{p.amount.toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 px-4 tabular-nums">
                        <div className="font-medium text-accent">{p.paymentMode}</div>
                        <div className="text-muted-foreground">
                          Due: {p.dueDate}
                          {p.paymentDate ? ` · Paid: ${p.paymentDate}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-md font-semibold uppercase border ${statusStyle}`}
                        >
                          {p.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          onClick={() => setReceiptModal(p)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-md bg-background text-foreground border border-border hover:border-accent cursor-pointer"
                        >
                          <Receipt className="w-3 h-3 text-accent" aria-hidden="true" />
                          <span>Receipt</span>
                        </button>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => openEditModal(p)}
                            aria-label={`Edit receipt ${p.receiptNumber}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-md bg-background text-primary border border-border hover:border-primary/60 cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3" aria-hidden="true" />
                            <span>Edit</span>
                          </button>
                        )}
                        {(isAdmin ||
                          p.assignedToUid === user.uid ||
                          p.createdByUid === user.uid) && (
                          <button
                            type="button"
                            disabled={deletingId === p.id}
                            onClick={() => void handleDelete(p)}
                            aria-label={`Delete receipt ${p.receiptNumber}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-md bg-background text-danger border border-border hover:border-danger/60 hover:bg-danger/5 disabled:opacity-50 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" aria-hidden="true" />
                            <span>Delete</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Record / Edit Payment Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editingPayment ? 'Edit Payment Record' : 'Record Premium Payment'}
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy/60 p-4"
        >
          <div className="bg-card border border-border rounded-lg max-w-lg w-full p-6 shadow-xl max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="font-heading text-lg text-foreground">
                {editingPayment
                  ? `Edit Payment ${editingPayment.receiptNumber}`
                  : 'Record Premium Payment'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close payment modal"
                className="w-8 h-8 rounded-md border border-border flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3 text-xs">
              {!editingPayment && policies.length > 0 && (
                <div>
                  <label className="block font-semibold mb-1">Link to Issued Policy</label>
                  <select
                    value={selectedPolicyId}
                    onChange={(e) => {
                      const pol = policies.find((p) => p.id === e.target.value);
                      setSelectedPolicyId(e.target.value);
                      if (pol) {
                        setPolicyNumber(pol.policyNumber);
                        setCustomerName(pol.customerName);
                        setPhone(pol.phone);
                        setInsuranceCompany(pol.insuranceCompany || 'Tata AIA Life Insurance');
                        setPlanName(pol.planName);
                        setAmount(String(pol.pendingPaymentAmount || pol.annualPremium));
                        setDueDate(pol.nextDueDate || todayStr);
                      }
                    }}
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                  >
                    <option value="">-- Enter Manually or Select Policy --</option>
                    {policies.map((pol) => (
                      <option key={pol.id} value={pol.id}>
                        {pol.policyNumber} · {pol.customerName} (₹
                        {pol.annualPremium.toLocaleString('en-IN')})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Receipt Number *</label>
                  <input
                    type="text"
                    required
                    disabled={Boolean(editingPayment && !isAdmin)}
                    value={receiptNumber}
                    onChange={(e) => setReceiptNumber(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md tabular-nums disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Policy Number *</label>
                  <input
                    type="text"
                    required
                    disabled={Boolean(editingPayment)}
                    value={policyNumber}
                    onChange={(e) => setPolicyNumber(e.target.value)}
                    placeholder="TAL-2026-8812"
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md tabular-nums disabled:opacity-60"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Customer Name *</label>
                  <input
                    type="text"
                    required
                    disabled={Boolean(editingPayment && !isAdmin)}
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Phone *</label>
                  <input
                    type="tel"
                    required
                    disabled={Boolean(editingPayment)}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md tabular-nums disabled:opacity-60"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Insurance Company</label>
                  <input
                    type="text"
                    disabled={Boolean(editingPayment)}
                    value={insuranceCompany}
                    onChange={(e) => setInsuranceCompany(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Plan Name *</label>
                  <input
                    type="text"
                    required
                    disabled={Boolean(editingPayment && !isAdmin)}
                    value={planName}
                    onChange={(e) => setPlanName(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md disabled:opacity-60"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Amount (₹) *</label>
                  <input
                    type="number"
                    required
                    min={100}
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Payment Mode</label>
                  <select
                    value={paymentMode}
                    onChange={(e) => setPaymentMode(e.target.value as PaymentMode)}
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                  >
                    {PAYMENT_MODES.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Status</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as PaymentRecordStatus)}
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                  >
                    <option value="paid">Paid</option>
                    <option value="pending">Pending</option>
                    <option value="overdue">Overdue</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Due Date</label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Paid Date</label>
                  <input
                    type="date"
                    value={paymentDate}
                    onChange={(e) => setPaymentDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Transaction / Reference Notes</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="UTR / NRE Ref / Mandate ID..."
                  className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold rounded-md border border-border bg-background cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  <span>{saving ? 'Saving...' : editingPayment ? 'Update Payment' : 'Save Receipt'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Receipt Modal */}
      {receiptModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Receipt ${receiptModal.receiptNumber}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy/60 p-4"
        >
          <div className="bg-card border border-border rounded-lg max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-start justify-between border-b border-border pb-3">
              <div>
                <div className="text-[11px] font-bold text-primary uppercase">
                  REVINSURE Official Receipt
                </div>
                <h3 className="font-heading text-lg text-foreground tabular-nums">
                  {receiptModal.receiptNumber}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setReceiptModal(null)}
                aria-label="Close receipt modal"
                className="w-8 h-8 rounded-md border border-border flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="bg-muted/45 border border-border rounded-md p-4 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Customer:</span>
                <span className="font-bold text-foreground">{receiptModal.customerName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Policy Number:</span>
                <span className="font-semibold tabular-nums">{receiptModal.policyNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Plan &amp; Insurer:</span>
                <span className="font-semibold text-right">
                  {receiptModal.planName} ({receiptModal.insuranceCompany || 'Tata AIA'})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Amount Paid:</span>
                <span className="font-bold text-success text-sm tabular-nums">
                  ₹{receiptModal.amount.toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Mode / Status:</span>
                <span className="font-semibold uppercase">
                  {receiptModal.paymentMode} · {receiptModal.status}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Paid Date / Due Date:</span>
                <span className="tabular-nums">
                  {receiptModal.paymentDate || 'Pending'} / {receiptModal.dueDate}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => downloadReceiptTxt(receiptModal)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md border border-border bg-background text-foreground cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Download Receipt</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Print Receipt PDF</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
