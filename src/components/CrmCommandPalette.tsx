import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Briefcase,
  Calculator,
  FileCheck2,
  FileText,
  FolderOpen,
  Layers,
  Plus,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react';
import {
  ClaimRecord,
  CrmFileRecord,
  EmailTemplateRecord,
  GrievanceRecord,
  LeadRecord,
  PolicyRecord,
} from '../services/crmService';
import { LeadScoreResult } from '../utils/leadScoring';
import { CrmTab } from './CrmSideNav';

interface CrmCommandPaletteProps {
  open: boolean;
  leads: LeadRecord[];
  policies: PolicyRecord[];
  claims: ClaimRecord[];
  grievances: GrievanceRecord[];
  files: CrmFileRecord[];
  templates: EmailTemplateRecord[];
  leadScoresById: Record<string, LeadScoreResult>;
  onClose: () => void;
  onSelectLead: (leadId: string) => void;
  onNavigateTab: (tab: CrmTab) => void;
  onOpenNewLead: () => void;
}

interface PaletteEntry {
  id: string;
  group: string;
  title: string;
  subtitle: string;
  meta: string;
  icon: typeof Search;
  onExecute: () => void;
}

const MODULE_ITEMS: Array<{ tab: CrmTab; title: string; subtitle: string }> = [
  {
    tab: 'all_in_one',
    title: 'All-in-One Command Hub',
    subtitle: 'Unified daily action queue & Customer 360° dossier',
  },
  {
    tab: 'dashboard',
    title: 'Dashboard & Kanban',
    subtitle: 'Executive KPIs, Kanban drag-and-drop & Recharts analytics',
  },
  {
    tab: 'pipeline',
    title: 'Lead Pipeline & Sources',
    subtitle: 'Full lead table, lead scoring, custom tags & inspector',
  },
  {
    tab: 'customers',
    title: 'Customers Directory (360°)',
    subtitle: 'Demographics, DOB, anniversary, family, nominee & linked KYC',
  },
  {
    tab: 'followups',
    title: 'Follow-Up Cadence (Day 1–7)',
    subtitle: 'Day 1/3/5/7 cadence, overdue callbacks & birthday reminders',
  },
  {
    tab: 'calendar',
    title: 'Follow-Up Calendar',
    subtitle: 'Monthly schedule of prospect follow-up reminders',
  },
  {
    tab: 'policies',
    title: 'Policies & 360°',
    subtitle: 'Issued policy book, terms, maturity & renewal dues',
  },
  {
    tab: 'payments',
    title: 'Payments, Receipts & Lapse Desk',
    subtitle: 'Premium tracking, printable PDF receipts & overdue reminders',
  },
  {
    tab: 'commission_chat',
    title: 'Commission Analysis Chat',
    subtitle: 'AI commission breakdown, plan yield, renewal risk & target math',
  },
  {
    tab: 'products',
    title: 'All-Category Insurance Products',
    subtitle: '8 product categories across multiple insurers (Add/Edit/Delete)',
  },
  {
    tab: 'calculator',
    title: 'Premium Calculator & PDF Quote',
    subtitle: 'Age-based illustration, PPT riders & quotation vault',
  },
  {
    tab: 'claims',
    title: 'Claims, Grievances & Appointments',
    subtitle: '4-Hr Express claims, IRDAI SLA tickets & consultation bookings',
  },
  {
    tab: 'whatsapp',
    title: 'WhatsApp Automation & Chatbot',
    subtitle: 'Consent-verified templates, AI drafts & chatbot auto-replies',
  },
  {
    tab: 'webinars',
    title: 'Google Meet Webinars & Calendar',
    subtitle: 'Instant Google Meet rooms, webinar scheduling & client invites',
  },
  {
    tab: 'workflows',
    title: 'Domain, Workflows & Global AI Agent',
    subtitle: 'Custom DNS domain integration, rules & cross-module AI agent',
  },
  {
    tab: 'ai_call',
    title: 'AI Voice Call Agent (Gemini Live)',
    subtitle: 'Real-time 2-way voice consultations, simulator & CRM call logs',
  },
  {
    tab: 'ads',
    title: 'Landing Page, Pixel & Sales Funnel',
    subtitle: 'Pension landing form, FB Pixel/GA4, referrals & Meta webhooks',
  },
  {
    tab: 'templates',
    title: 'Templates Library',
    subtitle: 'Standardized email templates & auto follow-up rules',
  },
  {
    tab: 'emails',
    title: 'Email Alerts',
    subtitle: 'Automated team notifications & delivery outbox',
  },
  {
    tab: 'reports',
    title: 'Reports & Analytics (10 Reports)',
    subtitle: 'Daily/Monthly/Yearly sales, conversion, renewal & advisor KPIs',
  },
  {
    tab: 'files',
    title: 'Document Vault (9 KYC Categories)',
    subtitle: 'Aadhaar, PAN, photos, policy copies & CSV bulk import',
  },
  {
    tab: 'team',
    title: 'Admin, Staff RBAC, Audit & Backup',
    subtitle: 'Admin/Advisor/Staff roles, audit logs, JSON recovery & ZIP',
  },
  {
    tab: 'settings',
    title: 'Workspace & Advisor Settings',
    subtitle: 'Profile, pipeline defaults, notifications, webhooks & backups',
  },
];

export function CrmCommandPalette({
  open,
  leads,
  policies,
  claims,
  grievances,
  files,
  templates,
  leadScoresById,
  onClose,
  onSelectLead,
  onNavigateTab,
  onOpenNewLead,
}: CrmCommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIndex(0);
    const id = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 30);
    return () => window.clearTimeout(id);
  }, [open]);

  const results = useMemo<PaletteEntry[]>(() => {
    const q = query.trim().toLowerCase();
    const list: PaletteEntry[] = [];

    // Quick Action
    if (!q || 'new lead add prospect create'.includes(q)) {
      list.push({
        id: 'act_new_lead',
        group: 'Quick Action',
        title: 'Create New Prospect Lead',
        subtitle: 'Open the New Lead capture form',
        meta: 'Action',
        icon: Plus,
        onExecute: () => {
          onClose();
          onOpenNewLead();
        },
      });
    }

    // Leads
    const matchedLeads = leads
      .filter((l) => {
        if (!q) return true;
        return (
          l.fullName.toLowerCase().includes(q) ||
          l.phone.toLowerCase().includes(q) ||
          l.email.toLowerCase().includes(q) ||
          l.planName.toLowerCase().includes(q)
        );
      })
      .slice(0, q ? 8 : 4);

    for (const lead of matchedLeads) {
      const score = leadScoresById[lead.id]?.score ?? 1;
      list.push({
        id: `lead_${lead.id}`,
        group: 'Prospect Lead',
        title: lead.fullName,
        subtitle: `${lead.planName} · ₹${lead.coverCrore} Cr · ${lead.phone}`,
        meta: `Score ${score}/100`,
        icon: Briefcase,
        onExecute: () => {
          onSelectLead(lead.id);
          onNavigateTab('pipeline');
          onClose();
        },
      });
    }

    // Policies
    const matchedPolicies = policies
      .filter((p) => {
        if (!q) return true;
        return (
          p.customerName.toLowerCase().includes(q) ||
          p.policyNumber.toLowerCase().includes(q) ||
          p.planName.toLowerCase().includes(q) ||
          p.nomineeName.toLowerCase().includes(q)
        );
      })
      .slice(0, q ? 6 : 2);

    for (const pol of matchedPolicies) {
      list.push({
        id: `pol_${pol.id}`,
        group: 'Issued Policy',
        title: `${pol.customerName} (${pol.policyNumber})`,
        subtitle: `${pol.planName} · ₹${pol.annualPremium.toLocaleString('en-IN')}/yr`,
        meta: `Due ${pol.nextDueDate}`,
        icon: FileCheck2,
        onExecute: () => {
          onNavigateTab('policies');
          onClose();
        },
      });
    }

    // Claims & Grievances
    const matchedClaims = claims
      .filter((c) => {
        if (!q) return false;
        return (
          c.claimNumber.toLowerCase().includes(q) ||
          c.customerName.toLowerCase().includes(q) ||
          c.claimantName.toLowerCase().includes(q)
        );
      })
      .slice(0, 4);

    for (const claim of matchedClaims) {
      list.push({
        id: `claim_${claim.id}`,
        group: 'Claim Case',
        title: `${claim.customerName} (${claim.claimNumber})`,
        subtitle: `${claim.planName} · ₹${claim.amountClaimed.toLocaleString('en-IN')}`,
        meta: claim.status.replace('_', ' '),
        icon: ShieldAlert,
        onExecute: () => {
          onNavigateTab('claims');
          onClose();
        },
      });
    }

    const matchedGrievances = grievances
      .filter((g) => {
        if (!q) return false;
        return (
          g.ticketNumber.toLowerCase().includes(q) ||
          g.customerName.toLowerCase().includes(q) ||
          g.subject.toLowerCase().includes(q)
        );
      })
      .slice(0, 4);

    for (const gr of matchedGrievances) {
      list.push({
        id: `gr_${gr.id}`,
        group: 'Service Ticket',
        title: `${gr.customerName} (${gr.ticketNumber})`,
        subtitle: gr.subject,
        meta: `SLA ${gr.slaDueDate}`,
        icon: ShieldAlert,
        onExecute: () => {
          onNavigateTab('claims');
          onClose();
        },
      });
    }

    // Files & Templates (when searching)
    if (q) {
      for (const file of files
        .filter(
          (f) =>
            f.title.toLowerCase().includes(q) ||
            f.fileName.toLowerCase().includes(q)
        )
        .slice(0, 4)) {
        list.push({
          id: `file_${file.id}`,
          group: 'Vault File',
          title: file.title,
          subtitle: file.fileName,
          meta: file.leadName || 'Shared Team Vault',
          icon: FolderOpen,
          onExecute: () => {
            onNavigateTab('files');
            onClose();
          },
        });
      }

      for (const tpl of templates
        .filter(
          (t) =>
            t.name.toLowerCase().includes(q) ||
            t.subject.toLowerCase().includes(q)
        )
        .slice(0, 4)) {
        list.push({
          id: `tpl_${tpl.id}`,
          group: 'Email Template',
          title: tpl.name,
          subtitle: tpl.subject,
          meta: tpl.stage,
          icon: FileText,
          onExecute: () => {
            onNavigateTab('templates');
            onClose();
          },
        });
      }
    }

    // CRM Modules
    const matchedModules = MODULE_ITEMS.filter((m) => {
      if (!q) return true;
      return (
        m.title.toLowerCase().includes(q) ||
        m.subtitle.toLowerCase().includes(q)
      );
    }).slice(0, q ? 8 : 5);

    for (const mod of matchedModules) {
      list.push({
        id: `mod_${mod.tab}`,
        group: 'Workspace Module',
        title: mod.title,
        subtitle: mod.subtitle,
        meta: 'Jump',
        icon: mod.tab === 'calculator' ? Calculator : Layers,
        onExecute: () => {
          onNavigateTab(mod.tab);
          onClose();
        },
      });
    }

    return list;
  }, [
    query,
    leads,
    policies,
    claims,
    grievances,
    files,
    templates,
    leadScoresById,
    onClose,
    onNavigateTab,
    onOpenNewLead,
    onSelectLead,
  ]);

  useEffect(() => {
    if (activeIndex >= results.length) {
      setActiveIndex(0);
    }
  }, [results.length, activeIndex]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-navy/60 flex items-start justify-center pt-16 sm:pt-24 px-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Global CRM search and command palette"
        className="w-full max-w-2xl bg-card border border-border rounded-lg shadow-xl overflow-hidden"
      >
        <div className="px-4 py-3 border-b border-border flex items-center gap-3">
          <Search
            className="w-4 h-4 text-muted-foreground shrink-0"
            aria-hidden="true"
          />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIndex((prev) =>
                  results.length === 0 ? 0 : (prev + 1) % results.length
                );
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIndex((prev) =>
                  results.length === 0
                    ? 0
                    : (prev - 1 + results.length) % results.length
                );
              } else if (e.key === 'Enter' && results[activeIndex]) {
                e.preventDefault();
                results[activeIndex].onExecute();
              }
            }}
            placeholder="Search leads, policies, claims, files, or jump to any CRM module..."
            aria-label="Search across all CRM records and modules"
            className="flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close global CRM search"
            className="p-1 text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="max-h-[420px] overflow-y-auto divide-y divide-border">
          {results.length === 0 ? (
            <div className="p-8 text-center text-xs text-muted-foreground">
              No matching leads, policies, claims, files, or CRM modules found for &ldquo;
              {query}&rdquo;.
            </div>
          ) : (
            results.map((item, idx) => {
              const Icon = item.icon;
              const isSelected = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={item.onExecute}
                  className={`w-full text-left px-4 py-3 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                    isSelected ? 'bg-muted' : 'hover:bg-muted/50'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isSelected ? 'text-primary' : 'text-accent'
                      }`}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-foreground truncate">
                        <span className="text-muted-foreground font-normal">
                          {item.group} ·{' '}
                        </span>
                        {item.title}
                      </div>
                      <div className="text-[11px] text-muted-foreground truncate tabular-nums">
                        {item.subtitle}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 text-[11px] font-semibold text-muted-foreground tabular-nums">
                    <span>{item.meta}</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 border-t border-border bg-muted/40 flex items-center justify-between text-[11px] text-muted-foreground">
          <span>Use ↑↓ arrows to select · Enter to open · Esc to close</span>
          <span className="tabular-nums">{results.length} results</span>
        </div>
      </div>
    </div>
  );
}
