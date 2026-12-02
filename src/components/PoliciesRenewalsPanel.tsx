import { ChangeEvent, FormEvent, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { User } from 'firebase/auth';
import {
  Building2,
  CalendarClock,
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  FileCheck2,
  FileText,
  Paperclip,
  Pencil,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { INSURANCE_PLANS } from '../data/insuranceData';
import {
  ClaimRecord,
  CrmFileCategory,
  CrmFileRecord,
  CustomerRecord,
  InsuranceProductRecord,
  LeadRecord,
  PaymentFrequency,
  PolicyPaymentRecord,
  PolicyRecord,
  PolicyStatus,
  addDaysToDateInput,
  computeNextRenewalDate,
  createCrmFileRecord,
  createPolicyPaymentRecord,
  createPolicyRecord,
  deleteCrmFileRecord,
  deletePolicyRecord,
  downloadServerCrmFile,
  updatePolicyRecord,
  uploadCrmFileToServer,
} from '../services/crmService';

interface PoliciesRenewalsPanelProps {
  user: User;
  leads: LeadRecord[];
  customers?: CustomerRecord[];
  products?: InsuranceProductRecord[];
  policies: PolicyRecord[];
  payments?: PolicyPaymentRecord[];
  claims: ClaimRecord[];
  files: CrmFileRecord[];
  todayStr: string;
  isAdmin: boolean;
  canEdit: boolean;
  onSelectLead: (leadId: string) => void;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
  onAudit?: (action: string, entityName?: string, details?: string) => void;
}

const FREQ_LABELS: Record<PaymentFrequency, string> = {
  monthly: 'Monthly',
  quarterly: 'Quarterly',
  half_yearly: 'Half-Yearly',
  annual: 'Annual',
};

const FREQ_DIVISOR: Record<PaymentFrequency, number> = {
  monthly: 12,
  quarterly: 4,
  half_yearly: 2,
  annual: 1,
};

const STATUS_LABELS: Record<PolicyStatus, string> = {
  active: 'Active',
  grace_period: 'Grace Period',
  lapsed: 'Lapsed',
  matured: 'Matured',
};

const STATUS_BADGE: Record<PolicyStatus, string> = {
  active: 'bg-success/10 text-success',
  grace_period: 'bg-warning/10 text-warning',
  lapsed: 'bg-danger/10 text-danger',
  matured: 'bg-accent/10 text-accent',
};

type PolicyDocCategoryOption =
  | 'policy_copy'
  | 'proposal_form'
  | 'payment_receipt'
  | 'quote_illustration'
  | 'aadhaar'
  | 'pan'
  | 'medical_reports'
  | 'other';

const POLICY_DOC_CATEGORIES: { value: PolicyDocCategoryOption; label: string }[] =
  [
    { value: 'policy_copy', label: 'Policy Copy / Bond' },
    { value: 'proposal_form', label: 'Proposal Form' },
    { value: 'payment_receipt', label: 'Payment Receipt' },
    { value: 'quote_illustration', label: 'Benefit Illustration' },
    { value: 'aadhaar', label: 'Aadhaar KYC' },
    { value: 'pan', label: 'PAN KYC' },
    { value: 'medical_reports', label: 'Medical Reports' },
    { value: 'other', label: 'Other Policy Document' },
  ];

const INSURER_PRESETS = [
  'Tata AIA Life Insurance',
  'HDFC Life Insurance',
  'ICICI Prudential Life',
  'LIC of India',
  'Max Life Insurance',
  'SBI Life Insurance',
  'Bajaj Allianz Life',
  'Kotak Life Insurance',
];

function computeMaturityDate(startDate: string, termYears: number): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) return '';
  const dt = new Date(`${startDate}T00:00:00`);
  dt.setFullYear(dt.getFullYear() + Math.max(1, termYears));
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getDaysBetween(fromStr: string, toStr: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fromStr) || !/^\d{4}-\d{2}-\d{2}$/.test(toStr)) {
    return null;
  }
  const a = new Date(`${fromStr}T00:00:00`).getTime();
  const b = new Date(`${toStr}T00:00:00`).getTime();
  return Math.round((b - a) / 86_400_000);
}

function getInstallmentAmount(
  annualPremium: number,
  frequency: PaymentFrequency
): number {
  const div = FREQ_DIVISOR[frequency] || 1;
  return Math.round(annualPremium / div);
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read selected file.'));
    reader.readAsDataURL(file);
  });
}

function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read text file.'));
    reader.readAsText(file);
  });
}

function getDocCategoryLabel(cat: CrmFileCategory): string {
  const found = POLICY_DOC_CATEGORIES.find((c) => c.value === cat);
  if (found) return found.label;
  if (cat === 'kyc_document') return 'KYC Bundle';
  if (cat === 'policy_brochure') return 'Policy Document';
  return cat.replace(/_/g, ' ');
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return 'Link / Text';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function PoliciesRenewalsPanel({
  user,
  leads,
  customers = [],
  products = [],
  policies,
  payments = [],
  claims,
  files,
  todayStr,
  isAdmin,
  canEdit,
  onSelectLead,
  onNotify,
  onError,
  onAudit,
}: PoliciesRenewalsPanelProps) {
  const [subView, setSubView] = useState<'policies' | 'customers360'>(
    'policies'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'due_soon' | PolicyStatus
  >('all');
  const [insurerFilter, setInsurerFilter] = useState<string>('all');

  // Add/Edit modal state
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editingPolicy, setEditingPolicy] = useState<PolicyRecord | null>(null);
  const [savingPolicy, setSavingPolicy] = useState(false);
  const [modalError, setModalError] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [receiptPolicy, setReceiptPolicy] = useState<PolicyRecord | null>(null);

  // Policy 360 Tracking Drawer state
  const [inspectPolicyId, setInspectPolicyId] = useState<string | null>(null);
  const [drawerTab, setDrawerTab] = useState<'overview' | 'renewal' | 'docs'>(
    'overview'
  );

  // Document upload state (for Drawer AND Add/Edit Modal)
  const [docTitle, setDocTitle] = useState('');
  const [docCategory, setDocCategory] =
    useState<PolicyDocCategoryOption>('policy_copy');
  const [docNotes, setDocNotes] = useState('');
  const [pickedDocFile, setPickedDocFile] = useState<File | null>(null);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [deletingDocId, setDeletingDocId] = useState<string | null>(null);
  const drawerFileInputRef = useRef<HTMLInputElement | null>(null);
  const modalFileInputRef = useRef<HTMLInputElement | null>(null);

  // Add/Edit Policy Form State (covering all 14 Policy Management fields)
  const [linkedLeadId, setLinkedLeadId] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [policyNumber, setPolicyNumber] = useState(
    () => `POL-${Math.floor(100000 + Math.random() * 900000)}`
  );
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [insuranceCompany, setInsuranceCompany] = useState(
    'Tata AIA Life Insurance'
  );
  const [planName, setPlanName] = useState(INSURANCE_PLANS[0].name);
  const [issueDate, setIssueDate] = useState(todayStr);
  const [policyTermYears, setPolicyTermYears] = useState('30');
  const [premiumPaymentTermYears, setPremiumPaymentTermYears] = useState('15');
  const [sumAssuredCrore, setSumAssuredCrore] = useState('1');
  const [annualPremium, setAnnualPremium] = useState('14400');
  const [paymentFrequency, setPaymentFrequency] =
    useState<PaymentFrequency>('annual');
  const [policyStatus, setPolicyStatus] = useState<PolicyStatus>('active');
  const [maturityDate, setMaturityDate] = useState(() =>
    computeMaturityDate(todayStr, 30)
  );
  const [nomineeName, setNomineeName] = useState('');
  const [nomineeRelation, setNomineeRelation] = useState('Spouse');
  // Renewal details fields
  const [nextDueDate, setNextDueDate] = useState(() =>
    computeNextRenewalDate(todayStr, 'annual')
  );
  const [lastPaymentDate, setLastPaymentDate] = useState(todayStr);
  const [pendingPaymentAmount, setPendingPaymentAmount] = useState('0');
  const [notes, setNotes] = useState('');

  // Optional immediate policy document attachment in Add/Edit modal
  const [modalDocFile, setModalDocFile] = useState<File | null>(null);
  const [modalDocCategory, setModalDocCategory] =
    useState<PolicyDocCategoryOption>('policy_copy');
  const [modalDocTitle, setModalDocTitle] = useState('');

  const resetForm = () => {
    setLinkedLeadId('');
    setSelectedCustomerId('');
    setPolicyNumber(`POL-${Math.floor(100000 + Math.random() * 900000)}`);
    setCustomerName('');
    setPhone('');
    setEmail('');
    setInsuranceCompany('Tata AIA Life Insurance');
    setPlanName(products[0]?.name || INSURANCE_PLANS[0]?.name || 'Sampoorna Raksha Supreme');
    setIssueDate(todayStr);
    setPolicyTermYears('30');
    setPremiumPaymentTermYears('15');
    setSumAssuredCrore('1');
    setAnnualPremium('14400');
    setPaymentFrequency('annual');
    setPolicyStatus('active');
    setMaturityDate(computeMaturityDate(todayStr, 30));
    setNomineeName('');
    setNomineeRelation('Spouse');
    setNextDueDate(computeNextRenewalDate(todayStr, 'annual'));
    setLastPaymentDate(todayStr);
    setPendingPaymentAmount('0');
    setNotes('');
    setModalDocFile(null);
    setModalDocCategory('policy_copy');
    setModalDocTitle('');
    setModalError('');
    if (modalFileInputRef.current) modalFileInputRef.current.value = '';
  };

  const openAddModal = () => {
    setEditingPolicy(null);
    resetForm();
    if (!canEdit) {
      setModalError(
        'Your advisor profile is pending activation. Ask your CRM Admin to activate your account in Team & Security before saving.'
      );
    } else {
      setModalError('');
    }
    setIsAddOpen(true);
  };

  const openEditModal = (pol: PolicyRecord) => {
    setEditingPolicy(pol);
    setLinkedLeadId(pol.leadId || '');
    setSelectedCustomerId('');
    setPolicyNumber(pol.policyNumber);
    setCustomerName(pol.customerName);
    setPhone(pol.phone);
    setEmail(pol.email);
    setInsuranceCompany(pol.insuranceCompany || 'Tata AIA Life Insurance');
    setPlanName(pol.planName);
    setIssueDate(pol.issueDate);
    setPolicyTermYears(pol.policyTermYears ? String(pol.policyTermYears) : '30');
    setPremiumPaymentTermYears(
      pol.premiumPaymentTermYears ? String(pol.premiumPaymentTermYears) : '15'
    );
    setSumAssuredCrore(String(pol.sumAssuredCrore));
    setAnnualPremium(String(pol.annualPremium));
    setPaymentFrequency(pol.paymentFrequency);
    setPolicyStatus(pol.status);
    setMaturityDate(
      pol.maturityDate ||
        computeMaturityDate(pol.issueDate, pol.policyTermYears || 30)
    );
    setNomineeName(pol.nomineeName);
    setNomineeRelation(pol.nomineeRelation);
    setNextDueDate(pol.nextDueDate);
    setLastPaymentDate(pol.lastPaymentDate || pol.issueDate);
    setPendingPaymentAmount(String(pol.pendingPaymentAmount ?? 0));
    setNotes(pol.notes || '');
    setModalDocFile(null);
    setModalDocCategory('policy_copy');
    setModalDocTitle('');
    setModalError('');
    if (modalFileInputRef.current) modalFileInputRef.current.value = '';
    setIsAddOpen(true);
  };

  const openInspectDrawer = (
    pol: PolicyRecord,
    tab: 'overview' | 'renewal' | 'docs' = 'overview'
  ) => {
    setInspectPolicyId(pol.id);
    setDrawerTab(tab);
    setDocTitle('');
    setDocNotes('');
    setPickedDocFile(null);
    if (drawerFileInputRef.current) drawerFileInputRef.current.value = '';
  };

  const inspectPolicy = useMemo(
    () => policies.find((p) => p.id === inspectPolicyId) || null,
    [policies, inspectPolicyId]
  );

  const availablePlanOptions = useMemo(() => {
    const names = new Set<string>();
    for (const prod of products) names.add(prod.name);
    for (const plan of INSURANCE_PLANS) names.add(plan.name);
    return Array.from(names);
  }, [products]);

  const availableInsurers = useMemo(() => {
    const set = new Set<string>(INSURER_PRESETS);
    for (const prod of products) {
      if (prod.insuranceCompany) set.add(prod.insuranceCompany);
    }
    for (const pol of policies) {
      if (pol.insuranceCompany) set.add(pol.insuranceCompany);
    }
    return Array.from(set);
  }, [products, policies]);

  const issuedLeadsWithoutPolicy = useMemo(() => {
    const existingLeadIds = new Set(
      policies.map((p) => p.leadId).filter(Boolean)
    );
    return leads.filter(
      (l) => l.stage === 'issued' && !existingLeadIds.has(l.id)
    );
  }, [leads, policies]);

  const linkedDocsByPolicyId = useMemo(() => {
    const map: Record<string, CrmFileRecord[]> = {};
    for (const pol of policies) {
      const custLower = pol.customerName.trim().toLowerCase();
      const polNoLower = pol.policyNumber.trim().toLowerCase();
      map[pol.id] = files.filter((f) => {
        if (pol.leadId && f.leadId === pol.leadId) return true;
        const t = `${f.title} ${f.fileName} ${f.notes || ''} ${f.leadName || ''}`.toLowerCase();
        return (
          (polNoLower.length >= 3 && t.includes(polNoLower)) ||
          (custLower.length > 2 && t.includes(custLower))
        );
      });
    }
    return map;
  }, [policies, files]);

  const paymentsByPolicyId = useMemo(() => {
    const map: Record<string, PolicyPaymentRecord[]> = {};
    for (const pol of policies) {
      const polNoLower = pol.policyNumber.trim().toLowerCase();
      map[pol.id] = payments.filter(
        (pay) =>
          pay.policyId === pol.id ||
          pay.policyNumber.trim().toLowerCase() === polNoLower
      );
    }
    return map;
  }, [policies, payments]);

  const filteredPolicies = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const dueCutoff = addDaysToDateInput(30);
    return policies.filter((p) => {
      if (insurerFilter !== 'all') {
        const comp = (p.insuranceCompany || 'Tata AIA Life Insurance').trim();
        if (comp !== insurerFilter) return false;
      }
      if (statusFilter === 'due_soon') {
        if (
          p.status === 'matured' ||
          p.status === 'lapsed' ||
          p.nextDueDate > dueCutoff
        ) {
          return false;
        }
      } else if (statusFilter !== 'all' && p.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        p.policyNumber.toLowerCase().includes(q) ||
        p.customerName.toLowerCase().includes(q) ||
        p.phone.toLowerCase().includes(q) ||
        p.email.toLowerCase().includes(q) ||
        p.planName.toLowerCase().includes(q) ||
        (p.insuranceCompany || '').toLowerCase().includes(q) ||
        p.nomineeName.toLowerCase().includes(q)
      );
    });
  }, [policies, searchQuery, statusFilter, insurerFilter]);

  const customers360 = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        name: string;
        phone: string;
        email: string;
        leads: LeadRecord[];
        policies: PolicyRecord[];
        claims: ClaimRecord[];
        files: CrmFileRecord[];
      }
    >();

    const upsert = (name: string, phoneVal: string, emailVal: string) => {
      const key = (emailVal || phoneVal || name).trim().toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          key,
          name,
          phone: phoneVal,
          email: emailVal,
          leads: [],
          policies: [],
          claims: [],
          files: [],
        });
      }
      return map.get(key)!;
    };

    for (const c of customers) {
      upsert(c.fullName, c.phone, c.email);
    }
    for (const l of leads) {
      upsert(l.fullName, l.phone, l.email).leads.push(l);
    }
    for (const p of policies) {
      upsert(p.customerName, p.phone, p.email).policies.push(p);
    }
    for (const c of claims) {
      upsert(c.customerName, c.claimantPhone, c.claimantEmail).claims.push(c);
    }
    for (const f of files) {
      if (!f.leadId) continue;
      const linked = leads.find((l) => l.id === f.leadId);
      if (linked) {
        upsert(linked.fullName, linked.phone, linked.email).files.push(f);
      }
    }

    const q = searchQuery.trim().toLowerCase();
    return Array.from(map.values()).filter((c) => {
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q)
      );
    });
  }, [customers, leads, policies, claims, files, searchQuery]);

  const portfolioStats = useMemo(() => {
    const active = policies.filter((p) => p.status === 'active');
    const dueCutoff = addDaysToDateInput(30);
    const dueSoon = policies.filter(
      (p) =>
        p.status !== 'matured' &&
        p.status !== 'lapsed' &&
        p.nextDueDate <= dueCutoff
    );
    const totalAnnualPremium = active.reduce((acc, p) => acc + p.annualPremium, 0);
    const totalCover = active.reduce((acc, p) => acc + p.sumAssuredCrore, 0);
    const totalPending = policies.reduce(
      (acc, p) => acc + (p.pendingPaymentAmount || 0),
      0
    );
    const totalCommission = policies.reduce(
      (acc, p) => acc + p.commissionEarned,
      0
    );
    return {
      activeCount: active.length,
      dueSoonCount: dueSoon.length,
      totalAnnualPremium,
      totalCover,
      totalPending,
      totalCommission,
    };
  }, [policies]);

  const handlePrefillFromLead = (leadId: string) => {
    setLinkedLeadId(leadId);
    setSelectedCustomerId('');
    const found = leads.find((l) => l.id === leadId);
    if (!found) return;
    setCustomerName(found.fullName);
    setPhone(found.phone);
    setEmail(found.email);
    setPlanName(found.planName);
    const matchedProd = products.find((pr) => pr.name === found.planName);
    if (matchedProd?.insuranceCompany) {
      setInsuranceCompany(matchedProd.insuranceCompany);
    }
    setSumAssuredCrore(String(found.coverCrore));
    setAnnualPremium(String(Math.max(1200, (found.estimatedMonthly || 1000) * 12)));
    if (!nomineeName.trim()) {
      setNomineeName(`${found.fullName} Family`);
    }
  };

  const handlePrefillFromCustomer = (customerId: string) => {
    setSelectedCustomerId(customerId);
    setLinkedLeadId('');
    const found = customers.find((c) => c.id === customerId);
    if (!found) return;
    setCustomerName(found.fullName);
    setPhone(found.phone);
    setEmail(found.email);
    if (found.nomineeName) setNomineeName(found.nomineeName);
    if (found.nomineeRelation) setNomineeRelation(found.nomineeRelation);
    const matchingLead = leads.find(
      (l) =>
        l.phone === found.phone ||
        l.email.toLowerCase() === found.email.toLowerCase()
    );
    if (matchingLead) {
      setLinkedLeadId(matchingLead.id);
      setPlanName(matchingLead.planName);
      setSumAssuredCrore(String(matchingLead.coverCrore));
      setAnnualPremium(
        String(Math.max(1200, (matchingLead.estimatedMonthly || 1000) * 12))
      );
    }
  };

  const uploadPolicyFileAttachment = async (
    file: File,
    cat: PolicyDocCategoryOption,
    customTitle: string,
    policyNo: string,
    custName: string,
    leadIdValue: string,
    assignedUid: string,
    extraNotes?: string
  ) => {
    if (file.size > 3_500_000) {
      throw new Error('Policy document exceeds the 3.5 MB upload limit.');
    }
    const cleanTitle = (
      customTitle.trim() ||
      `${policyNo} - ${file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ')}`
    ).slice(0, 120);

    const linkedLead = leads.find((l) => l.id === leadIdValue) || null;
    const isTeamResource = !linkedLead;
    const tagPrefix = `[Policy: ${policyNo}] ${custName}`;
    const combinedNotes = extraNotes?.trim()
      ? `${tagPrefix} · ${extraNotes.trim()}`.slice(0, 500)
      : tagPrefix.slice(0, 500);

    const isInlineText =
      (file.type.startsWith('text/') ||
        /\.(csv|txt|md|json)$/i.test(file.name)) &&
      file.size <= 25_000;

    if (isInlineText) {
      const textContent = await readFileAsText(file);
      await createCrmFileRecord(user, {
        title: cleanTitle,
        fileName: file.name,
        category: cat,
        mimeType: file.type || 'text/plain',
        fileSizeBytes: file.size,
        storageMode: 'inline_text',
        textContent: textContent.slice(0, 30000),
        leadId: linkedLead?.id || '',
        leadName: linkedLead?.fullName || '',
        assignedToUid: assignedUid || user.uid,
        isTeamResource,
        notes: combinedNotes,
      });
    } else {
      const b64 = await readFileAsBase64(file);
      const uploaded = await uploadCrmFileToServer(
        user,
        file.name,
        file.type || 'application/octet-stream',
        b64
      );
      await createCrmFileRecord(user, {
        title: cleanTitle,
        fileName: uploaded.fileName,
        category: cat,
        mimeType: file.type || 'application/octet-stream',
        fileSizeBytes: uploaded.fileSizeBytes,
        storageMode: 'server_file',
        fileUrl: uploaded.fileUrl,
        leadId: linkedLead?.id || '',
        leadName: linkedLead?.fullName || '',
        assignedToUid: assignedUid || user.uid,
        isTeamResource,
        notes: combinedNotes,
      });
    }
    return cleanTitle;
  };

  const handleSavePolicy = async (e: FormEvent) => {
    e.preventDefault();
    if (!canEdit) {
      const msg = 'Only active CRM advisors or administrators can manage policies.';
      setModalError(msg);
      onError(msg);
      return;
    }
    setSavingPolicy(true);
    setModalError('');
    onError('');
    try {
      const termNum = Number(policyTermYears);
      const pptNum = Number(premiumPaymentTermYears);
      const pendNum = Number(pendingPaymentAmount);
      const cleanPolicyNo = policyNumber.trim();

      if (editingPolicy) {
        await updatePolicyRecord(
          user,
          editingPolicy,
          {
            ...(isAdmin ? { policyNumber: cleanPolicyNo } : {}),
            customerName,
            phone,
            email,
            insuranceCompany,
            planName,
            policyTermYears:
              Number.isFinite(termNum) && termNum >= 1 ? termNum : undefined,
            premiumPaymentTermYears:
              Number.isFinite(pptNum) && pptNum >= 1 ? pptNum : undefined,
            maturityDate: maturityDate.trim() || undefined,
            pendingPaymentAmount: Number.isFinite(pendNum) ? pendNum : 0,
            sumAssuredCrore: Number(sumAssuredCrore),
            annualPremium: Number(annualPremium),
            paymentFrequency,
            status: policyStatus,
            issueDate,
            nextDueDate,
            lastPaymentDate: lastPaymentDate.trim() || undefined,
            nomineeName,
            nomineeRelation,
            notes,
          },
          isAdmin
        );

        let docUploadedNote = '';
        if (modalDocFile) {
          const uploadedTitle = await uploadPolicyFileAttachment(
            modalDocFile,
            modalDocCategory,
            modalDocTitle,
            isAdmin ? cleanPolicyNo : editingPolicy.policyNumber,
            customerName,
            editingPolicy.leadId || linkedLeadId,
            editingPolicy.assignedToUid
          );
          docUploadedNote = ` & attached "${uploadedTitle}"`;
        }

        onNotify(
          `Updated policy ${isAdmin ? cleanPolicyNo : editingPolicy.policyNumber} (${customerName})${docUploadedNote}.`
        );
        onAudit?.(
          'Update Policy',
          isAdmin ? cleanPolicyNo : editingPolicy.policyNumber,
          customerName
        );
      } else {
        await createPolicyRecord(user, {
          policyNumber: cleanPolicyNo,
          leadId: linkedLeadId || undefined,
          customerName,
          phone,
          email,
          insuranceCompany,
          planName,
          policyTermYears:
            Number.isFinite(termNum) && termNum >= 1 ? termNum : undefined,
          premiumPaymentTermYears:
            Number.isFinite(pptNum) && pptNum >= 1 ? pptNum : undefined,
          maturityDate: maturityDate.trim() || undefined,
          pendingPaymentAmount: Number.isFinite(pendNum) ? pendNum : 0,
          sumAssuredCrore: Number(sumAssuredCrore),
          annualPremium: Number(annualPremium),
          paymentFrequency,
          status: policyStatus,
          issueDate,
          nextDueDate,
          lastPaymentDate: lastPaymentDate.trim() || issueDate,
          nomineeName,
          nomineeRelation,
          notes,
        });

        let docUploadedNote = '';
        if (modalDocFile) {
          const uploadedTitle = await uploadPolicyFileAttachment(
            modalDocFile,
            modalDocCategory,
            modalDocTitle,
            cleanPolicyNo,
            customerName,
            linkedLeadId,
            user.uid
          );
          docUploadedNote = ` & attached "${uploadedTitle}"`;
        }

        onNotify(
          `Issued policy ${cleanPolicyNo} for ${customerName}${docUploadedNote}.`
        );
        onAudit?.('Create Policy', cleanPolicyNo, `${customerName} · ${planName}`);
      }
      setIsAddOpen(false);
      setEditingPolicy(null);
      resetForm();
    } catch (err: unknown) {
      let msg = err instanceof Error ? err.message : 'Unable to save policy.';
      try {
        const parsed = JSON.parse(msg) as { error?: string };
        if (parsed && typeof parsed.error === 'string' && parsed.error) {
          msg = parsed.error;
        }
      } catch {
        // Not JSON; keep plain message
      }
      setModalError(msg);
      onError(msg);
    } finally {
      setSavingPolicy(false);
    }
  };

  const handleDeletePolicy = async (pol: PolicyRecord) => {
    if (!canEdit) return;
    setDeletingId(pol.id);
    onError('');
    try {
      await deletePolicyRecord(pol.id);
      if (inspectPolicyId === pol.id) {
        setInspectPolicyId(null);
      }
      onNotify(`Deleted policy ${pol.policyNumber} (${pol.customerName}).`);
      onAudit?.('Delete Policy', pol.policyNumber, pol.customerName);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Unable to delete policy.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleRecordRenewal = async (policy: PolicyRecord) => {
    onError('');
    try {
      const nextDue = computeNextRenewalDate(
        policy.nextDueDate || todayStr,
        policy.paymentFrequency
      );
      await updatePolicyRecord(
        user,
        policy,
        {
          status: 'active',
          lastPaymentDate: todayStr,
          nextDueDate: nextDue,
          pendingPaymentAmount: 0,
        },
        isAdmin
      );

      // Best-effort log into Payments ledger so renewal history stays synchronized
      const paidAmt =
        (policy.pendingPaymentAmount || 0) > 0
          ? Number(policy.pendingPaymentAmount)
          : getInstallmentAmount(policy.annualPremium, policy.paymentFrequency);
      try {
        await createPolicyPaymentRecord(user, {
          receiptNumber: `RCPT-${policy.policyNumber}-${todayStr.replace(/-/g, '')}`,
          policyId: policy.id,
          policyNumber: policy.policyNumber,
          customerName: policy.customerName,
          phone: policy.phone,
          insuranceCompany: policy.insuranceCompany,
          planName: policy.planName,
          amount: Math.max(100, paidAmt),
          paymentDate: todayStr,
          dueDate: policy.nextDueDate || todayStr,
          paymentMode: 'UPI',
          status: 'paid',
          notes: `Renewal recorded (${FREQ_LABELS[policy.paymentFrequency]}). Next due ${nextDue}.`,
        });
      } catch {
        // Policy renewal already persisted cleanly; ignore secondary ledger duplicate/rule noise
      }

      const updatedPolicy: PolicyRecord = {
        ...policy,
        status: 'active',
        lastPaymentDate: todayStr,
        nextDueDate: nextDue,
        pendingPaymentAmount: 0,
      };
      setReceiptPolicy(updatedPolicy);
      onNotify(
        `Recorded renewal payment for ${policy.policyNumber}. Next due: ${nextDue}.`
      );
      onAudit?.('Record Renewal', policy.policyNumber, `Next due ${nextDue}`);
    } catch (err: unknown) {
      onError(
        err instanceof Error ? err.message : 'Unable to record renewal payment.'
      );
    }
  };

  const handleDrawerDocPicked = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    setPickedDocFile(file);
    if (file && !docTitle.trim() && inspectPolicy) {
      const base = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
      setDocTitle(`${inspectPolicy.policyNumber} - ${base}`.slice(0, 120));
    }
  };

  const handleUploadPolicyDoc = async (e: FormEvent) => {
    e.preventDefault();
    if (!inspectPolicy) return;
    if (!canEdit) {
      onError('Only active CRM advisors or administrators can upload documents.');
      return;
    }
    if (!pickedDocFile) {
      onError('Please choose a policy document file to upload.');
      return;
    }
    setUploadingDoc(true);
    onError('');
    try {
      const savedTitle = await uploadPolicyFileAttachment(
        pickedDocFile,
        docCategory,
        docTitle,
        inspectPolicy.policyNumber,
        inspectPolicy.customerName,
        inspectPolicy.leadId || '',
        inspectPolicy.assignedToUid,
        docNotes
      );
      onNotify(
        `Attached "${savedTitle}" to policy ${inspectPolicy.policyNumber}.`
      );
      onAudit?.(
        'Upload Policy Document',
        inspectPolicy.policyNumber,
        `${savedTitle} (${getDocCategoryLabel(docCategory)})`
      );
      setDocTitle('');
      setDocNotes('');
      setPickedDocFile(null);
      if (drawerFileInputRef.current) drawerFileInputRef.current.value = '';
    } catch (err: unknown) {
      onError(
        err instanceof Error ? err.message : 'Unable to upload policy document.'
      );
    } finally {
      setUploadingDoc(false);
    }
  };

  const handleOpenOrDownloadDoc = async (file: CrmFileRecord) => {
    onError('');
    try {
      if (file.storageMode === 'inline_text' && file.textContent !== undefined) {
        const blob = new Blob([file.textContent], {
          type: file.mimeType || 'text/plain;charset=utf-8',
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.setAttribute('download', file.fileName);
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        return;
      }
      if (file.storageMode === 'server_file' && file.fileUrl) {
        await downloadServerCrmFile(user, file.fileUrl, file.fileName);
        return;
      }
      if (file.storageMode === 'external_link' && file.fileUrl) {
        const a = document.createElement('a');
        a.href = file.fileUrl;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      }
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Unable to open document.');
    }
  };

  const handleDeleteDoc = async (file: CrmFileRecord) => {
    if (!canEdit) return;
    setDeletingDocId(file.id);
    onError('');
    try {
      await deleteCrmFileRecord(file.id);
      onNotify(`Removed document "${file.title}".`);
      onAudit?.('Delete Policy Document', file.title, file.fileName);
    } catch (err: unknown) {
      onError(
        err instanceof Error ? err.message : 'Unable to delete document.'
      );
    } finally {
      setDeletingDocId(null);
    }
  };

  const handleDownloadReceipt = (policy: PolicyRecord) => {
    const installment = getInstallmentAmount(
      policy.annualPremium,
      policy.paymentFrequency
    );
    const lines = [
      'REVINSURE ADVISORY DESK — OFFICIAL PREMIUM PAYMENT RECEIPT',
      `Receipt No: RCPT-${policy.policyNumber}-${(policy.lastPaymentDate || todayStr).replace(/-/g, '')}`,
      `Payment Date: ${policy.lastPaymentDate || todayStr}`,
      `Policyholder: ${policy.customerName} (${policy.phone} · ${policy.email})`,
      `Insurance Company: ${policy.insuranceCompany || 'Tata AIA Life Insurance'}`,
      `Policy Number: ${policy.policyNumber}`,
      `Plan Name: ${policy.planName}`,
      `Policy Start Date: ${policy.issueDate}`,
      `Policy Term / PPT: ${policy.policyTermYears || '—'} Yrs / ${policy.premiumPaymentTermYears || '—'} Yrs`,
      `Maturity Date: ${policy.maturityDate || '—'}`,
      `Sum Assured: Rs. ${policy.sumAssuredCrore} Crore`,
      `Annual Premium: Rs. ${policy.annualPremium.toLocaleString('en-IN')}`,
      `Payment Frequency: ${FREQ_LABELS[policy.paymentFrequency]} (Rs. ${installment.toLocaleString('en-IN')} / installment)`,
      `Policy Status: ${STATUS_LABELS[policy.status]}`,
      `Nominee: ${policy.nomineeName} (${policy.nomineeRelation})`,
      `Next Renewal Due Date: ${policy.nextDueDate}`,
      `Servicing Advisor: ${policy.assignedToName}`,
    ];
    const blob = new Blob([lines.join('\n')], {
      type: 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.setAttribute('download', `receipt-${policy.policyNumber}.txt`);
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleExportRegisterCsv = () => {
    const headers = [
      'Policy Number',
      'Customer Name',
      'Phone',
      'Email',
      'Insurance Company',
      'Plan Name',
      'Policy Start Date',
      'Policy Term (Yrs)',
      'PPT (Yrs)',
      'Annual Premium',
      'Payment Frequency',
      'Policy Status',
      'Maturity Date',
      'Nominee Name',
      'Nominee Relation',
      'Policy Documents Count',
      'Next Renewal Date',
      'Last Payment Date',
      'Pending Due',
    ];
    const esc = (v: string | number | undefined) => {
      const s = String(v ?? '');
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const rows = filteredPolicies.map((pol) => [
      pol.policyNumber,
      pol.customerName,
      pol.phone,
      pol.email,
      pol.insuranceCompany || 'Tata AIA Life Insurance',
      pol.planName,
      pol.issueDate,
      pol.policyTermYears ?? '',
      pol.premiumPaymentTermYears ?? '',
      pol.annualPremium,
      FREQ_LABELS[pol.paymentFrequency],
      STATUS_LABELS[pol.status],
      pol.maturityDate || '',
      pol.nomineeName,
      pol.nomineeRelation,
      (linkedDocsByPolicyId[pol.id] || []).length,
      pol.nextDueDate,
      pol.lastPaymentDate || '',
      pol.pendingPaymentAmount || 0,
    ]);
    const csv = [
      headers.map(esc).join(','),
      ...rows.map((r) => r.map(esc).join(',')),
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.setAttribute('download', `revinsure-policy-register-${todayStr}.csv`);
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    onNotify(`Exported ${filteredPolicies.length} policy record(s) to CSV.`);
  };

  return (
    <div className="space-y-6">
      {/* Header + Sub-View Switcher */}
      <div className="bg-card border border-border rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-heading text-lg text-foreground flex items-center gap-2">
            <FileCheck2
              className="w-5 h-5 text-primary"
              aria-hidden="true"
            />
            <span>Policy Management &amp; Tracking System</span>
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Track Policy Number, Customer, Insurance Company, Plan, Start Date,
            Term &amp; PPT, Annual Premium, Frequency, Status, Maturity Date,
            Nominee, Policy Documents, and Renewal Details.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-md bg-muted border border-border p-0.5">
            <button
              type="button"
              onClick={() => setSubView('policies')}
              className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                subView === 'policies'
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Policies ({policies.length})
            </button>
            <button
              type="button"
              onClick={() => setSubView('customers360')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                subView === 'customers360'
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Users className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Customers 360° ({customers360.length})</span>
            </button>
          </div>

          {subView === 'policies' && policies.length > 0 && (
            <button
              type="button"
              onClick={handleExportRegisterCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md border border-border bg-background hover:border-accent cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Export CSV</span>
            </button>
          )}

          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Add Policy</span>
          </button>
        </div>
      </div>

      {/* Executive Portfolio KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        <div className="bg-card border border-border rounded-lg p-4">
          <div className="text-xs font-semibold text-success">
            Active Policies
          </div>
          <div className="font-heading text-2xl text-foreground mt-1 tabular-nums">
            {portfolioStats.activeCount}
          </div>
        </div>
        <div className="bg-card border border-border rounded-lg p-4">
          <div className="text-xs font-semibold text-primary">
            Annualized Premium
          </div>
          <div className="font-heading text-xl text-foreground mt-1 tabular-nums">
            ₹{portfolioStats.totalAnnualPremium.toLocaleString('en-IN')}
          </div>
        </div>
        <div className="bg-card border border-border rounded-lg p-4">
          <div className="text-xs font-semibold text-accent">
            Sum Assured In-Force
          </div>
          <div className="font-heading text-xl text-foreground mt-1 tabular-nums">
            ₹{portfolioStats.totalCover.toFixed(1)} Cr
          </div>
        </div>
        <div className="bg-card border border-border rounded-lg p-4">
          <div className="text-xs font-semibold text-warning">
            Renewals Due (30d)
          </div>
          <div className="font-heading text-2xl text-foreground mt-1 tabular-nums">
            {portfolioStats.dueSoonCount}
          </div>
        </div>
        <div className="bg-card border border-border rounded-lg p-4">
          <div className="text-xs font-semibold text-danger">
            Pending Dues
          </div>
          <div className="font-heading text-xl text-foreground mt-1 tabular-nums">
            ₹{portfolioStats.totalPending.toLocaleString('en-IN')}
          </div>
        </div>
        <div className="bg-card border border-border rounded-lg p-4">
          <div className="text-xs font-semibold text-muted-foreground">
            Advisory Commission
          </div>
          <div className="font-heading text-xl text-foreground mt-1 tabular-nums">
            ₹{portfolioStats.totalCommission.toLocaleString('en-IN')}
          </div>
        </div>
      </div>

      {/* Quick Convert Issued Leads Banner */}
      {issuedLeadsWithoutPolicy.length > 0 && subView === 'policies' && (
        <div className="bg-card border border-border rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-foreground">
            <strong className="text-success">
              {issuedLeadsWithoutPolicy.length} Issued Lead(s)
            </strong>{' '}
            in your pipeline do not yet have a tracked policy record:
          </div>
          <div className="flex flex-wrap gap-2">
            {issuedLeadsWithoutPolicy.slice(0, 4).map((lead) => (
              <button
                key={lead.id}
                type="button"
                onClick={() => {
                  resetForm();
                  setEditingPolicy(null);
                  handlePrefillFromLead(lead.id);
                  if (!canEdit) {
                    setModalError(
                      'Your advisor profile is pending activation. Ask your CRM Admin to activate your account before saving.'
                    );
                  }
                  setIsAddOpen(true);
                }}
                className="px-3 py-1.5 text-xs font-semibold rounded-md border border-border bg-background hover:border-accent hover:text-accent cursor-pointer whitespace-nowrap shrink-0"
              >
                Convert {lead.fullName}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Search, Insurer Filter & Status Filter */}
      <div className="bg-card border border-border rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search
            className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              subView === 'policies'
                ? 'Search policy no, customer, insurer, plan, or nominee...'
                : 'Search Customer 360 directory...'
            }
            className="w-full pl-8 pr-3 py-2 text-xs sm:text-sm bg-background border border-border rounded-md"
          />
        </div>

        {subView === 'policies' && (
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by Insurance Company"
              value={insurerFilter}
              onChange={(e) => setInsurerFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs font-medium bg-background border border-border rounded-md"
            >
              <option value="all">All Insurers</option>
              {availableInsurers.map((ins) => (
                <option key={ins} value={ins}>
                  {ins}
                </option>
              ))}
            </select>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  'all',
                  'active',
                  'due_soon',
                  'grace_period',
                  'lapsed',
                  'matured',
                ] as const
              ).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap shrink-0 ${
                    statusFilter === st
                      ? 'bg-navy text-navy-foreground'
                      : 'bg-muted text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {st === 'all'
                    ? 'All'
                    : st === 'due_soon'
                      ? 'Due ≤30d'
                      : STATUS_LABELS[st]}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {subView === 'policies' ? (
        <div className="bg-card border border-border rounded-lg overflow-hidden">
          {filteredPolicies.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <p className="text-sm font-semibold text-foreground">
                No Policy Records Found
              </p>
              <p className="text-xs text-muted-foreground max-w-md mx-auto">
                Add a policy or convert an Issued lead to track Policy Number,
                Insurer, Start Date, Term, PPT, Maturity Date, Nominee,
                Documents, and Renewal schedule.
              </p>
              <button
                type="button"
                onClick={openAddModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-primary text-primary-foreground cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add First Policy</span>
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-muted border-b border-border text-xs font-semibold text-muted-foreground">
                    <th className="py-3 px-4">Policy No &amp; Customer</th>
                    <th className="py-3 px-4">Insurance Company &amp; Plan</th>
                    <th className="py-3 px-4">Start, Term, PPT &amp; Maturity</th>
                    <th className="py-3 px-4 text-right">
                      Annual Premium &amp; Frequency
                    </th>
                    <th className="py-3 px-4">Nominee &amp; Policy Docs</th>
                    <th className="py-3 px-4">Status &amp; Renewal Details</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredPolicies.map((pol) => {
                    const daysLeft = getDaysBetween(todayStr, pol.nextDueDate);
                    const isDue =
                      pol.status !== 'matured' && pol.nextDueDate <= todayStr;
                    const isSoon =
                      !isDue &&
                      daysLeft !== null &&
                      daysLeft <= 30 &&
                      pol.status !== 'matured';
                    const linkedDocs = linkedDocsByPolicyId[pol.id] || [];
                    const installmentAmt = getInstallmentAmount(
                      pol.annualPremium,
                      pol.paymentFrequency
                    );
                    const canDelete =
                      canEdit &&
                      (isAdmin ||
                        pol.assignedToUid === user.uid ||
                        pol.createdByUid === user.uid);
                    return (
                      <tr key={pol.id} className="hover:bg-muted/35 align-top">
                        {/* 1. Policy Number & Customer Name */}
                        <td className="py-3 px-4">
                          <button
                            type="button"
                            onClick={() => openInspectDrawer(pol, 'overview')}
                            className="font-semibold text-primary hover:underline tabular-nums text-left cursor-pointer"
                          >
                            {pol.policyNumber}
                          </button>
                          <div className="font-semibold text-foreground mt-0.5">
                            {pol.customerName}
                          </div>
                          <div className="text-[11px] text-muted-foreground tabular-nums">
                            {pol.phone} · {pol.email}
                          </div>
                        </td>

                        {/* 2. Insurance Company & Plan Name */}
                        <td className="py-3 px-4">
                          <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent">
                            <Building2
                              className="w-3 h-3 shrink-0"
                              aria-hidden="true"
                            />
                            <span>
                              {pol.insuranceCompany || 'Tata AIA Life Insurance'}
                            </span>
                          </div>
                          <div className="font-medium text-foreground mt-0.5">
                            {pol.planName}
                          </div>
                          <div className="text-[11px] text-muted-foreground tabular-nums">
                            Sum Assured: ₹{pol.sumAssuredCrore} Cr
                          </div>
                        </td>

                        {/* 3. Start Date, Policy Term, PPT & Maturity Date */}
                        <td className="py-3 px-4 tabular-nums whitespace-nowrap">
                          <div className="text-xs text-foreground">
                            <span className="text-muted-foreground">Start:</span>{' '}
                            <span className="font-medium">{pol.issueDate}</span>
                          </div>
                          <div className="text-[11px] text-muted-foreground mt-0.5">
                            Term:{' '}
                            <span className="font-semibold text-foreground">
                              {pol.policyTermYears ? `${pol.policyTermYears} Yrs` : '—'}
                            </span>{' '}
                            · PPT:{' '}
                            <span className="font-semibold text-foreground">
                              {pol.premiumPaymentTermYears
                                ? `${pol.premiumPaymentTermYears} Yrs`
                                : '—'}
                            </span>
                          </div>
                          <div className="text-[11px] text-accent mt-0.5">
                            Maturity:{' '}
                            {pol.maturityDate ||
                              (pol.policyTermYears
                                ? computeMaturityDate(
                                    pol.issueDate,
                                    pol.policyTermYears
                                  )
                                : '—')}
                          </div>
                        </td>

                        {/* 4. Annual Premium & Payment Frequency */}
                        <td className="py-3 px-4 text-right tabular-nums whitespace-nowrap">
                          <div className="font-semibold text-foreground">
                            ₹{pol.annualPremium.toLocaleString('en-IN')} / yr
                          </div>
                          <div className="text-[11px] font-semibold text-primary">
                            {FREQ_LABELS[pol.paymentFrequency]} · ₹
                            {installmentAmt.toLocaleString('en-IN')}
                          </div>
                          {(pol.pendingPaymentAmount || 0) > 0 && (
                            <div className="text-[11px] font-semibold text-danger mt-0.5">
                              Pending Due: ₹
                              {(pol.pendingPaymentAmount || 0).toLocaleString(
                                'en-IN'
                              )}
                            </div>
                          )}
                        </td>

                        {/* 5. Nominee & Policy Documents */}
                        <td className="py-3 px-4">
                          <div className="text-xs font-medium text-foreground">
                            {pol.nomineeName}
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            Relation: {pol.nomineeRelation}
                          </div>
                          <button
                            type="button"
                            onClick={() => openInspectDrawer(pol, 'docs')}
                            className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded border border-border bg-background hover:border-accent text-[11px] font-semibold text-primary cursor-pointer tabular-nums whitespace-nowrap shrink-0"
                          >
                            <FileText className="w-3 h-3" aria-hidden="true" />
                            <span>
                              {linkedDocs.length > 0
                                ? `${linkedDocs.length} Policy Doc(s)`
                                : 'Attach Doc'}
                            </span>
                          </button>
                        </td>

                        {/* 6. Policy Status & Renewal Details */}
                        <td className="py-3 px-4 tabular-nums whitespace-nowrap">
                          <span
                            className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold ${
                              STATUS_BADGE[pol.status]
                            }`}
                          >
                            {STATUS_LABELS[pol.status]}
                          </span>
                          <div
                            className={`font-semibold text-xs mt-1 ${
                              isDue
                                ? 'text-danger'
                                : isSoon
                                  ? 'text-warning'
                                  : 'text-foreground'
                            }`}
                          >
                            Next Due: {pol.nextDueDate}
                            {pol.status !== 'matured' && daysLeft !== null && (
                              <span className="ml-1 text-[11px]">
                                (
                                {daysLeft < 0
                                  ? `${Math.abs(daysLeft)}d overdue`
                                  : daysLeft === 0
                                    ? 'Today'
                                    : `${daysLeft}d left`}
                                )
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            Last Paid: {pol.lastPaymentDate || '—'}
                          </div>
                        </td>

                        {/* 7. Actions */}
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openInspectDrawer(pol, 'overview')}
                              aria-label={`View full details for ${pol.policyNumber}`}
                              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold rounded-md border border-border bg-background hover:border-primary/60 text-primary cursor-pointer whitespace-nowrap shrink-0"
                            >
                              <Eye className="w-3 h-3" aria-hidden="true" />
                              <span>360°</span>
                            </button>
                            {canEdit && (
                              <button
                                type="button"
                                onClick={() => void handleRecordRenewal(pol)}
                                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold rounded-md bg-success text-success-foreground hover:opacity-95 cursor-pointer whitespace-nowrap shrink-0"
                              >
                                <CheckCircle2
                                  className="w-3 h-3"
                                  aria-hidden="true"
                                />
                                <span>Renew</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setReceiptPolicy(pol)}
                              aria-label={`Open receipt for ${pol.policyNumber}`}
                              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold rounded-md border border-border bg-background hover:border-accent cursor-pointer whitespace-nowrap shrink-0"
                            >
                              <Receipt className="w-3 h-3" aria-hidden="true" />
                              <span>Receipt</span>
                            </button>
                            {canEdit && (
                              <button
                                type="button"
                                onClick={() => openEditModal(pol)}
                                aria-label={`Edit policy ${pol.policyNumber}`}
                                className="p-1.5 rounded-md border border-border bg-background text-primary hover:border-primary/60 cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            )}
                            {canDelete && (
                              <button
                                type="button"
                                disabled={deletingId === pol.id}
                                onClick={() => void handleDeletePolicy(pol)}
                                aria-label={`Delete policy ${pol.policyNumber}`}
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
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {customers360.length === 0 ? (
            <div className="md:col-span-2 bg-card border border-border rounded-lg p-8 text-center text-xs text-muted-foreground">
              No customers yet. Leads, policies, and claims unify automatically
              in Customers 360°.
            </div>
          ) : (
            customers360.map((cust) => (
              <div
                key={cust.key}
                className="bg-card border border-border rounded-lg p-5 space-y-3"
              >
                <div className="flex items-start justify-between gap-2 border-b border-border pb-3">
                  <div>
                    <h3 className="font-heading text-base text-foreground">
                      {cust.name}
                    </h3>
                    <div className="text-xs text-muted-foreground tabular-nums">
                      {cust.phone} · {cust.email}
                    </div>
                  </div>
                  {cust.leads[0] && (
                    <button
                      type="button"
                      onClick={() => onSelectLead(cust.leads[0].id)}
                      className="text-xs font-semibold text-accent hover:underline cursor-pointer shrink-0"
                    >
                      Inspect Lead
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-4 gap-2 text-center bg-muted/50 rounded-md p-2.5 text-xs tabular-nums">
                  <div>
                    <div className="font-bold text-accent">
                      {cust.leads.length}
                    </div>
                    <div className="text-muted-foreground">Leads</div>
                  </div>
                  <div>
                    <div className="font-bold text-success">
                      {cust.policies.length}
                    </div>
                    <div className="text-muted-foreground">Policies</div>
                  </div>
                  <div>
                    <div className="font-bold text-danger">
                      {cust.claims.length}
                    </div>
                    <div className="text-muted-foreground">Claims</div>
                  </div>
                  <div>
                    <div className="font-bold text-primary">
                      {cust.files.length}
                    </div>
                    <div className="text-muted-foreground">Files</div>
                  </div>
                </div>

                {cust.policies.length > 0 && (
                  <div className="space-y-1.5 text-xs">
                    {cust.policies.map((pol) => (
                      <button
                        key={pol.id}
                        type="button"
                        onClick={() => openInspectDrawer(pol, 'overview')}
                        className="w-full flex items-center justify-between text-muted-foreground hover:text-foreground tabular-nums text-left cursor-pointer py-1 px-2 rounded hover:bg-muted/50"
                      >
                        <span className="text-foreground font-medium truncate">
                          {pol.policyNumber} · {pol.planName}
                        </span>
                        <span>Due {pol.nextDueDate}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* Policy 360° Tracking Drawer / Modal (All 14 Fields, Policy Documents & Renewal Details) */}
      {inspectPolicy && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Policy 360 Tracking for ${inspectPolicy.policyNumber}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy/50 p-4"
        >
          <div className="w-full max-w-3xl bg-card border border-border rounded-lg p-6 max-h-[90vh] overflow-y-auto space-y-5">
            {/* Drawer Header */}
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-accent">
                    {inspectPolicy.insuranceCompany || 'Tata AIA Life Insurance'}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                      STATUS_BADGE[inspectPolicy.status]
                    }`}
                  >
                    {STATUS_LABELS[inspectPolicy.status]}
                  </span>
                </div>
                <h3 className="font-heading text-lg text-foreground mt-1 tabular-nums">
                  {inspectPolicy.policyNumber} · {inspectPolicy.customerName}
                </h3>
                <p className="text-xs text-muted-foreground tabular-nums">
                  {inspectPolicy.planName} · {inspectPolicy.phone} ·{' '}
                  {inspectPolicy.email}
                </p>
              </div>

              <div className="flex items-center gap-2">
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = inspectPolicy;
                      setInspectPolicyId(null);
                      openEditModal(target);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-md border border-border bg-background hover:border-primary/60 text-primary cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Edit Policy</span>
                  </button>
                )}
                {canEdit &&
                  (isAdmin ||
                    inspectPolicy.assignedToUid === user.uid ||
                    inspectPolicy.createdByUid === user.uid) && (
                    <button
                      type="button"
                      disabled={deletingId === inspectPolicy.id}
                      onClick={() => void handleDeletePolicy(inspectPolicy)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-md border border-border bg-background hover:border-danger/60 hover:bg-danger/5 text-danger disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Delete</span>
                    </button>
                  )}
                <button
                  type="button"
                  onClick={() => setInspectPolicyId(null)}
                  aria-label="Close policy tracking dialog"
                  className="p-1.5 text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Sub-navigation inside 360 Drawer */}
            <div className="flex flex-wrap gap-2 border-b border-border pb-3">
              <button
                type="button"
                onClick={() => setDrawerTab('overview')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap shrink-0 ${
                  drawerTab === 'overview'
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted text-muted-foreground hover:text-foreground'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                <span>All 14 Policy Fields</span>
              </button>
              <button
                type="button"
                onClick={() => setDrawerTab('renewal')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap shrink-0 ${
                  drawerTab === 'renewal'
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted text-muted-foreground hover:text-foreground'
                }`}
              >
                <CalendarClock className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Renewal Details &amp; History</span>
              </button>
              <button
                type="button"
                onClick={() => setDrawerTab('docs')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap shrink-0 ${
                  drawerTab === 'docs'
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted text-muted-foreground hover:text-foreground'
                }`}
              >
                <Paperclip className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  Policy Documents (
                  {(linkedDocsByPolicyId[inspectPolicy.id] || []).length})
                </span>
              </button>
            </div>

            {drawerTab === 'overview' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs tabular-nums">
                  <div className="bg-muted/40 border border-border rounded-md p-3">
                    <div className="text-muted-foreground">1. Policy Number</div>
                    <div className="font-semibold text-foreground mt-0.5">
                      {inspectPolicy.policyNumber}
                    </div>
                  </div>
                  <div className="bg-muted/40 border border-border rounded-md p-3">
                    <div className="text-muted-foreground">2. Customer Name</div>
                    <div className="font-semibold text-foreground mt-0.5">
                      {inspectPolicy.customerName}
                    </div>
                  </div>
                  <div className="bg-muted/40 border border-border rounded-md p-3">
                    <div className="text-muted-foreground">
                      3. Insurance Company
                    </div>
                    <div className="font-semibold text-accent mt-0.5">
                      {inspectPolicy.insuranceCompany || 'Tata AIA Life Insurance'}
                    </div>
                  </div>
                  <div className="bg-muted/40 border border-border rounded-md p-3">
                    <div className="text-muted-foreground">4. Plan Name</div>
                    <div className="font-semibold text-foreground mt-0.5">
                      {inspectPolicy.planName}
                    </div>
                  </div>
                  <div className="bg-muted/40 border border-border rounded-md p-3">
                    <div className="text-muted-foreground">
                      5. Policy Start Date
                    </div>
                    <div className="font-semibold text-foreground mt-0.5">
                      {inspectPolicy.issueDate}
                    </div>
                  </div>
                  <div className="bg-muted/40 border border-border rounded-md p-3">
                    <div className="text-muted-foreground">6. Policy Term</div>
                    <div className="font-semibold text-foreground mt-0.5">
                      {inspectPolicy.policyTermYears
                        ? `${inspectPolicy.policyTermYears} Years`
                        : '—'}
                    </div>
                  </div>
                  <div className="bg-muted/40 border border-border rounded-md p-3">
                    <div className="text-muted-foreground">
                      7. PPT (Premium Pay Term)
                    </div>
                    <div className="font-semibold text-foreground mt-0.5">
                      {inspectPolicy.premiumPaymentTermYears
                        ? `${inspectPolicy.premiumPaymentTermYears} Years`
                        : '—'}
                    </div>
                  </div>
                  <div className="bg-muted/40 border border-border rounded-md p-3">
                    <div className="text-muted-foreground">8. Annual Premium</div>
                    <div className="font-semibold text-success mt-0.5">
                      ₹{inspectPolicy.annualPremium.toLocaleString('en-IN')} / yr
                      (Cover ₹{inspectPolicy.sumAssuredCrore} Cr)
                    </div>
                  </div>
                  <div className="bg-muted/40 border border-border rounded-md p-3">
                    <div className="text-muted-foreground">
                      9. Payment Frequency
                    </div>
                    <div className="font-semibold text-foreground mt-0.5">
                      {FREQ_LABELS[inspectPolicy.paymentFrequency]} (₹
                      {getInstallmentAmount(
                        inspectPolicy.annualPremium,
                        inspectPolicy.paymentFrequency
                      ).toLocaleString('en-IN')}
                      )
                    </div>
                  </div>
                  <div className="bg-muted/40 border border-border rounded-md p-3">
                    <div className="text-muted-foreground">10. Policy Status</div>
                    <div className="mt-1">
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold ${
                          STATUS_BADGE[inspectPolicy.status]
                        }`}
                      >
                        {STATUS_LABELS[inspectPolicy.status]}
                      </span>
                    </div>
                  </div>
                  <div className="bg-muted/40 border border-border rounded-md p-3">
                    <div className="text-muted-foreground">11. Maturity Date</div>
                    <div className="font-semibold text-accent mt-0.5">
                      {inspectPolicy.maturityDate ||
                        (inspectPolicy.policyTermYears
                          ? computeMaturityDate(
                              inspectPolicy.issueDate,
                              inspectPolicy.policyTermYears
                            )
                          : '—')}
                    </div>
                  </div>
                  <div className="bg-muted/40 border border-border rounded-md p-3">
                    <div className="text-muted-foreground">12. Nominee</div>
                    <div className="font-semibold text-foreground mt-0.5">
                      {inspectPolicy.nomineeName} ({inspectPolicy.nomineeRelation})
                    </div>
                  </div>
                  <div className="bg-primary/5 border border-primary/20 rounded-md p-3">
                    <div className="text-primary font-medium">
                      13. Policy Documents
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-1">
                      <span className="font-semibold text-foreground">
                        {(linkedDocsByPolicyId[inspectPolicy.id] || []).length}{' '}
                        Attached File(s)
                      </span>
                      <button
                        type="button"
                        onClick={() => setDrawerTab('docs')}
                        className="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                      >
                        Manage Docs
                      </button>
                    </div>
                  </div>
                  <div className="sm:col-span-2 bg-warning/5 border border-warning/25 rounded-md p-3">
                    <div className="text-warning font-medium">
                      14. Renewal Details
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mt-1">
                      <span className="font-semibold text-foreground">
                        Next Due: {inspectPolicy.nextDueDate} · Last Paid:{' '}
                        {inspectPolicy.lastPaymentDate || '—'} · Pending: ₹
                        {(
                          inspectPolicy.pendingPaymentAmount || 0
                        ).toLocaleString('en-IN')}
                      </span>
                      <button
                        type="button"
                        onClick={() => setDrawerTab('renewal')}
                        className="text-[11px] font-semibold text-warning hover:underline cursor-pointer"
                      >
                        View Renewal Schedule
                      </button>
                    </div>
                  </div>
                </div>

                {inspectPolicy.notes && (
                  <div className="bg-muted/30 border border-border rounded-md p-3 text-xs">
                    <span className="font-semibold text-foreground">
                      Servicing Notes:{' '}
                    </span>
                    <span className="text-muted-foreground">
                      {inspectPolicy.notes}
                    </span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border">
                  <div className="text-[11px] text-muted-foreground inline-flex items-center gap-1">
                    <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Advisor: {inspectPolicy.assignedToName}</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setReceiptPolicy(inspectPolicy)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border border-border bg-background hover:border-accent cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Receipt className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Official Receipt</span>
                    </button>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => void handleRecordRenewal(inspectPolicy)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md bg-success text-success-foreground hover:opacity-95 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Mark Renewed &amp; Issue Receipt</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {drawerTab === 'renewal' && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
                  <div className="bg-muted/45 border border-border rounded-md p-3">
                    <div className="text-warning font-semibold">
                      Next Renewal Date
                    </div>
                    <div className="font-heading text-base text-foreground mt-1">
                      {inspectPolicy.nextDueDate}
                    </div>
                  </div>
                  <div className="bg-muted/45 border border-border rounded-md p-3">
                    <div className="text-success font-semibold">
                      Installment Amount
                    </div>
                    <div className="font-heading text-base text-foreground mt-1">
                      ₹
                      {getInstallmentAmount(
                        inspectPolicy.annualPremium,
                        inspectPolicy.paymentFrequency
                      ).toLocaleString('en-IN')}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      {FREQ_LABELS[inspectPolicy.paymentFrequency]}
                    </div>
                  </div>
                  <div className="bg-muted/45 border border-border rounded-md p-3">
                    <div className="text-accent font-semibold">
                      Last Payment Date
                    </div>
                    <div className="font-heading text-base text-foreground mt-1">
                      {inspectPolicy.lastPaymentDate || '—'}
                    </div>
                  </div>
                  <div className="bg-muted/45 border border-border rounded-md p-3">
                    <div className="text-danger font-semibold">
                      Pending Due
                    </div>
                    <div className="font-heading text-base text-foreground mt-1">
                      ₹
                      {(inspectPolicy.pendingPaymentAmount || 0).toLocaleString(
                        'en-IN'
                      )}
                    </div>
                  </div>
                </div>

                {inspectPolicy.notes && (
                  <div className="bg-muted/40 border border-border rounded-md p-3 text-xs">
                    <strong className="text-foreground">
                      Renewal &amp; Servicing Instructions:
                    </strong>{' '}
                    <span className="text-muted-foreground">
                      {inspectPolicy.notes}
                    </span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="font-heading text-sm text-foreground">
                    Renewal &amp; Payment History
                  </h4>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => void handleRecordRenewal(inspectPolicy)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-success text-success-foreground hover:opacity-95 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Record Renewal Now</span>
                    </button>
                  )}
                </div>

                {(paymentsByPolicyId[inspectPolicy.id] || []).length === 0 ? (
                  <div className="border border-border rounded-md p-5 text-center text-xs text-muted-foreground">
                    No separate payment receipts recorded yet for{' '}
                    {inspectPolicy.policyNumber}. Click &ldquo;Record Renewal
                    Now&rdquo; to log a renewal installment and generate a
                    receipt.
                  </div>
                ) : (
                  <div className="border border-border rounded-md overflow-hidden">
                    <table className="w-full text-left border-collapse text-xs tabular-nums">
                      <thead>
                        <tr className="bg-muted border-b border-border text-muted-foreground">
                          <th className="py-2 px-3">Receipt</th>
                          <th className="py-2 px-3">Due / Paid Date</th>
                          <th className="py-2 px-3">Mode</th>
                          <th className="py-2 px-3 text-right">Amount</th>
                          <th className="py-2 px-3">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {(paymentsByPolicyId[inspectPolicy.id] || []).map(
                          (pay) => (
                            <tr key={pay.id}>
                              <td className="py-2 px-3 font-medium text-foreground">
                                {pay.receiptNumber}
                              </td>
                              <td className="py-2 px-3 text-muted-foreground">
                                {pay.paymentDate || pay.dueDate}
                              </td>
                              <td className="py-2 px-3 text-muted-foreground">
                                {pay.paymentMode}
                              </td>
                              <td className="py-2 px-3 text-right font-semibold text-foreground">
                                ₹{pay.amount.toLocaleString('en-IN')}
                              </td>
                              <td className="py-2 px-3 font-semibold text-success">
                                {pay.status.toUpperCase()}
                              </td>
                            </tr>
                          )
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {drawerTab === 'docs' && (
              <div className="space-y-4">
                {canEdit && (
                  <form
                    onSubmit={handleUploadPolicyDoc}
                    className="bg-muted/35 border border-border rounded-md p-4 space-y-3"
                  >
                    <div className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                      <Upload className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                      <span>
                        Upload Policy Document ({inspectPolicy.policyNumber})
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold mb-1">
                          Document Type
                        </label>
                        <select
                          value={docCategory}
                          onChange={(e) =>
                            setDocCategory(
                              e.target.value as PolicyDocCategoryOption
                            )
                          }
                          className="w-full px-2.5 py-2 text-xs bg-background border border-border rounded-md"
                        >
                          {POLICY_DOC_CATEGORIES.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold mb-1">
                          Document Title *
                        </label>
                        <input
                          type="text"
                          required
                          value={docTitle}
                          onChange={(e) => setDocTitle(e.target.value)}
                          placeholder="e.g., Policy Copy Bond"
                          className="w-full px-2.5 py-2 text-xs bg-background border border-border rounded-md"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold mb-1">
                          Select File (PDF, Image, Text ≤ 3.5 MB) *
                        </label>
                        <input
                          ref={drawerFileInputRef}
                          type="file"
                          required
                          onChange={handleDrawerDocPicked}
                          className="w-full text-xs file:mr-2 file:py-1.5 file:px-2.5 file:rounded file:border-0 file:bg-primary file:text-primary-foreground file:text-xs file:font-semibold"
                        />
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <input
                        type="text"
                        value={docNotes}
                        onChange={(e) => setDocNotes(e.target.value)}
                        placeholder="Optional document notes (e.g., Endorsement updated, signed copy)"
                        className="flex-1 min-w-[200px] px-2.5 py-1.5 text-xs bg-background border border-border rounded-md"
                      />
                      <button
                        type="submit"
                        disabled={uploadingDoc}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {uploadingDoc ? 'Uploading...' : 'Attach Document'}
                        </span>
                      </button>
                    </div>
                  </form>
                )}

                {(linkedDocsByPolicyId[inspectPolicy.id] || []).length === 0 ? (
                  <div className="border border-border rounded-md p-6 text-center text-xs text-muted-foreground">
                    No policy documents linked to {inspectPolicy.policyNumber}{' '}
                    yet. Upload the Policy Copy, Proposal Form, or Payment
                    Receipt above.
                  </div>
                ) : (
                  <div className="divide-y divide-border border border-border rounded-md">
                    {(linkedDocsByPolicyId[inspectPolicy.id] || []).map((doc) => {
                      const canDeleteThisDoc =
                        canEdit &&
                        (isAdmin || doc.uploadedByUid === user.uid);
                      return (
                        <div
                          key={doc.id}
                          className="p-3 flex flex-wrap items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-xs text-foreground truncate">
                                {doc.title}
                              </span>
                              <span className="px-2 py-0.5 rounded bg-primary/10 text-primary text-[10px] font-semibold">
                                {getDocCategoryLabel(doc.category)}
                              </span>
                            </div>
                            <div className="text-[11px] text-muted-foreground tabular-nums mt-0.5">
                              {doc.fileName} · {formatBytes(doc.fileSizeBytes)} ·
                              Uploaded by {doc.uploadedByName}
                            </div>
                            {doc.notes && (
                              <div className="text-[11px] text-muted-foreground mt-0.5 truncate">
                                {doc.notes}
                              </div>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleOpenOrDownloadDoc(doc)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded border border-border bg-background hover:border-accent cursor-pointer whitespace-nowrap shrink-0"
                            >
                              {doc.storageMode === 'external_link' ? (
                                <ExternalLink
                                  className="w-3 h-3"
                                  aria-hidden="true"
                                />
                              ) : (
                                <Download
                                  className="w-3 h-3"
                                  aria-hidden="true"
                                />
                              )}
                              <span>Open</span>
                            </button>
                            {canDeleteThisDoc && (
                              <button
                                type="button"
                                disabled={deletingDocId === doc.id}
                                onClick={() => void handleDeleteDoc(doc)}
                                aria-label={`Delete document ${doc.title}`}
                                className="p-1.5 rounded border border-border bg-background text-danger hover:border-danger/60 hover:bg-danger/5 disabled:opacity-50 cursor-pointer"
                              >
                                <Trash2
                                  className="w-3.5 h-3.5"
                                  aria-hidden="true"
                                />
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
          </div>
        </div>
      )}

      {/* Official Premium Receipt Modal */}
      {receiptPolicy && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Official Premium Payment Receipt"
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy/50 p-4"
        >
          <div className="w-full max-w-md bg-card border border-border rounded-lg p-6 space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-border pb-3">
              <div>
                <div className="text-xs font-semibold text-accent">
                  REVINSURE Advisory Desk
                </div>
                <h3 className="font-heading text-lg text-foreground">
                  Official Premium Payment Receipt
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setReceiptPolicy(null)}
                aria-label="Close receipt"
                className="text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-2 text-xs tabular-nums">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Receipt Reference:</span>
                <span className="font-semibold text-foreground">
                  RCPT-{receiptPolicy.policyNumber}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Insurance Company:</span>
                <span className="font-semibold text-foreground">
                  {receiptPolicy.insuranceCompany || 'Tata AIA Life Insurance'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Policyholder:</span>
                <span className="font-semibold text-foreground">
                  {receiptPolicy.customerName}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Policy Number:</span>
                <span className="font-semibold text-foreground">
                  {receiptPolicy.policyNumber}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Plan &amp; Cover:</span>
                <span className="font-semibold text-foreground">
                  {receiptPolicy.planName} (₹{receiptPolicy.sumAssuredCrore} Cr)
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Term / PPT:</span>
                <span className="font-semibold text-foreground">
                  {receiptPolicy.policyTermYears || '—'} Yrs /{' '}
                  {receiptPolicy.premiumPaymentTermYears || '—'} Yrs
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Annual Premium:</span>
                <span className="font-semibold text-success">
                  ₹{receiptPolicy.annualPremium.toLocaleString('en-IN')} (
                  {FREQ_LABELS[receiptPolicy.paymentFrequency]})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Nominee:</span>
                <span className="font-semibold text-foreground">
                  {receiptPolicy.nomineeName} ({receiptPolicy.nomineeRelation})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Last Paid Date:</span>
                <span className="font-semibold text-foreground">
                  {receiptPolicy.lastPaymentDate || todayStr}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Next Due Date:</span>
                <span className="font-semibold text-accent">
                  {receiptPolicy.nextDueDate}
                </span>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => handleDownloadReceipt(receiptPolicy)}
                className="px-4 py-2 text-xs font-semibold rounded-md bg-navy text-navy-foreground cursor-pointer"
              >
                Download Receipt (.txt)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Policy Modal (All 14 Fields + Optional Direct Policy Doc Upload) */}
      {isAddOpen &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={editingPolicy ? 'Edit Policy Record' : 'Add Policy Record'}
            className="fixed inset-0 z-[100] flex items-center justify-center bg-navy/55 p-4"
          >
            <div className="w-full max-w-3xl bg-card border border-border rounded-lg p-6 max-h-[92vh] overflow-y-auto space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h3 className="font-heading text-lg text-foreground">
                  {editingPolicy
                    ? `Edit Policy · ${editingPolicy.policyNumber}`
                    : 'Issue & Track Insurance Policy'}
                </h3>
                <p className="text-[11px] text-muted-foreground">
                  All 14 tracking fields: Policy No, Customer, Insurer, Plan,
                  Start Date, Term, PPT, Annual Premium, Frequency, Status,
                  Maturity, Nominee, Policy Document &amp; Renewal Details.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsAddOpen(false);
                  setEditingPolicy(null);
                }}
                aria-label="Close modal"
                className="text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSavePolicy} className="space-y-4">
              {modalError && (
                <div
                  role="alert"
                  className="px-3 py-2 rounded-md border border-danger/40 bg-danger/10 text-xs font-semibold text-danger"
                >
                  {modalError}
                </div>
              )}
              {!editingPolicy && (customers.length > 0 || leads.length > 0) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-muted/40 border border-border rounded-md p-3">
                  {customers.length > 0 && (
                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        Prefill from Customer Directory
                      </label>
                      <select
                        value={selectedCustomerId}
                        onChange={(e) =>
                          handlePrefillFromCustomer(e.target.value)
                        }
                        className="w-full px-3 py-2 text-xs bg-background border border-border rounded-md"
                      >
                        <option value="">Select customer...</option>
                        {customers.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.fullName} · {c.phone}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  {leads.length > 0 && (
                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        Prefill from Lead Pipeline
                      </label>
                      <select
                        value={linkedLeadId}
                        onChange={(e) => handlePrefillFromLead(e.target.value)}
                        className="w-full px-3 py-2 text-xs bg-background border border-border rounded-md"
                      >
                        <option value="">Select lead...</option>
                        {leads.map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.fullName} · {l.planName} ({l.stage})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              )}

              {/* Section 1: Policy, Customer & Insurer Identity */}
              <div className="space-y-3">
                <div className="text-xs font-semibold text-primary border-b border-border pb-1">
                  1. Policy Identity, Customer &amp; Insurance Company
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      Policy Number *
                      {editingPolicy && !isAdmin && (
                        <span className="ml-1 text-[10px] font-normal text-muted-foreground">
                          (Admin only on edit)
                        </span>
                      )}
                    </label>
                    <input
                      type="text"
                      required
                      disabled={Boolean(editingPolicy) && !isAdmin}
                      value={policyNumber}
                      onChange={(e) => setPolicyNumber(e.target.value)}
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
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      Insurance Company *
                    </label>
                    <input
                      type="text"
                      required
                      list="crm-insurer-presets"
                      value={insuranceCompany}
                      onChange={(e) => setInsuranceCompany(e.target.value)}
                      placeholder="Select or type insurer"
                      className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                    />
                    <datalist id="crm-insurer-presets">
                      {availableInsurers.map((ins) => (
                        <option key={ins} value={ins} />
                      ))}
                    </datalist>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      Plan Name *
                    </label>
                    <input
                      type="text"
                      required
                      list="crm-policy-plans"
                      value={planName}
                      onChange={(e) => setPlanName(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                    />
                    <datalist id="crm-policy-plans">
                      {availablePlanOptions.map((name) => (
                        <option key={name} value={name} />
                      ))}
                    </datalist>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      Mobile / Phone *
                    </label>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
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
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                    />
                  </div>
                </div>
              </div>

              {/* Section 2: Dates, Term, PPT & Maturity */}
              <div className="space-y-3">
                <div className="text-xs font-semibold text-accent border-b border-border pb-1">
                  2. Policy Start Date, Term, PPT &amp; Maturity Date
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      Policy Start Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={issueDate}
                      onChange={(e) => {
                        const nextStart = e.target.value;
                        setIssueDate(nextStart);
                        const termN = Number(policyTermYears);
                        if (termN >= 1 && nextStart) {
                          setMaturityDate(computeMaturityDate(nextStart, termN));
                        }
                        if (!editingPolicy && nextStart) {
                          setNextDueDate(
                            computeNextRenewalDate(nextStart, paymentFrequency)
                          );
                          setLastPaymentDate(nextStart);
                        }
                      }}
                      className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      Policy Term (Years)
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="100"
                      value={policyTermYears}
                      onChange={(e) => {
                        setPolicyTermYears(e.target.value);
                        const n = Number(e.target.value);
                        if (n >= 1 && issueDate) {
                          setMaturityDate(computeMaturityDate(issueDate, n));
                        }
                      }}
                      className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      PPT (Pay Term Yrs)
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="100"
                      value={premiumPaymentTermYears}
                      onChange={(e) =>
                        setPremiumPaymentTermYears(e.target.value)
                      }
                      className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      Maturity Date
                    </label>
                    <input
                      type="date"
                      value={maturityDate}
                      onChange={(e) => setMaturityDate(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md tabular-nums"
                    />
                  </div>
                </div>
              </div>

              {/* Section 3: Premium, Frequency, Status & Nominee */}
              <div className="space-y-3">
                <div className="text-xs font-semibold text-success border-b border-border pb-1">
                  3. Premium, Frequency, Policy Status &amp; Nominee
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      Annual Premium (₹) *
                    </label>
                    <input
                      type="number"
                      required
                      min="1000"
                      value={annualPremium}
                      onChange={(e) => setAnnualPremium(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      Payment Frequency *
                    </label>
                    <select
                      value={paymentFrequency}
                      onChange={(e) => {
                        const nextFreq = e.target.value as PaymentFrequency;
                        setPaymentFrequency(nextFreq);
                        if (!editingPolicy && issueDate) {
                          setNextDueDate(
                            computeNextRenewalDate(issueDate, nextFreq)
                          );
                        }
                      }}
                      className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                    >
                      {(Object.keys(FREQ_LABELS) as PaymentFrequency[]).map(
                        (f) => (
                          <option key={f} value={f}>
                            {FREQ_LABELS[f]}
                          </option>
                        )
                      )}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      Policy Status *
                    </label>
                    <select
                      value={policyStatus}
                      onChange={(e) =>
                        setPolicyStatus(e.target.value as PolicyStatus)
                      }
                      className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                    >
                      {(Object.keys(STATUS_LABELS) as PolicyStatus[]).map(
                        (st) => (
                          <option key={st} value={st}>
                            {STATUS_LABELS[st]}
                          </option>
                        )
                      )}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      Sum Assured (Cr)
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0.1"
                      max="100"
                      value={sumAssuredCrore}
                      onChange={(e) => setSumAssuredCrore(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md tabular-nums"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      Nominee Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={nomineeName}
                      onChange={(e) => setNomineeName(e.target.value)}
                      placeholder="Full name of nominee"
                      className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      Nominee Relation *
                    </label>
                    <input
                      type="text"
                      required
                      value={nomineeRelation}
                      onChange={(e) => setNomineeRelation(e.target.value)}
                      placeholder="e.g., Spouse, Son, Daughter, Parent"
                      className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                    />
                  </div>
                </div>
              </div>

              {/* Section 4: Renewal Details */}
              <div className="space-y-3">
                <div className="text-xs font-semibold text-warning border-b border-border pb-1">
                  4. Renewal Details &amp; Servicing Schedule
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      Next Renewal Due Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={nextDueDate}
                      onChange={(e) => setNextDueDate(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      Last Payment Date
                    </label>
                    <input
                      type="date"
                      value={lastPaymentDate}
                      onChange={(e) => setLastPaymentDate(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      Pending Due Amount (₹)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={pendingPaymentAmount}
                      onChange={(e) => setPendingPaymentAmount(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md tabular-nums"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Renewal &amp; Servicing Notes (optional)
                  </label>
                  <input
                    type="text"
                    maxLength={500}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="ECS/Auto-debit active, grace reminder notes, rider details..."
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                  />
                </div>
              </div>

              {/* Section 5: Attach Policy Document Directly */}
              <div className="space-y-2 bg-muted/45 border border-border rounded-md p-3">
                <div className="text-xs font-semibold text-primary">
                  5. Policy Document (Optional — Attach Policy Copy, Proposal or
                  Receipt)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold mb-1">
                      Document Type
                    </label>
                    <select
                      value={modalDocCategory}
                      onChange={(e) =>
                        setModalDocCategory(
                          e.target.value as PolicyDocCategoryOption
                        )
                      }
                      className="w-full px-2.5 py-1.5 text-xs bg-background border border-border rounded-md"
                    >
                      {POLICY_DOC_CATEGORIES.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold mb-1">
                      Document Title
                    </label>
                    <input
                      type="text"
                      value={modalDocTitle}
                      onChange={(e) => setModalDocTitle(e.target.value)}
                      placeholder="Auto-filled from file name"
                      className="w-full px-2.5 py-1.5 text-xs bg-background border border-border rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold mb-1">
                      Choose Policy File (≤ 3.5 MB)
                    </label>
                    <input
                      ref={modalFileInputRef}
                      type="file"
                      onChange={(e) => {
                        const f = e.target.files?.[0] || null;
                        setModalDocFile(f);
                        if (f && !modalDocTitle.trim()) {
                          setModalDocTitle(
                            `${policyNumber} - ${f.name.replace(/\.[^.]+$/, '')}`.slice(
                              0,
                              120
                            )
                          );
                        }
                      }}
                      className="w-full text-xs file:mr-2 file:py-1 file:px-2 file:rounded file:border-0 file:bg-primary file:text-primary-foreground file:text-xs file:font-semibold"
                    />
                  </div>
                </div>
              </div>

              {modalError && (
                <div
                  role="alert"
                  className="px-3 py-2 rounded-md border border-danger/40 bg-danger/10 text-xs font-semibold text-danger"
                >
                  {modalError}
                </div>
              )}

              <button
                type="submit"
                disabled={savingPolicy}
                className="w-full py-2.5 text-sm font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer"
              >
                {savingPolicy
                  ? 'Saving Policy...'
                  : editingPolicy
                    ? 'Save Policy Changes'
                    : 'Save Policy Record'}
              </button>
            </form>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
