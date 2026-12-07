import {
  ArrowLeft,
  BarChart3,
  Bot,
  Briefcase,
  Calculator,
  CalendarClock,
  CalendarDays,
  FileCheck2,
  FileText,
  FolderOpen,
  IndianRupee,
  Layers,
  LayoutDashboard,
  LogOut,
  LucideIcon,
  Mail,
  Megaphone,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  PhoneCall,
  Settings,
  Shield,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  Users,
  Video,
  Wallet,
  X,
} from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';

export type CrmTab =
  | 'all_in_one'
  | 'dashboard'
  | 'pipeline'
  | 'customers'
  | 'policies'
  | 'payments'
  | 'commission_chat'
  | 'products'
  | 'calculator'
  | 'claims'
  | 'followups'
  | 'calendar'
  | 'whatsapp'
  | 'webinars'
  | 'workflows'
  | 'ai_call'
  | 'ads'
  | 'reports'
  | 'emails'
  | 'templates'
  | 'files'
  | 'team'
  | 'settings';

export interface CrmSideNavCounts {
  leads: number;
  customers?: number;
  policies: number;
  overduePaymentsCount?: number;
  products: number;
  claimsAndGrievances: number;
  claimsOpenCount: number;
  dueCount: number;
  scheduledCalendarCount: number;
  activeWhatsappCount: number;
  adsCount: number;
  templatesCount: number;
  filesCount: number;
  emailsCount: number;
  teamCount: number;
  allInOneUrgentCount: number;
}

interface CrmSideNavProps {
  activeTab: CrmTab;
  collapsed: boolean;
  mobileOpen: boolean;
  counts: CrmSideNavCounts;
  roleLabel: string;
  territory?: string;
  userEmail?: string | null;
  isPendingApproval: boolean;
  onSelectTab: (tab: CrmTab) => void;
  onToggleCollapse: () => void;
  onCloseMobile: () => void;
  onExitCrm: () => void;
  onSignOut: () => void;
  hideExitWebsite?: boolean;
}

interface NavItemDef {
  id: CrmTab;
  label: string;
  icon: LucideIcon;
  iconColorClass: string;
  badge: string | number;
  highlightAlert?: boolean;
}

interface NavGroupDef {
  title: string;
  items: NavItemDef[];
}

export function CrmSideNav({
  activeTab,
  collapsed,
  mobileOpen,
  counts,
  roleLabel,
  territory,
  userEmail,
  isPendingApproval,
  onSelectTab,
  onToggleCollapse,
  onCloseMobile,
  onExitCrm,
  onSignOut,
  hideExitWebsite = false,
}: CrmSideNavProps) {
  const navGroups: NavGroupDef[] = [
    {
      title: 'Overview & Leads',
      items: [
        {
          id: 'all_in_one',
          label: 'All-in-One Hub',
          icon: Layers,
          iconColorClass: 'text-primary',
          badge: counts.allInOneUrgentCount,
          highlightAlert: counts.allInOneUrgentCount > 0,
        },
        {
          id: 'dashboard',
          label: 'Dashboard (12 KPIs)',
          icon: LayoutDashboard,
          iconColorClass: 'text-accent',
          badge: '360°',
        },
        {
          id: 'pipeline',
          label: 'Lead Management',
          icon: Briefcase,
          iconColorClass: 'text-warning',
          badge: counts.leads,
        },
        {
          id: 'customers',
          label: 'Customers Directory',
          icon: UserCheck,
          iconColorClass: 'text-primary',
          badge: counts.customers ?? 0,
        },
        {
          id: 'followups',
          label: 'Follow-Up Cadence',
          icon: CalendarClock,
          iconColorClass: 'text-danger',
          badge: counts.dueCount,
          highlightAlert: counts.dueCount > 0,
        },
        {
          id: 'calendar',
          label: 'Follow-Up Calendar',
          icon: CalendarDays,
          iconColorClass: 'text-accent',
          badge: counts.scheduledCalendarCount,
        },
      ],
    },
    {
      title: 'Products, Policies & Money',
      items: [
        {
          id: 'products',
          label: 'Insurance Products',
          icon: ShieldCheck,
          iconColorClass: 'text-primary',
          badge: counts.products,
        },
        {
          id: 'policies',
          label: 'Policy Management',
          icon: FileCheck2,
          iconColorClass: 'text-success',
          badge: counts.policies,
        },
        {
          id: 'payments',
          label: 'Payments & Renewals',
          icon: Wallet,
          iconColorClass: 'text-success',
          badge: counts.overduePaymentsCount ?? 0,
          highlightAlert: (counts.overduePaymentsCount ?? 0) > 0,
        },
        {
          id: 'commission_chat',
          label: 'Commission AI Chat',
          icon: IndianRupee,
          iconColorClass: 'text-primary',
          badge: 'AI',
        },
        {
          id: 'calculator',
          label: 'Calculator & Quotes',
          icon: Calculator,
          iconColorClass: 'text-primary',
          badge: 'PDF',
        },
        {
          id: 'claims',
          label: 'Claims & Appointments',
          icon: ShieldAlert,
          iconColorClass: 'text-danger',
          badge: counts.claimsAndGrievances,
          highlightAlert: counts.claimsOpenCount > 0,
        },
      ],
    },
    {
      title: 'Automation & Funnel',
      items: [
        {
          id: 'whatsapp',
          label: 'WhatsApp Automation',
          icon: MessageSquare,
          iconColorClass: 'text-whatsapp',
          badge: counts.activeWhatsappCount,
        },
        {
          id: 'webinars',
          label: 'Google Meet Webinars',
          icon: Video,
          iconColorClass: 'text-primary',
          badge: 'Meet',
        },
        {
          id: 'workflows',
          label: 'Workflows & AI Agent',
          icon: Bot,
          iconColorClass: 'text-accent',
          badge: 'Auto',
        },
        {
          id: 'ai_call',
          label: 'AI Voice Call Agent',
          icon: PhoneCall,
          iconColorClass: 'text-success',
          badge: 'Live',
        },
        {
          id: 'ads',
          label: 'Landing & Sales Funnel',
          icon: Megaphone,
          iconColorClass: 'text-warning',
          badge: counts.adsCount,
        },
        {
          id: 'templates',
          label: 'Email Templates',
          icon: FileText,
          iconColorClass: 'text-accent',
          badge: counts.templatesCount,
        },
        {
          id: 'emails',
          label: 'Email Alerts',
          icon: Mail,
          iconColorClass: 'text-primary',
          badge: counts.emailsCount,
        },
      ],
    },
    {
      title: 'Analytics & Admin',
      items: [
        {
          id: 'reports',
          label: 'Reports & Analytics',
          icon: BarChart3,
          iconColorClass: 'text-primary',
          badge: 10,
        },
        {
          id: 'files',
          label: 'Document Vault',
          icon: FolderOpen,
          iconColorClass: 'text-warning',
          badge: counts.filesCount,
        },
        {
          id: 'team',
          label: 'Staff, Team & RBAC',
          icon: Users,
          iconColorClass: 'text-danger',
          badge: counts.teamCount,
        },
        {
          id: 'settings',
          label: 'Workspace Settings',
          icon: Settings,
          iconColorClass: 'text-accent',
          badge: 'Pref',
        },
      ],
    },
  ];

  const renderNavSections = (isCompact: boolean, isMobileDrawer: boolean) => (
    <div className="flex flex-col h-full">
      {/* Side Nav Header */}
      <div
        className={`px-3.5 py-3.5 border-b border-white/10 flex items-center ${
          isCompact ? 'justify-center' : 'justify-between gap-2'
        }`}
      >
        {!isCompact && (
          <div className="min-w-0">
            <div className="text-[11px] font-bold uppercase tracking-wider text-red-300 truncate">
              REVINSURE CRM
            </div>
            <div className="text-xs font-semibold text-white truncate">
              Executive Advisory Suite
            </div>
          </div>
        )}

        {isMobileDrawer ? (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close side navigation menu"
            className="inline-flex items-center justify-center w-8 h-8 rounded-md border border-white/15 bg-white/5 text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={
              isCompact
                ? 'Expand side navigation menu'
                : 'Collapse side navigation menu'
            }
            title={isCompact ? 'Expand menu' : 'Collapse menu'}
            className="inline-flex items-center justify-center w-8 h-8 rounded-md border border-white/15 bg-white/5 text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
          >
            {isCompact ? (
              <PanelLeftOpen className="w-4 h-4" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        )}
      </div>

      {/* Grouped Navigation Links */}
      <nav
        aria-label="Advisor CRM side navigation"
        className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4"
      >
        {navGroups.map((group) => (
          <div key={group.title} className="space-y-1">
            {!isCompact && (
              <div className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {group.title}
              </div>
            )}
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelectTab(item.id);
                      if (isMobileDrawer) onCloseMobile();
                    }}
                    title={isCompact ? item.label : undefined}
                    aria-label={item.label}
                    aria-current={isActive ? 'page' : undefined}
                    className={`w-full flex items-center ${
                      isCompact ? 'justify-center px-2 py-2.5' : 'justify-between px-2.5 py-2'
                    } text-xs sm:text-[13px] font-semibold rounded-md transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-primary text-primary-foreground shadow-sm'
                        : 'text-slate-300 hover:bg-white/[0.07] hover:text-white'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5 min-w-0">
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          isActive ? 'text-white' : 'text-slate-400'
                        }`}
                        aria-hidden="true"
                      />
                      {!isCompact && (
                        <span className="truncate">{item.label}</span>
                      )}
                    </span>

                    {!isCompact && (
                      <span
                        className={`text-[11px] font-semibold tabular-nums shrink-0 ${
                          isActive
                            ? 'text-white/90'
                            : item.highlightAlert
                              ? 'text-amber-400'
                              : 'text-slate-400'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Role & Quick Actions Footer */}
      <div className="border-t border-white/10 p-3 space-y-2.5 bg-white/[0.03]">
        {!isCompact ? (
          <div className="text-xs text-slate-300 space-y-1">
            <div className="font-semibold text-white flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5 text-red-300 shrink-0" aria-hidden="true" />
              <span className="truncate">{roleLabel}</span>
            </div>
            {userEmail && (
              <div className="text-[11px] text-white/75 truncate">{userEmail}</div>
            )}
            {territory && (
              <div className="text-[11px] text-white/75 truncate">Desk: {territory}</div>
            )}
            {isPendingApproval && (
              <p className="text-[11px] text-amber-300 leading-snug pt-0.5">
                You can log and track quotes you submit. Ask the CRM Admin to
                activate your email under Team &amp; Access.
              </p>
            )}
          </div>
        ) : (
          <div
            className="flex justify-center"
            title={`${roleLabel}${userEmail ? ` (${userEmail})` : ''}`}
          >
            <Shield className="w-4 h-4 text-red-300" aria-hidden="true" />
          </div>
        )}

        {!isCompact && !hideExitWebsite && (
          <PWAInstallButton variant="sidebar" />
        )}

        <div className={`flex ${isCompact ? 'flex-col gap-1.5' : 'gap-2'}`}>
          {!hideExitWebsite && (
            <button
              type="button"
              onClick={onExitCrm}
              title="Back to Public Website"
              aria-label="Back to Public Website"
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-md border border-white/15 bg-white/5 text-white hover:bg-white/10 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              {!isCompact && <span>Website</span>}
            </button>
          )}
          <button
            type="button"
            onClick={onSignOut}
            title="Sign Out"
            aria-label="Sign Out"
            className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-md border border-white/15 bg-white/5 text-slate-200 hover:border-danger/70 hover:text-red-300 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            {!isCompact && <span>Sign Out</span>}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Persistent Side Navigation Menu */}
      <aside
        aria-label="Advisor CRM side navigation menu"
        className={`hidden lg:flex flex-col shrink-0 bg-navy text-navy-foreground border-r border-white/10 lg:sticky lg:top-16 lg:h-[calc(100vh-4rem)] transition-all duration-200 ${
          collapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        {renderNavSections(collapsed, false)}
      </aside>

      {/* Mobile & Tablet Slide-Out Side Navigation Drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <button
            type="button"
            aria-label="Close navigation overlay"
            onClick={onCloseMobile}
            className="fixed inset-0 bg-navy/60 cursor-pointer"
          />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Advisor CRM side navigation drawer"
            className="relative z-10 w-72 max-w-[85vw] h-full bg-navy text-navy-foreground border-r border-white/10 shadow-xl flex flex-col"
          >
            {renderNavSections(false, true)}
          </aside>
        </div>
      )}
    </>
  );
}
