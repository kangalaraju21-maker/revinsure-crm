import { FormEvent, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Briefcase,
  Cake,
  CheckCircle2,
  Edit3,
  FileText,
  Heart,
  MapPin,
  MessageSquare,
  Phone,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  AdvisorProfileRecord,
  createCustomerRecord,
  CrmFileRecord,
  CustomerGender,
  CustomerRecord,
  deleteCustomerRecord,
  LeadRecord,
  PolicyRecord,
  updateCustomerRecord,
} from '../services/crmService';

interface CustomersDirectoryPanelProps {
  user: User;
  customers: CustomerRecord[];
  leads: LeadRecord[];
  policies: PolicyRecord[];
  files: CrmFileRecord[];
  advisors: AdvisorProfileRecord[];
  todayStr: string;
  isAdmin: boolean;
  canEdit: boolean;
  onSelectLead: (leadId: string) => void;
  onCreateLeadForCustomer?: (customer: CustomerRecord) => void;
  onNotify: (message: string) => void;
  onError: (message: string) => void;
  onAudit?: (action: string, entityName?: string, details?: string) => void;
}

function daysUntilAnnualDate(dateStr: string | undefined, todayStr: string): number | null {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const [, mm, dd] = dateStr.split('-').map(Number);
  if (!mm || !dd) return null;
  const today = new Date(`${todayStr}T00:00:00`);
  const year = today.getFullYear();
  let next = new Date(year, mm - 1, dd);
  if (next.getTime() < today.getTime()) {
    next = new Date(year + 1, mm - 1, dd);
  }
  return Math.round((next.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

function computeAgeFromDob(dob: string): number | undefined {
  if (!dob || !/^\d{4}-\d{2}-\d{2}$/.test(dob)) return undefined;
  const birth = new Date(`${dob}T00:00:00`);
  const now = new Date();
  let age = now.getFullYear() - birth.getFullYear();
  const m = now.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) {
    age -= 1;
  }
  return age >= 0 && age <= 110 ? age : undefined;
}

export function CustomersDirectoryPanel({
  user,
  customers,
  leads,
  policies,
  files,
  advisors,
  todayStr,
  isAdmin,
  canEdit,
  onSelectLead,
  onCreateLeadForCustomer,
  onNotify,
  onError,
  onAudit,
}: CustomersDirectoryPanelProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [cityFilter, setCityFilter] = useState('all');
  const [consentFilter, setConsentFilter] = useState<'all' | 'opted_in' | 'opted_out'>('all');

  // Add/Edit Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<CustomerRecord | null>(null);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [email, setEmail] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [anniversaryDate, setAnniversaryDate] = useState('');
  const [age, setAge] = useState('');
  const [gender, setGender] = useState<CustomerGender>('Male');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [occupation, setOccupation] = useState('');
  const [annualIncome, setAnnualIncome] = useState('');
  const [familyDetails, setFamilyDetails] = useState('');
  const [nomineeName, setNomineeName] = useState('');
  const [nomineeRelation, setNomineeRelation] = useState('');
  const [previousPoliciesSummary, setPreviousPoliciesSummary] = useState('');
  const [whatsappConsent, setWhatsappConsent] = useState(true);
  const [notes, setNotes] = useState('');
  const [assigneeUid, setAssigneeUid] = useState('');
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [selectedDetailId, setSelectedDetailId] = useState<string | null>(null);

  const cities = useMemo(() => {
    const set = new Set<string>();
    for (const c of customers) {
      if (c.city?.trim()) set.add(c.city.trim());
    }
    return Array.from(set).sort();
  }, [customers]);

  const enrichedCustomers = useMemo(() => {
    return customers.map((cust) => {
      const phoneDigits = (cust.phone || '').replace(/\D/g, '').slice(-10);
      const custEmail = (cust.email || '').trim().toLowerCase();
      const custName = cust.fullName.trim().toLowerCase();

      const linkedLeads = leads.filter(
        (l) =>
          (phoneDigits.length >= 8 && (l.phone || '').replace(/\D/g, '').slice(-10) === phoneDigits) ||
          (custEmail && (l.email || '').trim().toLowerCase() === custEmail) ||
          l.fullName.trim().toLowerCase() === custName
      );

      const linkedPolicies = policies.filter(
        (p) =>
          (phoneDigits.length >= 8 && (p.phone || '').replace(/\D/g, '').slice(-10) === phoneDigits) ||
          (custEmail && (p.email || '').trim().toLowerCase() === custEmail) ||
          p.customerName.trim().toLowerCase() === custName
      );

      const linkedLeadIds = new Set(linkedLeads.map((l) => l.id));
      const linkedFiles = files.filter(
        (f) =>
          (f.leadId && linkedLeadIds.has(f.leadId)) ||
          (f.leadName && f.leadName.trim().toLowerCase() === custName)
      );

      const bdayDays = daysUntilAnnualDate(cust.dateOfBirth, todayStr);
      const annivDays = daysUntilAnnualDate(cust.anniversaryDate, todayStr);

      return {
        customer: cust,
        linkedLeads,
        linkedPolicies,
        linkedFiles,
        bdayDays,
        annivDays,
      };
    });
  }, [customers, leads, policies, files, todayStr]);

  const stats = useMemo(() => {
    const total = customers.length;
    const upcomingBirthdays = enrichedCustomers.filter(
      (e) => e.bdayDays !== null && e.bdayDays <= 30
    ).length;
    const upcomingAnniversaries = enrichedCustomers.filter(
      (e) => e.annivDays !== null && e.annivDays <= 30
    ).length;
    const optedInCount = customers.filter((c) => c.whatsappConsent !== false).length;
    const consentPct = total > 0 ? Math.round((optedInCount / total) * 100) : 100;
    return { total, upcomingBirthdays, upcomingAnniversaries, consentPct };
  }, [customers, enrichedCustomers]);

  const celebrationAlerts = useMemo(() => {
    const list: Array<{
      id: string;
      name: string;
      phone: string;
      type: 'Birthday' | 'Anniversary';
      daysAway: number;
      dateStr: string;
    }> = [];
    for (const item of enrichedCustomers) {
      if (item.bdayDays !== null && item.bdayDays <= 30) {
        list.push({
          id: `${item.customer.id}-bday`,
          name: item.customer.fullName,
          phone: item.customer.whatsappNumber || item.customer.phone,
          type: 'Birthday',
          daysAway: item.bdayDays,
          dateStr: item.customer.dateOfBirth || '',
        });
      }
      if (item.annivDays !== null && item.annivDays <= 30) {
        list.push({
          id: `${item.customer.id}-anniv`,
          name: item.customer.fullName,
          phone: item.customer.whatsappNumber || item.customer.phone,
          type: 'Anniversary',
          daysAway: item.annivDays,
          dateStr: item.customer.anniversaryDate || '',
        });
      }
    }
    return list.sort((a, b) => a.daysAway - b.daysAway);
  }, [enrichedCustomers]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedCustomers.filter(({ customer }) => {
      if (cityFilter !== 'all' && (customer.city || '').trim() !== cityFilter) {
        return false;
      }
      if (consentFilter === 'opted_in' && customer.whatsappConsent === false) {
        return false;
      }
      if (consentFilter === 'opted_out' && customer.whatsappConsent !== false) {
        return false;
      }
      if (!q) return true;
      return (
        customer.fullName.toLowerCase().includes(q) ||
        customer.phone.toLowerCase().includes(q) ||
        (customer.whatsappNumber || '').toLowerCase().includes(q) ||
        customer.email.toLowerCase().includes(q) ||
        (customer.city || '').toLowerCase().includes(q) ||
        (customer.occupation || '').toLowerCase().includes(q) ||
        (customer.nomineeName || '').toLowerCase().includes(q)
      );
    });
  }, [enrichedCustomers, searchQuery, cityFilter, consentFilter]);

  const openCreateModal = () => {
    setEditingCustomer(null);
    setFullName('');
    setPhone('');
    setWhatsappNumber('');
    setEmail('');
    setDateOfBirth('');
    setAnniversaryDate('');
    setAge('');
    setGender('Male');
    setAddress('');
    setCity('');
    setOccupation('');
    setAnnualIncome('');
    setFamilyDetails('');
    setNomineeName('');
    setNomineeRelation('');
    setPreviousPoliciesSummary('');
    setWhatsappConsent(true);
    setNotes('');
    setAssigneeUid('');
    setModalOpen(true);
  };

  const openEditModal = (c: CustomerRecord) => {
    setEditingCustomer(c);
    setFullName(c.fullName);
    setPhone(c.phone);
    setWhatsappNumber(c.whatsappNumber || '');
    setEmail(c.email);
    setDateOfBirth(c.dateOfBirth || '');
    setAnniversaryDate(c.anniversaryDate || '');
    setAge(c.age !== undefined ? String(c.age) : '');
    setGender(c.gender || 'Male');
    setAddress(c.address || '');
    setCity(c.city || '');
    setOccupation(c.occupation || '');
    setAnnualIncome(c.annualIncome !== undefined ? String(c.annualIncome) : '');
    setFamilyDetails(c.familyDetails || '');
    setNomineeName(c.nomineeName || '');
    setNomineeRelation(c.nomineeRelation || '');
    setPreviousPoliciesSummary(c.previousPoliciesSummary || '');
    setWhatsappConsent(c.whatsappConsent !== false);
    setNotes(c.notes || '');
    setAssigneeUid(c.assignedToUid);
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    setSaving(true);
    onError('');
    try {
      const parsedAge =
        age.trim() !== '' ? Number(age) : computeAgeFromDob(dateOfBirth);
      const parsedIncome =
        annualIncome.trim() !== '' ? Number(annualIncome) : undefined;
      const assignedAdv = advisors.find((a) => a.uid === assigneeUid);

      if (editingCustomer) {
        await updateCustomerRecord(
          editingCustomer,
          {
            fullName,
            phone,
            whatsappNumber,
            email,
            dateOfBirth,
            anniversaryDate,
            age: parsedAge,
            gender,
            address,
            city,
            occupation,
            annualIncome: parsedIncome,
            familyDetails,
            nomineeName,
            nomineeRelation,
            previousPoliciesSummary,
            whatsappConsent,
            notes,
            assignedToUid: assignedAdv?.uid,
            assignedToName: assignedAdv?.displayName,
          },
          isAdmin
        );
        onAudit?.('Update Customer', fullName, 'Updated profile & KYC details');
        onNotify(`Updated customer profile for ${fullName}.`);
      } else {
        await createCustomerRecord(user, {
          fullName,
          phone,
          whatsappNumber,
          email,
          dateOfBirth,
          anniversaryDate,
          age: parsedAge,
          gender,
          address,
          city,
          occupation,
          annualIncome: parsedIncome,
          familyDetails,
          nomineeName,
          nomineeRelation,
          previousPoliciesSummary,
          whatsappConsent,
          notes,
          assignedToUid: assignedAdv?.uid || user.uid,
          assignedToName:
            assignedAdv?.displayName ||
            user.displayName ||
            user.email?.split('@')[0] ||
            'Advisor',
        });
        onAudit?.('Create Customer', fullName, 'Added customer record');
        onNotify(`Added customer ${fullName} to CRM directory.`);
      }
      setModalOpen(false);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Unable to save customer.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (customer: CustomerRecord) => {
    if (!isAdmin && customer.assignedToUid !== user.uid && customer.createdByUid !== user.uid) {
      onError('Only an admin or assigned advisor can delete this customer record.');
      return;
    }
    setDeletingId(customer.id);
    onError('');
    try {
      await deleteCustomerRecord(customer.id);
      if (selectedDetailId === customer.id) setSelectedDetailId(null);
      onAudit?.('Delete Customer', customer.fullName, 'Deleted customer profile');
      onNotify(`Deleted customer ${customer.fullName}.`);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Unable to delete customer.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleImportLeadsAsCustomers = async () => {
    if (!canEdit || leads.length === 0) return;
    const existingPhones = new Set(
      customers.map((c) => (c.phone || '').replace(/\D/g, '').slice(-10))
    );
    const existingEmails = new Set(
      customers.map((c) => (c.email || '').trim().toLowerCase())
    );
    const candidates = leads.filter((l) => {
      const ph = (l.phone || '').replace(/\D/g, '').slice(-10);
      const em = (l.email || '').trim().toLowerCase();
      return !existingPhones.has(ph) && !existingEmails.has(em);
    });
    if (candidates.length === 0) {
      onNotify('All pipeline leads are already synced into the Customer Directory.');
      return;
    }
    setSaving(true);
    try {
      let added = 0;
      for (const lead of candidates.slice(0, 10)) {
        await createCustomerRecord(user, {
          fullName: lead.fullName,
          phone: lead.phone,
          whatsappNumber: lead.whatsappNumber || lead.phone,
          email: lead.email,
          age: lead.age,
          whatsappConsent: lead.whatsappConsent ?? true,
          previousPoliciesSummary: `${lead.planName} (Lead stage: ${lead.stage})`,
          notes: lead.notesSummary || `Imported from lead (${lead.source})`,
          assignedToUid: lead.assignedToUid,
          assignedToName: lead.assignedToName,
        });
        added += 1;
      }
      onAudit?.('Sync Customers', `${added} profiles`, 'Synced leads into directory');
      onNotify(`Synced ${added} lead profile(s) into Customer Management.`);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Unable to sync leads.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Executive Header Banner */}
      <div className="bg-card border border-border rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-heading text-lg text-foreground flex items-center gap-2">
            <Users className="w-5 h-5 text-primary" aria-hidden="true" />
            <span>360° Customer Management Directory</span>
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Family &amp; nominee profiles, DOB &amp; anniversary milestones, annual income,
            linked documents, prior policies &amp; communication history.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {leads.length > 0 && canEdit && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleImportLeadsAsCustomers()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md border border-border bg-background text-foreground hover:border-accent cursor-pointer whitespace-nowrap shrink-0"
            >
              <UserCheck className="w-3.5 h-3.5 text-accent" aria-hidden="true" />
              <span>Sync from Pipeline Leads</span>
            </button>
          )}
          <button
            type="button"
            disabled={!canEdit}
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Add Customer</span>
          </button>
        </div>
      </div>

      {/* Executive KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-card border border-border rounded-lg p-4">
          <div className="text-xs font-semibold text-primary">Total Customers</div>
          <div className="text-2xl font-heading text-foreground mt-1 tabular-nums">
            {stats.total}
          </div>
          <div className="text-[11px] text-muted-foreground mt-0.5">
            {cities.length} cities represented
          </div>
        </div>
        <div className="bg-card border border-border rounded-lg p-4">
          <div className="text-xs font-semibold text-warning flex items-center gap-1">
            <Cake className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Birthdays (Next 30d)</span>
          </div>
          <div className="text-2xl font-heading text-foreground mt-1 tabular-nums">
            {stats.upcomingBirthdays}
          </div>
          <div className="text-[11px] text-muted-foreground mt-0.5">Auto WhatsApp wish ready</div>
        </div>
        <div className="bg-card border border-border rounded-lg p-4">
          <div className="text-xs font-semibold text-accent flex items-center gap-1">
            <Heart className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Anniversaries (30d)</span>
          </div>
          <div className="text-2xl font-heading text-foreground mt-1 tabular-nums">
            {stats.upcomingAnniversaries}
          </div>
          <div className="text-[11px] text-muted-foreground mt-0.5">Policy review touchpoint</div>
        </div>
        <div className="bg-card border border-border rounded-lg p-4">
          <div className="text-xs font-semibold text-success flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
            <span>WhatsApp Consent</span>
          </div>
          <div className="text-2xl font-heading text-foreground mt-1 tabular-nums">
            {stats.consentPct}%
          </div>
          <div className="text-[11px] text-muted-foreground mt-0.5">Opt-in verified profiles</div>
        </div>
      </div>

      {/* Upcoming Birthday & Anniversary Strip */}
      {celebrationAlerts.length > 0 && (
        <div className="bg-warning/5 border border-warning/30 rounded-lg p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-foreground uppercase tracking-wide flex items-center gap-1.5">
              <Cake className="w-4 h-4 text-warning" aria-hidden="true" />
              <span>Upcoming Customer Milestones (Next 30 Days)</span>
            </h3>
            <span className="text-xs font-semibold text-warning tabular-nums">
              {celebrationAlerts.length} reminder(s)
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {celebrationAlerts.slice(0, 6).map((ev) => {
              const waDigits = ev.phone.replace(/\D/g, '');
              const waNum = waDigits.length === 10 ? `91${waDigits}` : waDigits;
              const wishText =
                ev.type === 'Birthday'
                  ? `Warm Birthday Wishes from REVINSURE Advisory, ${ev.name}! Wishing you great health, happiness, and financial security.`
                  : `Happy Anniversary ${ev.name}! Wishing your family joy and lifelong protection — REVINSURE Advisory Desk.`;
              return (
                <div
                  key={ev.id}
                  className="bg-card border border-border rounded-md p-3 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-foreground truncate">{ev.name}</div>
                    <div className="text-muted-foreground tabular-nums">
                      <span
                        className={
                          ev.type === 'Birthday'
                            ? 'text-warning font-semibold'
                            : 'text-accent font-semibold'
                        }
                      >
                        {ev.type}
                      </span>{' '}
                      · {ev.daysAway === 0 ? 'Today!' : `in ${ev.daysAway}d`} ({ev.dateStr})
                    </div>
                  </div>
                  <a
                    href={`https://wa.me/${waNum}?text=${encodeURIComponent(wishText)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-1 text-[11px] font-semibold rounded-md bg-whatsapp text-whatsapp-foreground hover:opacity-95 whitespace-nowrap shrink-0"
                  >
                    Send Wish
                  </a>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Search & Filters */}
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
            placeholder="Search customer by name, mobile, city, occupation, nominee..."
            aria-label="Search customers"
            className="w-full pl-9 pr-3 py-2 text-sm bg-background border border-border rounded-md focus:outline-none focus:border-accent"
          />
        </div>
        <select
          value={cityFilter}
          onChange={(e) => setCityFilter(e.target.value)}
          aria-label="Filter by city"
          className="px-3 py-2 text-xs font-semibold bg-background border border-border rounded-md"
        >
          <option value="all">All Cities</option>
          {cities.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select
          value={consentFilter}
          onChange={(e) =>
            setConsentFilter(e.target.value as 'all' | 'opted_in' | 'opted_out')
          }
          aria-label="Filter by WhatsApp consent"
          className="px-3 py-2 text-xs font-semibold bg-background border border-border rounded-md"
        >
          <option value="all">All Consent Statuses</option>
          <option value="opted_in">WhatsApp Opted-In</option>
          <option value="opted_out">Opted Out</option>
        </select>
      </div>

      {/* Customer Directory Table / Cards */}
      {filtered.length === 0 ? (
        <div className="bg-card border border-border rounded-lg p-8 text-center space-y-3">
          <h3 className="font-heading text-base text-foreground">
            {customers.length === 0
              ? 'No Customers Added Yet'
              : 'No Customers Match Your Filter'}
          </h3>
          <p className="text-xs text-muted-foreground max-w-md mx-auto">
            Store complete customer demographics, DOB, anniversary, occupation, income, family
            &amp; nominee details, prior policies, and linked KYC documents.
          </p>
          {canEdit && customers.length === 0 && (
            <div className="flex flex-wrap justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={openCreateModal}
                className="px-4 py-2 text-xs font-semibold rounded-md bg-primary text-primary-foreground cursor-pointer"
              >
                Add First Customer
              </button>
              {leads.length > 0 && (
                <button
                  type="button"
                  onClick={() => void handleImportLeadsAsCustomers()}
                  className="px-4 py-2 text-xs font-semibold rounded-md border border-border bg-background text-foreground hover:border-accent cursor-pointer"
                >
                  Import from Leads ({leads.length})
                </button>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="bg-card border border-border rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-muted border-b border-border text-xs font-semibold text-muted-foreground">
                  <th className="py-3 px-4">Customer &amp; Contact</th>
                  <th className="py-3 px-4">Demographics &amp; Income</th>
                  <th className="py-3 px-4">Family &amp; Nominee</th>
                  <th className="py-3 px-4">Policies · Docs · History</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border text-xs">
                {filtered.map(
                  ({ customer, linkedLeads, linkedPolicies, linkedFiles }) => {
                    const isExpanded = selectedDetailId === customer.id;
                    return (
                      <tr key={customer.id} className="hover:bg-muted/30 align-top">
                        <td className="py-3.5 px-4">
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedDetailId(isExpanded ? null : customer.id)
                            }
                            className="font-bold text-sm text-foreground hover:text-primary text-left cursor-pointer"
                          >
                            {customer.fullName}
                          </button>
                          <div className="text-muted-foreground tabular-nums mt-0.5 flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center gap-1">
                              <Phone className="w-3 h-3 text-accent" aria-hidden="true" />
                              {customer.phone}
                            </span>
                            {customer.whatsappNumber &&
                              customer.whatsappNumber !== customer.phone && (
                                <span className="text-whatsapp">
                                  · WA: {customer.whatsappNumber}
                                </span>
                              )}
                          </div>
                          <div className="text-muted-foreground mt-0.5">{customer.email}</div>
                          <div className="mt-1.5">
                            <span
                              className={`inline-block px-2 py-0.5 rounded-md font-semibold text-[11px] border ${
                                customer.whatsappConsent !== false
                                  ? 'bg-success/10 text-success border-success/20'
                                  : 'bg-danger/10 text-danger border-danger/20'
                              }`}
                            >
                              {customer.whatsappConsent !== false
                                ? 'WA Consent Active'
                                : 'WA Opted Out'}
                            </span>
                          </div>
                        </td>

                        <td className="py-3.5 px-4 space-y-1">
                          <div className="font-medium text-foreground tabular-nums">
                            {customer.gender || '—'} · Age{' '}
                            {customer.age ?? computeAgeFromDob(customer.dateOfBirth || '') ?? '—'}
                            {customer.dateOfBirth ? ` · DOB ${customer.dateOfBirth}` : ''}
                          </div>
                          {customer.anniversaryDate && (
                            <div className="text-accent tabular-nums">
                              Anniv: {customer.anniversaryDate}
                            </div>
                          )}
                          {(customer.city || customer.address) && (
                            <div className="text-muted-foreground flex items-center gap-1">
                              <MapPin className="w-3 h-3 text-warning shrink-0" aria-hidden="true" />
                              <span className="truncate max-w-[200px]">
                                {[customer.city, customer.address].filter(Boolean).join(' · ')}
                              </span>
                            </div>
                          )}
                          {(customer.occupation || customer.annualIncome !== undefined) && (
                            <div className="text-primary font-semibold flex items-center gap-1 tabular-nums">
                              <Briefcase className="w-3 h-3 shrink-0" aria-hidden="true" />
                              <span>
                                {customer.occupation || 'Profession N/A'}
                                {customer.annualIncome
                                  ? ` · ₹${customer.annualIncome.toLocaleString('en-IN')}/yr`
                                  : ''}
                              </span>
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-4 space-y-1 max-w-[240px]">
                          <div className="font-semibold text-foreground">
                            Nominee: {customer.nomineeName || 'Not set'}
                            {customer.nomineeRelation ? ` (${customer.nomineeRelation})` : ''}
                          </div>
                          {customer.familyDetails && (
                            <div className="text-muted-foreground line-clamp-2">
                              Family: {customer.familyDetails}
                            </div>
                          )}
                          {customer.previousPoliciesSummary && (
                            <div className="text-accent line-clamp-2">
                              Prior Cover: {customer.previousPoliciesSummary}
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-4 space-y-1.5 tabular-nums">
                          <div className="flex flex-wrap gap-1.5">
                            <span className="px-2 py-0.5 rounded-md bg-primary/10 text-primary border border-primary/20 font-semibold">
                              {linkedPolicies.length} Policies
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-accent/10 text-accent border border-accent/20 font-semibold inline-flex items-center gap-1">
                              <FileText className="w-3 h-3" aria-hidden="true" />
                              {linkedFiles.length} Docs
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-warning/10 text-warning border border-warning/20 font-semibold inline-flex items-center gap-1">
                              <MessageSquare className="w-3 h-3" aria-hidden="true" />
                              {linkedLeads.length} Lead(s)
                            </span>
                          </div>
                          {linkedLeads.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {linkedLeads.slice(0, 2).map((l) => (
                                <button
                                  key={l.id}
                                  type="button"
                                  onClick={() => onSelectLead(l.id)}
                                  className="text-[11px] font-semibold text-accent hover:underline cursor-pointer"
                                >
                                  Inspect {l.planName} →
                                </button>
                              ))}
                            </div>
                          )}
                          {customer.notes && (
                            <div className="text-[11px] text-muted-foreground line-clamp-2">
                              {customer.notes}
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-4 text-right whitespace-nowrap space-x-1.5">
                          {onCreateLeadForCustomer && canEdit && (
                            <button
                              type="button"
                              onClick={() => onCreateLeadForCustomer(customer)}
                              className="px-2.5 py-1.5 text-[11px] font-semibold rounded-md bg-background text-foreground border border-border hover:border-accent cursor-pointer"
                            >
                              + Lead
                            </button>
                          )}
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => openEditModal(customer)}
                              aria-label={`Edit ${customer.fullName}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-md bg-background text-primary border border-border hover:border-primary/60 cursor-pointer"
                            >
                              <Edit3 className="w-3 h-3" aria-hidden="true" />
                              <span>Edit</span>
                            </button>
                          )}
                          {(isAdmin ||
                            customer.assignedToUid === user.uid ||
                            customer.createdByUid === user.uid) && (
                            <button
                              type="button"
                              disabled={deletingId === customer.id}
                              onClick={() => void handleDelete(customer)}
                              aria-label={`Delete ${customer.fullName}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-md bg-background text-danger border border-border hover:border-danger/60 hover:bg-danger/5 disabled:opacity-50 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" aria-hidden="true" />
                              <span>Delete</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  }
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / Edit Customer Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editingCustomer ? 'Edit Customer' : 'Add Customer'}
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy/60 p-4"
        >
          <div className="bg-card border border-border rounded-lg max-w-2xl w-full p-6 shadow-xl max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="font-heading text-lg text-foreground">
                {editingCustomer
                  ? `Edit Customer: ${editingCustomer.fullName}`
                  : 'Add Customer Profile'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close customer form"
                className="w-8 h-8 rounded-md border border-border flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Customer Full Name *</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Srinivas Rao"
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Email Address *</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="customer@example.com"
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Mobile Number *</label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98480 12345"
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">WhatsApp Number</label>
                  <input
                    type="tel"
                    value={whatsappNumber}
                    onChange={(e) => setWhatsappNumber(e.target.value)}
                    placeholder="Same as mobile if blank"
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Date of Birth</label>
                  <input
                    type="date"
                    value={dateOfBirth}
                    onChange={(e) => {
                      setDateOfBirth(e.target.value);
                      const autoAge = computeAgeFromDob(e.target.value);
                      if (autoAge !== undefined) setAge(String(autoAge));
                    }}
                    className="w-full px-2.5 py-2 text-sm bg-background border border-border rounded-md tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Age</label>
                  <input
                    type="number"
                    min={0}
                    max={110}
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                    className="w-full px-2.5 py-2 text-sm bg-background border border-border rounded-md tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Gender</label>
                  <select
                    value={gender}
                    onChange={(e) => setGender(e.target.value as CustomerGender)}
                    className="w-full px-2.5 py-2 text-sm bg-background border border-border rounded-md"
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Anniversary Date</label>
                  <input
                    type="date"
                    value={anniversaryDate}
                    onChange={(e) => setAnniversaryDate(e.target.value)}
                    className="w-full px-2.5 py-2 text-sm bg-background border border-border rounded-md tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1">City</label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Hyderabad / Vijayawada / Dubai"
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Occupation</label>
                  <input
                    type="text"
                    value={occupation}
                    onChange={(e) => setOccupation(e.target.value)}
                    placeholder="Software Architect / Business"
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Annual Income (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={annualIncome}
                    onChange={(e) => setAnnualIncome(e.target.value)}
                    placeholder="1800000"
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Address</label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Door No, Street, Locality, PIN Code"
                  className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Nominee Name</label>
                  <input
                    type="text"
                    value={nomineeName}
                    onChange={(e) => setNomineeName(e.target.value)}
                    placeholder="Full nominee name"
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Nominee Relation</label>
                  <input
                    type="text"
                    value={nomineeRelation}
                    onChange={(e) => setNomineeRelation(e.target.value)}
                    placeholder="Spouse / Child / Parent"
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Family Details</label>
                <input
                  type="text"
                  value={familyDetails}
                  onChange={(e) => setFamilyDetails(e.target.value)}
                  placeholder="Spouse age 32, Son age 6, Daughter age 3..."
                  className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Previous Policies Summary</label>
                <input
                  type="text"
                  value={previousPoliciesSummary}
                  onChange={(e) => setPreviousPoliciesSummary(e.target.value)}
                  placeholder="Existing LIC Endowment ₹10L, Star Health ₹15L..."
                  className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                />
              </div>

              {isAdmin && advisors.length > 0 && (
                <div>
                  <label className="block font-semibold mb-1">Assigned Advisor</label>
                  <select
                    value={assigneeUid}
                    onChange={(e) => setAssigneeUid(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                  >
                    <option value="">
                      Self ({user.displayName || user.email || 'Admin'})
                    </option>
                    {advisors.map((a) => (
                      <option key={a.uid} value={a.uid}>
                        {a.displayName} ({a.role})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block font-semibold mb-1">Advisor Notes</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Medical history, preferred call times, renewal notes..."
                  className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-semibold text-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={whatsappConsent}
                  onChange={(e) => setWhatsappConsent(e.target.checked)}
                  className="rounded accent-whatsapp w-4 h-4"
                />
                <span>
                  Customer WhatsApp Consent Verified (required for Business API templates &amp;
                  birthday wishes)
                </span>
              </label>

              <div className="flex justify-end gap-2 pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold rounded-md border border-border bg-background text-foreground cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {saving
                      ? 'Saving...'
                      : editingCustomer
                        ? 'Save Customer Changes'
                        : 'Create Customer'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
