import { LeadRecord, LeadStage } from '../services/crmService';

const STAGE_LABELS: Record<LeadStage, string> = {
  new: 'New',
  contacted: 'Contacted',
  kyc_medical: 'KYC & Medical',
  quote_sent: 'Negotiation',
  issued: 'Closed · Issued',
  lost: 'Closed · Lost',
};

function formatIsoTimestamp(value: LeadRecord['createdAt']): string {
  if (!value) return '';
  try {
    if (typeof value.toDate === 'function') {
      return value.toDate().toISOString();
    }
  } catch {
    return '';
  }
  return '';
}

function sanitizeCsvCell(raw: string | number | boolean | undefined | null): string {
  const str = raw === undefined || raw === null ? '' : String(raw);
  // Neutralize spreadsheet formula injection characters (=, +, -, @, tab, CR)
  const formulaNeutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  const escaped = formulaNeutralized.replace(/"/g, '""');
  if (/[",\n\r]/.test(escaped)) {
    return `"${escaped}"`;
  }
  return escaped;
}

export function buildLeadsCsv(
  leads: LeadRecord[],
  scoresByLeadId?: Record<string, number>,
  tagNamesByLeadId?: Record<string, string[]>
): string {
  const headers = [
    'Lead ID',
    'Full Name',
    'Phone',
    'Email',
    'Age',
    'Tata AIA Plan',
    'Cover (Cr)',
    'Est. Monthly (INR)',
    'NRI',
    'Source',
    'Campaign',
    'Stage',
    ...(scoresByLeadId ? ['Lead Score (1-100)'] : []),
    ...(tagNamesByLeadId ? ['Tags'] : []),
    'Priority',
    'Assigned Advisor',
    'Next Follow-Up',
    'Last Follow-Up',
    'Reminder Enabled',
    'Reminder Time',
    'Reminder Note',
    'WhatsApp Status',
    'Notes',
    'Created At',
  ];

  const rows = leads.map((lead) => [
    lead.id,
    lead.fullName,
    lead.phone,
    lead.email,
    lead.age,
    lead.planName,
    lead.coverCrore,
    lead.estimatedMonthly,
    lead.isNri ? 'Yes' : 'No',
    lead.source,
    lead.campaignName || '',
    STAGE_LABELS[lead.stage] || lead.stage,
    ...(scoresByLeadId ? [scoresByLeadId[lead.id] ?? ''] : []),
    ...(tagNamesByLeadId ? [(tagNamesByLeadId[lead.id] || []).join(', ')] : []),
    lead.priority,
    lead.assignedToName,
    lead.nextFollowUp || '',
    lead.lastFollowUpAt || '',
    lead.reminderEnabled ? 'Yes' : 'No',
    lead.reminderTime || '',
    lead.reminderNote || '',
    lead.whatsappAutoStatus || 'idle',
    lead.notesSummary || '',
    formatIsoTimestamp(lead.createdAt),
  ]);

  const lines = [
    headers.map(sanitizeCsvCell).join(','),
    ...rows.map((row) => row.map(sanitizeCsvCell).join(',')),
  ];

  return `\uFEFF${lines.join('\r\n')}`;
}

export function downloadLeadsCsv(
  leads: LeadRecord[],
  scopeLabel: 'filtered' | 'all' = 'filtered',
  scoresByLeadId?: Record<string, number>,
  tagNamesByLeadId?: Record<string, string[]>
): number {
  const csvContent = buildLeadsCsv(leads, scoresByLeadId, tagNamesByLeadId);
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const today = new Date().toISOString().slice(0, 10);
  const filename = `revinsure-leads-${scopeLabel}-${today}.csv`;

  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.setAttribute('download', filename);
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);

  return leads.length;
}
