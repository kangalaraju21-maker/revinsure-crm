import { INSURANCE_PLANS } from '../data/insuranceData';
import {
  CreateLeadInput,
  LeadPriority,
  LeadSource,
  LeadStage,
} from '../services/crmService';

export interface ParsedCsvLeadRow {
  rowIndex: number;
  valid: boolean;
  error?: string;
  data?: CreateLeadInput;
  previewName: string;
  previewPhone: string;
  previewEmail: string;
  previewPlan: string;
}

const VALID_SOURCES: LeadSource[] = [
  'Hero Estimator',
  'Plan Explorer',
  'Calculator',
  'WhatsApp AI',
  'Manual Entry',
  'Header CTA',
  'Website Form',
  'Facebook Ads',
  'Instagram Ads',
  'Google Forms',
  'Referral',
];

const VALID_STAGES: LeadStage[] = [
  'new',
  'contacted',
  'kyc_medical',
  'quote_sent',
  'issued',
  'lost',
];

const PHONE_REGEX = /^[+0-9\s\-()]{8,20}$/;

function parseCsvMatrix(csvText: string): string[][] {
  const clean = csvText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      field = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  row.push(field.trim());
  if (row.some((c) => c.length > 0)) {
    rows.push(row);
  }
  return rows;
}

function stripFormulaPrefix(val: string): string {
  // Remove leading single-quote added by spreadsheet formula-injection protection
  if (val.startsWith("'") && val.length > 1 && /^[=+\-@\t\r]/.test(val.slice(1))) {
    return val.slice(1);
  }
  return val;
}

function normalizeHeader(header: string): string {
  return header.toLowerCase().replace(/[^a-z0-9]+/g, '');
}

function resolveStage(raw: string): LeadStage {
  const lower = raw.trim().toLowerCase();
  if ((VALID_STAGES as string[]).includes(lower)) return lower as LeadStage;
  if (lower.includes('contact')) return 'contacted';
  if (lower.includes('kyc') || lower.includes('medical')) return 'kyc_medical';
  if (lower.includes('negotiation') || lower.includes('quote')) return 'quote_sent';
  if (lower.includes('issued') || lower.includes('won')) return 'issued';
  if (lower.includes('lost')) return 'lost';
  return 'new';
}

function resolvePriority(raw: string): LeadPriority {
  const lower = raw.trim().toLowerCase();
  if (lower === 'high' || lower === 'low' || lower === 'medium') {
    return lower;
  }
  return 'medium';
}

function resolveSource(raw: string): LeadSource {
  const trimmed = raw.trim();
  const exact = VALID_SOURCES.find(
    (s) => s.toLowerCase() === trimmed.toLowerCase()
  );
  if (exact) return exact;
  const lower = trimmed.toLowerCase();
  if (lower.includes('facebook') || lower === 'fb') {
    return 'Facebook Ads';
  }
  if (lower.includes('instagram') || lower === 'ig') {
    return 'Instagram Ads';
  }
  if (lower.includes('google')) return 'Google Forms';
  if (lower.includes('refer')) return 'Referral';
  if (lower.includes('whatsapp')) return 'WhatsApp AI';
  if (lower.includes('website') || lower.includes('web')) return 'Website Form';
  return 'Manual Entry';
}

export function parseLeadsCsvText(csvText: string): {
  headers: string[];
  rows: ParsedCsvLeadRow[];
} {
  const matrix = parseCsvMatrix(csvText);
  if (matrix.length < 2) {
    return { headers: matrix[0] || [], rows: [] };
  }

  const rawHeaders = matrix[0];
  const normHeaders = rawHeaders.map(normalizeHeader);

  const findIndex = (candidates: string[]): number =>
    normHeaders.findIndex((h) => candidates.some((c) => h === c || h.includes(c)));

  const idxName = findIndex(['fullname', 'prospectname', 'customername', 'name']);
  const idxPhone = findIndex(['phone', 'mobile', 'whatsapp', 'contact']);
  const idxEmail = findIndex(['email', 'mail']);
  const idxAge = findIndex(['age']);
  const idxPlan = findIndex(['tataaiaplan', 'planname', 'plan', 'product']);
  const idxCover = findIndex(['covercr', 'covercrore', 'cover', 'sumassured']);
  const idxMonthly = findIndex(['estmonthly', 'estimatedmonthly', 'monthly', 'premium']);
  const idxNri = findIndex(['isnri', 'nri']);
  const idxSource = findIndex(['source', 'channel']);
  const idxCampaign = findIndex(['campaign', 'campaignname']);
  const idxStage = findIndex(['stage', 'status']);
  const idxPriority = findIndex(['priority']);
  const idxNextFollowUp = findIndex(['nextfollowup', 'followup']);
  const idxNotes = findIndex(['notes', 'notessummary', 'remarks']);

  const parsedRows: ParsedCsvLeadRow[] = [];

  for (let i = 1; i < matrix.length; i += 1) {
    const cols = matrix[i];
    const getCol = (idx: number): string =>
      idx >= 0 && idx < cols.length ? stripFormulaPrefix(cols[idx]).trim() : '';

    const fullName = getCol(idxName).slice(0, 100);
    const phone = getCol(idxPhone).slice(0, 20);
    const email = getCol(idxEmail).slice(0, 120);
    const rawAge = Number(getCol(idxAge) || '32');
    const age = Number.isFinite(rawAge)
      ? Math.min(85, Math.max(18, Math.round(rawAge)))
      : 32;
    const planName = (getCol(idxPlan) || INSURANCE_PLANS[0].name).slice(0, 100);
    const rawCover = Number((getCol(idxCover) || '1').replace(/[^0-9.]/g, ''));
    const coverCrore =
      Number.isFinite(rawCover) && rawCover >= 0.1 && rawCover <= 100
        ? rawCover
        : 1;
    const rawMonthly = Number(
      (getCol(idxMonthly) || '1000').replace(/[^0-9.]/g, '')
    );
    const estimatedMonthly =
      Number.isFinite(rawMonthly) && rawMonthly >= 100 && rawMonthly <= 10000000
        ? Math.round(rawMonthly)
        : 1000;

    const nriRaw = getCol(idxNri).toLowerCase();
    const isNri =
      nriRaw === 'yes' || nriRaw === 'true' || nriRaw === '1' || nriRaw === 'nri';
    const source = resolveSource(getCol(idxSource));
    const campaignName = getCol(idxCampaign).slice(0, 140);
    const stage = resolveStage(getCol(idxStage));
    const priority = resolvePriority(getCol(idxPriority));
    const nextFollowUp = getCol(idxNextFollowUp).slice(0, 40);
    const notesSummary = getCol(idxNotes).slice(0, 500);

    let error: string | undefined;
    if (fullName.length < 2) {
      error = 'Full Name must be at least 2 characters.';
    } else if (!PHONE_REGEX.test(phone)) {
      error = 'Phone must be 8–20 digits/characters.';
    } else if (email.length < 5 || !email.includes('@')) {
      error = 'Valid email address is required.';
    }

    parsedRows.push({
      rowIndex: i + 1,
      valid: !error,
      error,
      previewName: fullName || '(Missing Name)',
      previewPhone: phone || '(Missing Phone)',
      previewEmail: email || '(Missing Email)',
      previewPlan: planName,
      data: error
        ? undefined
        : {
            fullName,
            phone,
            email,
            age,
            planName,
            coverCrore,
            estimatedMonthly,
            isNri,
            source,
            campaignName: campaignName || undefined,
            stage,
            priority,
            nextFollowUp: /^\d{4}-\d{2}-\d{2}$/.test(nextFollowUp)
              ? nextFollowUp
              : undefined,
            reminderEnabled: /^\d{4}-\d{2}-\d{2}$/.test(nextFollowUp),
            reminderTime: /^\d{4}-\d{2}-\d{2}$/.test(nextFollowUp)
              ? '10:30'
              : '',
            notesSummary: notesSummary || 'Imported from CRM CSV file',
          },
    });
  }

  return { headers: rawHeaders, rows: parsedRows };
}

export function downloadSampleLeadsCsvTemplate(): void {
  const sampleLines = [
    'Full Name,Phone,Email,Age,Tata AIA Plan,Cover (Cr),Est. Monthly (INR),NRI,Source,Campaign,Stage,Priority,Next Follow-Up,Notes',
    '"Priya Menon","+91 98204 11223","priya.menon@example.in",33,"Sampoorna Raksha Supreme",2,1180,No,"Facebook Ads","FB_Term_2Cr_Nov",new,high,2026-12-01,"Requested 10-year monthly payout comparison"',
    '"Karthik Iyer","+971 50 912 4481","karthik.uae@example.com",38,"NRI Global Term & Wealth Shield",3,1650,Yes,"Instagram Ads","IG_NRI_GST_Waiver",contacted,high,2026-12-02,"Paying via NRE account; schedule Video KYC"',
  ];
  const blob = new Blob([`\uFEFF${sampleLines.join('\r\n')}`], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.setAttribute('download', 'revinsure-crm-import-template.csv');
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
