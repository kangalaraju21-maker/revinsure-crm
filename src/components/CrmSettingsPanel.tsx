import { FormEvent, useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Archive,
  Bell,
  Check,
  Copy,
  Database,
  Download,
  Globe,
  Mail,
  MessageSquare,
  RefreshCw,
  RotateCcw,
  Save,
  Settings,
  Shield,
  SlidersHorizontal,
  Upload,
  UserCog,
} from 'lucide-react';
import {
  AdvisorProfileRecord,
  EmailProviderConfig,
  WhatsAppApiStatus,
  ensureAdvisorProfile,
  fetchWhatsAppAlertConfig,
  fetchWhatsAppApiStatus,
  saveWhatsAppAlertConfig,
  updateAdvisorAccess,
} from '../services/crmService';
import {
  CrmWorkspaceSettings,
  DEFAULT_CRM_SETTINGS,
  LeadSortOption,
} from '../utils/crmSettings';
import { CrmTab } from './CrmSideNav';

type SettingsSection = 'profile' | 'workspace' | 'notifications' | 'integrations';

interface TrackingConfig {
  fbPixelId: string;
  gaMeasurementId: string;
  advisorPhone: string;
  advisorWhatsapp: string;
}

const TRACKING_STORAGE_KEY = 'revinsure_pixel_ga_config_v1';
const AUTO_WELCOME_STORAGE_KEY = 'revinsure_wa_auto_welcome_v1';
const PHONE_REGEX = /^[+0-9\s\-()]{8,20}$/;

interface CrmSettingsPanelProps {
  user: User;
  advisorProfile: AdvisorProfileRecord | null;
  isAdmin: boolean;
  isActiveAdvisor: boolean;
  settings: CrmWorkspaceSettings;
  notifStatus: string;
  emailProviderConfig: EmailProviderConfig | null;
  sendingTestEmail: boolean;
  syncingMeta: boolean;
  recoveringBackup: boolean;
  duplicateGroupCount: number;
  duplicateExtraCount: number;
  deduplicatingLeads: boolean;
  leadsCount: number;
  onUpdateAdvisorProfileState: (profile: AdvisorProfileRecord | null) => void;
  onSaveWorkspaceSettings: (next: CrmWorkspaceSettings) => void;
  onResetWorkspaceSettings: () => void;
  onEnableBrowserReminders: () => Promise<void>;
  onSendTestEmail: () => Promise<void>;
  onManualSyncMetaLeads: () => Promise<void>;
  onDeduplicateAllLeads: () => Promise<void>;
  onDownloadFullBackup: () => void;
  onExportLeadsCsv: () => void;
  onTriggerRestoreBackup: () => void;
  onNavigateTab: (tab: CrmTab) => void;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
  onAudit?: (action: string, entityName?: string, details?: string) => void;
}

export function CrmSettingsPanel({
  user,
  advisorProfile,
  isAdmin,
  isActiveAdvisor,
  settings,
  notifStatus,
  emailProviderConfig,
  sendingTestEmail,
  syncingMeta,
  recoveringBackup,
  duplicateGroupCount,
  duplicateExtraCount,
  deduplicatingLeads,
  leadsCount,
  onUpdateAdvisorProfileState,
  onSaveWorkspaceSettings,
  onResetWorkspaceSettings,
  onEnableBrowserReminders,
  onSendTestEmail,
  onManualSyncMetaLeads,
  onDeduplicateAllLeads,
  onDownloadFullBackup,
  onExportLeadsCsv,
  onTriggerRestoreBackup,
  onNavigateTab,
  onNotify,
  onError,
  onAudit,
}: CrmSettingsPanelProps) {
  const [section, setSection] = useState<SettingsSection>('profile');

  // Profile & Desk state (persisted to Firestore advisors/{uid})
  const [displayName, setDisplayName] = useState(
    advisorProfile?.displayName || user.displayName || user.email?.split('@')[0] || ''
  );
  const [designation, setDesignation] = useState(
    advisorProfile?.designation || ''
  );
  const [territory, setTerritory] = useState(advisorProfile?.territory || '');
  const [phone, setPhone] = useState(advisorProfile?.phone || '');
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    setDisplayName(
      advisorProfile?.displayName ||
        user.displayName ||
        user.email?.split('@')[0] ||
        ''
    );
    setDesignation(advisorProfile?.designation || '');
    setTerritory(advisorProfile?.territory || '');
    setPhone(advisorProfile?.phone || '');
  }, [advisorProfile, user.displayName, user.email]);

  // Workspace preferences draft
  const [draftSettings, setDraftSettings] =
    useState<CrmWorkspaceSettings>(settings);

  useEffect(() => {
    setDraftSettings(settings);
  }, [settings]);

  // WhatsApp auto-welcome toggle (synced with WhatsAppAutomationPanel)
  const [autoWelcomeEnabled, setAutoWelcomeEnabled] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem(AUTO_WELCOME_STORAGE_KEY);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [waStatus, setWaStatus] = useState<WhatsAppApiStatus | null>(null);
  const [loadingWaStatus, setLoadingWaStatus] = useState(false);
  const [waAdminPhones, setWaAdminPhones] = useState('');
  const [waStaffPhones, setWaStaffPhones] = useState('');
  const [waAlertAdmin, setWaAlertAdmin] = useState(true);
  const [waAlertStaff, setWaAlertStaff] = useState(true);
  const [waAutoWelcome, setWaAutoWelcome] = useState(true);
  const [savingWaAlerts, setSavingWaAlerts] = useState(false);

  // Tracking & Contact IDs (synced with SalesFunnelMarketingPanel)
  const [trackingCfg, setTrackingCfg] = useState<TrackingConfig>(() => {
    try {
      const raw = window.localStorage.getItem(TRACKING_STORAGE_KEY);
      if (raw) {
        return JSON.parse(raw) as TrackingConfig;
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
  const [copiedEndpoint, setCopiedEndpoint] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoadingWaStatus(true);
    void Promise.all([
      fetchWhatsAppApiStatus(user).catch(() => null),
      fetchWhatsAppAlertConfig(user).catch(() => null),
    ])
      .then(([res, alertRes]) => {
        if (cancelled) return;
        if (res) setWaStatus(res);
        if (alertRes) {
          setWaAdminPhones(alertRes.config.adminNumbers.join(', '));
          setWaStaffPhones(alertRes.config.staffNumbers.join(', '));
          setWaAlertAdmin(alertRes.config.alertAdminOnNewLead);
          setWaAlertStaff(alertRes.config.alertStaffOnNewLead);
          setWaAutoWelcome(alertRes.config.autoWelcomeLead);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingWaStatus(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    const cleanName = displayName.trim().slice(0, 100);
    const cleanPhone = phone.trim().slice(0, 20);
    const cleanDesignation = designation.trim().slice(0, 80);
    const cleanTerritory = territory.trim().slice(0, 80);

    if (cleanName.length < 2) {
      onError('Display name must be at least 2 characters.');
      return;
    }
    if (cleanPhone && !PHONE_REGEX.test(cleanPhone)) {
      onError('Phone number must be 8–20 digits (e.g. +91 94419 00505).');
      return;
    }

    setSavingProfile(true);
    onError('');
    try {
      const targetId = advisorProfile?.id || user.uid;
      await updateAdvisorAccess(targetId, {
        displayName: cleanName,
        designation: cleanDesignation,
        territory: cleanTerritory,
        ...(cleanPhone ? { phone: cleanPhone } : {}),
      });
      const refreshed = await ensureAdvisorProfile(user);
      if (refreshed) {
        onUpdateAdvisorProfileState(refreshed);
      } else if (advisorProfile) {
        onUpdateAdvisorProfileState({
          ...advisorProfile,
          displayName: cleanName,
          designation: cleanDesignation,
          territory: cleanTerritory,
          ...(cleanPhone ? { phone: cleanPhone } : {}),
        });
      }
      onAudit?.(
        'Updated Profile Settings',
        cleanName,
        `Territory: ${cleanTerritory || 'Default'} · Designation: ${cleanDesignation || 'Advisor'}`
      );
      onNotify('Advisor profile & desk settings saved.');
    } catch (err: unknown) {
      onError(
        err instanceof Error
          ? err.message
          : 'Unable to save advisor profile settings.'
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSavePreferences = (e: FormEvent) => {
    e.preventDefault();
    onSaveWorkspaceSettings(draftSettings);
    onAudit?.(
      'Saved Workspace Preferences',
      'CRM Settings',
      `Default View: ${draftSettings.defaultPipelineView}, Sort: ${draftSettings.defaultLeadSort}`
    );
    onNotify('Workspace & pipeline preferences applied and saved.');
  };

  const handleToggleAutoWelcome = (enabled: boolean) => {
    setAutoWelcomeEnabled(enabled);
    setWaAutoWelcome(enabled);
    try {
      window.localStorage.setItem(AUTO_WELCOME_STORAGE_KEY, String(enabled));
    } catch {
      // Ignore storage error
    }
    void saveWhatsAppAlertConfig(user, { autoWelcomeLead: enabled }).catch(() => {
      // Non-blocking sync
    });
    onNotify(
      enabled
        ? 'WhatsApp Auto-Welcome message enabled.'
        : 'WhatsApp Auto-Welcome message paused.'
    );
  };

  const handleSaveWhatsAppAlertsFromSettings = async (e: FormEvent) => {
    e.preventDefault();
    setSavingWaAlerts(true);
    try {
      const saved = await saveWhatsAppAlertConfig(user, {
        adminNumbers: waAdminPhones,
        staffNumbers: waStaffPhones,
        alertAdminOnNewLead: waAlertAdmin,
        alertStaffOnNewLead: waAlertStaff,
        autoWelcomeLead: waAutoWelcome,
      });
      setWaAdminPhones(saved.adminNumbers.join(', '));
      setWaStaffPhones(saved.staffNumbers.join(', '));
      onAudit?.(
        'Saved WhatsApp Instant Alerts',
        'CRM Settings',
        `Admins: ${saved.adminNumbers.length} · Staff: ${saved.staffNumbers.length}`
      );
      onNotify('Admin, Staff & Lead Welcome WhatsApp instant alert settings saved.');
    } catch (err: unknown) {
      onError(
        err instanceof Error
          ? err.message
          : 'Unable to save WhatsApp instant alert settings.'
      );
    } finally {
      setSavingWaAlerts(false);
    }
  };

  const handleSaveTracking = (e: FormEvent) => {
    e.preventDefault();
    try {
      window.localStorage.setItem(
        TRACKING_STORAGE_KEY,
        JSON.stringify(trackingCfg)
      );
    } catch {
      // Ignore storage error
    }
    onAudit?.(
      'Updated Tracking Settings',
      trackingCfg.fbPixelId,
      trackingCfg.gaMeasurementId
    );
    onNotify('Tracking IDs and public desk numbers saved.');
  };

  const origin =
    typeof window !== 'undefined'
      ? window.location.origin
      : 'https://www.revinsure.co.in';

  const handleCopyEndpoint = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedEndpoint(key);
      window.setTimeout(() => setCopiedEndpoint(null), 2200);
    } catch {
      onError('Unable to copy endpoint URL.');
    }
  };

  const providerLabel =
    emailProviderConfig?.configuredProvider === 'resend'
      ? 'Resend Email API (Live)'
      : emailProviderConfig?.configuredProvider === 'smtp'
        ? 'SMTP Relay (Live)'
        : 'Preview Outbox (Configure SMTP or RESEND_API_KEY in Secrets)';

  const roleSummary = isAdmin
    ? 'CRM Administrator'
    : advisorProfile?.role === 'staff' && isActiveAdvisor
      ? 'Active Staff Desk'
      : isActiveAdvisor
        ? 'Active CRM Advisor'
        : 'Pending Approval';

  return (
    <div className="space-y-6">
      {/* Header & Section Switcher */}
      <div className="bg-card border border-border rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="font-heading text-lg text-foreground flex items-center gap-2">
              <Settings className="w-4 h-4 text-primary" aria-hidden="true" />
              <span>Workspace &amp; Advisor Settings</span>
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Configure your advisor desk profile, lead pipeline defaults,
              automated alerts, webhook integrations, and CRM backups.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className="font-semibold text-foreground">{roleSummary}</span>
            <span aria-hidden="true">·</span>
            <span className="truncate max-w-[220px]">{user.email}</span>
          </div>
        </div>

        <div
          role="tablist"
          aria-label="CRM Settings Sections"
          className="flex flex-wrap items-center gap-1 p-1 bg-muted/60 border border-border rounded-lg w-fit"
        >
          {(
            [
              { id: 'profile', label: 'Profile & Desk', icon: UserCog },
              {
                id: 'workspace',
                label: 'Pipeline & Lead Defaults',
                icon: SlidersHorizontal,
              },
              {
                id: 'notifications',
                label: 'Notifications & WhatsApp',
                icon: Bell,
              },
              {
                id: 'integrations',
                label: 'Integrations & Backup',
                icon: Database,
              },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSection(item.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-card text-foreground border border-border shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* SECTION 1: PROFILE & DESK */}
      {section === 'profile' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSaveProfile}
            className="lg:col-span-7 bg-card border border-border rounded-lg p-5 space-y-4"
          >
            <div>
              <h3 className="font-heading text-base text-foreground">
                Advisor Identity &amp; Desk Details
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Saved directly to your advisor profile and displayed across lead
                assignments and sidebar navigation.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="settings-display-name"
                  className="block text-xs font-semibold text-foreground mb-1"
                >
                  Display Name *
                </label>
                <input
                  id="settings-display-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Your full advisor name"
                  className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                />
              </div>

              <div>
                <label
                  htmlFor="settings-phone"
                  className="block text-xs font-semibold text-foreground mb-1"
                >
                  Direct Contact Phone
                </label>
                <input
                  id="settings-phone"
                  type="tel"
                  maxLength={20}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 94419 00505"
                  className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md tabular-nums"
                />
              </div>

              <div>
                <label
                  htmlFor="settings-designation"
                  className="block text-xs font-semibold text-foreground mb-1"
                >
                  Designation / Title
                </label>
                <input
                  id="settings-designation"
                  type="text"
                  maxLength={80}
                  value={designation}
                  onChange={(e) => setDesignation(e.target.value)}
                  placeholder="e.g. Senior Tata AIA Wealth Advisor"
                  className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                />
              </div>

              <div>
                <label
                  htmlFor="settings-territory"
                  className="block text-xs font-semibold text-foreground mb-1"
                >
                  Desk Territory / Region
                </label>
                <input
                  id="settings-territory"
                  type="text"
                  maxLength={80}
                  value={territory}
                  onChange={(e) => setTerritory(e.target.value)}
                  placeholder="e.g. Hyderabad / NRI / Pan-India"
                  className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                />
              </div>
            </div>

            <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-border">
              <span className="text-[11px] text-muted-foreground">
                Verified Email: {user.email}
              </span>
              <button
                type="submit"
                disabled={savingProfile}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Save className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{savingProfile ? 'Saving...' : 'Save Profile'}</span>
              </button>
            </div>
          </form>

          <div className="lg:col-span-5 bg-card border border-border rounded-lg p-5 space-y-4">
            <h3 className="font-heading text-base text-foreground flex items-center gap-2">
              <Shield className="w-4 h-4 text-accent" aria-hidden="true" />
              <span>Account &amp; Role Permissions</span>
            </h3>

            <dl className="divide-y divide-border text-xs">
              <div className="py-2.5 flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Google Account</dt>
                <dd className="font-semibold text-foreground truncate">
                  {user.email}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Assigned Role</dt>
                <dd className="font-semibold text-foreground capitalize">
                  {isAdmin ? 'Admin' : advisorProfile?.role || 'Advisor'}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">CRM Access Status</dt>
                <dd
                  className={`font-semibold ${
                    isAdmin || isActiveAdvisor ? 'text-success' : 'text-warning'
                  }`}
                >
                  {isAdmin || isActiveAdvisor
                    ? 'Active & Approved'
                    : 'Pending Admin Approval'}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Account UID</dt>
                <dd className="font-mono text-[11px] text-muted-foreground truncate max-w-[180px]">
                  {user.uid}
                </dd>
              </div>
            </dl>

            <div className="pt-2 border-t border-border flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onNavigateTab('team')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md border border-border bg-background text-foreground hover:border-accent cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>Open Staff, Team &amp; RBAC</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: PIPELINE & LEAD DEFAULTS */}
      {section === 'workspace' && (
        <div className="space-y-6">
          <form
            onSubmit={handleSavePreferences}
            className="bg-card border border-border rounded-lg p-5 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-heading text-base text-foreground">
                  Lead Pipeline &amp; New Lead Defaults
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Customize how leads load, sort, and pre-fill when creating
                  new prospects in the CRM.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDraftSettings({ ...DEFAULT_CRM_SETTINGS });
                  onResetWorkspaceSettings();
                  onNotify('Workspace preferences reset to defaults.');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border border-border bg-background text-muted-foreground hover:text-foreground cursor-pointer whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Reset Defaults</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label
                  htmlFor="pref-pipeline-view"
                  className="block text-xs font-semibold text-foreground mb-1"
                >
                  Default Leads View
                </label>
                <select
                  id="pref-pipeline-view"
                  value={draftSettings.defaultPipelineView}
                  onChange={(e) =>
                    setDraftSettings((prev) => ({
                      ...prev,
                      defaultPipelineView:
                        e.target.value === 'table' ? 'table' : 'kanban',
                    }))
                  }
                  className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                >
                  <option value="kanban">Kanban Drag-and-Drop Board</option>
                  <option value="table">High-Density Lead Table</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="pref-sort-order"
                  className="block text-xs font-semibold text-foreground mb-1"
                >
                  Default Lead Sort Order
                </label>
                <select
                  id="pref-sort-order"
                  value={draftSettings.defaultLeadSort}
                  onChange={(e) =>
                    setDraftSettings((prev) => ({
                      ...prev,
                      defaultLeadSort: e.target.value as LeadSortOption,
                    }))
                  }
                  className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                >
                  <option value="score_desc">Highest Lead Score First</option>
                  <option value="priority_desc">Highest Priority First</option>
                  <option value="followup">Earliest Follow-Up Due</option>
                  <option value="updated">Most Recently Updated</option>
                  <option value="score_asc">Lowest Score First</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="pref-new-priority"
                  className="block text-xs font-semibold text-foreground mb-1"
                >
                  Default New Lead Priority
                </label>
                <select
                  id="pref-new-priority"
                  value={draftSettings.defaultNewLeadPriority}
                  onChange={(e) =>
                    setDraftSettings((prev) => ({
                      ...prev,
                      defaultNewLeadPriority: e.target.value as
                        | 'high'
                        | 'medium'
                        | 'low',
                    }))
                  }
                  className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                >
                  <option value="high">High Priority</option>
                  <option value="medium">Medium Priority</option>
                  <option value="low">Low Priority</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="pref-followup-days"
                  className="block text-xs font-semibold text-foreground mb-1"
                >
                  Default Follow-Up Cadence
                </label>
                <select
                  id="pref-followup-days"
                  value={draftSettings.defaultFollowUpDays}
                  onChange={(e) =>
                    setDraftSettings((prev) => ({
                      ...prev,
                      defaultFollowUpDays: Number(e.target.value),
                    }))
                  }
                  className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md tabular-nums"
                >
                  <option value={0}>Same Day (+0 Days)</option>
                  <option value={1}>Next Day (+1 Day)</option>
                  <option value={3}>3-Day Follow-Up (+3 Days)</option>
                  <option value={5}>5-Day Follow-Up (+5 Days)</option>
                  <option value={7}>Weekly Follow-Up (+7 Days)</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="pref-reminder-time"
                  className="block text-xs font-semibold text-foreground mb-1"
                >
                  Default Reminder Time
                </label>
                <input
                  id="pref-reminder-time"
                  type="time"
                  value={draftSettings.defaultReminderTime}
                  onChange={(e) =>
                    setDraftSettings((prev) => ({
                      ...prev,
                      defaultReminderTime: e.target.value,
                    }))
                  }
                  className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2 border-t border-border text-xs">
              <label className="flex items-start gap-2.5 cursor-pointer py-1">
                <input
                  type="checkbox"
                  checked={draftSettings.defaultReminderEnabled}
                  onChange={(e) =>
                    setDraftSettings((prev) => ({
                      ...prev,
                      defaultReminderEnabled: e.target.checked,
                    }))
                  }
                  className="rounded accent-primary w-4 h-4 mt-0.5"
                />
                <span>
                  <strong className="text-foreground block">
                    Auto-Enable Follow-Up Reminder
                  </strong>
                  <span className="text-muted-foreground">
                    Pre-check timed callback reminders on new leads
                  </span>
                </span>
              </label>

              <label className="flex items-start gap-2.5 cursor-pointer py-1">
                <input
                  type="checkbox"
                  checked={draftSettings.defaultWhatsAppConsent}
                  onChange={(e) =>
                    setDraftSettings((prev) => ({
                      ...prev,
                      defaultWhatsAppConsent: e.target.checked,
                    }))
                  }
                  className="rounded accent-primary w-4 h-4 mt-0.5"
                />
                <span>
                  <strong className="text-foreground block">
                    WhatsApp Opt-In Default
                  </strong>
                  <span className="text-muted-foreground">
                    Pre-enable WhatsApp opt-in when adding direct leads
                  </span>
                </span>
              </label>

              <label className="flex items-start gap-2.5 cursor-pointer py-1">
                <input
                  type="checkbox"
                  checked={draftSettings.autoDeduplicateInbound}
                  onChange={(e) =>
                    setDraftSettings((prev) => ({
                      ...prev,
                      autoDeduplicateInbound: e.target.checked,
                    }))
                  }
                  className="rounded accent-primary w-4 h-4 mt-0.5"
                />
                <span>
                  <strong className="text-foreground block">
                    Auto-Merge Inbound Duplicates
                  </strong>
                  <span className="text-muted-foreground">
                    Update matching phone/email records instead of duplicating
                  </span>
                </span>
              </label>

              <label className="flex items-start gap-2.5 cursor-pointer py-1">
                <input
                  type="checkbox"
                  checked={draftSettings.compactSidebarByDefault}
                  onChange={(e) =>
                    setDraftSettings((prev) => ({
                      ...prev,
                      compactSidebarByDefault: e.target.checked,
                    }))
                  }
                  className="rounded accent-primary w-4 h-4 mt-0.5"
                />
                <span>
                  <strong className="text-foreground block">
                    Compact Left Sidebar
                  </strong>
                  <span className="text-muted-foreground">
                    Collapse sidebar labels to icon rail for wider workspace
                  </span>
                </span>
              </label>

              <label className="flex items-start gap-2.5 cursor-pointer py-1">
                <input
                  type="checkbox"
                  checked={draftSettings.showPipelineFunnelByDefault}
                  onChange={(e) =>
                    setDraftSettings((prev) => ({
                      ...prev,
                      showPipelineFunnelByDefault: e.target.checked,
                    }))
                  }
                  className="rounded accent-primary w-4 h-4 mt-0.5"
                />
                <span>
                  <strong className="text-foreground block">
                    Show Stage Funnel Strip
                  </strong>
                  <span className="text-muted-foreground">
                    Display conversion summary bar above Lead Management
                  </span>
                </span>
              </label>

              <label className="flex items-start gap-2.5 cursor-pointer py-1">
                <input
                  type="checkbox"
                  checked={draftSettings.showLeadsAnalyticsByDefault}
                  onChange={(e) =>
                    setDraftSettings((prev) => ({
                      ...prev,
                      showLeadsAnalyticsByDefault: e.target.checked,
                    }))
                  }
                  className="rounded accent-primary w-4 h-4 mt-0.5"
                />
                <span>
                  <strong className="text-foreground block">
                    Show Lead Channel Charts
                  </strong>
                  <span className="text-muted-foreground">
                    Display incoming channel &amp; source charts in Leads tab
                  </span>
                </span>
              </label>
            </div>

            <div className="pt-3 border-t border-border flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-muted-foreground tabular-nums">
                {duplicateGroupCount > 0
                  ? `${duplicateExtraCount} duplicate lead card(s) across ${duplicateGroupCount} prospect(s) currently detected.`
                  : 'Zero duplicate lead cards detected in your active pipeline.'}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {duplicateGroupCount > 0 && (
                  <button
                    type="button"
                    disabled={deduplicatingLeads}
                    onClick={() => void onDeduplicateAllLeads()}
                    className="px-3.5 py-2 text-xs font-semibold rounded-md border border-warning/50 bg-warning/10 text-foreground hover:bg-warning/20 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {deduplicatingLeads
                      ? 'Merging...'
                      : `Merge & Remove ${duplicateExtraCount} Duplicate(s)`}
                  </button>
                )}
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Save className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Apply &amp; Save Preferences</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* SECTION 3: NOTIFICATIONS & WHATSAPP */}
      {section === 'notifications' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-card border border-border rounded-lg p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-heading text-base text-foreground flex items-center gap-2">
                  <Mail className="w-4 h-4 text-accent" aria-hidden="true" />
                  <span>Automated Email &amp; Push Alerts</span>
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Control real-time team email triggers and desktop browser
                  push notifications.
                </p>
              </div>
              <button
                type="button"
                disabled={sendingTestEmail}
                onClick={() => void onSendTestEmail()}
                className="px-3 py-1.5 text-xs font-semibold rounded-md bg-navy text-navy-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                {sendingTestEmail ? 'Sending...' : 'Send Test Email'}
              </button>
            </div>

            <div className="space-y-3 text-xs pt-1">
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.notifyOnLeadAssigned}
                  onChange={(e) =>
                    onSaveWorkspaceSettings({
                      ...settings,
                      notifyOnLeadAssigned: e.target.checked,
                    })
                  }
                  className="rounded accent-primary w-4 h-4 mt-0.5"
                />
                <span>
                  <strong className="text-foreground block">
                    Email on New Lead Assigned / Reassigned
                  </strong>
                  <span className="text-muted-foreground">
                    Automatically notifies assigned advisors when inbound or
                    manual leads are allocated.
                  </span>
                </span>
              </label>

              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.notifyOnLeadClosed}
                  onChange={(e) =>
                    onSaveWorkspaceSettings({
                      ...settings,
                      notifyOnLeadClosed: e.target.checked,
                    })
                  }
                  className="rounded accent-primary w-4 h-4 mt-0.5"
                />
                <span>
                  <strong className="text-foreground block">
                    Email on Lead Closed (Issued or Lost)
                  </strong>
                  <span className="text-muted-foreground">
                    Notifies active team members and admins whenever a policy is
                    issued or closed.
                  </span>
                </span>
              </label>
            </div>

            <div className="pt-3 border-t border-border space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Email Transport</span>
                <span className="font-semibold text-foreground">
                  {providerLabel}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">
                  Browser Push Permission
                </span>
                <span className="font-semibold text-foreground capitalize">
                  {notifStatus}
                </span>
              </div>
            </div>

            <div className="pt-2 flex flex-wrap gap-2">
              {notifStatus !== 'granted' && notifStatus !== 'unsupported' && (
                <button
                  type="button"
                  onClick={() => void onEnableBrowserReminders()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Bell className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Enable Browser Push</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigateTab('emails')}
                className="px-3 py-2 text-xs font-semibold rounded-md border border-border bg-background text-foreground hover:border-accent cursor-pointer whitespace-nowrap shrink-0"
              >
                Open Email Alerts Outbox
              </button>
            </div>
          </div>

          <div className="bg-card border border-border rounded-lg p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-heading text-base text-foreground flex items-center gap-2">
                  <MessageSquare
                    className="w-4 h-4 text-whatsapp"
                    aria-hidden="true"
                  />
                  <span>WhatsApp Business &amp; Auto-Welcome</span>
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Consent-safe WhatsApp Business Cloud API status and automated
                  welcome template configuration.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('whatsapp')}
                className="px-3 py-1.5 text-xs font-semibold rounded-md border border-border bg-background text-foreground hover:border-accent cursor-pointer whitespace-nowrap shrink-0"
              >
                Open WhatsApp Desk
              </button>
            </div>

            <label className="flex items-start gap-2.5 text-xs cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={autoWelcomeEnabled && waAutoWelcome}
                onChange={(e) => handleToggleAutoWelcome(e.target.checked)}
                className="rounded accent-primary w-4 h-4 mt-0.5"
              />
              <span>
                <strong className="text-foreground block">
                  Enable Automatic Welcome Template (`revinsure_welcome_v1`)
                </strong>
                <span className="text-muted-foreground">
                  Schedules or sends the approved welcome message for leads
                  with WhatsApp opt-in consent.
                </span>
              </span>
            </label>

            <form
              onSubmit={handleSaveWhatsAppAlertsFromSettings}
              className="space-y-3 pt-3 border-t border-border text-xs"
            >
              <div className="font-semibold text-foreground">
                Instant WhatsApp Alerts on New Lead (Admin &amp; Staff)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="settings-wa-admin-phones"
                    className="block text-[11px] font-semibold text-muted-foreground mb-1"
                  >
                    Admin WhatsApp Number(s)
                  </label>
                  <input
                    id="settings-wa-admin-phones"
                    type="text"
                    value={waAdminPhones}
                    onChange={(e) => setWaAdminPhones(e.target.value)}
                    placeholder="+91 98490 11223"
                    className="w-full px-3 py-1.5 text-xs bg-background border border-border rounded-md tabular-nums"
                  />
                </div>
                <div>
                  <label
                    htmlFor="settings-wa-staff-phones"
                    className="block text-[11px] font-semibold text-muted-foreground mb-1"
                  >
                    Staff WhatsApp Number(s)
                  </label>
                  <input
                    id="settings-wa-staff-phones"
                    type="text"
                    value={waStaffPhones}
                    onChange={(e) => setWaStaffPhones(e.target.value)}
                    placeholder="+91 99001 22334"
                    className="w-full px-3 py-1.5 text-xs bg-background border border-border rounded-md tabular-nums"
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={waAlertAdmin}
                    onChange={(e) => setWaAlertAdmin(e.target.checked)}
                    className="rounded accent-whatsapp w-3.5 h-3.5"
                  />
                  <span>Alert Admin</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={waAlertStaff}
                    onChange={(e) => setWaAlertStaff(e.target.checked)}
                    className="rounded accent-whatsapp w-3.5 h-3.5"
                  />
                  <span>Alert Staff</span>
                </label>
                <button
                  type="submit"
                  disabled={savingWaAlerts}
                  className="ml-auto px-3 py-1.5 text-xs font-semibold rounded-md bg-whatsapp text-whatsapp-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer"
                >
                  {savingWaAlerts ? 'Saving...' : 'Save WhatsApp Alerts'}
                </button>
              </div>
            </form>

            <dl className="divide-y divide-border text-xs pt-2 border-t border-border">
              <div className="py-2.5 flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">WhatsApp Delivery Mode</dt>
                <dd className="font-semibold text-foreground">
                  {loadingWaStatus
                    ? 'Checking...'
                    : waStatus?.configured
                      ? `Meta Cloud API (${waStatus.graphApiVersion})`
                      : 'Direct WhatsApp Web Handoff'}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Phone Number ID</dt>
                <dd className="font-mono text-foreground tabular-nums">
                  {waStatus?.phoneNumberIdMasked || 'Not configured'}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Webhook Callback</dt>
                <dd className="font-mono text-[11px] text-foreground">
                  {waStatus?.webhookUrl || '/api/webhooks/whatsapp'}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      )}

      {/* SECTION 4: INTEGRATIONS & BACKUP */}
      {section === 'integrations' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleSaveTracking}
              className="lg:col-span-6 bg-card border border-border rounded-lg p-5 space-y-4"
            >
              <div>
                <h3 className="font-heading text-base text-foreground flex items-center gap-2">
                  <Globe className="w-4 h-4 text-accent" aria-hidden="true" />
                  <span>Tracking IDs &amp; Official Desk Numbers</span>
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Shared with the Landing &amp; Sales Funnel module for Meta
                  Pixel, GA4 analytics, and advisor desk routing.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="settings-fb-pixel"
                    className="block text-xs font-semibold text-foreground mb-1"
                  >
                    Meta / Facebook Pixel ID
                  </label>
                  <input
                    id="settings-fb-pixel"
                    type="text"
                    value={trackingCfg.fbPixelId}
                    onChange={(e) =>
                      setTrackingCfg((prev) => ({
                        ...prev,
                        fbPixelId: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md font-mono tabular-nums"
                  />
                </div>

                <div>
                  <label
                    htmlFor="settings-ga-id"
                    className="block text-xs font-semibold text-foreground mb-1"
                  >
                    Google Analytics 4 ID
                  </label>
                  <input
                    id="settings-ga-id"
                    type="text"
                    value={trackingCfg.gaMeasurementId}
                    onChange={(e) =>
                      setTrackingCfg((prev) => ({
                        ...prev,
                        gaMeasurementId: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md font-mono"
                  />
                </div>

                <div>
                  <label
                    htmlFor="settings-desk-phone"
                    className="block text-xs font-semibold text-foreground mb-1"
                  >
                    Advisory Desk Phone
                  </label>
                  <input
                    id="settings-desk-phone"
                    type="tel"
                    value={trackingCfg.advisorPhone}
                    onChange={(e) =>
                      setTrackingCfg((prev) => ({
                        ...prev,
                        advisorPhone: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md tabular-nums"
                  />
                </div>

                <div>
                  <label
                    htmlFor="settings-desk-wa"
                    className="block text-xs font-semibold text-foreground mb-1"
                  >
                    WhatsApp Desk Digits
                  </label>
                  <input
                    id="settings-desk-wa"
                    type="text"
                    value={trackingCfg.advisorWhatsapp}
                    onChange={(e) =>
                      setTrackingCfg((prev) => ({
                        ...prev,
                        advisorWhatsapp: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md font-mono tabular-nums"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-border flex justify-end">
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Save className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Save Tracking &amp; Desk IDs</span>
                </button>
              </div>
            </form>

            <div className="lg:col-span-6 bg-card border border-border rounded-lg p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-heading text-base text-foreground">
                    Live Intake &amp; Webhook Endpoints
                  </h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Connect Meta Lead Ads, website forms, and WhatsApp Cloud API
                    directly into your deduplicated CRM pipeline.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={syncingMeta}
                  onClick={() => void onManualSyncMetaLeads()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border border-border bg-background text-foreground hover:border-accent disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${syncingMeta ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>{syncingMeta ? 'Syncing...' : 'Sync Meta Leads'}</span>
                </button>
              </div>

              <div className="divide-y divide-border border border-border rounded-md overflow-hidden">
                {[
                  {
                    key: 'quote',
                    label: 'Public Website Quote Intake',
                    url: `${origin}/api/public/quote-leads`,
                  },
                  {
                    key: 'meta',
                    label: 'Meta Lead Ads Webhook (FB / IG)',
                    url: `${origin}/api/webhooks/meta-leads`,
                  },
                  {
                    key: 'whatsapp',
                    label: 'WhatsApp Business Cloud Webhook',
                    url: `${origin}/api/webhooks/whatsapp`,
                  },
                ].map((ep) => (
                  <div
                    key={ep.key}
                    className="px-3.5 py-2.5 bg-background flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-foreground">
                        {ep.label}
                      </div>
                      <div className="font-mono text-[11px] text-muted-foreground truncate">
                        {ep.url}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCopyEndpoint(ep.key, ep.url)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded border border-border bg-card text-foreground hover:border-accent cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {copiedEndpoint === ep.key ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-success" aria-hidden="true" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Domain, Webinars, AI Workflows & Call Agent Shortcuts */}
          <div className="bg-card border border-border rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="font-heading text-base text-foreground">
                Connected Suites: Domain, Google Meet Webinars &amp; AI Agents
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Configure custom DNS verification, host Google Meet webinars, automate workflows with the Global AI Agent, or run live Gemini voice calls.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigateTab('workflows')}
                className="px-3 py-1.5 text-xs font-semibold rounded-md border border-border bg-background text-foreground hover:border-accent cursor-pointer whitespace-nowrap"
              >
                Domain &amp; Global AI Agent
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('webinars')}
                className="px-3 py-1.5 text-xs font-semibold rounded-md border border-border bg-background text-foreground hover:border-accent cursor-pointer whitespace-nowrap"
              >
                Google Meet Webinars
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('ai_call')}
                className="px-3 py-1.5 text-xs font-semibold rounded-md bg-navy text-navy-foreground hover:opacity-95 cursor-pointer whitespace-nowrap"
              >
                AI Voice Call Agent
              </button>
            </div>
          </div>

          {/* Data Backup, CSV Export & JSON Recovery */}
          <div className="bg-card border border-border rounded-lg p-5 space-y-4">
            <div>
              <h3 className="font-heading text-base text-foreground">
                Data Backup, Export &amp; Recovery
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Export your CRM database as JSON or CSV, restore records from a
                previous snapshot, or download the full project archive.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <button
                type="button"
                onClick={onDownloadFullBackup}
                className="inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold rounded-md bg-success text-success-foreground hover:opacity-95 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Full CRM Backup (.JSON)</span>
              </button>

              <button
                type="button"
                disabled={recoveringBackup || (!isAdmin && !isActiveAdvisor)}
                onClick={onTriggerRestoreBackup}
                className="inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold rounded-md border border-primary/35 bg-primary/5 text-primary hover:bg-primary/10 disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                <Upload className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  {recoveringBackup ? 'Recovering...' : 'Restore JSON Backup'}
                </span>
              </button>

              <button
                type="button"
                onClick={onExportLeadsCsv}
                className="inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold rounded-md border border-border bg-background text-foreground hover:border-accent cursor-pointer whitespace-nowrap"
              >
                <Download className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
                <span className="tabular-nums">
                  Export Leads ({leadsCount} CSV)
                </span>
              </button>

              <a
                href="/api/download-project.zip"
                download="revinsure-crm-project.zip"
                className="inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold rounded-md bg-navy text-navy-foreground hover:opacity-95 whitespace-nowrap"
              >
                <Archive className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Download Source (.ZIP)</span>
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
