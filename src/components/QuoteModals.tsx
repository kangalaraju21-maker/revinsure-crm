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
  isNri?: boolean;
  estimatedMonthly?: number;
  source?: LeadSource;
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
  const [fullName, setFullName] = useState(user?.displayName || '');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState(user?.email || '');
  const [age, setAge] = useState(prefill?.age ? String(prefill.age) : '30');
  const [isNri, setIsNri] = useState(Boolean(prefill?.isNri));
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedRef, setSubmittedRef] = useState('');
  const [savedToCrm, setSavedToCrm] = useState(false);
  const submittingRef = useRef(false);

  if (!prefill) return null;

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
      planName: prefill.planName,
      coverCrore: prefill.coverCrore ?? 1,
      estimatedMonthly: prefill.estimatedMonthly ?? 488,
      isNri,
      source: effectiveSource,
      quoteRef: refId,
      campaignName: campaignName || undefined,
      notesSummary: `Online quote (${refId}) via ${effectiveSource}${
        campaignName ? ` · Campaign: ${campaignName}` : ''
      }.`,
    };

    try {
      if (user && user.emailVerified && isCrmMember) {
        const istNow = getIstDateTimeInput();
        await submitCrmMemberQuoteLead(user, {
          ...commonLeadData,
          priority: (prefill.coverCrore ?? 1) >= 2 || isNri ? 'high' : 'medium',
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
              {prefill.planName}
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
              <strong className="text-foreground">{prefill.planName}</strong> has
              been prepared and sent to{' '}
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
            {prefill.estimatedMonthly && (
              <div className="bg-muted border border-border rounded-md p-3.5 flex items-center justify-between text-xs sm:text-sm">
                <div>
                  <span className="text-muted-foreground">Selected Cover: </span>
                  <strong className="text-foreground tabular-nums">
                    ₹{prefill.coverCrore ?? 1} Crore
                  </strong>
                </div>
                <div>
                  <span className="text-muted-foreground">Est. Premium: </span>
                  <strong className="text-primary tabular-nums">
                    ₹{prefill.estimatedMonthly.toLocaleString('en-IN')}/mo
                  </strong>
                </div>
              </div>
            )}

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

            <div>
              <label
                htmlFor="q-email"
                className="block text-xs font-semibold text-foreground mb-1"
              >
                Email Address (for PDF Benefit Illustration)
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
