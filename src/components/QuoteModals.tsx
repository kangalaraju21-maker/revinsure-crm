import { useState, useRef, FormEvent } from 'react';
import { User } from 'firebase/auth';
import { X, CheckCircle2, Check } from 'lucide-react';
import { INSURANCE_PLANS, InsurancePlan } from '../data/insuranceData';
import {
  formatCampaignLabel,
  getStoredAdAttribution,
} from '../services/adAttribution';
import {
  getIstDateTimeInput,
  LeadSource,
  submitCrmMemberQuoteLead,
  submitPublicInboundLead,
} from '../services/crmService';

export interface QuotePrefill {
  planName: string;
  coverCrore?: number;
  age?: number;
  annualIncome?: string;
  isNri?: boolean;
  estimatedMonthly?: number;
  source?: LeadSource;
}

type QuotePlanTypeKey =
  | 'term'
  | 'savings'
  | 'ulip'
  | 'child'
  | 'retirement'
  | 'nri';

interface QuotePlanOption {
  name: string;
  baseMonthly: number;
  defaultCoverCrore: number;
  isNriPlan?: boolean;
}

interface QuotePlanTypeGroup {
  key: QuotePlanTypeKey;
  label: string;
  plans: QuotePlanOption[];
}

const QUOTE_PLAN_TYPE_GROUPS: QuotePlanTypeGroup[] = [
  {
    key: 'term',
    label: 'Term Insurance',
    plans: [
      { name: 'Sampoorna Raksha Supreme', baseMonthly: 488, defaultCoverCrore: 1 },
      { name: 'Sampoorna Raksha Supreme (TROP)', baseMonthly: 1120, defaultCoverCrore: 1 },
      { name: 'Shubh Shakti — Term Plan for Women', baseMonthly: 425, defaultCoverCrore: 1 },
      { name: 'Maha Raksha Supreme', baseMonthly: 950, defaultCoverCrore: 2 },
      { name: 'Saral Jeevan Bima', baseMonthly: 390, defaultCoverCrore: 0.5 },
    ],
  },
  {
    key: 'savings',
    label: 'Savings & Guaranteed Income',
    plans: [
      { name: 'Fortune Guarantee Plus', baseMonthly: 4167, defaultCoverCrore: 1 },
      { name: 'Fortune Guarantee Supreme', baseMonthly: 4500, defaultCoverCrore: 1 },
      { name: 'Guaranteed Return Insurance Plan (GRIP)', baseMonthly: 4000, defaultCoverCrore: 1 },
      { name: 'Smart Value Income Plan', baseMonthly: 4500, defaultCoverCrore: 1 },
      { name: 'Shubh Flexi Income Plan', baseMonthly: 5000, defaultCoverCrore: 1 },
    ],
  },
  {
    key: 'ulip',
    label: 'ULIP & Wealth Builder',
    plans: [
      { name: 'Param Rakshak IV (Term + ULIP)', baseMonthly: 5000, defaultCoverCrore: 1.5 },
      { name: 'Fortune Pro ULIP', baseMonthly: 3000, defaultCoverCrore: 1 },
      { name: 'Shubh Fortune', baseMonthly: 3500, defaultCoverCrore: 1 },
      { name: 'Param Raksha Life Growth', baseMonthly: 5000, defaultCoverCrore: 1.5 },
      { name: 'Smart Sampoorna Raksha', baseMonthly: 4000, defaultCoverCrore: 1 },
    ],
  },
  {
    key: 'child',
    label: 'Child Education & Future',
    plans: [
      { name: 'Smart Value Income Plan (Child Goal)', baseMonthly: 4500, defaultCoverCrore: 1 },
      { name: 'Fortune Guarantee Plus (Child Education)', baseMonthly: 4167, defaultCoverCrore: 1 },
      { name: 'Fortune Pro ULIP (Child Future)', baseMonthly: 3000, defaultCoverCrore: 1 },
    ],
  },
  {
    key: 'retirement',
    label: 'Retirement & Pension',
    plans: [
      { name: 'Smart Annuity Plan', baseMonthly: 8333, defaultCoverCrore: 1 },
      { name: 'Guaranteed Monthly Income Plan', baseMonthly: 6500, defaultCoverCrore: 1 },
      { name: 'Saral Pension Plan', baseMonthly: 7500, defaultCoverCrore: 1 },
      { name: 'Smart Pension Secure', baseMonthly: 8000, defaultCoverCrore: 1 },
    ],
  },
  {
    key: 'nri',
    label: 'NRI & Health Protection',
    plans: [
      { name: 'NRI Global Term & Wealth Shield', baseMonthly: 414, defaultCoverCrore: 2, isNriPlan: true },
      { name: 'CritiCare Plus (40 Critical Illnesses)', baseMonthly: 350, defaultCoverCrore: 0.5 },
      { name: 'Vitality Health & Critical Illness', baseMonthly: 450, defaultCoverCrore: 0.5 },
      { name: 'Accidental Death & Dismemberment Rider', baseMonthly: 250, defaultCoverCrore: 1 },
    ],
  },
];

const COVER_OPTIONS = [
  { label: '₹50 Lakh', value: 0.5 },
  { label: '₹1 Crore', value: 1 },
  { label: '₹1.5 Crore', value: 1.5 },
  { label: '₹2 Crore', value: 2 },
  { label: '₹5 Crore', value: 5 },
  { label: '₹10 Crore', value: 10 },
];

const ANNUAL_INCOME_OPTIONS = [
  'Below ₹5 Lakh / yr',
  '₹5 – 10 Lakh / yr',
  '₹10 – 15 Lakh / yr',
  '₹15 – 25 Lakh / yr',
  '₹25 – 50 Lakh / yr',
  '₹50 Lakh – ₹1 Cr / yr',
  'Above ₹1 Crore / yr',
];

function inferPlanTypeFromPrefill(prefill: QuotePrefill | null): QuotePlanTypeKey {
  if (!prefill) return 'term';
  if (prefill.isNri) return 'nri';
  const normalized = prefill.planName.toLowerCase();
  for (const group of QUOTE_PLAN_TYPE_GROUPS) {
    if (group.plans.some((p) => p.name.toLowerCase() === normalized)) {
      return group.key;
    }
  }
  if (normalized.includes('ulip') || normalized.includes('param rakshak') || normalized.includes('fortune pro')) {
    return 'ulip';
  }
  if (normalized.includes('annuity') || normalized.includes('pension') || normalized.includes('retirement')) {
    return 'retirement';
  }
  if (normalized.includes('child')) {
    return 'child';
  }
  if (normalized.includes('guarantee') || normalized.includes('income') || normalized.includes('saving')) {
    return 'savings';
  }
  if (normalized.includes('nri') || normalized.includes('health') || normalized.includes('criti')) {
    return 'nri';
  }
  return 'term';
}

interface QuoteModalProps {
  prefill: QuotePrefill | null;
  user: User | null;
  isCrmMember?: boolean;
  onClose: () => void;
  onOpenCrm?: () => void;
}

export function QuoteModal({
  prefill,
  user,
  isCrmMember = false,
  onClose,
  onOpenCrm,
}: QuoteModalProps) {
  const initialPlanType = inferPlanTypeFromPrefill(prefill);
  const [selectedPlanType, setSelectedPlanType] =
    useState<QuotePlanTypeKey>(initialPlanType);
  const [selectedPlanName, setSelectedPlanName] = useState(
    prefill?.planName || 'Sampoorna Raksha Supreme'
  );
  const [selectedCoverCrore, setSelectedCoverCrore] = useState<number>(
    prefill?.coverCrore ?? 1
  );
  const [fullName, setFullName] = useState(user?.displayName || '');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState(user?.email || '');
  const [age, setAge] = useState(prefill?.age ? String(prefill.age) : '30');
  const [annualIncome, setAnnualIncome] = useState(
    prefill?.annualIncome || '₹10 – 15 Lakh / yr'
  );
  const [isNri, setIsNri] = useState(Boolean(prefill?.isNri));
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedRef, setSubmittedRef] = useState('');
  const [savedToCrm, setSavedToCrm] = useState(false);
  const submittingRef = useRef(false);

  if (!prefill) return null;

  const activePlanGroup =
    QUOTE_PLAN_TYPE_GROUPS.find((g) => g.key === selectedPlanType) ||
    QUOTE_PLAN_TYPE_GROUPS[0];
  const activePlanOptions = activePlanGroup.plans.some(
    (p) => p.name === selectedPlanName
  )
    ? activePlanGroup.plans
    : [
        {
          name: selectedPlanName,
          baseMonthly: prefill.estimatedMonthly ?? 488,
          defaultCoverCrore: selectedCoverCrore,
        },
        ...activePlanGroup.plans,
      ];

  const matchedCatalogPlan = QUOTE_PLAN_TYPE_GROUPS.flatMap((g) => g.plans).find(
    (p) => p.name === selectedPlanName
  );
  const isUnchangedPrefillPlan =
    selectedPlanName === prefill.planName &&
    selectedCoverCrore === (prefill.coverCrore ?? 1) &&
    typeof prefill.estimatedMonthly === 'number';
  const activeEstimatedMonthly = isUnchangedPrefillPlan
    ? (prefill.estimatedMonthly as number)
    : Math.max(
        250,
        Math.round(
          (matchedCatalogPlan?.baseMonthly ?? prefill.estimatedMonthly ?? 488) *
            (selectedPlanType === 'term' || selectedPlanType === 'nri'
              ? Math.max(0.5, selectedCoverCrore / (matchedCatalogPlan?.defaultCoverCrore || 1))
              : 1)
        )
      );

  const handlePlanTypeChange = (nextKey: QuotePlanTypeKey) => {
    setSelectedPlanType(nextKey);
    const nextGroup =
      QUOTE_PLAN_TYPE_GROUPS.find((g) => g.key === nextKey) ||
      QUOTE_PLAN_TYPE_GROUPS[0];
    const firstPlan = nextGroup.plans[0];
    if (firstPlan) {
      setSelectedPlanName(firstPlan.name);
      setSelectedCoverCrore(firstPlan.defaultCoverCrore);
      if (firstPlan.isNriPlan) {
        setIsNri(true);
      }
    }
  };

  const handlePlanNameChange = (nextName: string) => {
    setSelectedPlanName(nextName);
    const found = activePlanOptions.find((p) => p.name === nextName);
    if (found) {
      setSelectedCoverCrore(found.defaultCoverCrore);
      if (found.isNriPlan) {
        setIsNri(true);
      }
    }
  };

  const attribution = getStoredAdAttribution();
  const effectiveSource: LeadSource =
    attribution.channel !== 'Organic'
      ? attribution.channel
      : (prefill.source ?? 'Website Form');
  const campaignName = formatCampaignLabel(attribution);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    if (fullName.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    const cleanPhoneInput = phone
      .trim()
      .replace(/[^\d+\s\-()]/g, '')
      .slice(0, 20);
    const cleanPhoneDigits = cleanPhoneInput.replace(/\D/g, '');
    if (
      cleanPhoneDigits.length < 8 ||
      cleanPhoneDigits.length > 15 ||
      !/^[+0-9\s\-()]{8,20}$/.test(cleanPhoneInput)
    ) {
      setError('Please enter a valid 10-digit Indian or international mobile number.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Please enter a valid email address for your PDF illustration.');
      return;
    }
    const ageNum = Number(age);
    if (Number.isNaN(ageNum) || ageNum < 18 || ageNum > 85) {
      setError('Applicant age must be between 18 and 85 years.');
      return;
    }
    setError('');
    submittingRef.current = true;
    setSubmitting(true);
    const refId = `REV-${Math.floor(100000 + Math.random() * 900000)}`;

    const commonLeadData = {
      fullName: fullName.trim(),
      phone: cleanPhoneInput,
      email: email.trim(),
      age: ageNum,
      planName: selectedPlanName,
      coverCrore: selectedCoverCrore,
      estimatedMonthly: activeEstimatedMonthly,
      isNri,
      source: effectiveSource,
      quoteRef: refId,
      campaignName: campaignName || undefined,
      notesSummary: `Online quote (${refId}) · Plan Type: ${activePlanGroup.label} · Annual Income: ${annualIncome} · via ${effectiveSource}${
        campaignName ? ` · Campaign: ${campaignName}` : ''
      }.`,
    };

    try {
      if (user && user.emailVerified && isCrmMember) {
        const istNow = getIstDateTimeInput();
        await submitCrmMemberQuoteLead(user, {
          ...commonLeadData,
          priority: selectedCoverCrore >= 2 || isNri ? 'high' : 'medium',
          nextFollowUp: istNow.date,
          reminderEnabled: true,
          reminderTime: istNow.time,
        });
      } else {
        await submitPublicInboundLead(commonLeadData);
      }
      setSavedToCrm(true);
      setSubmittedRef(refId);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to save quote to CRM right now.'
      );
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="quote-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-navy/60 p-4"
    >
      <div className="bg-card border border-border rounded-lg max-w-lg w-full p-6 sm:p-8 shadow-xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <p className="text-xs font-semibold text-accent">
              Revinsure Personalized Illustration
              {effectiveSource === 'Facebook Ads' ||
              effectiveSource === 'Instagram Ads'
                ? ` · ${effectiveSource}`
                : ''}
            </p>
            <h2
              id="quote-modal-title"
              className="font-heading text-xl text-foreground mt-0.5"
            >
              {selectedPlanName}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close quote dialog"
            className="w-9 h-9 rounded-md border border-border flex items-center justify-center text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {submittedRef ? (
          <div className="bg-muted border border-border rounded-lg p-6 text-center space-y-3">
            <CheckCircle2
              className="w-10 h-10 text-success mx-auto"
              aria-hidden="true"
            />
            <h3 className="font-heading text-lg text-foreground">
              Benefit Illustration Generated
            </h3>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Thank you, <strong className="text-foreground">{fullName}</strong>
              . Your personalized quote for{' '}
              <strong className="text-foreground">{selectedPlanName}</strong> (
              {activePlanGroup.label}) has been prepared and sent to{' '}
              <strong className="text-foreground">{email}</strong>.
            </p>
            <div className="text-xs font-semibold text-accent tabular-nums">
              Reference ID: {submittedRef}
              {savedToCrm ? ' · Lead Sent to Advisor CRM' : ''}
            </div>

            {error && (
              <p className="text-xs font-semibold text-danger">{error}</p>
            )}

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              {user && isCrmMember && onOpenCrm && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenCrm();
                  }}
                  className="px-4 py-2.5 text-sm font-semibold rounded-md border border-border bg-card text-foreground hover:border-accent cursor-pointer"
                >
                  View in Advisor CRM
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 text-sm font-semibold rounded-md bg-primary text-primary-foreground cursor-pointer"
              >
                Return to Homepage
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2.5 bg-muted/60 border border-border rounded-md p-3.5">
              <div>
                <span className="block text-xs font-semibold text-foreground mb-1.5">
                  Select Plan Type
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {QUOTE_PLAN_TYPE_GROUPS.map((group) => {
                    const active = selectedPlanType === group.key;
                    return (
                      <button
                        key={group.key}
                        type="button"
                        onClick={() => handlePlanTypeChange(group.key)}
                        className={`px-2.5 py-1.5 text-[11px] font-semibold rounded-md border text-left transition-colors cursor-pointer ${
                          active
                            ? 'bg-navy text-white border-navy'
                            : 'bg-background text-foreground border-border hover:border-accent'
                        }`}
                      >
                        {group.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="q-plan-name"
                    className="block text-xs font-semibold text-foreground mb-1"
                  >
                    Tata AIA Plan
                  </label>
                  <select
                    id="q-plan-name"
                    value={selectedPlanName}
                    onChange={(e) => handlePlanNameChange(e.target.value)}
                    className="w-full px-3 py-2 text-xs sm:text-sm bg-background border border-border rounded-md focus:outline-none focus:border-accent"
                  >
                    {activePlanOptions.map((plan) => (
                      <option key={plan.name} value={plan.name}>
                        {plan.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="q-cover"
                    className="block text-xs font-semibold text-foreground mb-1"
                  >
                    Life Cover
                  </label>
                  <select
                    id="q-cover"
                    value={String(selectedCoverCrore)}
                    onChange={(e) => setSelectedCoverCrore(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs sm:text-sm bg-background border border-border rounded-md focus:outline-none focus:border-accent tabular-nums"
                  >
                    {COVER_OPTIONS.map((opt) => (
                      <option key={opt.value} value={String(opt.value)}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="pt-1 border-t border-border/70 flex items-center justify-between text-xs">
                <div>
                  <span className="text-muted-foreground">Cover: </span>
                  <strong className="text-foreground tabular-nums">
                    {selectedCoverCrore < 1
                      ? `₹${Math.round(selectedCoverCrore * 100)} Lakh`
                      : `₹${selectedCoverCrore} Crore`}
                  </strong>
                </div>
                <div>
                  <span className="text-muted-foreground">Est. Premium: </span>
                  <strong className="text-primary tabular-nums">
                    ₹{activeEstimatedMonthly.toLocaleString('en-IN')}/mo
                  </strong>
                </div>
              </div>
            </div>

            <div>
              <label
                htmlFor="q-name"
                className="block text-xs font-semibold text-foreground mb-1"
              >
                Full Name (as per PAN / Passport)
              </label>
              <input
                id="q-name"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Rohan Kulkarni"
                className="w-full px-3.5 py-2.5 text-sm bg-background border border-border rounded-md focus:outline-none focus:border-accent"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="q-phone"
                  className="block text-xs font-semibold text-foreground mb-1"
                >
                  Mobile Number
                </label>
                <input
                  id="q-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98200 12345"
                  className="w-full px-3.5 py-2.5 text-sm bg-background border border-border rounded-md focus:outline-none focus:border-accent tabular-nums"
                />
              </div>

              <div>
                <label
                  htmlFor="q-age"
                  className="block text-xs font-semibold text-foreground mb-1"
                >
                  Age (Years)
                </label>
                <input
                  id="q-age"
                  type="number"
                  min={18}
                  max={85}
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-background border border-border rounded-md focus:outline-none focus:border-accent tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="q-annual-income"
                  className="block text-xs font-semibold text-foreground mb-1"
                >
                  Annual Income
                </label>
                <select
                  id="q-annual-income"
                  value={annualIncome}
                  onChange={(e) => setAnnualIncome(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-background border border-border rounded-md focus:outline-none focus:border-accent"
                >
                  {!ANNUAL_INCOME_OPTIONS.includes(annualIncome) && (
                    <option value={annualIncome}>{annualIncome}</option>
                  )}
                  {ANNUAL_INCOME_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="q-email"
                  className="block text-xs font-semibold text-foreground mb-1"
                >
                  Email Address (for PDF Illustration)
                </label>
                <input
                  id="q-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="rohan.k@example.com"
                  className="w-full px-3.5 py-2.5 text-sm bg-background border border-border rounded-md focus:outline-none focus:border-accent"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={isNri}
                onChange={(e) => setIsNri(e.target.checked)}
                className="rounded accent-primary w-4 h-4"
              />
              <span>
                I am an NRI / OCI residing outside India (apply NRE 18% GST
                waiver)
              </span>
            </label>

            {error && (
              <p className="text-xs font-semibold text-danger">{error}</p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 text-sm font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 disabled:opacity-50 transition-opacity cursor-pointer"
            >
              {submitting ? 'Generating Quote...' : 'Generate Instant PDF Quote'}
            </button>

            <p className="text-[11px] text-muted-foreground text-center">
              By continuing, you authorize Revinsure advisors to
              contact you via phone, SMS, or WhatsApp regarding policy options.
            </p>
          </form>
        )}
      </div>
    </div>
  );
}

interface CompareModalProps {
  planIds: string[];
  isOpen: boolean;
  onClose: () => void;
  onRemovePlan: (id: string) => void;
  onRequestQuote: (planName: string) => void;
}

export function CompareModal({
  planIds,
  isOpen,
  onClose,
  onRemovePlan,
  onRequestQuote,
}: CompareModalProps) {
  if (!isOpen) return null;

  const selectedPlans =
    planIds.length > 0
      ? INSURANCE_PLANS.filter((p) => planIds.includes(p.id))
      : INSURANCE_PLANS.filter((p) => p.category === 'term').slice(0, 2);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="compare-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-navy/60 p-4"
    >
      <div className="bg-card border border-border rounded-lg max-w-4xl w-full p-6 sm:p-8 shadow-xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between gap-4 mb-6">
          <div>
            <p className="text-xs font-semibold text-accent">
              Side-by-Side Benefit Matrix
            </p>
            <h2
              id="compare-modal-title"
              className="font-heading text-xl text-foreground mt-0.5"
            >
              Compare Tata AIA Plans
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close comparison dialog"
            className="w-9 h-9 rounded-md border border-border flex items-center justify-center text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-border">
                <th className="py-3 pr-4 text-xs font-semibold text-muted-foreground w-40">
                  Parameter
                </th>
                {selectedPlans.map((plan) => (
                  <th key={plan.id} className="py-3 px-4 align-top">
                    <div className="font-heading text-base text-foreground">
                      {plan.name}
                    </div>
                    <div className="text-xs font-normal text-muted-foreground mt-0.5 tabular-nums">
                      {plan.uin}
                    </div>
                    {planIds.includes(plan.id) && (
                      <button
                        type="button"
                        onClick={() => onRemovePlan(plan.id)}
                        className="mt-1.5 text-[11px] font-semibold text-accent hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-xs sm:text-sm">
              <tr>
                <td className="py-3 pr-4 font-semibold text-muted-foreground">
                  Category
                </td>
                {selectedPlans.map((p) => (
                  <td key={p.id} className="py-3 px-4 font-medium text-foreground">
                    {p.categoryLabel}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3 pr-4 font-semibold text-muted-foreground">
                  Starting Premium
                </td>
                {selectedPlans.map((p) => (
                  <td
                    key={p.id}
                    className="py-3 px-4 font-bold text-primary tabular-nums"
                  >
                    ₹{p.startingPremiumMonthly.toLocaleString('en-IN')}/month
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3 pr-4 font-semibold text-muted-foreground">
                  Max Cover / Benefit
                </td>
                {selectedPlans.map((p) => (
                  <td
                    key={p.id}
                    className="py-3 px-4 font-semibold text-foreground tabular-nums"
                  >
                    {p.coverMax}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3 pr-4 font-semibold text-muted-foreground">
                  Entry Age
                </td>
                {selectedPlans.map((p) => (
                  <td key={p.id} className="py-3 px-4 tabular-nums">
                    {p.entryAge}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3 pr-4 font-semibold text-muted-foreground">
                  Tax Benefits
                </td>
                {selectedPlans.map((p) => (
                  <td key={p.id} className="py-3 px-4">
                    {p.taxBenefit}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3 pr-4 font-semibold text-muted-foreground">
                  Payout Options
                </td>
                {selectedPlans.map((p) => (
                  <td key={p.id} className="py-3 px-4 text-muted-foreground">
                    {p.payoutOptions.join(', ')}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3 pr-4 font-semibold text-muted-foreground">
                  Action
                </td>
                {selectedPlans.map((p) => (
                  <td key={p.id} className="py-4 px-4">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onRequestQuote(p.name);
                      }}
                      className="px-4 py-2 text-xs font-semibold rounded-md bg-primary text-primary-foreground cursor-pointer whitespace-nowrap"
                    >
                      Select &amp; Get Quote
                    </button>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

interface PlanDetailModalProps {
  plan: InsurancePlan | null;
  onClose: () => void;
  onRequestQuote: (planName: string) => void;
}

export function PlanDetailModal({
  plan,
  onClose,
  onRequestQuote,
}: PlanDetailModalProps) {
  if (!plan) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="plan-detail-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-navy/60 p-4"
    >
      <div className="bg-card border border-border rounded-lg max-w-xl w-full p-6 sm:p-8 shadow-xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4 mb-4">
          <div>
            <div className="text-xs text-muted-foreground flex items-center gap-2">
              <span className="font-semibold text-accent">
                {plan.categoryLabel}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{plan.uin}</span>
            </div>
            <h2
              id="plan-detail-title"
              className="font-heading text-xl sm:text-2xl text-foreground mt-1"
            >
              {plan.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close plan details"
            className="w-9 h-9 rounded-md border border-border flex items-center justify-center text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <p className="text-sm text-muted-foreground leading-relaxed mb-5">
          {plan.tagline}
        </p>

        <dl className="grid grid-cols-2 gap-4 bg-muted border border-border rounded-lg p-4 text-xs sm:text-sm mb-5">
          <div>
            <dt className="text-muted-foreground">Cover / Sum Assured</dt>
            <dd className="font-bold text-foreground mt-0.5 tabular-nums">
              {plan.coverMax}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Starting Premium</dt>
            <dd className="font-bold text-primary mt-0.5 tabular-nums">
              ₹{plan.startingPremiumMonthly.toLocaleString('en-IN')}/month
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Eligible Entry Age</dt>
            <dd className="font-semibold text-foreground mt-0.5 tabular-nums">
              {plan.entryAge}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">NRI Availability</dt>
            <dd className="font-semibold text-foreground mt-0.5">
              {plan.nriEligible ? 'Available (18% GST Waiver on NRE)' : 'Resident India'}
            </dd>
          </div>
        </dl>

        <div className="space-y-4 mb-6">
          <div>
            <h3 className="text-xs font-bold text-foreground mb-2">
              Key Policy Advantages
            </h3>
            <ul className="space-y-2">
              {plan.keyHighlights.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-2 text-sm text-foreground/90"
                >
                  <Check
                    className="w-4 h-4 text-success shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-bold text-foreground mb-1.5">
              Flexible Payout Options
            </h3>
            <p className="text-sm text-muted-foreground">
              {plan.payoutOptions.join(' · ')}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 pt-4 border-t border-border">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 text-sm font-semibold rounded-md border border-border text-foreground hover:bg-muted cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onRequestQuote(plan.name);
            }}
            className="px-5 py-2.5 text-sm font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 cursor-pointer"
          >
            Get Personalized Quote
          </button>
        </div>
      </div>
    </div>
  );
}
