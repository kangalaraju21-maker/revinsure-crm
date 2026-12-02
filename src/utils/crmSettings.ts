export type LeadSortOption =
  | 'updated'
  | 'score_desc'
  | 'score_asc'
  | 'followup'
  | 'priority_desc';

export interface CrmWorkspaceSettings {
  defaultPipelineView: 'kanban' | 'table';
  defaultLeadSort: LeadSortOption;
  defaultNewLeadPriority: 'high' | 'medium' | 'low';
  defaultFollowUpDays: number;
  defaultReminderTime: string;
  defaultReminderEnabled: boolean;
  defaultWhatsAppConsent: boolean;
  compactSidebarByDefault: boolean;
  showPipelineFunnelByDefault: boolean;
  showLeadsAnalyticsByDefault: boolean;
  notifyOnLeadAssigned: boolean;
  notifyOnLeadClosed: boolean;
  autoDeduplicateInbound: boolean;
}

export const CRM_SETTINGS_STORAGE_KEY = 'revinsure_crm_settings_v1';

export const DEFAULT_CRM_SETTINGS: CrmWorkspaceSettings = {
  defaultPipelineView: 'kanban',
  defaultLeadSort: 'score_desc',
  defaultNewLeadPriority: 'high',
  defaultFollowUpDays: 1,
  defaultReminderTime: '10:30',
  defaultReminderEnabled: true,
  defaultWhatsAppConsent: true,
  compactSidebarByDefault: false,
  showPipelineFunnelByDefault: true,
  showLeadsAnalyticsByDefault: true,
  notifyOnLeadAssigned: true,
  notifyOnLeadClosed: true,
  autoDeduplicateInbound: true,
};

const VALID_SORT_OPTIONS = new Set<LeadSortOption>([
  'updated',
  'score_desc',
  'score_asc',
  'followup',
  'priority_desc',
]);

export function loadCrmSettings(): CrmWorkspaceSettings {
  if (typeof window === 'undefined') {
    return { ...DEFAULT_CRM_SETTINGS };
  }
  try {
    const raw = window.localStorage.getItem(CRM_SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CRM_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<CrmWorkspaceSettings>;
    const followDays = Number(parsed.defaultFollowUpDays);
    return {
      defaultPipelineView:
        parsed.defaultPipelineView === 'table' ? 'table' : 'kanban',
      defaultLeadSort:
        parsed.defaultLeadSort && VALID_SORT_OPTIONS.has(parsed.defaultLeadSort)
          ? parsed.defaultLeadSort
          : DEFAULT_CRM_SETTINGS.defaultLeadSort,
      defaultNewLeadPriority:
        parsed.defaultNewLeadPriority === 'medium' ||
        parsed.defaultNewLeadPriority === 'low'
          ? parsed.defaultNewLeadPriority
          : 'high',
      defaultFollowUpDays:
        Number.isFinite(followDays) && followDays >= 0 && followDays <= 30
          ? Math.round(followDays)
          : DEFAULT_CRM_SETTINGS.defaultFollowUpDays,
      defaultReminderTime:
        typeof parsed.defaultReminderTime === 'string' &&
        /^\d{2}:\d{2}$/.test(parsed.defaultReminderTime)
          ? parsed.defaultReminderTime
          : DEFAULT_CRM_SETTINGS.defaultReminderTime,
      defaultReminderEnabled:
        typeof parsed.defaultReminderEnabled === 'boolean'
          ? parsed.defaultReminderEnabled
          : DEFAULT_CRM_SETTINGS.defaultReminderEnabled,
      defaultWhatsAppConsent:
        typeof parsed.defaultWhatsAppConsent === 'boolean'
          ? parsed.defaultWhatsAppConsent
          : DEFAULT_CRM_SETTINGS.defaultWhatsAppConsent,
      compactSidebarByDefault:
        typeof parsed.compactSidebarByDefault === 'boolean'
          ? parsed.compactSidebarByDefault
          : DEFAULT_CRM_SETTINGS.compactSidebarByDefault,
      showPipelineFunnelByDefault:
        typeof parsed.showPipelineFunnelByDefault === 'boolean'
          ? parsed.showPipelineFunnelByDefault
          : DEFAULT_CRM_SETTINGS.showPipelineFunnelByDefault,
      showLeadsAnalyticsByDefault:
        typeof parsed.showLeadsAnalyticsByDefault === 'boolean'
          ? parsed.showLeadsAnalyticsByDefault
          : DEFAULT_CRM_SETTINGS.showLeadsAnalyticsByDefault,
      notifyOnLeadAssigned:
        typeof parsed.notifyOnLeadAssigned === 'boolean'
          ? parsed.notifyOnLeadAssigned
          : DEFAULT_CRM_SETTINGS.notifyOnLeadAssigned,
      notifyOnLeadClosed:
        typeof parsed.notifyOnLeadClosed === 'boolean'
          ? parsed.notifyOnLeadClosed
          : DEFAULT_CRM_SETTINGS.notifyOnLeadClosed,
      autoDeduplicateInbound:
        typeof parsed.autoDeduplicateInbound === 'boolean'
          ? parsed.autoDeduplicateInbound
          : DEFAULT_CRM_SETTINGS.autoDeduplicateInbound,
    };
  } catch {
    return { ...DEFAULT_CRM_SETTINGS };
  }
}

export function saveCrmSettings(
  next: CrmWorkspaceSettings
): CrmWorkspaceSettings {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(CRM_SETTINGS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }
  return next;
}

export function resetCrmSettings(): CrmWorkspaceSettings {
  return saveCrmSettings({ ...DEFAULT_CRM_SETTINGS });
}
