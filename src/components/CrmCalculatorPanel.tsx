import { FormEvent, useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Calculator,
  CheckCircle2,
  Download,
  FolderPlus,
  Pencil,
  Printer,
  Save,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { INSURANCE_PLANS } from '../data/insuranceData';
import {
  addDaysToDateInput,
  createCrmFileRecord,
  getIstTimeInput,
  LeadPriority,
  submitCrmMemberQuoteLead,
} from '../services/crmService';

interface CrmCalculatorPanelProps {
  user: User;
  initialPlanName?: string;
  canEdit: boolean;
  onLeadCreated: (leadId: string) => void;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
  onAudit?: (
    action: string,
    module: string,
    entityName?: string,
    details?: string
  ) => void;
}

type PaymentMode = 'monthly' | 'quarterly' | 'half_yearly' | 'annual';

interface SavedQuoteScenario {
  id: string;
  prospectName: string;
  phone: string;
  email: string;
  age: number;
  planName: string;
  coverCrore: number;
  policyTermYears: number;
  pptYears: number;
  paymentMode: PaymentMode;
  annualPremium: number;
  monthlyPremium: number;
  riders: string[];
  createdAt: string;
}

const STORAGE_KEY = 'revinsure_saved_quotes_v1';

export function CrmCalculatorPanel({
  user,
  initialPlanName,
  canEdit,
  onLeadCreated,
  onNotify,
  onError,
  onAudit,
}: CrmCalculatorPanelProps) {
  const [prospectName, setProspectName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [age, setAge] = useState(32);
  const [planName, setPlanName] = useState(
    initialPlanName || INSURANCE_PLANS[0].name
  );
  const [coverCrore, setCoverCrore] = useState(1.5);
  const [policyTermYears, setPolicyTermYears] = useState(30);
  const [pptYears, setPptYears] = useState(15);
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('annual');
  const [isSmoker, setIsSmoker] = useState(false);
  const [isNri, setIsNri] = useState(false);
  const [includeCriticalIllness, setIncludeCriticalIllness] = useState(true);
  const [includeAccidentalRider, setIncludeAccidentalRider] = useState(false);
  const [includeWaiverOfPremium, setIncludeWaiverOfPremium] = useState(false);
  const [includeReturnOfPremium, setIncludeReturnOfPremium] = useState(false);
  const [priority, setPriority] = useState<LeadPriority>('high');
  const [savingLead, setSavingLead] = useState(false);
  const [savingToVault, setSavingToVault] = useState(false);

  const [savedQuotes, setSavedQuotes] = useState<SavedQuoteScenario[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw) as SavedQuoteScenario[];
    } catch {
      // ignore storage read error
    }
    return [];
  });
  const [editingQuoteId, setEditingQuoteId] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(savedQuotes));
    } catch {
      // ignore storage write error
    }
  }, [savedQuotes]);

  const illustration = useMemo(() => {
    const baseMonthly =
      490 * coverCrore * (1 + Math.max(0, age - 25) * 0.045);
    const riderMonthly =
      (includeCriticalIllness ? 185 * coverCrore : 0) +
      (includeAccidentalRider ? 65 * coverCrore : 0) +
      (includeWaiverOfPremium ? 45 * coverCrore : 0);
    const smokerFactor = isSmoker ? 1.38 : 1;
    const termFactor =
      policyTermYears > 30 ? 1.12 : policyTermYears < 20 ? 0.88 : 1;
    const pptMultiplier =
      pptYears < policyTermYears
        ? Math.min(1.65, policyTermYears / Math.max(5, pptYears) * 0.72)
        : 1;
    const ropMultiplier = includeReturnOfPremium ? 1.48 : 1;
    const nriGstFactor = isNri ? 0.847 : 1;

    const monthly = Math.round(
      (baseMonthly + riderMonthly) *
        smokerFactor *
        termFactor *
        pptMultiplier *
        ropMultiplier *
        nriGstFactor
    );
    const annual = Math.round(monthly * 12 * 0.96);
    const modalAmount =
      paymentMode === 'monthly'
        ? monthly
        : paymentMode === 'quarterly'
          ? Math.round(annual * 0.255)
          : paymentMode === 'half_yearly'
            ? Math.round(annual * 0.505)
            : annual;
    const taxSaved80C = Math.round(Math.min(150000, annual) * 0.312);
    const effectivePayYears = Math.min(policyTermYears, pptYears);
    const totalOutflow = annual * effectivePayYears;

    return {
      monthly,
      annual,
      modalAmount,
      taxSaved80C,
      effectivePayYears,
      totalOutflow,
    };
  }, [
    age,
    coverCrore,
    policyTermYears,
    pptYears,
    paymentMode,
    isSmoker,
    isNri,
    includeCriticalIllness,
    includeAccidentalRider,
    includeWaiverOfPremium,
    includeReturnOfPremium,
  ]);

  const multiPlanMatrix = useMemo(() => {
    return INSURANCE_PLANS.slice(0, 5).map((p, idx) => {
      const multiplier = 1 + idx * 0.12;
      const monthlyEst = Math.round(illustration.monthly * multiplier);
      return {
        id: p.id,
        name: p.name,
        uin: p.uin,
        monthlyEst,
        annualEst: Math.round(monthlyEst * 12 * 0.96),
      };
    });
  }, [illustration.monthly]);

  const activeRidersList = useMemo(() => {
    const list: string[] = [];
    if (includeCriticalIllness) list.push('Critical Illness (40 Conditions)');
    if (includeAccidentalRider) list.push('Accidental Death Benefit');
    if (includeWaiverOfPremium) list.push('Waiver of Premium');
    if (includeReturnOfPremium) list.push('Return of Premium');
    return list;
  }, [
    includeCriticalIllness,
    includeAccidentalRider,
    includeWaiverOfPremium,
    includeReturnOfPremium,
  ]);

  const buildProposalText = () => {
    return [
      'REVINSURE · INSURANCE QUOTATION & BENEFIT ILLUSTRATION',
      '========================================================',
      `Generated Date: ${new Date().toLocaleDateString('en-IN')}`,
      `Prepared By: ${user.displayName || user.email || 'CRM Advisor'}`,
      '',
      'PROSPECT & COVERAGE INPUTS',
      '--------------------------',
      `Prospect Name: ${prospectName.trim() || 'Valued Prospect'}`,
      `Phone: ${phone.trim() || 'Not provided'}`,
      `Email: ${email.trim() || 'Not provided'}`,
      `Entry Age: ${age} Years (${isSmoker ? 'Smoker' : 'Non-Smoker'})`,
      `Residency: ${isNri ? 'NRI (18% NRE GST Waiver Applied)' : 'Resident Indian'}`,
      `Selected Plan: ${planName}`,
      `Life Cover (Sum Assured): Rs. ${coverCrore} Crore`,
      `Policy Term: ${policyTermYears} Years`,
      `Premium Payment Term (PPT): ${illustration.effectivePayYears} Years`,
      `Riders Included: ${activeRidersList.length ? activeRidersList.join(', ') : 'Base Protection Only'}`,
      '',
      'PREMIUM ILLUSTRATION SUMMARY',
      '----------------------------',
      `Monthly Indicative Premium: Rs. ${illustration.monthly.toLocaleString('en-IN')}`,
      `Annualized Premium (4% Annual Rebate): Rs. ${illustration.annual.toLocaleString('en-IN')}`,
      `Selected Mode (${paymentMode.toUpperCase()}) Installment: Rs. ${illustration.modalAmount.toLocaleString('en-IN')}`,
      `Estimated Sec 80C Tax Saving: Rs. ${illustration.taxSaved80C.toLocaleString('en-IN')}/yr`,
      `Total Premium Outflow (${illustration.effectivePayYears} yrs): Rs. ${(illustration.totalOutflow / 100000).toFixed(2)} Lakh`,
      '',
      'Disclaimer: Indicative quotation subject to insurer medical & financial underwriting.',
    ].join('\n');
  };

  const handleDownloadProposal = () => {
    const text = buildProposalText();
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Quotation-${(prospectName || 'Proposal').replace(/\s+/g, '-')}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onNotify('Downloaded customer quotation proposal.');
  };

  const handlePrintPdfQuotation = () => {
    window.print();
    onNotify(
      'Opened browser Print / Save as PDF dialog for the Quotation Proposal.'
    );
  };

  const handleSaveIllustrationToVault = async () => {
    if (!canEdit) {
      onError('Only active CRM advisors or administrators can save to vault.');
      return;
    }
    setSavingToVault(true);
    onError('');
    try {
      const content = buildProposalText();
      const docTitle = `Quote: ${prospectName.trim() || 'Prospect'} · ${planName} (₹${coverCrore} Cr)`.slice(
        0,
        120
      );
      await createCrmFileRecord(user, {
        title: docTitle,
        fileName: `quotation-${Date.now()}.txt`,
        category: 'quote_illustration',
        mimeType: 'text/plain',
        fileSizeBytes: new Blob([content]).size,
        storageMode: 'inline_text',
        textContent: content,
        leadId: '',
        leadName: prospectName.trim(),
        assignedToUid: user.uid,
        isTeamResource: true,
        notes: `Term ${policyTermYears}y · PPT ${illustration.effectivePayYears}y · Annual ₹${illustration.annual.toLocaleString('en-IN')}`,
      });
      onNotify(`Saved benefit illustration "${docTitle}" to Document Vault.`);
      onAudit?.('Save Illustration', 'Calculator', docTitle);
    } catch (err: unknown) {
      onError(
        err instanceof Error ? err.message : 'Unable to archive illustration.'
      );
    } finally {
      setSavingToVault(false);
    }
  };

  const handleSaveScenario = () => {
    const scenario: SavedQuoteScenario = {
      id: editingQuoteId || `qt-${Date.now()}`,
      prospectName: prospectName.trim() || 'Unnamed Prospect',
      phone: phone.trim(),
      email: email.trim(),
      age,
      planName,
      coverCrore,
      policyTermYears,
      pptYears: illustration.effectivePayYears,
      paymentMode,
      annualPremium: illustration.annual,
      monthlyPremium: illustration.monthly,
      riders: activeRidersList,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    if (editingQuoteId) {
      setSavedQuotes((prev) =>
        prev.map((q) => (q.id === editingQuoteId ? scenario : q))
      );
      onNotify(`Updated saved quote scenario for ${scenario.prospectName}.`);
      setEditingQuoteId(null);
    } else {
      setSavedQuotes((prev) => [scenario, ...prev]);
      onNotify(`Saved quote scenario for ${scenario.prospectName}.`);
    }
  };

  const handleEditScenario = (q: SavedQuoteScenario) => {
    setEditingQuoteId(q.id);
    setProspectName(q.prospectName);
    setPhone(q.phone);
    setEmail(q.email);
    setAge(q.age);
    setPlanName(q.planName);
    setCoverCrore(q.coverCrore);
    setPolicyTermYears(q.policyTermYears);
    setPptYears(q.pptYears);
    setPaymentMode(q.paymentMode);
    setIncludeCriticalIllness(
      q.riders.some((r) => r.includes('Critical Illness'))
    );
    setIncludeAccidentalRider(q.riders.some((r) => r.includes('Accidental')));
    setIncludeWaiverOfPremium(q.riders.some((r) => r.includes('Waiver')));
    setIncludeReturnOfPremium(q.riders.some((r) => r.includes('Return')));
  };

  const handleDeleteScenario = (id: string) => {
    setSavedQuotes((prev) => prev.filter((q) => q.id !== id));
    if (editingQuoteId === id) setEditingQuoteId(null);
    onNotify('Removed saved quotation scenario.');
  };

  const handleSaveAsLead = async (e: FormEvent) => {
    e.preventDefault();
    if (!canEdit) {
      onError('Only active advisors or administrators can save quotes as CRM leads.');
      return;
    }
    setSavingLead(true);
    onError('');
    try {
      const { leadId, deduplicated } = await submitCrmMemberQuoteLead(user, {
        fullName: prospectName,
        phone,
        email,
        age,
        planName,
        coverCrore,
        estimatedMonthly: illustration.monthly,
        isNri,
        source: 'Calculator',
        priority,
        leadStatus: 'Proposal',
        nextFollowUp: addDaysToDateInput(1),
        reminderEnabled: true,
        reminderTime: getIstTimeInput(),
        reminderNote: `Follow up on ₹${coverCrore} Cr ${planName} proposal (₹${illustration.annual.toLocaleString('en-IN')}/yr)`,
        notesSummary: `Term ${policyTermYears} yrs · PPT ${illustration.effectivePayYears} yrs · ${isSmoker ? 'Smoker' : 'Non-smoker'} · Riders: ${activeRidersList.join(', ') || 'Base'} · Mode: ${paymentMode}`,
      });
      onNotify(
        deduplicated
          ? `Matched existing lead for ${prospectName} and updated their proposal in Lead Pipeline.`
          : `Saved quote proposal for ${prospectName} into Lead Pipeline.`
      );
      onAudit?.('Create Lead from Quote', 'Calculator', prospectName, planName);
      setProspectName('');
      setPhone('');
      setEmail('');
      onLeadCreated(leadId);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Unable to create lead from quote.');
    } finally {
      setSavingLead(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-card border border-border rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-heading text-lg text-foreground flex items-center gap-2">
            <Calculator className="w-5 h-5 text-primary" aria-hidden="true" />
            <span>Premium Calculator, PPT Builder &amp; Quotation PDF</span>
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Calculate age-based premiums with Policy Term, PPT &amp; Riders,
            compare plans side-by-side, archive illustrations, and export PDF proposals.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={savingToVault || !canEdit}
            onClick={() => void handleSaveIllustrationToVault()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md bg-navy text-navy-foreground hover:opacity-95 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FolderPlus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{savingToVault ? 'Archiving...' : 'Save Illustration'}</span>
          </button>
          <button
            type="button"
            onClick={handlePrintPdfQuotation}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md bg-accent text-accent-foreground hover:opacity-95 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Quotation PDF</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadProposal}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md border border-border bg-background text-foreground hover:border-accent whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-accent" aria-hidden="true" />
            <span>Proposal (.txt)</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSaveAsLead}
          className="lg:col-span-5 bg-card border border-border rounded-lg p-5 space-y-3"
        >
          <h3 className="font-heading text-base text-foreground border-b border-border pb-2">
            Customer &amp; Coverage Inputs
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">
                Prospect Name *
              </label>
              <input
                type="text"
                required
                value={prospectName}
                onChange={(e) => setProspectName(e.target.value)}
                placeholder="e.g. Rohan Mehta"
                className="w-full px-3 py-2 text-xs bg-background border border-border rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">
                Mobile *
              </label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full px-3 py-2 text-xs bg-background border border-border rounded-md tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Email *</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="rohan@example.com"
                className="w-full px-3 py-2 text-xs bg-background border border-border rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">
                Entry Age (Years)
              </label>
              <input
                type="number"
                min={18}
                max={65}
                value={age}
                onChange={(e) => setAge(Number(e.target.value) || 30)}
                className="w-full px-3 py-2 text-xs bg-background border border-border rounded-md tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">
              Insurance Plan
            </label>
            <select
              value={planName}
              onChange={(e) => setPlanName(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-background border border-border rounded-md"
            >
              {INSURANCE_PLANS.map((p) => (
                <option key={p.id} value={p.name}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div>
              <label className="block text-xs font-semibold mb-1">
                Cover (₹ Cr)
              </label>
              <input
                type="number"
                step="0.5"
                min="0.5"
                max="15"
                value={coverCrore}
                onChange={(e) => setCoverCrore(Number(e.target.value) || 1)}
                className="w-full px-2.5 py-2 text-xs bg-background border border-border rounded-md tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">
                Term (Yrs)
              </label>
              <input
                type="number"
                min={5}
                max={50}
                value={policyTermYears}
                onChange={(e) =>
                  setPolicyTermYears(Number(e.target.value) || 30)
                }
                className="w-full px-2.5 py-2 text-xs bg-background border border-border rounded-md tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">
                PPT (Yrs)
              </label>
              <select
                value={pptYears}
                onChange={(e) => setPptYears(Number(e.target.value))}
                className="w-full px-2 py-2 text-xs bg-background border border-border rounded-md tabular-nums"
              >
                <option value={5}>5 Yrs</option>
                <option value={7}>7 Yrs</option>
                <option value={10}>10 Yrs</option>
                <option value={12}>12 Yrs</option>
                <option value={15}>15 Yrs</option>
                <option value={policyTermYears}>Regular ({policyTermYears}y)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Mode</label>
              <select
                value={paymentMode}
                onChange={(e) => setPaymentMode(e.target.value as PaymentMode)}
                className="w-full px-2 py-2 text-xs bg-background border border-border rounded-md"
              >
                <option value="annual">Annual</option>
                <option value="half_yearly">Half-Yr</option>
                <option value="quarterly">Quarterly</option>
                <option value="monthly">Monthly</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isSmoker}
                onChange={(e) => setIsSmoker(e.target.checked)}
              />
              <span>Smoker / Tobacco</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isNri}
                onChange={(e) => setIsNri(e.target.checked)}
              />
              <span>NRI (18% GST Waiver)</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={includeCriticalIllness}
                onChange={(e) => setIncludeCriticalIllness(e.target.checked)}
              />
              <span>Critical Illness (40)</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={includeAccidentalRider}
                onChange={(e) => setIncludeAccidentalRider(e.target.checked)}
              />
              <span>Accidental Death</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={includeWaiverOfPremium}
                onChange={(e) => setIncludeWaiverOfPremium(e.target.checked)}
              />
              <span>Waiver of Premium</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={includeReturnOfPremium}
                onChange={(e) => setIncludeReturnOfPremium(e.target.checked)}
              />
              <span>Return of Premium</span>
            </label>
          </div>

          <div className="pt-2 flex flex-wrap items-center gap-2">
            <select
              aria-label="Lead priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value as LeadPriority)}
              className="px-2.5 py-2 text-xs bg-background border border-border rounded-md"
            >
              <option value="high">High Priority</option>
              <option value="medium">Medium Priority</option>
              <option value="low">Low Priority</option>
            </select>
            <button
              type="button"
              onClick={handleSaveScenario}
              className="inline-flex items-center gap-1.5 py-2 px-3 text-xs font-semibold rounded-md border border-border bg-card text-foreground hover:border-accent cursor-pointer whitespace-nowrap shrink-0"
            >
              <Save className="w-3.5 h-3.5 text-success" aria-hidden="true" />
              <span>{editingQuoteId ? 'Update Quote' : 'Save Quote'}</span>
            </button>
            <button
              type="submit"
              disabled={savingLead || !canEdit}
              className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{savingLead ? 'Saving...' : 'Save as CRM Proposal'}</span>
            </button>
          </div>
        </form>

        <div className="lg:col-span-7 space-y-5">
          <div className="bg-card border border-border rounded-lg p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
              <div>
                <div className="text-xs font-semibold text-accent">
                  Live Customer Quotation Summary
                </div>
                <h3 className="font-heading text-lg text-foreground">
                  {planName} · ₹{coverCrore} Crore Cover
                </h3>
                <div className="text-xs text-muted-foreground tabular-nums">
                  Term {policyTermYears} Yrs · PPT {illustration.effectivePayYears} Yrs
                </div>
              </div>
              <div className="text-right tabular-nums">
                <div className="text-xs text-muted-foreground">
                  Installment ({paymentMode.replace('_', ' ')})
                </div>
                <div className="font-heading text-2xl text-primary">
                  ₹{illustration.modalAmount.toLocaleString('en-IN')}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="bg-muted/45 border border-border rounded-md p-3">
                <div className="text-accent font-semibold">
                  Monthly Equivalent
                </div>
                <div className="font-semibold text-foreground text-base mt-0.5 tabular-nums">
                  ₹{illustration.monthly.toLocaleString('en-IN')}
                </div>
              </div>
              <div className="bg-muted/45 border border-border rounded-md p-3">
                <div className="text-primary font-semibold">
                  Annualized (4% Off)
                </div>
                <div className="font-semibold text-foreground text-base mt-0.5 tabular-nums">
                  ₹{illustration.annual.toLocaleString('en-IN')}
                </div>
              </div>
              <div className="bg-muted/45 border border-border rounded-md p-3">
                <div className="text-success font-semibold">
                  80C Tax Saved/Yr
                </div>
                <div className="font-semibold text-foreground text-base mt-0.5 tabular-nums">
                  ₹{illustration.taxSaved80C.toLocaleString('en-IN')}
                </div>
              </div>
              <div className="bg-muted/45 border border-border rounded-md p-3">
                <div className="text-warning font-semibold">
                  Total Outflow ({illustration.effectivePayYears}y)
                </div>
                <div className="font-semibold text-foreground text-base mt-0.5 tabular-nums">
                  ₹{(illustration.totalOutflow / 100000).toFixed(2)} Lakh
                </div>
              </div>
            </div>

            {isNri && (
              <div className="flex items-center gap-2 text-xs text-success pt-1">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  18% GST waiver included for NRE bank account premium payments.
                </span>
              </div>
            )}
          </div>

          <div className="bg-card border border-border rounded-lg overflow-hidden">
            <div className="px-5 py-3 border-b border-border flex items-center justify-between">
              <h3 className="font-heading text-sm text-foreground">
                Multi-Plan Premium Comparison
              </h3>
              <span className="text-xs text-muted-foreground tabular-nums">
                Age {age} · ₹{coverCrore} Cr · PPT {illustration.effectivePayYears}y
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-muted border-b border-border text-xs font-semibold text-muted-foreground">
                    <th className="py-2.5 px-4">Plan Option</th>
                    <th className="py-2.5 px-4 text-right">Est. Monthly</th>
                    <th className="py-2.5 px-4 text-right">Est. Annual</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {multiPlanMatrix.map((row) => (
                    <tr key={row.id} className="hover:bg-muted/35">
                      <td className="py-2.5 px-4">
                        <div className="font-semibold text-foreground">
                          {row.name}
                        </div>
                        <div className="text-xs text-muted-foreground tabular-nums">
                          UIN {row.uin}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-right font-semibold text-foreground tabular-nums">
                        ₹{row.monthlyEst.toLocaleString('en-IN')}
                      </td>
                      <td className="py-2.5 px-4 text-right font-semibold text-accent tabular-nums">
                        ₹{row.annualEst.toLocaleString('en-IN')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Saved Quotations with Edit & Delete */}
          <div className="bg-card border border-border rounded-lg overflow-hidden">
            <div className="px-5 py-3 border-b border-border flex items-center justify-between">
              <h3 className="font-heading text-sm text-foreground">
                Saved Quotation Proposals ({savedQuotes.length})
              </h3>
              <span className="text-xs text-muted-foreground">
                Edit or remove saved customer quotes
              </span>
            </div>
            {savedQuotes.length === 0 ? (
              <div className="p-5 text-center text-xs text-muted-foreground">
                Click &quot;Save Quote&quot; to bookmark customer illustrations here
                for quick editing and PDF exports.
              </div>
            ) : (
              <div className="divide-y divide-border">
                {savedQuotes.map((q) => (
                  <div
                    key={q.id}
                    className="p-4 flex flex-wrap items-center justify-between gap-3 hover:bg-muted/30"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-xs sm:text-sm text-foreground">
                        {q.prospectName} · {q.planName}
                      </div>
                      <div className="text-[11px] text-muted-foreground tabular-nums">
                        Age {q.age} · ₹{q.coverCrore} Cr · Term {q.policyTermYears}y · PPT {q.pptYears}y · ₹
                        {q.annualPremium.toLocaleString('en-IN')}/yr
                      </div>
                    </div>
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleEditScenario(q)}
                        aria-label={`Edit quote for ${q.prospectName}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-md border border-border bg-background text-primary hover:border-primary/60 cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" aria-hidden="true" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteScenario(q.id)}
                        aria-label={`Delete quote for ${q.prospectName}`}
                        className="p-1.5 rounded-md border border-border bg-background text-danger hover:border-danger/60 hover:bg-danger/5 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
