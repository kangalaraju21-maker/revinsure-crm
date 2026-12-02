import { FormEvent, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Activity,
  Award,
  CheckCircle2,
  ClipboardList,
  Copy,
  Edit3,
  Globe,
  Megaphone,
  MessageCircle,
  PhoneCall,
  Plus,
  RefreshCw,
  Rocket,
  Share2,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { AdsFunnelChart } from './AdsFunnelChart';
import {
  addDaysToDateInput,
  getIstDateTimeInput,
  LeadRecord,
  upsertOrCreateLeadRecord,
} from '../services/crmService';

interface SalesFunnelMarketingPanelProps {
  user: User;
  leads: LeadRecord[];
  adStats: {
    fbCount: number;
    igCount: number;
    webCount: number;
  };
  syncingMeta: boolean;
  simulatingAdPlatform: 'facebook' | 'instagram' | null;
  utmBuilderPlatform: 'facebook' | 'instagram';
  utmBuilderCampaign: string;
  copiedWebhookUrl: boolean;
  copiedUtmUrl: boolean;
  onChangeUtmPlatform: (p: 'facebook' | 'instagram') => void;
  onChangeUtmCampaign: (c: string) => void;
  onManualSyncMetaLeads: () => Promise<void>;
  onSimulateAdLead: (platform: 'facebook' | 'instagram') => Promise<void>;
  onSetCopiedWebhookUrl: (val: boolean) => void;
  onSetCopiedUtmUrl: (val: boolean) => void;
  onSelectLead: (leadId: string) => void;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
  onAudit?: (action: string, entityName?: string, details?: string) => void;
}

interface FunnelStepConfig {
  id: string;
  title: string;
  channel: string;
  targetConvPct: number;
  hook: string;
}

const DEFAULT_FUNNEL_STEPS: FunnelStepConfig[] = [
  {
    id: 'step_1',
    title: 'Pension & Term Landing Hero',
    channel: 'Facebook & Instagram Reels',
    targetConvPct: 24,
    hook: 'Calculate Guaranteed Retirement Pension + ₹2 Cr Family Cover',
  },
  {
    id: 'step_2',
    title: 'Instant WhatsApp & Call Capture',
    channel: 'WhatsApp AI + Online Enquiry Form',
    targetConvPct: 48,
    hook: '18% NRI GST Waiver + Customized Illustration PDF in 5 mins',
  },
  {
    id: 'step_3',
    title: 'Day 1–7 Advisor Cadence & Proposal',
    channel: 'Video KYC & Multi-Insurer Comparison',
    targetConvPct: 35,
    hook: 'Side-by-side premium & payout schedule approval',
  },
];

const FUNNEL_STORAGE_KEY = 'revinsure_sales_funnel_steps_v1';
const TRACKING_STORAGE_KEY = 'revinsure_pixel_ga_config_v1';

export function SalesFunnelMarketingPanel({
  user,
  leads,
  adStats,
  syncingMeta,
  simulatingAdPlatform,
  utmBuilderPlatform,
  utmBuilderCampaign,
  copiedWebhookUrl,
  copiedUtmUrl,
  onChangeUtmPlatform,
  onChangeUtmCampaign,
  onManualSyncMetaLeads,
  onSimulateAdLead,
  onSetCopiedWebhookUrl,
  onSetCopiedUtmUrl,
  onSelectLead,
  onNotify,
  onError,
  onAudit,
}: SalesFunnelMarketingPanelProps) {
  // Editable Sales Funnel Builder state (persisted locally)
  const [funnelSteps, setFunnelSteps] = useState<FunnelStepConfig[]>(() => {
    try {
      const raw = localStorage.getItem(FUNNEL_STORAGE_KEY);
      if (raw) return JSON.parse(raw) as FunnelStepConfig[];
    } catch {
      // Fallback
    }
    return DEFAULT_FUNNEL_STEPS;
  });
  const [stepTitle, setStepTitle] = useState('');
  const [stepChannel, setStepChannel] = useState('Facebook Ads + Landing Page');
  const [stepTargetPct, setStepTargetPct] = useState('30');
  const [stepHook, setStepHook] = useState('');
  const [editingStepId, setEditingStepId] = useState<string | null>(null);

  // Pixel & Google Analytics Config
  const [trackingCfg, setTrackingCfg] = useState<{
    fbPixelId: string;
    gaMeasurementId: string;
    advisorPhone: string;
    advisorWhatsapp: string;
  }>(() => {
    try {
      const raw = localStorage.getItem(TRACKING_STORAGE_KEY);
      if (raw) {
        return JSON.parse(raw) as {
          fbPixelId: string;
          gaMeasurementId: string;
          advisorPhone: string;
          advisorWhatsapp: string;
        };
      }
    } catch {
      // Fallback
    }
    return {
      fbPixelId: '149283746501928',
      gaMeasurementId: 'G-REVINSURE88',
      advisorPhone: '+919820012345',
      advisorWhatsapp: '919820012345',
    };
  });
  const [copiedSnippet, setCopiedSnippet] = useState(false);

  // Online Pension Plan Enquiry Form auto-capture
  const [landingName, setLandingName] = useState('');
  const [landingPhone, setLandingPhone] = useState('');
  const [landingEmail, setLandingEmail] = useState('');
  const [landingAge, setLandingAge] = useState('42');
  const [landingPlan, setLandingPlan] = useState('Saral Pension & Guaranteed Annuity');
  const [landingMonthly, setLandingMonthly] = useState('5000');
  const [submittingLanding, setSubmittingLanding] = useState(false);

  // Quick Google Forms / Referral Lead Capture
  const [quickSource, setQuickSource] = useState<'Referral' | 'Google Forms'>('Referral');
  const [quickName, setQuickName] = useState('');
  const [quickPhone, setQuickPhone] = useState('');
  const [quickEmail, setQuickEmail] = useState('');
  const [quickReferrer, setQuickReferrer] = useState('');
  const [savingQuick, setSavingQuick] = useState(false);

  const referralLeads = useMemo(
    () => leads.filter((l) => l.source === 'Referral'),
    [leads]
  );
  const googleFormLeads = useMemo(
    () => leads.filter((l) => l.source === 'Google Forms'),
    [leads]
  );

  const saveFunnelList = (next: FunnelStepConfig[]) => {
    setFunnelSteps(next);
    try {
      localStorage.setItem(FUNNEL_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  };

  const handleSaveFunnelStep = (e: FormEvent) => {
    e.preventDefault();
    if (!stepTitle.trim()) return;
    const item: FunnelStepConfig = {
      id: editingStepId || `step_${Date.now()}`,
      title: stepTitle.trim(),
      channel: stepChannel.trim() || 'Online Landing Funnel',
      targetConvPct: Math.min(100, Math.max(1, Number(stepTargetPct) || 25)),
      hook: stepHook.trim() || 'Guaranteed cover + zero-cost consultation',
    };
    const next = editingStepId
      ? funnelSteps.map((s) => (s.id === editingStepId ? item : s))
      : [...funnelSteps, item];
    saveFunnelList(next);
    setStepTitle('');
    setStepHook('');
    setEditingStepId(null);
    onNotify(editingStepId ? 'Updated sales funnel stage.' : 'Added sales funnel stage.');
  };

  const handleDeleteFunnelStep = (id: string) => {
    saveFunnelList(funnelSteps.filter((s) => s.id !== id));
    onNotify('Removed funnel builder stage.');
  };

  const handleSaveTracking = (e: FormEvent) => {
    e.preventDefault();
    try {
      localStorage.setItem(TRACKING_STORAGE_KEY, JSON.stringify(trackingCfg));
    } catch {
      // Ignore
    }
    onAudit?.('Save Tracking IDs', trackingCfg.fbPixelId, trackingCfg.gaMeasurementId);
    onNotify('Saved Facebook Pixel & Google Analytics tracking IDs.');
  };

  const handleCapturePensionLanding = async (e: FormEvent) => {
    e.preventDefault();
    setSubmittingLanding(true);
    onError('');
    try {
      const { leadId, deduplicated } = await upsertOrCreateLeadRecord(
        user,
        leads,
        {
          fullName: landingName,
          phone: landingPhone,
          email: landingEmail,
          age: Number(landingAge) || 42,
          planName: landingPlan,
          coverCrore: 1,
          estimatedMonthly: Number(landingMonthly) || 5000,
          isNri: false,
          source: 'Website Form',
          priority: 'high',
          stage: 'new',
          leadStatus: 'Interested',
          followUpCadence: 'day_1',
          nextFollowUp: getIstDateTimeInput().date,
          reminderEnabled: true,
          reminderTime: getIstDateTimeInput().time,
          campaignName: 'Pension_Plan_Landing_Funnel',
          notesSummary: 'Auto-captured from Online Pension & Retirement Sales Funnel.',
        }
      );
      onAudit?.('Capture Landing Lead', landingName, landingPlan);
      onNotify(
        deduplicated
          ? `Matched existing lead for "${landingName}" and updated Pension Plan inquiry.`
          : `Auto-captured lead "${landingName}" from Pension Plan Landing Page!`
      );
      setLandingName('');
      setLandingPhone('');
      setLandingEmail('');
      onSelectLead(leadId);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Unable to capture landing enquiry.');
    } finally {
      setSubmittingLanding(false);
    }
  };

  const handleCaptureReferralOrGoogleForm = async (e: FormEvent) => {
    e.preventDefault();
    setSavingQuick(true);
    onError('');
    try {
      const { leadId, deduplicated } = await upsertOrCreateLeadRecord(
        user,
        leads,
        {
          fullName: quickName,
          phone: quickPhone,
          email: quickEmail,
          age: 35,
          planName: 'Sampoorna Raksha Supreme',
          coverCrore: 1.5,
          estimatedMonthly: 1850,
          isNri: false,
          source: quickSource,
          referredBy: quickSource === 'Referral' ? quickReferrer : undefined,
          priority: 'high',
          stage: 'new',
          leadStatus: 'New',
          followUpCadence: 'day_1',
          nextFollowUp: addDaysToDateInput(0),
          reminderEnabled: true,
          campaignName: quickSource === 'Google Forms' ? 'Google_Forms_Intake' : 'Client_Referral_Program',
          notesSummary:
            quickSource === 'Referral' && quickReferrer
              ? `Referred by ${quickReferrer}`
              : `Captured via ${quickSource}`,
        }
      );
      onAudit?.(`Capture ${quickSource} Lead`, quickName, quickReferrer || 'Inbound');
      onNotify(
        deduplicated
          ? `Matched existing lead for ${quickName} and logged ${quickSource} inquiry.`
          : `Captured ${quickSource} lead for ${quickName}.`
      );
      setQuickName('');
      setQuickPhone('');
      setQuickEmail('');
      setQuickReferrer('');
      onSelectLead(leadId);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Unable to capture lead.');
    } finally {
      setSavingQuick(false);
    }
  };

  const trackingSnippet = `<!-- Facebook Pixel + GA4 Integration (REVINSURE Funnel) -->
<script async src="https://www.googletagmanager.com/gtag/js?id=${trackingCfg.gaMeasurementId}"></script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('js', new Date()); gtag('config', '${trackingCfg.gaMeasurementId}');
  !function(f,b,e,v,n,t,s){/* Meta Pixel ${trackingCfg.fbPixelId} */}(window, document,'script','https://connect.facebook.net/en_US/fbevents.js');
</script>`;

  return (
    <div className="space-y-6">
      {/* Multi-Channel Summary Strip */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <div className="bg-card border border-border rounded-lg p-4">
          <div className="text-xs font-semibold text-accent">Website &amp; Landing</div>
          <div className="text-2xl font-heading text-foreground mt-1 tabular-nums">
            {adStats.webCount}
          </div>
          <div className="text-[11px] text-muted-foreground">Auto-captured forms</div>
        </div>
        <div className="bg-card border border-border rounded-lg p-4">
          <div className="text-xs font-semibold text-primary">Facebook Ads</div>
          <div className="text-2xl font-heading text-foreground mt-1 tabular-nums">
            {adStats.fbCount}
          </div>
          <div className="text-[11px] text-muted-foreground">Meta Pixel + UTM</div>
        </div>
        <div className="bg-card border border-border rounded-lg p-4">
          <div className="text-xs font-semibold text-warning">Instagram Ads</div>
          <div className="text-2xl font-heading text-foreground mt-1 tabular-nums">
            {adStats.igCount}
          </div>
          <div className="text-[11px] text-muted-foreground">Reels &amp; Stories</div>
        </div>
        <div className="bg-card border border-border rounded-lg p-4">
          <div className="text-xs font-semibold text-foreground">Referral Leads</div>
          <div className="text-2xl font-heading text-foreground mt-1 tabular-nums">
            {referralLeads.length}
          </div>
          <div className="text-[11px] text-muted-foreground">Partner &amp; client referrals</div>
        </div>
        <div className="bg-card border border-border rounded-lg p-4">
          <div className="text-xs font-semibold text-success">Google Forms</div>
          <div className="text-2xl font-heading text-foreground mt-1 tabular-nums">
            {googleFormLeads.length}
          </div>
          <div className="text-[11px] text-muted-foreground">Survey &amp; seminar intakes</div>
        </div>
      </div>

      {/* 1. Online Pension Plan Landing Page Preview + Auto Capture + Call & WhatsApp CTAs */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 bg-navy text-navy-foreground border border-border rounded-lg p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="px-2.5 py-1 rounded-md bg-primary/20 border border-primary/40 text-primary-foreground text-[11px] font-bold uppercase">
              Pension &amp; Retirement Funnel Page
            </span>
            <span className="text-[11px] text-navy-foreground/75 tabular-nums">
              Pixel: {trackingCfg.fbPixelId} · GA4: {trackingCfg.gaMeasurementId}
            </span>
          </div>
          <h2 className="font-heading text-xl sm:text-2xl leading-snug">
            Lock Guaranteed Lifelong Retirement Pension + Family Tax-Free Cover
          </h2>
          <p className="text-xs sm:text-sm text-navy-foreground/85 leading-relaxed">
            Live public landing experience for Facebook, Instagram &amp; Google ad traffic.
            Enquiries submit directly into CRM with instant Day-1 follow-up reminders.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <a
              href={`tel:${trackingCfg.advisorPhone}`}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-md bg-primary text-primary-foreground hover:opacity-95"
            >
              <PhoneCall className="w-4 h-4" aria-hidden="true" />
              <span>Call Now ({trackingCfg.advisorPhone})</span>
            </a>
            <a
              href={`https://wa.me/${trackingCfg.advisorWhatsapp}?text=${encodeURIComponent(
                'Namaste, I want a customized Pension & Life Cover quotation from REVINSURE.'
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-md bg-whatsapp text-whatsapp-foreground hover:opacity-95"
            >
              <MessageCircle className="w-4 h-4" aria-hidden="true" />
              <span>WhatsApp Advisor Now</span>
            </a>
          </div>
        </div>

        {/* Live Online Enquiry Auto-Capture Form */}
        <form
          onSubmit={handleCapturePensionLanding}
          className="lg:col-span-5 bg-card border border-border rounded-lg p-5 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-heading text-base text-foreground flex items-center gap-1.5">
              <Rocket className="w-4 h-4 text-primary" aria-hidden="true" />
              <span>Online Enquiry Form (Lead Auto Capture)</span>
            </h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <input
              type="text"
              required
              value={landingName}
              onChange={(e) => setLandingName(e.target.value)}
              placeholder="Full Name *"
              className="px-3 py-2 bg-background border border-border rounded-md"
            />
            <input
              type="tel"
              required
              value={landingPhone}
              onChange={(e) => setLandingPhone(e.target.value)}
              placeholder="Mobile Number *"
              className="px-3 py-2 bg-background border border-border rounded-md tabular-nums"
            />
            <input
              type="email"
              required
              value={landingEmail}
              onChange={(e) => setLandingEmail(e.target.value)}
              placeholder="Email Address *"
              className="px-3 py-2 bg-background border border-border rounded-md"
            />
            <input
              type="number"
              min={18}
              max={80}
              value={landingAge}
              onChange={(e) => setLandingAge(e.target.value)}
              placeholder="Age"
              className="px-3 py-2 bg-background border border-border rounded-md tabular-nums"
            />
            <select
              value={landingPlan}
              onChange={(e) => setLandingPlan(e.target.value)}
              className="px-3 py-2 bg-background border border-border rounded-md"
            >
              <option value="Saral Pension & Guaranteed Annuity">Pension / Annuity Plan</option>
              <option value="Fortune Guarantee Plus">Guaranteed Income Plan</option>
              <option value="Sampoorna Raksha Supreme">Term Insurance Plan</option>
              <option value="SmartKid Future Education Shield">Child Future Plan</option>
            </select>
            <input
              type="number"
              min={500}
              value={landingMonthly}
              onChange={(e) => setLandingMonthly(e.target.value)}
              placeholder="Monthly Savings ₹"
              className="px-3 py-2 bg-background border border-border rounded-md tabular-nums"
            />
          </div>
          <button
            type="submit"
            disabled={submittingLanding}
            className="w-full py-2.5 px-4 text-xs font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer"
          >
            {submittingLanding ? 'Capturing into CRM...' : 'Submit Enquiry & Auto-Create CRM Lead'}
          </button>
        </form>
      </div>

      {/* 2. Editable / Deletable Sales Funnel Builder */}
      <div className="bg-card border border-border rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-heading text-base text-foreground flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-primary" aria-hidden="true" />
              <span>Sales Funnel Builder (Add, Edit &amp; Delete Stages)</span>
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Customize your multi-step customer acquisition funnel, conversion benchmarks &amp; hooks.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {funnelSteps.map((step, idx) => (
            <div
              key={step.id}
              className="bg-muted/45 border border-border rounded-md p-4 space-y-2 flex flex-col justify-between"
            >
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-primary tabular-nums">
                    Stage {idx + 1} · Target {step.targetConvPct}%
                  </span>
                  <span className="text-[11px] font-semibold text-accent">{step.channel}</span>
                </div>
                <div className="font-heading text-sm text-foreground">{step.title}</div>
                <p className="text-xs text-muted-foreground leading-relaxed">{step.hook}</p>
              </div>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => {
                    setEditingStepId(step.id);
                    setStepTitle(step.title);
                    setStepChannel(step.channel);
                    setStepTargetPct(String(step.targetConvPct));
                    setStepHook(step.hook);
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded-md bg-background text-primary border border-border hover:border-primary/50 cursor-pointer"
                >
                  <Edit3 className="w-3 h-3" aria-hidden="true" />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteFunnelStep(step.id)}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded-md bg-background text-danger border border-border hover:border-danger/50 hover:bg-danger/5 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" aria-hidden="true" />
                  <span>Delete</span>
                </button>
              </div>
            </div>
          ))}
        </div>

        <form
          onSubmit={handleSaveFunnelStep}
          className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 pt-2 border-t border-border text-xs items-end"
        >
          <div>
            <label className="block font-semibold mb-1">Stage Title</label>
            <input
              type="text"
              required
              value={stepTitle}
              onChange={(e) => setStepTitle(e.target.value)}
              placeholder="e.g. Benefit Illustration Video"
              className="w-full px-2.5 py-2 bg-background border border-border rounded-md"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Traffic / Channel</label>
            <input
              type="text"
              value={stepChannel}
              onChange={(e) => setStepChannel(e.target.value)}
              className="w-full px-2.5 py-2 bg-background border border-border rounded-md"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Target Conv %</label>
            <input
              type="number"
              min={1}
              max={100}
              value={stepTargetPct}
              onChange={(e) => setStepTargetPct(e.target.value)}
              className="w-full px-2.5 py-2 bg-background border border-border rounded-md tabular-nums"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Conversion Hook</label>
            <input
              type="text"
              value={stepHook}
              onChange={(e) => setStepHook(e.target.value)}
              placeholder="CTA message"
              className="w-full px-2.5 py-2 bg-background border border-border rounded-md"
            />
          </div>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{editingStepId ? 'Update Stage' : 'Add Stage'}</span>
          </button>
        </form>
      </div>

      {/* 3. Referral Management & Google Forms Intake */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleCaptureReferralOrGoogleForm}
          className="lg:col-span-6 bg-card border border-border rounded-lg p-5 space-y-3"
        >
          <h3 className="font-heading text-base text-foreground flex items-center gap-2">
            <Share2 className="w-4 h-4 text-warning" aria-hidden="true" />
            <span>Referral &amp; Google Forms Lead Intake</span>
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <select
              value={quickSource}
              onChange={(e) => setQuickSource(e.target.value as 'Referral' | 'Google Forms')}
              className="px-3 py-2 bg-background border border-border rounded-md font-semibold"
            >
              <option value="Referral">Referral Lead</option>
              <option value="Google Forms">Google Forms Lead</option>
            </select>
            <input
              type="text"
              required
              value={quickName}
              onChange={(e) => setQuickName(e.target.value)}
              placeholder="Prospect Name *"
              className="px-3 py-2 bg-background border border-border rounded-md"
            />
            <input
              type="tel"
              required
              value={quickPhone}
              onChange={(e) => setQuickPhone(e.target.value)}
              placeholder="Mobile Number *"
              className="px-3 py-2 bg-background border border-border rounded-md tabular-nums"
            />
            <input
              type="email"
              required
              value={quickEmail}
              onChange={(e) => setQuickEmail(e.target.value)}
              placeholder="Email *"
              className="px-3 py-2 bg-background border border-border rounded-md"
            />
          </div>
          {quickSource === 'Referral' && (
            <input
              type="text"
              value={quickReferrer}
              onChange={(e) => setQuickReferrer(e.target.value)}
              placeholder="Referred By (Customer / Partner Name)"
              className="w-full px-3 py-2 text-xs bg-background border border-border rounded-md"
            />
          )}
          <button
            type="submit"
            disabled={savingQuick}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-navy text-navy-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer"
          >
            <ClipboardList className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{savingQuick ? 'Saving...' : `Capture ${quickSource} Lead`}</span>
          </button>
        </form>

        <div className="lg:col-span-6 bg-card border border-border rounded-lg p-5 space-y-3">
          <h3 className="font-heading text-base text-foreground flex items-center gap-2">
            <Award className="w-4 h-4 text-success" aria-hidden="true" />
            <span>Referral Tracker ({referralLeads.length})</span>
          </h3>
          {referralLeads.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No referral leads logged yet. Capture partner or existing policyholder referrals on
              the left.
            </p>
          ) : (
            <div className="divide-y divide-border max-h-48 overflow-y-auto text-xs">
              {referralLeads.map((l) => (
                <div key={l.id} className="py-2 flex items-center justify-between gap-2">
                  <div>
                    <button
                      type="button"
                      onClick={() => onSelectLead(l.id)}
                      className="font-semibold text-foreground hover:text-primary cursor-pointer"
                    >
                      {l.fullName}
                    </button>
                    <div className="text-muted-foreground">
                      Referred by: {l.referredBy || 'Partner Desk'} · {l.planName}
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-md bg-warning/10 text-warning border border-warning/30 font-semibold uppercase">
                    {l.stage}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 4. Recharts Meta Campaign Funnel */}
      <AdsFunnelChart
        leads={leads}
        onSimulateAdLead={onSimulateAdLead}
        simulatingPlatform={simulatingAdPlatform}
      />

      {/* 5. Facebook Pixel & Google Analytics Integration */}
      <form
        onSubmit={handleSaveTracking}
        className="bg-card border border-border rounded-lg p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-heading text-base text-foreground flex items-center gap-2">
              <Activity className="w-4 h-4 text-accent" aria-hidden="true" />
              <span>Facebook Pixel &amp; Google Analytics (GA4) Integration</span>
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Configure your live tracking IDs and copy the embed snippet for external landing pages.
            </p>
          </div>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 cursor-pointer"
          >
            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Save Tracking Config</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block font-semibold mb-1">Facebook Pixel ID</label>
            <input
              type="text"
              value={trackingCfg.fbPixelId}
              onChange={(e) => setTrackingCfg((p) => ({ ...p, fbPixelId: e.target.value }))}
              className="w-full px-3 py-2 bg-background border border-border rounded-md tabular-nums"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Google Analytics (GA4 ID)</label>
            <input
              type="text"
              value={trackingCfg.gaMeasurementId}
              onChange={(e) =>
                setTrackingCfg((p) => ({ ...p, gaMeasurementId: e.target.value }))
              }
              className="w-full px-3 py-2 bg-background border border-border rounded-md"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Call Now Helpline</label>
            <input
              type="text"
              value={trackingCfg.advisorPhone}
              onChange={(e) => setTrackingCfg((p) => ({ ...p, advisorPhone: e.target.value }))}
              className="w-full px-3 py-2 bg-background border border-border rounded-md tabular-nums"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">WhatsApp Digits (91...)</label>
            <input
              type="text"
              value={trackingCfg.advisorWhatsapp}
              onChange={(e) =>
                setTrackingCfg((p) => ({ ...p, advisorWhatsapp: e.target.value }))
              }
              className="w-full px-3 py-2 bg-background border border-border rounded-md tabular-nums"
            />
          </div>
        </div>

        <div className="bg-background border border-border rounded-md p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <code className="text-muted-foreground break-all line-clamp-2">{trackingSnippet}</code>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard.writeText(trackingSnippet).then(() => {
                setCopiedSnippet(true);
                setTimeout(() => setCopiedSnippet(false), 2500);
              });
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded border border-border bg-card hover:border-primary cursor-pointer shrink-0"
          >
            <Copy className="w-3 h-3" aria-hidden="true" />
            <span>{copiedSnippet ? 'Snippet Copied' : 'Copy Pixel + GA4 Snippet'}</span>
          </button>
        </div>
      </form>

      {/* 6. Meta Lead Ads Webhook & UTM Builder */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-card border border-border rounded-lg p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="font-heading text-base text-foreground flex items-center gap-2">
                <Megaphone className="w-4 h-4 text-accent" aria-hidden="true" />
                <span>Meta Lead Ads Webhook Sync</span>
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Stream Facebook &amp; Instagram Instant Form leads directly into CRM.
              </p>
            </div>
            <button
              type="button"
              disabled={syncingMeta}
              onClick={() => void onManualSyncMetaLeads()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-navy text-navy-foreground disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{syncingMeta ? 'Syncing...' : 'Sync Queue'}</span>
            </button>
          </div>

          <div className="bg-background border border-border rounded-md p-3.5 space-y-2 text-xs">
            <div className="font-semibold text-foreground">Meta Webhook Callback URL</div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <code className="text-accent break-all">
                {typeof window !== 'undefined'
                  ? `${window.location.origin}/api/webhooks/meta-leads`
                  : 'https://www.revinsure.co.in/api/webhooks/meta-leads'}
              </code>
              <button
                type="button"
                onClick={() => {
                  const url = `${window.location.origin}/api/webhooks/meta-leads`;
                  void navigator.clipboard.writeText(url).then(() => {
                    onSetCopiedWebhookUrl(true);
                    setTimeout(() => onSetCopiedWebhookUrl(false), 2500);
                  });
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded border border-border bg-card hover:border-accent cursor-pointer"
              >
                <Copy className="w-3 h-3" aria-hidden="true" />
                <span>{copiedWebhookUrl ? 'Copied' : 'Copy URL'}</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={simulatingAdPlatform !== null}
              onClick={() => void onSimulateAdLead('facebook')}
              className="px-3 py-2 text-xs font-semibold rounded-md bg-background text-primary border border-border hover:border-primary/60 cursor-pointer disabled:opacity-50"
            >
              {simulatingAdPlatform === 'facebook' ? 'Simulating FB...' : 'Test Facebook Lead'}
            </button>
            <button
              type="button"
              disabled={simulatingAdPlatform !== null}
              onClick={() => void onSimulateAdLead('instagram')}
              className="px-3 py-2 text-xs font-semibold rounded-md bg-background text-foreground border border-border hover:border-primary/60 cursor-pointer disabled:opacity-50"
            >
              {simulatingAdPlatform === 'instagram' ? 'Simulating IG...' : 'Test Instagram Lead'}
            </button>
          </div>
        </div>

        <div className="bg-card border border-border rounded-lg p-5 space-y-4">
          <h3 className="font-heading text-base text-foreground flex items-center gap-2">
            <Globe className="w-4 h-4 text-accent" aria-hidden="true" />
            <span>Campaign Landing URL Builder (UTM)</span>
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <select
              value={utmBuilderPlatform}
              onChange={(e) =>
                onChangeUtmPlatform(e.target.value as 'facebook' | 'instagram')
              }
              className="px-3 py-2 bg-background border border-border rounded-md"
            >
              <option value="facebook">Facebook Ads</option>
              <option value="instagram">Instagram Ads</option>
            </select>
            <input
              type="text"
              value={utmBuilderCampaign}
              onChange={(e) => onChangeUtmCampaign(e.target.value)}
              placeholder="Tata_AIA_Pension_Funnel"
              className="sm:col-span-2 px-3 py-2 bg-background border border-border rounded-md"
            />
          </div>
          <div className="bg-background border border-border rounded-md p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <code className="text-foreground break-all">
              {`https://www.revinsure.co.in/?utm_source=${utmBuilderPlatform}&utm_medium=paid_social&utm_campaign=${encodeURIComponent(
                utmBuilderCampaign.trim() || 'revinsure_ad'
              )}`}
            </code>
            <button
              type="button"
              onClick={() => {
                const url = `https://www.revinsure.co.in/?utm_source=${utmBuilderPlatform}&utm_medium=paid_social&utm_campaign=${encodeURIComponent(
                  utmBuilderCampaign.trim() || 'revinsure_ad'
                )}`;
                void navigator.clipboard.writeText(url).then(() => {
                  onSetCopiedUtmUrl(true);
                  setTimeout(() => onSetCopiedUtmUrl(false), 2500);
                });
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded border border-border bg-card hover:border-accent cursor-pointer"
            >
              <Copy className="w-3 h-3" aria-hidden="true" />
              <span>{copiedUtmUrl ? 'Copied' : 'Copy Ad URL'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
