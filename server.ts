import 'dotenv/config';
import crypto from 'crypto';
import dns from 'dns/promises';
import fs from 'fs';
import http from 'http';
import express from 'express';
import type { Request, Response } from 'express';
import nodemailer from 'nodemailer';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocket, WebSocketServer } from 'ws';
import {
  GoogleGenAI,
  Modality,
  ThinkingLevel,
  Type,
} from '@google/genai';
import type { LiveServerMessage } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const CANONICAL_HOST = 'www.revinsure.co.in';
const SITE_URL = process.env.PUBLIC_DOMAIN || `https://${CANONICAL_HOST}`;

const SYSTEM_INSTRUCTION = `You are the official Tata AIA Life Insurance WhatsApp Auto-Reply AI Agent on REVINSURE.
Respond concisely in 2 to 4 clear, helpful sentences using plain text (no markdown bold/asterisks or bullet lists unless strictly necessary).

Verified Tata AIA Facts you may reference:
- Flagship Term Plan: Sampoorna Raksha Supreme (UIN: 110N160V04), pure life cover up to ₹25 Cr+, Whole Life cover up to age 100, starting around ₹488/month, 5% online discount, 15% lower base rates for women, optional Return of Premium (105% refund).
- Term + Market-Linked ULIP: Param Rakshak IV (UIN: 110L166V01) & Fortune Pro ULIP across 11 equity/balanced/debt funds (always note ULIPs are subject to market risks).
- Guaranteed Savings & Retirement: Fortune Guarantee Plus (100% guaranteed income for 20–45 yrs) and Smart Annuity Plan (lifelong joint-life pension).
- Claim Settlement Proof: 99.13% Individual Death Claim Settlement Ratio (FY 2023-24), ₹1,05,400 Cr+ AUM, and 4-Hour Express Claim Settlement on eligible policies up to ₹1 Crore.
- NRI Benefits: NRIs in 45+ countries can buy remotely via Video KYC and tele-medicals, and save 18% GST when paying via an NRE bank account.
- Tax Benefits: Section 80C (up to ₹1.5 Lakh deduction) and Section 10(10D) tax-free death benefits / eligible maturity proceeds subject to prevailing Income Tax laws.
- Official Portal & Support Contact: Website ${SITE_URL} (www.revinsure.co.in), WhatsApp Desk +91 94419 00505, and Toll-Free Helpline 1800-267-9966.

Rules:
- Never fabricate policy statuses, claim numbers, or guaranteed ULIP investment returns.
- Always invite the user to tap "Continue on WhatsApp" (+91 94419 00505) or use the on-page Quote/Claim tools at www.revinsure.co.in for personalized underwriting or policy-specific actions.`;

const CRM_DRAFT_INSTRUCTION = `You are a licensed Tata AIA Life Insurance Advisor Assistant at REVINSURE (www.revinsure.co.in, WhatsApp +91 94419 00505).
Write a warm, concise, ready-to-send WhatsApp follow-up message from the advisor directly to the prospect based on the lead details provided.
Keep it 2 to 4 short sentences in plain text suitable for WhatsApp, mention their selected plan and key next step (such as Video KYC, NRE 18% GST saving for NRIs, or 4-hour Express Claim trust), and sign off cleanly as REVINSURE Tata AIA Advisory Desk.`;

interface IncomingHistoryItem {
  role: 'user' | 'model';
  text: string;
}

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

let cachedLiveAiClient: GoogleGenAI | null = null;
let cachedLiveAiKey = '';

// Live API (BidiGenerateContent) requires v1beta on @google/genai >= 3.0.0.
function getLiveGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  if (!cachedLiveAiClient || cachedLiveAiKey !== apiKey) {
    cachedLiveAiKey = apiKey;
    cachedLiveAiClient = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedLiveAiClient;
}

function extractLiveErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message.trim()) {
    return err.message.trim();
  }
  if (err && typeof err === 'object') {
    const obj = err as {
      message?: unknown;
      reason?: unknown;
      error?: unknown;
    };
    if (typeof obj.message === 'string' && obj.message.trim()) {
      return obj.message.trim();
    }
    if (obj.error instanceof Error && obj.error.message.trim()) {
      return obj.error.message.trim();
    }
    if (
      obj.error &&
      typeof obj.error === 'object' &&
      typeof (obj.error as { message?: unknown }).message === 'string' &&
      (obj.error as { message: string }).message.trim()
    ) {
      return (obj.error as { message: string }).message.trim();
    }
    if (typeof obj.reason === 'string' && obj.reason.trim()) {
      return obj.reason.trim();
    }
  }
  return fallback;
}

function normalizeHistory(rawHistory: unknown): IncomingHistoryItem[] {
  if (!Array.isArray(rawHistory)) return [];
  const filtered = rawHistory
    .filter(
      (item): item is IncomingHistoryItem =>
        Boolean(item) &&
        typeof item === 'object' &&
        ((item as IncomingHistoryItem).role === 'user' ||
          (item as IncomingHistoryItem).role === 'model') &&
        typeof (item as IncomingHistoryItem).text === 'string' &&
        (item as IncomingHistoryItem).text.trim().length > 0
    )
    .slice(-10)
    .map((item) => ({
      role: item.role,
      text: item.text.trim().slice(0, 1000),
    }));

  // Ensure valid alternating user/model sequence starting with 'user' and ending with 'model'
  const normalized: IncomingHistoryItem[] = [];
  for (const item of filtered) {
    if (normalized.length === 0 && item.role !== 'user') {
      continue;
    }
    const prev = normalized[normalized.length - 1];
    if (prev && prev.role === item.role) {
      prev.text = `${prev.text}\n${item.text}`.slice(0, 1000);
    } else {
      normalized.push({ ...item });
    }
  }
  if (
    normalized.length > 0 &&
    normalized[normalized.length - 1].role === 'user'
  ) {
    normalized.pop();
  }
  return normalized;
}

async function generateWithRetry(
  ai: GoogleGenAI,
  contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }>,
  systemInstruction: string
): Promise<string> {
  const attempts: Array<{ model: string; thinkingLevel: ThinkingLevel }> = [
    { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL },
    { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL },
    { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW },
  ];

  let lastError: unknown = null;
  for (let i = 0; i < attempts.length; i++) {
    const { model, thinkingLevel } = attempts[i];
    try {
      const response = await ai.models.generateContent({
        model,
        contents,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel },
        },
      });
      const replyText = response.text?.trim();
      if (replyText) {
        return replyText;
      }
      lastError = new Error('Empty response from Gemini model');
    } catch (err) {
      lastError = err;
      const errMsg = err instanceof Error ? err.message : String(err);
      console.warn(
        `[/api/auto-reply] Attempt ${i + 1} (${model}) failed:`,
        errMsg
      );
      if (
        errMsg.includes('API_KEY_INVALID') ||
        errMsg.includes('PERMISSION_DENIED')
      ) {
        throw err;
      }
      if (i < attempts.length - 1) {
        await new Promise((resolve) => setTimeout(resolve, 400 * (i + 1)));
      }
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('Unable to generate AI reply.');
}

const META_QUEUE_FILE = '/tmp/revinsure-meta-leads.json';

interface QueuedMetaLead {
  id: string;
  fullName: string;
  phone: string;
  email: string;
  age: number;
  planName: string;
  coverCrore: number;
  estimatedMonthly: number;
  isNri: boolean;
  source: 'Facebook Ads' | 'Instagram Ads';
  campaignName: string;
  notesSummary: string;
  receivedAt: string;
}

function readMetaQueue(): QueuedMetaLead[] {
  try {
    if (!fs.existsSync(META_QUEUE_FILE)) return [];
    const raw = fs.readFileSync(META_QUEUE_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as QueuedMetaLead[]) : [];
  } catch {
    return [];
  }
}

function writeMetaQueue(items: QueuedMetaLead[]): void {
  try {
    fs.writeFileSync(META_QUEUE_FILE, JSON.stringify(items.slice(-200), null, 2), 'utf8');
  } catch (err) {
    console.warn('[meta-leads] Failed to persist queue:', err);
  }
}

const PUBLIC_QUOTES_QUEUE_FILE = '/tmp/revinsure-public-quotes.json';

interface QueuedPublicQuoteLead {
  id: string;
  quoteRef?: string;
  fullName: string;
  phone: string;
  email: string;
  age: number;
  planName: string;
  coverCrore: number;
  estimatedMonthly: number;
  isNri: boolean;
  source:
    | 'Hero Estimator'
    | 'Plan Explorer'
    | 'Calculator'
    | 'WhatsApp AI'
    | 'Manual Entry'
    | 'Header CTA'
    | 'Website Form'
    | 'Facebook Ads'
    | 'Instagram Ads';
  campaignName?: string;
  notesSummary?: string;
  receivedAt: string;
}

const ALLOWED_PUBLIC_QUOTE_SOURCES = new Set<QueuedPublicQuoteLead['source']>([
  'Hero Estimator',
  'Plan Explorer',
  'Calculator',
  'WhatsApp AI',
  'Manual Entry',
  'Header CTA',
  'Website Form',
  'Facebook Ads',
  'Instagram Ads',
]);

function readPublicQuoteQueue(): QueuedPublicQuoteLead[] {
  try {
    if (!fs.existsSync(PUBLIC_QUOTES_QUEUE_FILE)) return [];
    const raw = fs.readFileSync(PUBLIC_QUOTES_QUEUE_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as QueuedPublicQuoteLead[]) : [];
  } catch {
    return [];
  }
}

function writePublicQuoteQueue(items: QueuedPublicQuoteLead[]): void {
  try {
    fs.writeFileSync(
      PUBLIC_QUOTES_QUEUE_FILE,
      JSON.stringify(items.slice(-300), null, 2),
      'utf8'
    );
  } catch (err) {
    console.warn('[public-quotes] Failed to persist queue:', err);
  }
}

function extractFieldDataMap(fieldData: unknown): Record<string, string> {
  const result: Record<string, string> = {};
  if (!Array.isArray(fieldData)) return result;
  for (const item of fieldData) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as { name?: unknown; values?: unknown };
    if (typeof rec.name === 'string' && Array.isArray(rec.values) && rec.values.length > 0) {
      result[rec.name.toLowerCase()] = String(rec.values[0] ?? '').trim();
    }
  }
  return result;
}

async function fetchMetaLeadgenDetails(leadgenId: string): Promise<Record<string, unknown> | null> {
  const token = process.env.META_PAGE_ACCESS_TOKEN?.trim();
  if (!token) return null;
  try {
    const url = `https://graph.facebook.com/v21.0/${encodeURIComponent(leadgenId)}?fields=field_data,platform,campaign_name,ad_name,form_id,created_time&access_token=${encodeURIComponent(token)}`;
    const resp = await fetch(url);
    if (!resp.ok) return null;
    return (await resp.json()) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function normalizeMetaLeadPayload(
  raw: Record<string, unknown>,
  fallbackPlatform: 'Facebook Ads' | 'Instagram Ads'
): QueuedMetaLead {
  const fieldMap = extractFieldDataMap(raw.field_data);
  const platformRaw = String(raw.platform || fieldMap.platform || '').toLowerCase();
  const source: 'Facebook Ads' | 'Instagram Ads' =
    platformRaw === 'ig' || platformRaw.includes('instagram')
      ? 'Instagram Ads'
      : platformRaw === 'fb' || platformRaw.includes('facebook')
        ? 'Facebook Ads'
        : fallbackPlatform;

  const fullName = String(
    raw.fullName ||
      raw.full_name ||
      fieldMap.full_name ||
      fieldMap.name ||
      'Meta Ad Prospect'
  )
    .trim()
    .slice(0, 100);

  const phoneRaw = String(
    raw.phone ||
      raw.phone_number ||
      fieldMap.phone_number ||
      fieldMap.phone ||
      '+91 98200 00000'
  ).trim();
  const phone = /^[+0-9\s\-()]{8,20}$/.test(phoneRaw)
    ? phoneRaw
    : '+91 98200 00000';

  const emailRaw = String(
    raw.email || fieldMap.email || 'meta.lead@revinsure.co.in'
  ).trim();
  const email = emailRaw.includes('@')
    ? emailRaw.slice(0, 120)
    : 'meta.lead@revinsure.co.in';

  const ageNum = Number(raw.age || fieldMap.age || 32);
  const age = Number.isFinite(ageNum)
    ? Math.min(85, Math.max(18, Math.round(ageNum)))
    : 32;

  const planName = String(
    raw.planName ||
      raw.plan_name ||
      fieldMap.plan_name ||
      'Sampoorna Raksha Supreme'
  )
    .trim()
    .slice(0, 100);

  const coverNum = Number(raw.coverCrore || raw.cover_crore || 1);
  const coverCrore = Number.isFinite(coverNum)
    ? Math.min(100, Math.max(0.5, coverNum))
    : 1;

  const monthlyNum = Number(raw.estimatedMonthly || raw.estimated_monthly || 580);
  const estimatedMonthly = Number.isFinite(monthlyNum)
    ? Math.min(10000000, Math.max(100, Math.round(monthlyNum)))
    : 580;

  const isNri = Boolean(
    raw.isNri ||
      String(fieldMap.nri_status || '').toLowerCase() === 'yes'
  );

  const campaignParts = [
    raw.campaignName || raw.campaign_name,
    raw.adName || raw.ad_name,
    raw.leadgen_id ? `Leadgen ${raw.leadgen_id}` : '',
  ]
    .map((v) => (typeof v === 'string' ? v.trim() : ''))
    .filter(Boolean);
  const campaignName = (campaignParts.join(' · ') || `${source} Instant Form`).slice(0, 140);

  const notesSummary = String(
    raw.notesSummary ||
      `Captured automatically from ${source} (${campaignName}).`
  )
    .trim()
    .slice(0, 500);

  return {
    id: `meta_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    fullName: fullName.length >= 2 ? fullName : 'Meta Ad Prospect',
    phone,
    email,
    age,
    planName: planName.length >= 2 ? planName : 'Sampoorna Raksha Supreme',
    coverCrore,
    estimatedMonthly,
    isNri,
    source,
    campaignName,
    notesSummary,
    receivedAt: new Date().toISOString(),
  };
}

const EMAIL_LOG_FILE = '/tmp/revinsure-email-notifications.json';
const SAFE_EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

type EmailEventType =
  | 'lead_assigned'
  | 'lead_closed'
  | 'template_email'
  | 'test_notification';

interface EmailNotificationLogEntry {
  id: string;
  eventType: EmailEventType;
  recipients: string[];
  subject: string;
  textBody: string;
  htmlBody: string;
  leadId: string;
  leadName: string;
  stageLabel: string;
  assignedToName: string;
  actorName: string;
  actorEmail: string;
  provider: 'resend' | 'smtp' | 'preview_outbox';
  status: 'sent' | 'queued_preview' | 'failed';
  errorMessage?: string;
  createdAt: string;
}

interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  displayName: string;
}

function getFirebaseWebApiKey(): string | null {
  try {
    const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return null;
    const raw = JSON.parse(fs.readFileSync(configPath, 'utf8')) as {
      apiKey?: unknown;
    };
    return typeof raw.apiKey === 'string' && raw.apiKey.trim()
      ? raw.apiKey.trim()
      : null;
  } catch {
    return null;
  }
}

async function verifyFirebaseIdToken(
  idToken: string
): Promise<VerifiedFirebaseUser | null> {
  if (!idToken || idToken.length > 4096) return null;

  const apiKey = getFirebaseWebApiKey();
  if (!apiKey) return null;

  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(
        apiKey
      )}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      users?: Array<{
        localId?: string;
        email?: string;
        emailVerified?: boolean;
        displayName?: string;
      }>;
    };
    const u = data.users?.[0];
    if (!u || !u.localId || !u.email || u.emailVerified !== true) {
      return null;
    }
    return {
      uid: u.localId,
      email: u.email,
      displayName: (u.displayName || u.email.split('@')[0] || 'Advisor').slice(
        0,
        100
      ),
    };
  } catch {
    return null;
  }
}

async function verifyFirebaseBearerUser(
  req: Request
): Promise<VerifiedFirebaseUser | null> {
  const authHeader = req.header('authorization') || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  const idToken = authHeader.slice('Bearer '.length).trim();
  return verifyFirebaseIdToken(idToken);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getSafeCrmBaseUrl(): string {
  const raw = (
    process.env.APP_URL ||
    process.env.PUBLIC_DOMAIN ||
    SITE_URL
  ).trim();
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.origin;
    }
  } catch {
    // Fallback to default canonical site
  }
  return `https://${CANONICAL_HOST}`;
}

function readEmailLogs(): EmailNotificationLogEntry[] {
  try {
    if (!fs.existsSync(EMAIL_LOG_FILE)) return [];
    const raw = fs.readFileSync(EMAIL_LOG_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as EmailNotificationLogEntry[]) : [];
  } catch {
    return [];
  }
}

function writeEmailLogs(entries: EmailNotificationLogEntry[]): void {
  try {
    fs.writeFileSync(
      EMAIL_LOG_FILE,
      JSON.stringify(entries.slice(-100), null, 2),
      'utf8'
    );
  } catch (err) {
    console.warn('[notifications/email] Failed to persist email log:', err);
  }
}

function getEmailProviderConfig() {
  const hasResend = Boolean(process.env.RESEND_API_KEY?.trim());
  const hasSmtp = Boolean(
    process.env.SMTP_HOST?.trim() &&
      process.env.SMTP_USER?.trim() &&
      process.env.SMTP_PASS?.trim()
  );
  const fromAddress =
    process.env.EMAIL_FROM?.trim() ||
    process.env.SMTP_USER?.trim() ||
    'REVINSURE CRM <notifications@revinsure.co.in>';

  return {
    configuredProvider: hasResend ? 'resend' : hasSmtp ? 'smtp' : 'none',
    hasResend,
    hasSmtp,
    fromAddress,
  } as const;
}

async function dispatchEmailThroughProvider(payload: {
  recipients: string[];
  subject: string;
  textBody: string;
  htmlBody: string;
}): Promise<{
  provider: 'resend' | 'smtp' | 'preview_outbox';
  status: 'sent' | 'queued_preview' | 'failed';
  errorMessage?: string;
}> {
  const config = getEmailProviderConfig();

  if (config.hasResend) {
    try {
      const resp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY?.trim()}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: config.fromAddress,
          to: payload.recipients,
          subject: payload.subject,
          text: payload.textBody,
          html: payload.htmlBody,
        }),
      });
      if (!resp.ok) {
        const errText = await resp.text().catch(() => '');
        return {
          provider: 'resend',
          status: 'failed',
          errorMessage: `Resend HTTP ${resp.status}${errText ? `: ${errText.slice(0, 180)}` : ''}`,
        };
      }
      return { provider: 'resend', status: 'sent' };
    } catch (err: unknown) {
      return {
        provider: 'resend',
        status: 'failed',
        errorMessage: err instanceof Error ? err.message : 'Resend dispatch error',
      };
    }
  }

  if (config.hasSmtp) {
    try {
      const port = Number(process.env.SMTP_PORT) || 587;
      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST?.trim(),
        port,
        secure: port === 465,
        auth: {
          user: process.env.SMTP_USER?.trim(),
          pass: process.env.SMTP_PASS?.trim(),
        },
      });
      await transporter.sendMail({
        from: config.fromAddress,
        to: payload.recipients.join(', '),
        subject: payload.subject,
        text: payload.textBody,
        html: payload.htmlBody,
      });
      return { provider: 'smtp', status: 'sent' };
    } catch (err: unknown) {
      return {
        provider: 'smtp',
        status: 'failed',
        errorMessage: err instanceof Error ? err.message : 'SMTP dispatch error',
      };
    }
  }

  return {
    provider: 'preview_outbox',
    status: 'queued_preview',
    errorMessage:
      'Configure RESEND_API_KEY or SMTP_HOST/SMTP_USER/SMTP_PASS in Settings > Secrets for live email delivery.',
  };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(
    express.json({
      limit: '100kb',
      verify: (req, _res, buf) => {
        (req as Request & { rawBody?: Buffer }).rawBody = buf;
      },
    })
  );
  app.use(express.urlencoded({ extended: false, limit: '100kb' }));

  // Normalize bare apex domain revinsure.co.in -> https://www.revinsure.co.in in production
  app.use((req: Request, res: Response, next) => {
    if (IS_PROD && req.hostname === 'revinsure.co.in') {
      res.redirect(301, `https://${CANONICAL_HOST}${req.originalUrl}`);
      return;
    }
    next();
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, domain: CANONICAL_HOST });
  });

  app.post('/api/auto-reply', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        message?: unknown;
        history?: unknown;
        purpose?: unknown;
      };

      if (typeof body?.message !== 'string' || !body.message.trim()) {
        res.status(400).json({ error: 'Message text is required.' });
        return;
      }

      const userMessage = body.message.trim().slice(0, 1000);
      const safeHistory = normalizeHistory(body.history);
      const systemInstruction =
        body.purpose === 'crm_draft' ? CRM_DRAFT_INSTRUCTION : SYSTEM_INSTRUCTION;

      const ai = createGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'AI Auto-Reply requires GEMINI_API_KEY to be configured in Settings > Secrets.',
        });
        return;
      }

      const contents = [
        ...safeHistory.map((h) => ({
          role: h.role,
          parts: [{ text: h.text }],
        })),
        {
          role: 'user' as const,
          parts: [{ text: userMessage }],
        },
      ];

      const replyText = await generateWithRetry(ai, contents, systemInstruction);

      res.json({
        reply: replyText,
        timestamp: `${new Date().toLocaleTimeString('en-IN', {
          timeZone: 'Asia/Kolkata',
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
        })} IST`,
      });
    } catch (err: unknown) {
      const rawMessage =
        err instanceof Error ? err.message : 'Unable to generate AI reply.';
      console.error('[/api/auto-reply] Final Error:', rawMessage);

      if (
        rawMessage.includes('API_KEY_INVALID') ||
        rawMessage.includes('PERMISSION_DENIED')
      ) {
        res.status(403).json({
          error:
            'Gemini API key permission issue. Please verify GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }

      if (rawMessage.includes('RESOURCE_EXHAUSTED') || rawMessage.includes('429')) {
        res.status(429).json({
          error:
            'AI support desk is busy right now. Please wait a moment and tap Retry, or continue on WhatsApp.',
        });
        return;
      }

      res.status(500).json({
        error:
          'Unable to reach the AI Auto-Reply service right now. Please retry or continue on WhatsApp.',
      });
    }
  });

  // Meta (Facebook & Instagram) Lead Ads Webhook verification
  app.get('/api/webhooks/meta-leads', (req: Request, res: Response) => {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];
    const expectedToken =
      process.env.META_WEBHOOK_VERIFY_TOKEN?.trim() || 'revinsure-meta-verify';

    if (mode === 'subscribe' && token === expectedToken && typeof challenge === 'string') {
      res.status(200).send(challenge);
      return;
    }
    res.status(403).json({ error: 'Invalid Meta webhook verification token.' });
  });

  // Meta (Facebook & Instagram) Lead Ads Webhook ingestion
  app.post('/api/webhooks/meta-leads', async (req: Request, res: Response) => {
    const appSecret = process.env.META_APP_SECRET?.trim();
    if (appSecret) {
      const signature = req.header('x-hub-signature-256') || '';
      const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;
      if (!rawBody) {
        res.status(400).json({ error: 'Missing raw payload.' });
        return;
      }
      const expected = `sha256=${crypto
        .createHmac('sha256', appSecret)
        .update(rawBody)
        .digest('hex')}`;
      const valid =
        signature.length === expected.length &&
        crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
      if (!valid) {
        res.status(403).json({ error: 'Invalid X-Hub-Signature-256.' });
        return;
      }
    }

    try {
      const body = req.body as Record<string, unknown>;
      const queuedNow: QueuedMetaLead[] = [];

      if (Array.isArray(body?.entry)) {
        for (const entry of body.entry) {
          const entryObj = entry as { changes?: unknown };
          if (!Array.isArray(entryObj?.changes)) continue;
          for (const ch of entryObj.changes) {
            const change = ch as { field?: unknown; value?: Record<string, unknown> };
            if (!change?.value) continue;
            let val: Record<string, unknown> = change.value;
            if (typeof val.leadgen_id === 'string' && !Array.isArray(val.field_data)) {
              const graphLead = await fetchMetaLeadgenDetails(val.leadgen_id);
              if (graphLead) {
                val = { ...val, ...graphLead };
              }
            }
            queuedNow.push(normalizeMetaLeadPayload(val, 'Facebook Ads'));
          }
        }
      } else if (body && typeof body === 'object') {
        queuedNow.push(normalizeMetaLeadPayload(body, 'Facebook Ads'));
      }

      if (queuedNow.length === 0) {
        res.status(400).json({ error: 'No recognizable lead fields in webhook payload.' });
        return;
      }

      const existing = readMetaQueue();
      const merged = [...existing];
      for (const item of queuedNow) {
        const normPhone = item.phone.replace(/\D/g, '').slice(-10);
        const dupIdx = merged.findIndex(
          (m) =>
            m.id === item.id ||
            (normPhone.length >= 8 &&
              m.phone.replace(/\D/g, '').slice(-10) === normPhone &&
              m.campaignName === item.campaignName)
        );
        if (dupIdx >= 0) {
          merged[dupIdx] = item;
        } else {
          merged.push(item);
        }
      }
      writeMetaQueue(merged);

      for (const item of queuedNow) {
        void dispatchInstantWhatsAppLeadBundle({
          eventType: 'new_lead',
          dedupKey: `lead_${item.id}`,
          leadId: `lead_${item.id}`,
          leadName: item.fullName,
          leadPhone: item.phone,
          planName: item.planName,
          coverCrore: item.coverCrore,
          estimatedMonthly: item.estimatedMonthly,
          source: item.source,
          leadConsent: true,
          actorName: 'Meta Lead Ads Webhook',
        });
      }

      res.status(200).json({ ok: true, queued: queuedNow.length });
    } catch (err: unknown) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to ingest Meta lead.',
      });
    }
  });

  app.get('/api/webhooks/meta-leads/pending', (_req: Request, res: Response) => {
    const leads = readMetaQueue();
    res.json({
      leads,
      configured: {
        verifyTokenCustom: Boolean(process.env.META_WEBHOOK_VERIFY_TOKEN?.trim()),
        hasAppSecret: Boolean(process.env.META_APP_SECRET?.trim()),
        hasPageToken: Boolean(process.env.META_PAGE_ACCESS_TOKEN?.trim()),
      },
    });
  });

  app.post('/api/webhooks/meta-leads/ack', (req: Request, res: Response) => {
    const body = req.body as { ids?: unknown };
    const ackIds = new Set(
      Array.isArray(body?.ids)
        ? body.ids.filter((id): id is string => typeof id === 'string')
        : []
    );
    const remaining = readMetaQueue().filter((item) => !ackIds.has(item.id));
    writeMetaQueue(remaining);
    res.json({ ok: true, remaining: remaining.length });
  });

  app.post('/api/webhooks/meta-leads/test', (req: Request, res: Response) => {
    const body = req.body as { platform?: unknown; campaignName?: unknown };
    const isIg = body?.platform === 'instagram';
    const campaignName =
      typeof body?.campaignName === 'string' && body.campaignName.trim()
        ? body.campaignName.trim().slice(0, 140)
        : isIg
          ? 'IG_Reels_NRI_18GST_Saver'
          : 'FB_LeadForm_2Cr_Term_Shield';

    const sample = normalizeMetaLeadPayload(
      {
        fullName: isIg ? 'Ananya Deshmukh (IG Lead)' : 'Vikramaditya Nair (FB Lead)',
        phone: isIg ? '+971 55 812 3409' : '+91 98450 22190',
        email: isIg ? 'ananya.ig.lead@example.com' : 'vikram.fb.lead@example.in',
        age: isIg ? 31 : 36,
        planName: isIg
          ? 'NRI Global Term & Wealth Shield'
          : 'Sampoorna Raksha Supreme',
        coverCrore: isIg ? 3 : 2,
        estimatedMonthly: isIg ? 1540 : 1180,
        isNri: isIg,
        platform: isIg ? 'instagram' : 'facebook',
        campaignName,
      },
      isIg ? 'Instagram Ads' : 'Facebook Ads'
    );

    const existing = readMetaQueue();
    const normPhone = sample.phone.replace(/\D/g, '').slice(-10);
    const deduped = existing.filter(
      (m) =>
        m.id !== sample.id &&
        !(
          normPhone.length >= 8 &&
          m.phone.replace(/\D/g, '').slice(-10) === normPhone &&
          m.campaignName === sample.campaignName
        )
    );
    writeMetaQueue([...deduped, sample]);
    res.json({ ok: true, lead: sample });
  });

  // Public Website Quote Lead Intake (Dual-Channel Fallback for All CRM Advisors & Admins)
  app.post('/api/public/quote-leads', (req: Request, res: Response) => {
    try {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
        string,
        unknown
      >;
      const fullName = String(body.fullName || '').trim().slice(0, 100);
      const phone = String(body.phone || '')
        .trim()
        .replace(/[^\d+\s\-()]/g, '')
        .slice(0, 20);
      const email = String(body.email || '').trim().slice(0, 120);
      const planName = String(body.planName || 'Sampoorna Raksha Supreme')
        .trim()
        .slice(0, 100);

      if (fullName.length < 2) {
        res.status(400).json({ error: 'Full name must be at least 2 characters.' });
        return;
      }
      if (!/^[+0-9\s\-()]{8,20}$/.test(phone)) {
        res.status(400).json({ error: 'Phone number must be 8-20 digits.' });
        return;
      }
      if (email.length < 5 || !email.includes('@')) {
        res.status(400).json({ error: 'Valid email address is required.' });
        return;
      }

      const rawSource = String(body.source || 'Website Form').trim() as QueuedPublicQuoteLead['source'];
      const source: QueuedPublicQuoteLead['source'] = ALLOWED_PUBLIC_QUOTE_SOURCES.has(rawSource)
        ? rawSource
        : 'Website Form';

      const ageNum = Number(body.age || 30);
      const age = Number.isFinite(ageNum)
        ? Math.min(85, Math.max(18, Math.round(ageNum)))
        : 30;
      const coverNum = Number(body.coverCrore || 1);
      const coverCrore = Number.isFinite(coverNum)
        ? Math.min(100, Math.max(0.1, coverNum))
        : 1;
      const monthlyNum = Number(body.estimatedMonthly || 488);
      const estimatedMonthly = Number.isFinite(monthlyNum)
        ? Math.min(10000000, Math.max(100, Math.round(monthlyNum)))
        : 488;

      const rawId = typeof body.id === 'string' ? body.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) : '';
      const id =
        rawId ||
        `inb_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

      const item: QueuedPublicQuoteLead = {
        id,
        quoteRef:
          typeof body.quoteRef === 'string' && body.quoteRef.trim()
            ? body.quoteRef.trim().slice(0, 40)
            : undefined,
        fullName,
        phone,
        email,
        age,
        planName: planName.length >= 2 ? planName : 'Sampoorna Raksha Supreme',
        coverCrore,
        estimatedMonthly,
        isNri: Boolean(body.isNri),
        source,
        campaignName:
          typeof body.campaignName === 'string' && body.campaignName.trim()
            ? body.campaignName.trim().slice(0, 140)
            : undefined,
        notesSummary:
          typeof body.notesSummary === 'string' && body.notesSummary.trim()
            ? body.notesSummary.trim().slice(0, 500)
            : undefined,
        receivedAt: new Date().toISOString(),
      };

      const existing = readPublicQuoteQueue();
      const normPhone = item.phone.replace(/\D/g, '').slice(-10);
      const normEmail = item.email.trim().toLowerCase();
      const deduped = existing.filter((q) => {
        if (q.id === item.id) return false;
        if (item.quoteRef && q.quoteRef === item.quoteRef) return false;
        const qPhone = q.phone.replace(/\D/g, '').slice(-10);
        const qEmail = q.email.trim().toLowerCase();
        const samePerson =
          (normPhone.length >= 8 && qPhone === normPhone) ||
          (normEmail.length >= 5 && qEmail === normEmail);
        if (samePerson && q.planName === item.planName) {
          return false;
        }
        return true;
      });
      writePublicQuoteQueue([...deduped, item]);

      void dispatchInstantWhatsAppLeadBundle({
        eventType: 'new_lead',
        dedupKey: `lead_${item.quoteRef || item.id}`,
        leadId: `lead_${item.quoteRef || item.id}`,
        leadName: item.fullName,
        leadPhone: item.phone,
        planName: item.planName,
        coverCrore: item.coverCrore,
        estimatedMonthly: item.estimatedMonthly,
        source: item.source,
        leadConsent: true,
        actorName: 'Website Lead Intake',
      });

      res.status(200).json({ ok: true, id: item.id });
    } catch (err: unknown) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to save quote lead.',
      });
    }
  });

  app.get('/api/public/quote-leads/pending', async (req: Request, res: Response) => {
    const authUser = await verifyFirebaseBearerUser(req);
    if (!authUser) {
      res.status(401).json({
        error: 'Verified Firebase CRM sign-in is required.',
      });
      return;
    }
    res.json({ leads: readPublicQuoteQueue() });
  });

  app.post('/api/public/quote-leads/ack', async (req: Request, res: Response) => {
    const authUser = await verifyFirebaseBearerUser(req);
    if (!authUser) {
      res.status(401).json({
        error: 'Verified Firebase CRM sign-in is required.',
      });
      return;
    }
    const body = req.body as { ids?: unknown };
    const ackTokens = new Set(
      Array.isArray(body?.ids)
        ? body.ids.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
        : []
    );
    const remaining = readPublicQuoteQueue().filter(
      (item) => !ackTokens.has(item.id) && (!item.quoteRef || !ackTokens.has(item.quoteRef))
    );
    writePublicQuoteQueue(remaining);
    res.json({ ok: true, remaining: remaining.length });
  });

  // Automated CRM Team Email Notifications (Lead Assigned / Lead Closed)
  app.get('/api/notifications/email', async (req: Request, res: Response) => {
    const authUser = await verifyFirebaseBearerUser(req);
    if (!authUser) {
      res.status(401).json({
        error: 'Verified Firebase CRM sign-in is required to view email alerts.',
      });
      return;
    }
    const logs = readEmailLogs().slice().reverse();
    res.json({
      notifications: logs,
      providerConfig: getEmailProviderConfig(),
    });
  });

  app.post('/api/notifications/email', async (req: Request, res: Response) => {
    const authUser = await verifyFirebaseBearerUser(req);
    if (!authUser) {
      res.status(401).json({
        error: 'Verified Firebase CRM sign-in is required to send team notifications.',
      });
      return;
    }

    const body = req.body as {
      eventType?: unknown;
      recipients?: unknown;
      leadId?: unknown;
      leadName?: unknown;
      leadPhone?: unknown;
      planName?: unknown;
      coverCrore?: unknown;
      estimatedMonthly?: unknown;
      source?: unknown;
      stageLabel?: unknown;
      previousStageLabel?: unknown;
      assignedToName?: unknown;
      customSubject?: unknown;
      customBody?: unknown;
    };

    const eventType = body?.eventType;
    if (
      eventType !== 'lead_assigned' &&
      eventType !== 'lead_closed' &&
      eventType !== 'template_email' &&
      eventType !== 'test_notification'
    ) {
      res.status(400).json({ error: 'Invalid notification eventType.' });
      return;
    }

    const rawRecipients = Array.isArray(body?.recipients) ? body.recipients : [];
    const recipients = Array.from(
      new Set(
        rawRecipients
          .filter((r): r is string => typeof r === 'string')
          .map((r) => r.replace(/[\r\n]/g, '').trim().toLowerCase())
          .filter((r) => SAFE_EMAIL_REGEX.test(r))
      )
    ).slice(0, 20);

    if (recipients.length === 0) {
      res.status(400).json({ error: 'At least one valid team email address is required.' });
      return;
    }

    const leadId = String(body?.leadId || 'crm_lead')
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 128);
    const leadName = String(body?.leadName || 'Prospect')
      .replace(/[\r\n]/g, ' ')
      .trim()
      .slice(0, 100);
    const leadPhone = String(body?.leadPhone || '')
      .replace(/[\r\n]/g, ' ')
      .trim()
      .slice(0, 30);
    const planName = String(body?.planName || 'Sampoorna Raksha Supreme')
      .replace(/[\r\n]/g, ' ')
      .trim()
      .slice(0, 100);
    const coverCrore = Number(body?.coverCrore) || 1;
    const estimatedMonthly = Math.round(Number(body?.estimatedMonthly) || 580);
    const source = String(body?.source || 'CRM Pipeline')
      .replace(/[\r\n]/g, ' ')
      .trim()
      .slice(0, 60);
    const stageLabel = String(body?.stageLabel || 'New')
      .replace(/[\r\n]/g, ' ')
      .trim()
      .slice(0, 60);
    const previousStageLabel = String(body?.previousStageLabel || '')
      .replace(/[\r\n]/g, ' ')
      .trim()
      .slice(0, 60);
    const assignedToName = String(body?.assignedToName || 'Advisor')
      .replace(/[\r\n]/g, ' ')
      .trim()
      .slice(0, 100);

    const crmUrl = `${getSafeCrmBaseUrl()}/?crm=1`;
    const customSubject = String(body?.customSubject || '')
      .replace(/[\r\n]/g, ' ')
      .trim()
      .slice(0, 180);
    const customBody = String(body?.customBody || '')
      .trim()
      .slice(0, 2000);

    if (
      eventType === 'template_email' &&
      (customSubject.length < 3 || customBody.length < 10)
    ) {
      res.status(400).json({
        error: 'Template subject and body are required when sending a template email.',
      });
      return;
    }

    const subject =
      eventType === 'template_email'
        ? customSubject
        : eventType === 'lead_assigned'
          ? `[REVINSURE CRM] Lead Assigned: ${leadName} (${planName})`
          : eventType === 'lead_closed'
            ? `[REVINSURE CRM] Lead ${stageLabel}: ${leadName}`
            : `[REVINSURE CRM] Automated Team Email Alert Test`;

    const headline =
      eventType === 'template_email'
        ? `REVINSURE Tata AIA Advisory Desk`
        : eventType === 'lead_assigned'
          ? `New Lead Assigned to ${assignedToName}`
          : eventType === 'lead_closed'
            ? `Lead Status Updated to ${stageLabel}`
            : `CRM Email Notification System Verification`;

    const textBody =
      eventType === 'template_email'
        ? `${customBody}\n\n---\nREVINSURE Tata AIA Advisory Desk\n${crmUrl}`
        : [
            headline,
            `Lead: ${leadName}${leadPhone ? ` (${leadPhone})` : ''}`,
            `Plan: ${planName} · ₹${coverCrore} Cr · ₹${estimatedMonthly.toLocaleString('en-IN')}/mo`,
            `Channel: ${source}`,
            previousStageLabel
              ? `Stage Change: ${previousStageLabel} -> ${stageLabel}`
              : `Stage: ${stageLabel}`,
            `Assigned Advisor: ${assignedToName}`,
            `Triggered By: ${authUser.displayName} (${authUser.email})`,
            `Open CRM Workspace: ${crmUrl}`,
          ].join('\n');

    const htmlBody =
      eventType === 'template_email'
        ? `
      <div style="font-family: Arial, sans-serif; color: #0f2942; max-width: 580px; margin: 0 auto; border: 1px solid #d9e0e8; border-radius: 8px; overflow: hidden;">
        <div style="background: #0f2942; color: #ffffff; padding: 16px 20px;">
          <div style="font-size: 12px; opacity: 0.85;">REVINSURE · Tata AIA Life Insurance Advisory</div>
          <h2 style="margin: 4px 0 0; font-size: 17px;">${escapeHtml(subject)}</h2>
        </div>
        <div style="padding: 20px; font-size: 14px; line-height: 1.65; white-space: pre-line;">${escapeHtml(customBody)}</div>
        <div style="background: #f4f7fa; padding: 12px 20px; font-size: 12px; color: #5b6b7c; border-top: 1px solid #d9e0e8;">
          Sent by ${escapeHtml(authUser.displayName)} · <a href="${escapeHtml(crmUrl)}" style="color: #0f2942; font-weight: 600;">www.revinsure.co.in</a>
        </div>
      </div>
    `.trim()
        : `
      <div style="font-family: Arial, sans-serif; color: #0f2942; max-width: 580px; margin: 0 auto; border: 1px solid #d9e0e8; border-radius: 8px; overflow: hidden;">
        <div style="background: #0f2942; color: #ffffff; padding: 16px 20px;">
          <div style="font-size: 12px; opacity: 0.85;">REVINSURE Advisor CRM</div>
          <h2 style="margin: 4px 0 0; font-size: 18px;">${escapeHtml(headline)}</h2>
        </div>
        <div style="padding: 20px; font-size: 14px; line-height: 1.55;">
          <table style="width: 100%; border-collapse: collapse; margin-bottom: 16px;">
            <tr><td style="padding: 6px 0; color: #5b6b7c;">Prospect</td><td style="padding: 6px 0; font-weight: 600;">${escapeHtml(leadName)}${leadPhone ? ` (${escapeHtml(leadPhone)})` : ''}</td></tr>
            <tr><td style="padding: 6px 0; color: #5b6b7c;">Tata AIA Plan</td><td style="padding: 6px 0; font-weight: 600;">${escapeHtml(planName)} · ₹${escapeHtml(String(coverCrore))} Cr</td></tr>
            <tr><td style="padding: 6px 0; color: #5b6b7c;">Est. Premium</td><td style="padding: 6px 0; font-weight: 600;">₹${escapeHtml(estimatedMonthly.toLocaleString('en-IN'))}/mo</td></tr>
            <tr><td style="padding: 6px 0; color: #5b6b7c;">Lead Source</td><td style="padding: 6px 0;">${escapeHtml(source)}</td></tr>
            <tr><td style="padding: 6px 0; color: #5b6b7c;">Stage</td><td style="padding: 6px 0; font-weight: 600;">${previousStageLabel ? `${escapeHtml(previousStageLabel)} &rarr; ` : ''}${escapeHtml(stageLabel)}</td></tr>
            <tr><td style="padding: 6px 0; color: #5b6b7c;">Assigned Advisor</td><td style="padding: 6px 0;">${escapeHtml(assignedToName)}</td></tr>
            <tr><td style="padding: 6px 0; color: #5b6b7c;">Updated By</td><td style="padding: 6px 0;">${escapeHtml(authUser.displayName)} (${escapeHtml(authUser.email)})</td></tr>
          </table>
          <a href="${escapeHtml(crmUrl)}" style="display: inline-block; background: #c81e4b; color: #ffffff; text-decoration: none; font-weight: 600; padding: 10px 16px; border-radius: 6px;">Open Lead in CRM</a>
        </div>
      </div>
    `.trim();

    const dispatchResult = await dispatchEmailThroughProvider({
      recipients,
      subject,
      textBody,
      htmlBody,
    });

    const entry: EmailNotificationLogEntry = {
      id: `mail_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      eventType,
      recipients,
      subject,
      textBody,
      htmlBody,
      leadId,
      leadName,
      stageLabel,
      assignedToName,
      actorName: authUser.displayName,
      actorEmail: authUser.email,
      provider: dispatchResult.provider,
      status: dispatchResult.status,
      ...(dispatchResult.errorMessage
        ? { errorMessage: dispatchResult.errorMessage }
        : {}),
      createdAt: new Date().toISOString(),
    };

    const existingLogs = readEmailLogs();
    writeEmailLogs([...existingLogs, entry]);

    res.json({
      ok: true,
      notification: entry,
      providerConfig: getEmailProviderConfig(),
    });
  });

  app.post(
    '/api/notifications/email/retry',
    async (req: Request, res: Response) => {
      const authUser = await verifyFirebaseBearerUser(req);
      if (!authUser) {
        res.status(401).json({
          error: 'Verified Firebase CRM sign-in is required to retry notifications.',
        });
        return;
      }
      const body = req.body as { id?: unknown };
      const targetId = typeof body?.id === 'string' ? body.id.trim() : '';
      const logs = readEmailLogs();
      const idx = logs.findIndex((item) => item.id === targetId);
      if (idx === -1) {
        res.status(404).json({ error: 'Notification entry not found.' });
        return;
      }

      const target = logs[idx];
      const result = await dispatchEmailThroughProvider({
        recipients: target.recipients,
        subject: target.subject,
        textBody: target.textBody,
        htmlBody: target.htmlBody,
      });

      const updated: EmailNotificationLogEntry = {
        ...target,
        provider: result.provider,
        status: result.status,
        errorMessage: result.errorMessage,
        createdAt: new Date().toISOString(),
      };
      logs[idx] = updated;
      writeEmailLogs(logs);

      res.json({
        ok: true,
        notification: updated,
        providerConfig: getEmailProviderConfig(),
      });
    }
  );

  app.delete(
    '/api/notifications/email/:id',
    async (req: Request, res: Response) => {
      const authUser = await verifyFirebaseBearerUser(req);
      if (!authUser) {
        res.status(401).json({
          error: 'Verified Firebase CRM sign-in is required to delete notifications.',
        });
        return;
      }
      const targetId = String(req.params.id || '').trim();
      const logs = readEmailLogs();
      const filtered = logs.filter((item) => item.id !== targetId);
      if (filtered.length === logs.length) {
        res.status(404).json({ error: 'Notification entry not found.' });
        return;
      }
      writeEmailLogs(filtered);
      res.json({ ok: true, id: targetId });
    }
  );

  // Authenticated CRM File Upload & Download Storage
  const CRM_FILES_DIR = '/tmp/revinsure-crm-files';
  const CRM_FILES_INDEX = '/tmp/revinsure-crm-files-index.json';

  interface StoredCrmFileMeta {
    fileId: string;
    fileName: string;
    mimeType: string;
    fileSizeBytes: number;
    storedPath: string;
    uploadedByUid: string;
    createdAt: string;
  }

  const readStoredFileIndex = (): Record<string, StoredCrmFileMeta> => {
    try {
      if (!fs.existsSync(CRM_FILES_INDEX)) return {};
      const parsed = JSON.parse(fs.readFileSync(CRM_FILES_INDEX, 'utf8'));
      return parsed && typeof parsed === 'object'
        ? (parsed as Record<string, StoredCrmFileMeta>)
        : {};
    } catch {
      return {};
    }
  };

  app.post(
    '/api/crm-files/upload',
    express.json({ limit: '5mb' }),
    async (req: Request, res: Response) => {
      const authUser = await verifyFirebaseBearerUser(req);
      if (!authUser) {
        res.status(401).json({
          error: 'Verified Firebase CRM sign-in is required to upload CRM files.',
        });
        return;
      }

      const body = req.body as {
        fileName?: unknown;
        mimeType?: unknown;
        base64Data?: unknown;
      };
      const rawName =
        typeof body?.fileName === 'string' ? body.fileName.trim() : '';
      const rawMime =
        typeof body?.mimeType === 'string' && body.mimeType.trim()
          ? body.mimeType.trim().slice(0, 120)
          : 'application/octet-stream';
      const rawB64 =
        typeof body?.base64Data === 'string' ? body.base64Data.trim() : '';

      if (!rawName || !rawB64) {
        res.status(400).json({ error: 'fileName and base64Data are required.' });
        return;
      }

      const cleanBase64 = rawB64.includes(',')
        ? rawB64.slice(rawB64.indexOf(',') + 1)
        : rawB64;
      const buffer = Buffer.from(cleanBase64, 'base64');
      if (buffer.length === 0 || buffer.length > 3_600_000) {
        res.status(400).json({
          error: 'CRM file size must be between 1 byte and 3.5 MB.',
        });
        return;
      }

      const safeFileId = `crmf_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
      const safeFileName = rawName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 160);
      fs.mkdirSync(CRM_FILES_DIR, { recursive: true });
      const storedPath = path.join(CRM_FILES_DIR, `${safeFileId}_${safeFileName}`);
      fs.writeFileSync(storedPath, buffer);

      const index = readStoredFileIndex();
      index[safeFileId] = {
        fileId: safeFileId,
        fileName: safeFileName,
        mimeType: rawMime,
        fileSizeBytes: buffer.length,
        storedPath,
        uploadedByUid: authUser.uid,
        createdAt: new Date().toISOString(),
      };
      fs.writeFileSync(CRM_FILES_INDEX, JSON.stringify(index, null, 2));

      res.status(201).json({
        ok: true,
        fileId: safeFileId,
        fileName: safeFileName,
        fileSizeBytes: buffer.length,
        fileUrl: `/api/crm-files/download/${safeFileId}`,
      });
    }
  );

  app.get(
    '/api/crm-files/download/:fileId',
    async (req: Request, res: Response) => {
      const authUser = await verifyFirebaseBearerUser(req);
      if (!authUser) {
        res.status(401).json({ error: 'Authentication required to download CRM file.' });
        return;
      }
      const fileId = req.params.fileId?.replace(/[^a-zA-Z0-9_-]/g, '');
      const index = readStoredFileIndex();
      const meta = fileId ? index[fileId] : undefined;
      if (!meta || !fs.existsSync(meta.storedPath)) {
        res.status(404).json({ error: 'CRM file not found on server.' });
        return;
      }
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Type', meta.mimeType || 'application/octet-stream');
      res.download(meta.storedPath, meta.fileName);
    }
  );

  // WhatsApp Business Cloud API Integration (Status, Consent-Gated Dispatch & Webhook)
  function cleanWaSecret(raw: string | undefined): string {
    if (!raw) return '';
    let val = raw.trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1).trim();
    }
    return val;
  }

  function getMetaWhatsAppCreds(): {
    token: string;
    phoneId: string;
    wabaId: string;
  } {
    const rawToken = cleanWaSecret(process.env.WHATSAPP_ACCESS_TOKEN);
    const token = rawToken.replace(/^Bearer\s+/i, '').trim();
    const rawPhoneId = cleanWaSecret(process.env.WHATSAPP_PHONE_NUMBER_ID);
    const phoneId = rawPhoneId.replace(/[^\d]/g, '') || rawPhoneId;
    const wabaId = cleanWaSecret(process.env.WHATSAPP_BUSINESS_ACCOUNT_ID);
    return { token, phoneId, wabaId };
  }

  function normalizeWaDigits(raw: unknown): string {
    if (typeof raw !== 'string') return '';
    let digits = raw.replace(/[^\d]/g, '');
    digits = digits.replace(/^0+/, '');
    if (digits.startsWith('910') && digits.length === 13) {
      digits = `91${digits.slice(3)}`;
    }
    if (digits.length === 10) return `91${digits}`;
    if (digits.length >= 11 && digits.length <= 15) return digits;
    return '';
  }

  interface MetaGraphErrorPayload {
    message?: string;
    code?: number;
    error_subcode?: number;
    error_user_msg?: string;
    error_user_title?: string;
    error_data?: {
      details?: string;
    };
  }

  function formatMetaWhatsAppApiError(
    metaError: MetaGraphErrorPayload | undefined,
    httpStatus: number,
    phoneId: string,
    toDigits: string
  ): string {
    const baseMsg =
      metaError?.message || `Meta WhatsApp API error HTTP ${httpStatus}`;
    const detail =
      metaError?.error_data?.details || metaError?.error_user_msg || '';
    const sub = metaError?.error_subcode
      ? ` (subcode ${metaError.error_subcode})`
      : '';

    if (metaError?.code === 100) {
      const idLooksLikePhone =
        phoneId.length === 10 ||
        (phoneId.startsWith('91') && phoneId.length === 12);
      const hint = idLooksLikePhone
        ? 'Your WHATSAPP_PHONE_NUMBER_ID looks like a phone number instead of Meta’s Phone Number ID. Copy the numeric "Phone number ID" from Meta Developers > WhatsApp > API Setup.'
        : 'Check that WHATSAPP_PHONE_NUMBER_ID is your Meta Phone Number ID (not WABA ID or phone number), and ensure recipient +' +
          toDigits +
          ' is not the same as your sender number & is allowed in Meta API Setup.';
      return `${baseMsg}${sub}${detail ? ` — ${detail}` : ''}. ${hint}`;
    }
    if (metaError?.code === 131030) {
      return `Recipient +${toDigits} is not in your Meta Test "To" phone number list. Add it under Meta Developers > WhatsApp > API Setup.${detail ? ` (${detail})` : ''}`;
    }
    if (metaError?.code === 131047 || metaError?.code === 131026) {
      return `${baseMsg}${detail ? ` — ${detail}` : ''}. Note: Meta requires either a recent 24h inbound message from +${toDigits} or an approved template.`;
    }
    return detail ? `${baseMsg}${sub} — ${detail}` : `${baseMsg}${sub}`;
  }

  app.get('/api/whatsapp/status', async (req: Request, res: Response) => {
    const authUser = await verifyFirebaseBearerUser(req);
    if (!authUser) {
      res.status(401).json({
        error: 'Verified Firebase CRM sign-in is required to view WhatsApp API status.',
      });
      return;
    }
    const { token, phoneId, wabaId } = getMetaWhatsAppCreds();
    const configured = Boolean(token && phoneId);
    const mask = (v: string) =>
      v.length > 6 ? `${v.slice(0, 3)}***${v.slice(-3)}` : v ? '***' : '';

    let verifiedDisplayPhone = '';
    let verifiedName = '';
    let verificationError = '';
    let sameAsWabaWarning = Boolean(phoneId && wabaId && phoneId === wabaId);

    if (configured && req.query.verify === '1') {
      try {
        const checkRes = await fetch(
          `https://graph.facebook.com/v20.0/${encodeURIComponent(phoneId)}?fields=id,display_phone_number,verified_name`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );
        const checkData = (await checkRes.json()) as {
          id?: string;
          display_phone_number?: string;
          verified_name?: string;
          error?: MetaGraphErrorPayload;
        };
        if (checkRes.ok && checkData.id) {
          verifiedDisplayPhone = checkData.display_phone_number || '';
          verifiedName = checkData.verified_name || '';
          if (!verifiedDisplayPhone) {
            verificationError =
              'ID resolved in Meta Graph API, but did not return display_phone_number. Make sure WHATSAPP_PHONE_NUMBER_ID is the Phone Number ID (not the WABA ID).';
          }
        } else {
          verificationError = formatMetaWhatsAppApiError(
            checkData.error,
            checkRes.status,
            phoneId,
            ''
          );
        }
      } catch (err: unknown) {
        verificationError =
          err instanceof Error
            ? err.message
            : 'Unable to reach Meta Graph API for verification.';
      }
    }

    res.json({
      configured,
      mode: configured ? 'cloud_api' : 'wa_web_handoff',
      graphApiVersion: 'v20.0',
      phoneNumberIdMasked: mask(phoneId),
      businessAccountIdMasked: mask(wabaId),
      webhookUrl: '/api/webhooks/whatsapp',
      hasCustomVerifyToken: Boolean(process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN?.trim()),
      verifiedDisplayPhone,
      verifiedName,
      verificationError,
      sameAsWabaWarning,
    });
  });

  app.post('/api/whatsapp/send', async (req: Request, res: Response) => {
    const authUser = await verifyFirebaseBearerUser(req);
    if (!authUser) {
      res.status(401).json({
        error: 'Verified Firebase CRM sign-in is required to dispatch WhatsApp messages.',
      });
      return;
    }

    const body = req.body as {
      to?: unknown;
      message?: unknown;
      templateName?: unknown;
      templateApproved?: unknown;
      consentVerified?: unknown;
      dispatchKind?: unknown;
    };

    if (body?.consentVerified !== true) {
      res.status(403).json({
        error:
          'Customer opt-in consent is required before sending WhatsApp automation messages.',
      });
      return;
    }

    const dispatchKind =
      body?.dispatchKind === 'session_chat' ? 'session_chat' : 'template';
    if (dispatchKind === 'template' && body?.templateApproved !== true) {
      res.status(403).json({
        error:
          'Meta WhatsApp Template approval is required before automated template dispatch.',
      });
      return;
    }

    const toPhone = normalizeWaDigits(typeof body?.to === 'string' ? body.to : '');
    const messageText =
      typeof body?.message === 'string' ? body.message.trim().slice(0, 1024) : '';
    const templateName =
      typeof body?.templateName === 'string'
        ? body.templateName.trim().slice(0, 80)
        : '';

    if (!toPhone) {
      res.status(400).json({ error: 'Valid recipient WhatsApp number is required.' });
      return;
    }
    if (!messageText) {
      res.status(400).json({ error: 'WhatsApp message body is required.' });
      return;
    }

    const { token, phoneId } = getMetaWhatsAppCreds();

    if (!token || !phoneId) {
      res.json({
        ok: true,
        mode: 'wa_web_handoff',
        messageId: `wamid.handoff_${Date.now()}`,
        to: toPhone,
        templateName: templateName || null,
        status: 'handoff_ready',
      });
      return;
    }

    try {
      const apiPayload = {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: toPhone,
        type: 'text',
        text: {
          preview_url: false,
          body: messageText,
        },
      };
      const metaRes = await fetch(
        `https://graph.facebook.com/v20.0/${encodeURIComponent(phoneId)}/messages`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(apiPayload),
        }
      );
      const metaData = (await metaRes.json()) as {
        messages?: Array<{ id?: string }>;
        error?: MetaGraphErrorPayload;
      };
      if (!metaRes.ok) {
        const detailedError = formatMetaWhatsAppApiError(
          metaData?.error,
          metaRes.status,
          phoneId,
          toPhone
        );
        console.warn('[whatsapp/send] Meta Cloud API error:', metaData?.error);
        res.status(metaRes.status).json({
          error: detailedError,
        });
        return;
      }
      res.json({
        ok: true,
        mode: 'cloud_api',
        messageId: metaData?.messages?.[0]?.id || `wamid.live_${Date.now()}`,
        to: toPhone,
        templateName: templateName || null,
        status: 'sent',
      });
    } catch (err: unknown) {
      res.status(502).json({
        error:
          err instanceof Error
            ? err.message
            : 'Unable to reach Meta WhatsApp Cloud API.',
      });
    }
  });

  // Instant CRM WhatsApp Alerts (Admin Alert + Staff Alert + Lead Welcome Message)
  const WA_ALERT_CONFIG_FILE = '/tmp/revinsure-wa-alert-config.json';
  const WA_ALERT_LOGS_FILE = '/tmp/revinsure-wa-alert-logs.json';

  interface WhatsAppAlertConfig {
    adminNumbers: string[];
    staffNumbers: string[];
    syncedAdminNumbers: string[];
    syncedStaffNumbers: string[];
    alertAdminOnNewLead: boolean;
    alertStaffOnNewLead: boolean;
    notifyAllStaffOnNewLead: boolean;
    autoWelcomeLead: boolean;
    welcomeTemplateText: string;
    teamAlertTemplateText: string;
    updatedAt: string;
  }

  interface WhatsAppInstantAlertLogEntry {
    id: string;
    dedupKey?: string;
    eventType: 'new_lead' | 'lead_reassigned' | 'test_alert';
    recipientRole: 'admin' | 'staff' | 'lead';
    recipientName: string;
    recipientPhone: string;
    leadId: string;
    leadName: string;
    leadPhone: string;
    planName: string;
    source: string;
    messageText: string;
    waWebUrl: string;
    mode: 'cloud_api' | 'wa_web_handoff';
    status: 'sent' | 'handoff_ready' | 'failed' | 'skipped';
    messageId?: string;
    errorMessage?: string;
    createdAt: string;
  }

  const DEFAULT_WA_WELCOME_TEMPLATE =
    'Namaste {{name}}, thank you for contacting REVINSURE regarding {{plan}} (₹{{cover}} Cr cover, est. ₹{{monthly}}/mo). Our advisor {{advisor}} will connect with you shortly. Reply STOP anytime to opt out.';
  const DEFAULT_WA_TEAM_ALERT_TEMPLATE =
    'NEW REVINSURE LEAD ALERT\nLead: {{name}}\nPhone: {{phone}}\nPlan: {{plan}} (₹{{cover}} Cr · ₹{{monthly}}/mo)\nSource: {{source}}\nAssigned: {{advisor}}\nCRM: {{crmUrl}}';

  function sanitizeWaPhoneList(raw: unknown): string[] {
    const arr = Array.isArray(raw)
      ? raw
      : typeof raw === 'string'
        ? raw.split(/[\n,;]+/)
        : [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const item of arr) {
      const normalized = normalizeWaDigits(String(item || ''));
      if (normalized && !seen.has(normalized)) {
        seen.add(normalized);
        out.push(normalized);
      }
      if (out.length >= 25) break;
    }
    return out;
  }

  function getDefaultWaAlertConfig(): WhatsAppAlertConfig {
    return {
      adminNumbers: sanitizeWaPhoneList(process.env.ADMIN_WHATSAPP_NUMBER || ''),
      staffNumbers: sanitizeWaPhoneList(process.env.STAFF_WHATSAPP_NUMBERS || ''),
      syncedAdminNumbers: [],
      syncedStaffNumbers: [],
      alertAdminOnNewLead: true,
      alertStaffOnNewLead: true,
      notifyAllStaffOnNewLead: true,
      autoWelcomeLead: true,
      welcomeTemplateText: DEFAULT_WA_WELCOME_TEMPLATE,
      teamAlertTemplateText: DEFAULT_WA_TEAM_ALERT_TEMPLATE,
      updatedAt: new Date().toISOString(),
    };
  }

  function readWhatsAppAlertConfig(): WhatsAppAlertConfig {
    const defaults = getDefaultWaAlertConfig();
    try {
      if (!fs.existsSync(WA_ALERT_CONFIG_FILE)) return defaults;
      const raw = fs.readFileSync(WA_ALERT_CONFIG_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<WhatsAppAlertConfig>;
      return {
        adminNumbers: Array.isArray(parsed.adminNumbers)
          ? sanitizeWaPhoneList(parsed.adminNumbers)
          : defaults.adminNumbers,
        staffNumbers: Array.isArray(parsed.staffNumbers)
          ? sanitizeWaPhoneList(parsed.staffNumbers)
          : defaults.staffNumbers,
        syncedAdminNumbers: Array.isArray(parsed.syncedAdminNumbers)
          ? sanitizeWaPhoneList(parsed.syncedAdminNumbers)
          : [],
        syncedStaffNumbers: Array.isArray(parsed.syncedStaffNumbers)
          ? sanitizeWaPhoneList(parsed.syncedStaffNumbers)
          : [],
        alertAdminOnNewLead:
          typeof parsed.alertAdminOnNewLead === 'boolean'
            ? parsed.alertAdminOnNewLead
            : true,
        alertStaffOnNewLead:
          typeof parsed.alertStaffOnNewLead === 'boolean'
            ? parsed.alertStaffOnNewLead
            : true,
        notifyAllStaffOnNewLead:
          typeof parsed.notifyAllStaffOnNewLead === 'boolean'
            ? parsed.notifyAllStaffOnNewLead
            : true,
        autoWelcomeLead:
          typeof parsed.autoWelcomeLead === 'boolean'
            ? parsed.autoWelcomeLead
            : true,
        welcomeTemplateText:
          typeof parsed.welcomeTemplateText === 'string' &&
          parsed.welcomeTemplateText.trim().length >= 10
            ? parsed.welcomeTemplateText.trim().slice(0, 1024)
            : defaults.welcomeTemplateText,
        teamAlertTemplateText:
          typeof parsed.teamAlertTemplateText === 'string' &&
          parsed.teamAlertTemplateText.trim().length >= 10
            ? parsed.teamAlertTemplateText.trim().slice(0, 1024)
            : defaults.teamAlertTemplateText,
        updatedAt:
          typeof parsed.updatedAt === 'string'
            ? parsed.updatedAt
            : defaults.updatedAt,
      };
    } catch {
      return defaults;
    }
  }

  function writeWhatsAppAlertConfig(cfg: WhatsAppAlertConfig): void {
    try {
      fs.writeFileSync(
        WA_ALERT_CONFIG_FILE,
        JSON.stringify(cfg, null, 2),
        'utf8'
      );
    } catch (err) {
      console.warn('[whatsapp/alerts] Failed to persist config:', err);
    }
  }

  function readWhatsAppAlertLogs(): WhatsAppInstantAlertLogEntry[] {
    try {
      if (!fs.existsSync(WA_ALERT_LOGS_FILE)) return [];
      const raw = fs.readFileSync(WA_ALERT_LOGS_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed)
        ? (parsed as WhatsAppInstantAlertLogEntry[])
        : [];
    } catch {
      return [];
    }
  }

  function writeWhatsAppAlertLogs(logs: WhatsAppInstantAlertLogEntry[]): void {
    try {
      fs.writeFileSync(
        WA_ALERT_LOGS_FILE,
        JSON.stringify(logs.slice(-150), null, 2),
        'utf8'
      );
    } catch (err) {
      console.warn('[whatsapp/alerts] Failed to persist alert logs:', err);
    }
  }

  function renderInstantAlertMessage(
    template: string,
    vars: {
      name: string;
      phone: string;
      plan: string;
      cover: number;
      monthly: number;
      source: string;
      advisor: string;
      crmUrl: string;
    }
  ): string {
    return template
      .replace(/\{\{name\}\}/g, vars.name)
      .replace(/\{\{phone\}\}/g, vars.phone)
      .replace(/\{\{plan\}\}/g, vars.plan)
      .replace(/\{\{cover\}\}/g, String(vars.cover))
      .replace(/\{\{monthly\}\}/g, vars.monthly.toLocaleString('en-IN'))
      .replace(/\{\{source\}\}/g, vars.source)
      .replace(/\{\{advisor\}\}/g, vars.advisor)
      .replace(/\{\{crmUrl\}\}/g, vars.crmUrl)
      .slice(0, 1024);
  }

  async function sendInstantWhatsAppViaProvider(
    toDigits: string,
    messageText: string
  ): Promise<{
    mode: 'cloud_api' | 'wa_web_handoff';
    status: 'sent' | 'handoff_ready' | 'failed';
    messageId?: string;
    errorMessage?: string;
  }> {
    const { token, phoneId } = getMetaWhatsAppCreds();

    if (!token || !phoneId) {
      return {
        mode: 'wa_web_handoff',
        status: 'handoff_ready',
        messageId: `wamid.handoff_${Date.now()}`,
      };
    }

    const cleanBody = messageText.trim().slice(0, 1024);
    if (!cleanBody) {
      return {
        mode: 'cloud_api',
        status: 'failed',
        errorMessage: 'Alert message body cannot be empty.',
      };
    }

    try {
      const metaRes = await fetch(
        `https://graph.facebook.com/v20.0/${encodeURIComponent(phoneId)}/messages`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to: toDigits,
            type: 'text',
            text: {
              preview_url: false,
              body: cleanBody,
            },
          }),
        }
      );
      const metaData = (await metaRes.json()) as {
        messages?: Array<{ id?: string }>;
        error?: MetaGraphErrorPayload;
      };
      if (!metaRes.ok) {
        const detailedError = formatMetaWhatsAppApiError(
          metaData?.error,
          metaRes.status,
          phoneId,
          toDigits
        );
        console.warn('[whatsapp/alerts] Meta Cloud API error:', metaData?.error);
        return {
          mode: 'cloud_api',
          status: 'failed',
          errorMessage: detailedError,
        };
      }
      return {
        mode: 'cloud_api',
        status: 'sent',
        messageId: metaData?.messages?.[0]?.id || `wamid.live_${Date.now()}`,
      };
    } catch (err: unknown) {
      return {
        mode: 'cloud_api',
        status: 'failed',
        errorMessage:
          err instanceof Error
            ? err.message
            : 'Unable to reach Meta WhatsApp Cloud API.',
      };
    }
  }

  interface AlertRecipientInput {
    name?: string;
    phone: string;
  }

  async function dispatchInstantWhatsAppLeadBundle(params: {
    eventType: 'new_lead' | 'lead_reassigned' | 'test_alert';
    dedupKey?: string;
    force?: boolean;
    leadId: string;
    leadName: string;
    leadPhone: string;
    planName: string;
    coverCrore: number;
    estimatedMonthly: number;
    source: string;
    assignedToName?: string;
    leadConsent?: boolean;
    adminRecipients?: AlertRecipientInput[];
    staffRecipients?: AlertRecipientInput[];
    actorName?: string;
  }): Promise<{
    deduplicated: boolean;
    createdLogs: WhatsAppInstantAlertLogEntry[];
  }> {
    const existingLogs = readWhatsAppAlertLogs();
    if (params.dedupKey && !params.force) {
      const alreadySent = existingLogs.some(
        (l) => l.dedupKey === params.dedupKey
      );
      if (alreadySent) {
        return { deduplicated: true, createdLogs: [] };
      }
    }

    const cfg = readWhatsAppAlertConfig();
    const crmUrl = `${getSafeCrmBaseUrl()}/?crm=1`;
    const cleanLeadName = params.leadName.replace(/[\r\n]/g, ' ').trim().slice(0, 100) || 'Prospect';
    const cleanLeadPhone = params.leadPhone.replace(/[\r\n]/g, ' ').trim().slice(0, 30);
    const cleanPlan = params.planName.replace(/[\r\n]/g, ' ').trim().slice(0, 100) || 'Tata AIA Plan';
    const cleanSource = params.source.replace(/[\r\n]/g, ' ').trim().slice(0, 60) || 'Website Form';
    const cleanAdvisor = (params.assignedToName || 'REVINSURE Advisory Desk')
      .replace(/[\r\n]/g, ' ')
      .trim()
      .slice(0, 100);

    const templateVars = {
      name: cleanLeadName,
      phone: cleanLeadPhone || 'Not provided',
      plan: cleanPlan,
      cover: Number(params.coverCrore) || 1,
      monthly: Math.round(Number(params.estimatedMonthly) || 580),
      source: cleanSource,
      advisor: cleanAdvisor,
      crmUrl,
    };

    const teamAlertText =
      params.eventType === 'lead_reassigned'
        ? `LEAD REASSIGNED ALERT\n${renderInstantAlertMessage(cfg.teamAlertTemplateText, templateVars)}`
        : params.eventType === 'test_alert'
          ? `TEST ALERT · ${renderInstantAlertMessage(cfg.teamAlertTemplateText, templateVars)}`
          : renderInstantAlertMessage(cfg.teamAlertTemplateText, templateVars);

    const welcomeText = renderInstantAlertMessage(
      cfg.welcomeTemplateText,
      templateVars
    );

    const targets: Array<{
      role: 'admin' | 'staff' | 'lead';
      name: string;
      phoneDigits: string;
      messageText: string;
    }> = [];

    const alertedTeamDigits = new Set<string>();

    if (cfg.alertAdminOnNewLead) {
      const adminMap = new Map<string, string>();
      for (const r of params.adminRecipients || []) {
        const d = normalizeWaDigits(r.phone);
        if (d) adminMap.set(d, (r.name || 'Admin').slice(0, 80));
      }
      for (const num of [...cfg.adminNumbers, ...cfg.syncedAdminNumbers]) {
        const d = normalizeWaDigits(num);
        if (d && !adminMap.has(d)) adminMap.set(d, 'CRM Admin');
      }
      for (const [phoneDigits, name] of adminMap.entries()) {
        alertedTeamDigits.add(phoneDigits);
        targets.push({
          role: 'admin',
          name,
          phoneDigits,
          messageText: teamAlertText,
        });
      }
    }

    if (cfg.alertStaffOnNewLead) {
      const staffMap = new Map<string, string>();
      for (const r of params.staffRecipients || []) {
        const d = normalizeWaDigits(r.phone);
        if (d && !alertedTeamDigits.has(d)) {
          staffMap.set(d, (r.name || 'Staff Advisor').slice(0, 80));
        }
      }
      if (cfg.notifyAllStaffOnNewLead || staffMap.size === 0) {
        for (const num of [...cfg.staffNumbers, ...cfg.syncedStaffNumbers]) {
          const d = normalizeWaDigits(num);
          if (d && !alertedTeamDigits.has(d) && !staffMap.has(d)) {
            staffMap.set(d, 'CRM Staff');
          }
        }
      }
      for (const [phoneDigits, name] of staffMap.entries()) {
        alertedTeamDigits.add(phoneDigits);
        targets.push({
          role: 'staff',
          name,
          phoneDigits,
          messageText: teamAlertText,
        });
      }
    }

    if (cfg.autoWelcomeLead && params.eventType !== 'lead_reassigned') {
      const leadDigits = normalizeWaDigits(cleanLeadPhone);
      if (leadDigits) {
        if (params.leadConsent === false) {
          const skippedEntry: WhatsAppInstantAlertLogEntry = {
            id: `wa_al_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            dedupKey: params.dedupKey,
            eventType: params.eventType,
            recipientRole: 'lead',
            recipientName: cleanLeadName,
            recipientPhone: leadDigits,
            leadId: params.leadId,
            leadName: cleanLeadName,
            leadPhone: cleanLeadPhone,
            planName: cleanPlan,
            source: cleanSource,
            messageText: welcomeText,
            waWebUrl: `https://wa.me/${leadDigits}?text=${encodeURIComponent(welcomeText)}`,
            mode: 'wa_web_handoff',
            status: 'skipped',
            errorMessage: 'Skipped welcome message because customer opted out.',
            createdAt: new Date().toISOString(),
          };
          writeWhatsAppAlertLogs([...existingLogs, skippedEntry]);
          return { deduplicated: false, createdLogs: [skippedEntry] };
        }
        targets.push({
          role: 'lead',
          name: cleanLeadName,
          phoneDigits: leadDigits,
          messageText: welcomeText,
        });
      }
    }

    const dispatched = await Promise.all(
      targets.map(async (target) => {
        const result = await sendInstantWhatsAppViaProvider(
          target.phoneDigits,
          target.messageText
        );
        const entry: WhatsAppInstantAlertLogEntry = {
          id: `wa_al_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          dedupKey: params.dedupKey,
          eventType: params.eventType,
          recipientRole: target.role,
          recipientName: target.name,
          recipientPhone: target.phoneDigits,
          leadId: params.leadId,
          leadName: cleanLeadName,
          leadPhone: cleanLeadPhone,
          planName: cleanPlan,
          source: cleanSource,
          messageText: target.messageText,
          waWebUrl: `https://wa.me/${target.phoneDigits}?text=${encodeURIComponent(target.messageText)}`,
          mode: result.mode,
          status: result.status,
          ...(result.messageId ? { messageId: result.messageId } : {}),
          ...(result.errorMessage ? { errorMessage: result.errorMessage } : {}),
          createdAt: new Date().toISOString(),
        };
        return entry;
      })
    );

    if (dispatched.length > 0) {
      writeWhatsAppAlertLogs([...readWhatsAppAlertLogs(), ...dispatched]);
    }
    return { deduplicated: false, createdLogs: dispatched };
  }

  app.get('/api/whatsapp/alerts/config', async (req: Request, res: Response) => {
    const authUser = await verifyFirebaseBearerUser(req);
    if (!authUser) {
      res.status(401).json({
        error: 'Verified Firebase CRM sign-in is required.',
      });
      return;
    }
    const { token, phoneId } = getMetaWhatsAppCreds();
    const cfg = readWhatsAppAlertConfig();
    res.json({
      config: cfg,
      cloudApiConfigured: Boolean(token && phoneId),
    });
  });

  app.put('/api/whatsapp/alerts/config', async (req: Request, res: Response) => {
    const authUser = await verifyFirebaseBearerUser(req);
    if (!authUser) {
      res.status(401).json({
        error: 'Verified Firebase CRM sign-in is required.',
      });
      return;
    }
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
      string,
      unknown
    >;
    const current = readWhatsAppAlertConfig();
    const next: WhatsAppAlertConfig = {
      adminNumbers:
        body.adminNumbers !== undefined
          ? sanitizeWaPhoneList(body.adminNumbers)
          : current.adminNumbers,
      staffNumbers:
        body.staffNumbers !== undefined
          ? sanitizeWaPhoneList(body.staffNumbers)
          : current.staffNumbers,
      syncedAdminNumbers: current.syncedAdminNumbers,
      syncedStaffNumbers: current.syncedStaffNumbers,
      alertAdminOnNewLead:
        typeof body.alertAdminOnNewLead === 'boolean'
          ? body.alertAdminOnNewLead
          : current.alertAdminOnNewLead,
      alertStaffOnNewLead:
        typeof body.alertStaffOnNewLead === 'boolean'
          ? body.alertStaffOnNewLead
          : current.alertStaffOnNewLead,
      notifyAllStaffOnNewLead:
        typeof body.notifyAllStaffOnNewLead === 'boolean'
          ? body.notifyAllStaffOnNewLead
          : current.notifyAllStaffOnNewLead,
      autoWelcomeLead:
        typeof body.autoWelcomeLead === 'boolean'
          ? body.autoWelcomeLead
          : current.autoWelcomeLead,
      welcomeTemplateText:
        typeof body.welcomeTemplateText === 'string' &&
        body.welcomeTemplateText.trim().length >= 10
          ? body.welcomeTemplateText.trim().slice(0, 1024)
          : current.welcomeTemplateText,
      teamAlertTemplateText:
        typeof body.teamAlertTemplateText === 'string' &&
        body.teamAlertTemplateText.trim().length >= 10
          ? body.teamAlertTemplateText.trim().slice(0, 1024)
          : current.teamAlertTemplateText,
      updatedAt: new Date().toISOString(),
    };
    writeWhatsAppAlertConfig(next);
    res.json({ ok: true, config: next });
  });

  app.post('/api/whatsapp/alerts/sync-team', async (req: Request, res: Response) => {
    const authUser = await verifyFirebaseBearerUser(req);
    if (!authUser) {
      res.status(401).json({
        error: 'Verified Firebase CRM sign-in is required.',
      });
      return;
    }
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
      string,
      unknown
    >;
    const current = readWhatsAppAlertConfig();
    const next: WhatsAppAlertConfig = {
      ...current,
      syncedAdminNumbers: sanitizeWaPhoneList(body.adminNumbers),
      syncedStaffNumbers: sanitizeWaPhoneList(body.staffNumbers),
      updatedAt: new Date().toISOString(),
    };
    writeWhatsAppAlertConfig(next);
    res.json({ ok: true, config: next });
  });

  app.get('/api/whatsapp/alerts/logs', async (req: Request, res: Response) => {
    const authUser = await verifyFirebaseBearerUser(req);
    if (!authUser) {
      res.status(401).json({
        error: 'Verified Firebase CRM sign-in is required.',
      });
      return;
    }
    const logs = readWhatsAppAlertLogs().slice().reverse();
    res.json({ logs });
  });

  app.post('/api/whatsapp/alerts/dispatch', async (req: Request, res: Response) => {
    const authUser = await verifyFirebaseBearerUser(req);
    if (!authUser) {
      res.status(401).json({
        error: 'Verified Firebase CRM sign-in is required.',
      });
      return;
    }
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
      string,
      unknown
    >;
    const eventType =
      body.eventType === 'lead_reassigned' || body.eventType === 'test_alert'
        ? body.eventType
        : 'new_lead';

    const parseRecipients = (raw: unknown): AlertRecipientInput[] => {
      if (!Array.isArray(raw)) return [];
      return raw
        .map((item) => {
          if (typeof item === 'string') return { phone: item, name: 'Team Member' };
          if (item && typeof item === 'object') {
            const obj = item as { phone?: unknown; name?: unknown };
            return {
              phone: typeof obj.phone === 'string' ? obj.phone : '',
              name: typeof obj.name === 'string' ? obj.name : 'Team Member',
            };
          }
          return { phone: '', name: '' };
        })
        .filter((r) => Boolean(normalizeWaDigits(r.phone)));
    };

    const result = await dispatchInstantWhatsAppLeadBundle({
      eventType,
      dedupKey:
        typeof body.dedupKey === 'string' && body.dedupKey.trim()
          ? body.dedupKey.trim().slice(0, 128)
          : undefined,
      force: Boolean(body.force),
      leadId: String(body.leadId || `lead_${Date.now()}`).slice(0, 128),
      leadName: String(body.leadName || 'Prospect').slice(0, 100),
      leadPhone: String(body.leadPhone || '').slice(0, 30),
      planName: String(body.planName || 'Sampoorna Raksha Supreme').slice(0, 100),
      coverCrore: Number(body.coverCrore) || 1,
      estimatedMonthly: Math.round(Number(body.estimatedMonthly) || 580),
      source: String(body.source || 'CRM Pipeline').slice(0, 60),
      assignedToName: String(body.assignedToName || authUser.displayName).slice(
        0,
        100
      ),
      leadConsent: body.leadConsent !== false,
      adminRecipients: parseRecipients(body.adminRecipients),
      staffRecipients: parseRecipients(body.staffRecipients),
      actorName: authUser.displayName,
    });

    res.json({
      ok: true,
      deduplicated: result.deduplicated,
      logs: result.createdLogs,
    });
  });

  app.post('/api/whatsapp/alerts/:id/retry', async (req: Request, res: Response) => {
    const authUser = await verifyFirebaseBearerUser(req);
    if (!authUser) {
      res.status(401).json({
        error: 'Verified Firebase CRM sign-in is required.',
      });
      return;
    }
    const id = String(req.params.id || '').trim();
    const logs = readWhatsAppAlertLogs();
    const target = logs.find((l) => l.id === id);
    if (!target) {
      res.status(404).json({ error: 'WhatsApp alert log entry not found.' });
      return;
    }
    const result = await sendInstantWhatsAppViaProvider(
      target.recipientPhone,
      target.messageText
    );
    const updatedEntry: WhatsAppInstantAlertLogEntry = {
      ...target,
      mode: result.mode,
      status: result.status,
      ...(result.messageId ? { messageId: result.messageId } : {}),
      errorMessage: result.errorMessage,
      createdAt: new Date().toISOString(),
    };
    writeWhatsAppAlertLogs(
      logs.map((l) => (l.id === id ? updatedEntry : l))
    );
    res.json({ ok: true, log: updatedEntry });
  });

  app.delete('/api/whatsapp/alerts/:id', async (req: Request, res: Response) => {
    const authUser = await verifyFirebaseBearerUser(req);
    if (!authUser) {
      res.status(401).json({
        error: 'Verified Firebase CRM sign-in is required.',
      });
      return;
    }
    const id = String(req.params.id || '').trim();
    const logs = readWhatsAppAlertLogs();
    writeWhatsAppAlertLogs(logs.filter((l) => l.id !== id));
    res.json({ ok: true });
  });

  const WA_LEADS_QUEUE_FILE = '/tmp/revinsure-whatsapp-leads.json';

  interface QueuedWhatsAppWebhookLead {
    id: string;
    waMessageId: string;
    fullName: string;
    phone: string;
    email: string;
    age: number;
    planName: string;
    coverCrore: number;
    estimatedMonthly: number;
    isNri: boolean;
    messageText: string;
    notesSummary: string;
    campaignName: string;
    isOptOut: boolean;
    savedToFirestore: boolean;
    syncedToCrm: boolean;
    receivedAt: string;
  }

  function readWhatsAppQueue(): QueuedWhatsAppWebhookLead[] {
    try {
      if (!fs.existsSync(WA_LEADS_QUEUE_FILE)) return [];
      const raw = fs.readFileSync(WA_LEADS_QUEUE_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as QueuedWhatsAppWebhookLead[]) : [];
    } catch {
      return [];
    }
  }

  function writeWhatsAppQueue(items: QueuedWhatsAppWebhookLead[]): void {
    try {
      fs.writeFileSync(
        WA_LEADS_QUEUE_FILE,
        JSON.stringify(items.slice(-200), null, 2),
        'utf8'
      );
    } catch (err) {
      console.warn('[whatsapp-webhook] Failed to persist log queue:', err);
    }
  }

  function getExpectedWhatsAppVerifyToken(): string {
    return process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN?.trim() || 'revinsure2026';
  }

  function safeSecretEqual(candidate: string, expected: string): boolean {
    if (!candidate || !expected) return false;
    const h1 = crypto.createHash('sha256').update(candidate).digest();
    const h2 = crypto.createHash('sha256').update(expected).digest();
    return crypto.timingSafeEqual(h1, h2);
  }

  function readFirebaseAppletConfig(): {
    projectId: string;
    firestoreDatabaseId: string;
    apiKey: string;
  } | null {
    try {
      const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
      if (!fs.existsSync(cfgPath)) return null;
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as {
        projectId?: string;
        firestoreDatabaseId?: string;
        apiKey?: string;
      };
      if (!parsed.projectId || !parsed.apiKey) return null;
      return {
        projectId: parsed.projectId,
        firestoreDatabaseId: parsed.firestoreDatabaseId || '(default)',
        apiKey: parsed.apiKey,
      };
    } catch {
      return null;
    }
  }

  async function persistInboundWhatsAppLeadToFirestore(
    lead: QueuedWhatsAppWebhookLead
  ): Promise<boolean> {
    const cfg = readFirebaseAppletConfig();
    if (!cfg) return false;
    try {
      const safeDocId = lead.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
      const docPath = `projects/${cfg.projectId}/databases/${cfg.firestoreDatabaseId}/documents/inbound_leads/${safeDocId}`;
      const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        cfg.projectId
      )}/databases/${encodeURIComponent(cfg.firestoreDatabaseId)}/documents:commit?key=${encodeURIComponent(
        cfg.apiKey
      )}`;

      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          writes: [
            {
              update: {
                name: docPath,
                fields: {
                  fullName: { stringValue: lead.fullName.slice(0, 100) },
                  phone: { stringValue: lead.phone.slice(0, 20) },
                  email: { stringValue: lead.email.slice(0, 120) },
                  age: { integerValue: String(lead.age) },
                  planName: { stringValue: lead.planName.slice(0, 100) },
                  coverCrore: { doubleValue: lead.coverCrore },
                  estimatedMonthly: { integerValue: String(lead.estimatedMonthly) },
                  isNri: { booleanValue: lead.isNri },
                  source: { stringValue: 'WhatsApp AI' },
                  campaignName: { stringValue: lead.campaignName.slice(0, 140) },
                  notesSummary: { stringValue: lead.notesSummary.slice(0, 500) },
                },
              },
              currentDocument: { exists: false },
              updateTransforms: [
                {
                  fieldPath: 'createdAt',
                  setToServerValue: 'REQUEST_TIME',
                },
              ],
            },
          ],
        }),
      });
      if (!resp.ok) {
        const errText = await resp.text().catch(() => '');
        console.warn('[whatsapp-webhook] Firestore REST commit declined:', resp.status, errText);
        return false;
      }
      return true;
    } catch (err) {
      console.warn('[whatsapp-webhook] Firestore REST commit error:', err);
      return false;
    }
  }

  function inferPlanAndCover(messageText: string, explicitPlan?: unknown, explicitCover?: unknown): {
    planName: string;
    coverCrore: number;
    estimatedMonthly: number;
    isNri: boolean;
  } {
    const lower = messageText.toLowerCase();
    const isNri = /\b(nri|nre|dubai|uae|usa|uk|singapore|abroad)\b/i.test(lower);
    let planName =
      typeof explicitPlan === 'string' && explicitPlan.trim().length >= 2
        ? explicitPlan.trim().slice(0, 100)
        : 'Sampoorna Raksha Supreme';

    if (typeof explicitPlan !== 'string' || !explicitPlan.trim()) {
      if (/\b(pension|annuity|retire)\b/i.test(lower)) {
        planName = 'Smart Annuity Plan';
      } else if (/\b(ulip|invest|param|fortune pro)\b/i.test(lower)) {
        planName = 'Param Rakshak IV (ULIP)';
      } else if (/\b(guaranteed|savings|income|child)\b/i.test(lower)) {
        planName = 'Fortune Guarantee Plus';
      } else if (isNri) {
        planName = 'NRI Global Term & Wealth Shield';
      }
    }

    let coverCrore = Number(explicitCover);
    if (!Number.isFinite(coverCrore) || coverCrore < 0.1 || coverCrore > 100) {
      const crMatch = lower.match(/(\d+(?:\.\d+)?)\s*cr/);
      coverCrore = crMatch ? Math.min(25, Math.max(0.5, Number(crMatch[1]))) : isNri ? 2 : 1;
    }

    const estimatedMonthly = Math.max(488, Math.round(coverCrore * 580));
    return { planName, coverCrore, estimatedMonthly, isNri };
  }

  function buildNormalizedWhatsAppLead(params: {
    waMessageId?: string;
    rawPhone: string;
    rawName?: string;
    rawEmail?: string;
    rawMessage: string;
    rawAge?: unknown;
    rawPlan?: unknown;
    rawCover?: unknown;
    campaignName?: string;
  }): QueuedWhatsAppWebhookLead {
    const digitsOnly = params.rawPhone.replace(/\D/g, '');
    const normalizedDigits =
      digitsOnly.length === 10
        ? `91${digitsOnly}`
        : digitsOnly.length >= 8
          ? digitsOnly.slice(0, 15)
          : '919820000000';
    const cleanPhone = `+${normalizedDigits}`.slice(0, 20);
    const safePhone = /^[+0-9\s\-()]{8,20}$/.test(cleanPhone)
      ? cleanPhone
      : '+91 98200 00000';

    const cleanNameRaw = (params.rawName || '').replace(/[\r\n]/g, ' ').trim();
    const fullName =
      cleanNameRaw.length >= 2
        ? cleanNameRaw.slice(0, 100)
        : `WhatsApp Lead (${normalizedDigits.slice(-4)})`;

    const rawEmailStr = (params.rawEmail || '').trim().toLowerCase();
    const email = SAFE_EMAIL_REGEX.test(rawEmailStr)
      ? rawEmailStr.slice(0, 120)
      : `wa.${normalizedDigits.slice(-10)}@whatsapp.revinsure.in`;

    const cleanMsg = params.rawMessage.replace(/\r/g, '').trim().slice(0, 420);
    const isOptOut = /\b(stop|unsubscribe|opt\s*out|cancel\s*messages)\b/i.test(cleanMsg);
    const parsedAge = Number(params.rawAge);
    const age =
      Number.isFinite(parsedAge) && parsedAge >= 18 && parsedAge <= 85
        ? Math.round(parsedAge)
        : 32;

    const inferred = inferPlanAndCover(cleanMsg, params.rawPlan, params.rawCover);
    const notesSummary = (
      isOptOut
        ? `[OPT-OUT REQUEST] WhatsApp Message: ${cleanMsg}`
        : `WhatsApp Message: ${cleanMsg}`
    ).slice(0, 500);

    return {
      id: `wa_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      waMessageId: (params.waMessageId || `wamid_${Date.now()}`).slice(0, 120),
      fullName,
      phone: safePhone,
      email,
      age,
      planName: inferred.planName,
      coverCrore: inferred.coverCrore,
      estimatedMonthly: inferred.estimatedMonthly,
      isNri: inferred.isNri,
      messageText: cleanMsg,
      notesSummary,
      campaignName: (params.campaignName || 'WhatsApp Webhook').slice(0, 140),
      isOptOut,
      savedToFirestore: false,
      syncedToCrm: false,
      receivedAt: new Date().toISOString(),
    };
  }

  function extractWhatsAppMessagesFromPayload(
    body: Record<string, unknown>
  ): { leads: QueuedWhatsAppWebhookLead[]; statusOnly: boolean } {
    const extracted: QueuedWhatsAppWebhookLead[] = [];
    let sawStatusUpdate = false;

    // 1. Standard Meta WhatsApp Cloud API webhook payload
    if (Array.isArray(body?.entry)) {
      for (const entryItem of body.entry) {
        const changes = (entryItem as { changes?: unknown })?.changes;
        if (!Array.isArray(changes)) continue;
        for (const ch of changes) {
          const val = (ch as { value?: Record<string, unknown> })?.value;
          if (!val || typeof val !== 'object') continue;
          if (Array.isArray(val.statuses) && val.statuses.length > 0) {
            sawStatusUpdate = true;
          }
          const contacts = Array.isArray(val.contacts) ? val.contacts : [];
          const contactNameByWaId = new Map<string, string>();
          for (const c of contacts) {
            const cObj = c as { wa_id?: unknown; profile?: { name?: unknown } };
            if (typeof cObj?.wa_id === 'string' && typeof cObj?.profile?.name === 'string') {
              contactNameByWaId.set(cObj.wa_id, cObj.profile.name);
            }
          }

          const messages = Array.isArray(val.messages) ? val.messages : [];
          for (const m of messages) {
            const msg = m as {
              id?: unknown;
              from?: unknown;
              type?: unknown;
              text?: { body?: unknown };
              button?: { text?: unknown };
              interactive?: {
                button_reply?: { title?: unknown };
                list_reply?: { title?: unknown };
              };
              image?: { caption?: unknown };
              document?: { caption?: unknown; filename?: unknown };
            };
            const from = typeof msg?.from === 'string' ? msg.from : '';
            const text =
              (typeof msg?.text?.body === 'string' && msg.text.body) ||
              (typeof msg?.button?.text === 'string' && msg.button.text) ||
              (typeof msg?.interactive?.button_reply?.title === 'string' &&
                msg.interactive.button_reply.title) ||
              (typeof msg?.interactive?.list_reply?.title === 'string' &&
                msg.interactive.list_reply.title) ||
              (typeof msg?.image?.caption === 'string' && msg.image.caption) ||
              (typeof msg?.document?.caption === 'string' && msg.document.caption) ||
              (typeof msg?.type === 'string' ? `[${msg.type} message received]` : '');

            if (!from && !text) continue;
            extracted.push(
              buildNormalizedWhatsAppLead({
                waMessageId: typeof msg?.id === 'string' ? msg.id : undefined,
                rawPhone: from,
                rawName: contactNameByWaId.get(from) || '',
                rawMessage: text || 'Inbound WhatsApp enquiry',
                campaignName: 'WhatsApp Cloud API Webhook',
              })
            );
          }
        }
      }
      return {
        leads: extracted,
        statusOnly: extracted.length === 0 && sawStatusUpdate,
      };
    }

    // 2. Custom / Twilio / Gateway JSON or URL-encoded payload
    const rawFrom = String(
      body.from ||
        body.From ||
        body.phone ||
        body.mobile ||
        body.whatsappNumber ||
        body.wa_id ||
        body.WaId ||
        body.sender ||
        ''
    )
      .replace(/^whatsapp:/i, '')
      .trim();

    const rawMessage = String(
      body.message ||
        body.text ||
        body.body ||
        body.Body ||
        body.notesSummary ||
        body.notes ||
        ''
    ).trim();

    const rawName = String(
      body.name ||
        body.fullName ||
        body.customerName ||
        body.ProfileName ||
        body.contactName ||
        ''
    ).trim();

    if (rawFrom || rawMessage) {
      extracted.push(
        buildNormalizedWhatsAppLead({
          waMessageId:
            typeof body.messageId === 'string'
              ? body.messageId
              : typeof body.MessageSid === 'string'
                ? body.MessageSid
                : undefined,
          rawPhone: rawFrom,
          rawName,
          rawEmail: typeof body.email === 'string' ? body.email : undefined,
          rawMessage: rawMessage || 'Inbound WhatsApp message',
          rawAge: body.age,
          rawPlan: body.planName || body.plan,
          rawCover: body.coverCrore || body.cover,
          campaignName:
            typeof body.campaignName === 'string' && body.campaignName.trim()
              ? body.campaignName.trim()
              : 'WhatsApp Webhook Callback',
        })
      );
    }

    return { leads: extracted, statusOnly: false };
  }

  // WhatsApp Webhook Verification Challenge (GET)
  app.get('/api/webhooks/whatsapp', (req: Request, res: Response) => {
    const mode = req.query['hub.mode'];
    const rawToken =
      req.query['hub.verify_token'] ||
      req.query['verify_token'] ||
      req.query['token'];
    const challenge = req.query['hub.challenge'];
    const expected = getExpectedWhatsAppVerifyToken();
    const providedToken = typeof rawToken === 'string' ? rawToken.trim() : '';

    if (
      mode === 'subscribe' &&
      safeSecretEqual(providedToken, expected) &&
      typeof challenge === 'string'
    ) {
      res.status(200).send(challenge);
      return;
    }

    if (!mode && safeSecretEqual(providedToken, expected)) {
      res.json({ ok: true, verified: true, callbackUrl: '/api/webhooks/whatsapp' });
      return;
    }

    res.status(403).json({ error: 'Invalid WhatsApp webhook verify token.' });
  });

  // WhatsApp Webhook Callback (POST) — Verifies token "revinsure2026" (or Meta HMAC) & saves message into Leads list
  app.post('/api/webhooks/whatsapp', async (req: Request, res: Response) => {
    const expectedToken = getExpectedWhatsAppVerifyToken();
    const appSecret =
      process.env.WHATSAPP_APP_SECRET?.trim() ||
      process.env.META_APP_SECRET?.trim() ||
      '';

    let signatureVerified = false;
    const signatureHeader = req.header('x-hub-signature-256') || '';
    if (appSecret && signatureHeader) {
      const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;
      if (!rawBody) {
        res.status(400).json({ error: 'Missing raw payload for signature check.' });
        return;
      }
      const expectedSig = `sha256=${crypto
        .createHmac('sha256', appSecret)
        .update(rawBody)
        .digest('hex')}`;
      if (
        signatureHeader.length !== expectedSig.length ||
        !crypto.timingSafeEqual(
          Buffer.from(signatureHeader),
          Buffer.from(expectedSig)
        )
      ) {
        res.status(403).json({ error: 'Invalid X-Hub-Signature-256.' });
        return;
      }
      signatureVerified = true;
    }

    const body =
      req.body && typeof req.body === 'object'
        ? (req.body as Record<string, unknown>)
        : {};

    const authHeader = req.header('authorization') || '';
    const bearerToken = authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : '';

    const candidateToken = String(
      req.query['hub.verify_token'] ||
        req.query['verify_token'] ||
        req.query['token'] ||
        req.header('x-verify-token') ||
        req.header('x-hub-verify-token') ||
        req.header('x-webhook-token') ||
        body.verify_token ||
        body.verifyToken ||
        body.token ||
        (bearerToken && !bearerToken.includes('.') ? bearerToken : '') ||
        ''
    ).trim();

    if (candidateToken) {
      if (!safeSecretEqual(candidateToken, expectedToken)) {
        res.status(403).json({
          error: 'Invalid WhatsApp webhook verify token.',
        });
        return;
      }
    } else if (!signatureVerified) {
      res.status(403).json({
        error:
          'WhatsApp webhook verify token is required (pass verify_token in query, header, or body).',
      });
      return;
    }

    const { leads: incomingLeads, statusOnly } =
      extractWhatsAppMessagesFromPayload(body);

    if (statusOnly) {
      res.status(200).json({
        ok: true,
        verified: true,
        ignored: 'status_update',
        savedCount: 0,
      });
      return;
    }

    if (incomingLeads.length === 0) {
      res.status(400).json({
        error:
          'No incoming WhatsApp message found. Include phone/from and message/text fields or Meta Cloud API entry payload.',
      });
      return;
    }

    const existing = readWhatsAppQueue();
    const existingMessageIds = new Set(
      existing
        .map((w) => w.waMessageId)
        .filter((id) => Boolean(id) && !id.startsWith('wamid_'))
    );
    const freshLeads = incomingLeads.filter(
      (item) => !item.waMessageId || !existingMessageIds.has(item.waMessageId)
    );

    let savedToFirestoreCount = 0;
    for (const item of freshLeads) {
      const ok = await persistInboundWhatsAppLeadToFirestore(item);
      item.savedToFirestore = ok;
      if (ok) savedToFirestoreCount += 1;
    }

    if (freshLeads.length > 0) {
      writeWhatsAppQueue([...existing, ...freshLeads]);
      for (const item of freshLeads) {
        if (!item.isOptOut) {
          void dispatchInstantWhatsAppLeadBundle({
            eventType: 'new_lead',
            dedupKey: `lead_${item.id}`,
            leadId: `lead_${item.id}`,
            leadName: item.fullName,
            leadPhone: item.phone,
            planName: item.planName,
            coverCrore: item.coverCrore,
            estimatedMonthly: item.estimatedMonthly,
            source: 'WhatsApp AI',
            leadConsent: !item.isOptOut,
            actorName: 'WhatsApp Webhook',
          });
        }
      }
    }

    res.status(200).json({
      ok: true,
      verified: true,
      savedCount: incomingLeads.length,
      savedToFirestoreCount,
      leads: incomingLeads.map((l) => ({
        id: l.id,
        fullName: l.fullName,
        phone: l.phone,
        messageText: l.messageText,
        planName: l.planName,
        savedToFirestore: l.savedToFirestore,
        receivedAt: l.receivedAt,
      })),
    });
  });

  app.get('/api/webhooks/whatsapp/pending', async (req: Request, res: Response) => {
    const authUser = await verifyFirebaseBearerUser(req);
    if (!authUser) {
      res.status(401).json({
        error: 'Verified Firebase CRM sign-in is required.',
      });
      return;
    }
    const items = readWhatsAppQueue().filter(
      (item) => !item.savedToFirestore && !item.syncedToCrm
    );
    res.json({ leads: items });
  });

  app.post('/api/webhooks/whatsapp/ack', async (req: Request, res: Response) => {
    const authUser = await verifyFirebaseBearerUser(req);
    if (!authUser) {
      res.status(401).json({
        error: 'Verified Firebase CRM sign-in is required.',
      });
      return;
    }
    const body = req.body as { ids?: unknown };
    const ackIds = new Set(
      Array.isArray(body?.ids)
        ? body.ids.filter((id): id is string => typeof id === 'string')
        : []
    );
    const updated = readWhatsAppQueue().map((item) =>
      ackIds.has(item.id) ? { ...item, syncedToCrm: true } : item
    );
    writeWhatsAppQueue(updated);
    res.json({ ok: true });
  });

  app.get('/api/webhooks/whatsapp/logs', async (req: Request, res: Response) => {
    const authUser = await verifyFirebaseBearerUser(req);
    if (!authUser) {
      res.status(401).json({
        error: 'Verified Firebase CRM sign-in is required.',
      });
      return;
    }
    const logs = readWhatsAppQueue().slice(-25).reverse();
    res.json({ logs });
  });

  app.get('/api/download-project.zip', async (_req: Request, res: Response) => {
    const zipPath = '/tmp/revinsure-source.zip';
    if (!fs.existsSync(zipPath)) {
      try {
        const { execFileSync } = await import('child_process');
        const pyScript = `
import os, zipfile
root = os.getcwd()
out = "${zipPath}"
exclude_dirs = {"node_modules", "dist", ".git", ".aistudio", ".vite"}
exclude_files = {".env"}
with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as zf:
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [d for d in dirnames if d not in exclude_dirs]
        for fname in filenames:
            if fname in exclude_files or (fname.startswith(".env.") and fname != ".env.example"):
                continue
            full = os.path.join(dirpath, fname)
            zf.write(full, os.path.relpath(full, root))
`;
        execFileSync('python3', ['-c', pyScript], { cwd: __dirname });
      } catch {
        res.status(404).json({ error: 'Archive could not be generated.' });
        return;
      }
    }
    res.download(zipPath, 'revinsure-project.zip');
  });

  // =========================================================================
  // DOMAIN INTEGRATION, WEBINARS, CRM WORKFLOWS, GLOBAL AI AGENT & AI CALL
  // =========================================================================
  const DOMAIN_CONFIG_FILE = '/tmp/revinsure-domain-config.json';
  const WEBINARS_FILE = '/tmp/revinsure-webinars.json';
  const WORKFLOWS_FILE = '/tmp/revinsure-workflows.json';
  const AI_CALL_LOGS_FILE = '/tmp/revinsure-call-logs.json';

  interface DomainConfigStore {
    primaryDomain: string;
    brandTitle: string;
    supportEmail: string;
    txtVerificationToken: string;
    cnameTarget: string;
    forceHttps: boolean;
    customWebinarSlug: string;
    verifiedAt?: string;
    lastDnsResult?: Record<string, unknown>;
    updatedAt: string;
  }

  function readDomainConfigStore(): DomainConfigStore {
    const fallback: DomainConfigStore = {
      primaryDomain: CANONICAL_HOST,
      brandTitle: 'REVINSURE · Tata AIA Executive Advisory',
      supportEmail: 'advisory@revinsure.co.in',
      txtVerificationToken: 'revinsure-site-verification=rev2026trust',
      cnameTarget: 'ghs.googlehosted.com',
      forceHttps: true,
      customWebinarSlug: 'tata-aia-wealth-webinar',
      updatedAt: new Date().toISOString(),
    };
    try {
      if (!fs.existsSync(DOMAIN_CONFIG_FILE)) return fallback;
      const parsed = JSON.parse(fs.readFileSync(DOMAIN_CONFIG_FILE, 'utf8'));
      return parsed && typeof parsed === 'object'
        ? { ...fallback, ...(parsed as Partial<DomainConfigStore>) }
        : fallback;
    } catch {
      return fallback;
    }
  }

  function writeDomainConfigStore(cfg: DomainConfigStore): void {
    fs.writeFileSync(DOMAIN_CONFIG_FILE, JSON.stringify(cfg, null, 2), 'utf8');
  }

  function readJsonArrayFile<T>(filePath: string, seedFn?: () => T[]): T[] {
    try {
      if (!fs.existsSync(filePath)) {
        const seeded = seedFn ? seedFn() : [];
        if (seeded.length > 0) {
          fs.writeFileSync(filePath, JSON.stringify(seeded, null, 2), 'utf8');
        }
        return seeded;
      }
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      return Array.isArray(parsed) ? (parsed as T[]) : [];
    } catch {
      return seedFn ? seedFn() : [];
    }
  }

  function writeJsonArrayFile<T>(filePath: string, items: T[], max = 200): void {
    fs.writeFileSync(
      filePath,
      JSON.stringify(items.slice(-max), null, 2),
      'utf8'
    );
  }

  function seedDefaultWorkflows() {
    const now = new Date().toISOString();
    return [
      {
        id: 'wf_nri_high_cover',
        name: 'High-Cover NRI & ₹2 Cr+ Priority Triage',
        description:
          'Automatically elevates NRI and high-sum-assured prospects to High Priority, schedules Video KYC guidance, and triggers an AI Call brief.',
        enabled: true,
        trigger: 'high_cover_nri_lead',
        conditionSummary: 'coverCrore >= 2 OR isNri === true',
        action: 'ai_voice_call_followup',
        targetAgent: 'ai_call_agent',
        autoRun: true,
        runCount: 4,
        createdAt: now,
      },
      {
        id: 'wf_webinar_invite_cadence',
        name: 'New Quote -> Google Meet Webinar Invite',
        description:
          'Invites qualified term & guaranteed-income prospects to the weekly REVINSURE Protection Webinar with an auto-attached Google Meet link.',
        enabled: true,
        trigger: 'new_lead_captured',
        conditionSummary: 'stage === "new" AND email valid',
        action: 'schedule_google_meet_webinar',
        targetAgent: 'meet_webinar',
        autoRun: false,
        runCount: 7,
        createdAt: now,
      },
      {
        id: 'wf_stalled_escalation',
        name: 'Overdue Follow-Up -> Global AI Agent Escalation',
        description:
          'Detects overdue follow-ups and stalled negotiations, drafts personalized recovery outreach, and queues AI voice callbacks.',
        enabled: true,
        trigger: 'followup_overdue',
        conditionSummary: 'nextFollowUp < today AND stage not closed',
        action: 'escalate_priority_high',
        targetAgent: 'global_ai_agent',
        autoRun: true,
        runCount: 3,
        createdAt: now,
      },
      {
        id: 'wf_renewal_guard',
        name: 'Policy Renewal Due -> WhatsApp & Call Guard',
        description:
          'Coordinates WhatsApp 80C renewal reminders and advisor callback alerts 30 days ahead of policy grace period.',
        enabled: true,
        trigger: 'policy_renewal_due',
        conditionSummary: 'policy.nextDueDate <= +30 days',
        action: 'send_whatsapp_template',
        targetAgent: 'whatsapp_desk',
        autoRun: false,
        runCount: 2,
        createdAt: now,
      },
    ];
  }

  // --- Domain Integration Routes ---
  app.get('/api/domain/config', async (req: Request, res: Response) => {
    const authUser = await verifyFirebaseBearerUser(req);
    if (!authUser) {
      res.status(401).json({ error: 'Verified Firebase CRM sign-in is required.' });
      return;
    }
    res.json({ config: readDomainConfigStore() });
  });

  app.put('/api/domain/config', async (req: Request, res: Response) => {
    const authUser = await verifyFirebaseBearerUser(req);
    if (!authUser) {
      res.status(401).json({ error: 'Verified Firebase CRM sign-in is required.' });
      return;
    }
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
      string,
      unknown
    >;
    const current = readDomainConfigStore();
    const rawDomain =
      typeof body.primaryDomain === 'string'
        ? body.primaryDomain
            .trim()
            .toLowerCase()
            .replace(/^https?:\/\//, '')
            .replace(/\/.*$/, '')
            .replace(/[^a-z0-9.-]/g, '')
            .slice(0, 120)
        : current.primaryDomain;

    if (!rawDomain || !rawDomain.includes('.')) {
      res.status(400).json({ error: 'Please provide a valid domain name (e.g. www.revinsure.co.in).' });
      return;
    }

    const updated: DomainConfigStore = {
      ...current,
      primaryDomain: rawDomain,
      brandTitle:
        typeof body.brandTitle === 'string' && body.brandTitle.trim()
          ? body.brandTitle.trim().slice(0, 120)
          : current.brandTitle,
      supportEmail:
        typeof body.supportEmail === 'string' && SAFE_EMAIL_REGEX.test(body.supportEmail.trim())
          ? body.supportEmail.trim().toLowerCase()
          : current.supportEmail,
      cnameTarget:
        typeof body.cnameTarget === 'string' && body.cnameTarget.trim()
          ? body.cnameTarget.trim().slice(0, 120)
          : current.cnameTarget,
      forceHttps:
        typeof body.forceHttps === 'boolean' ? body.forceHttps : current.forceHttps,
      customWebinarSlug:
        typeof body.customWebinarSlug === 'string' && body.customWebinarSlug.trim()
          ? body.customWebinarSlug
              .trim()
              .toLowerCase()
              .replace(/[^a-z0-9-]/g, '-')
              .slice(0, 60)
          : current.customWebinarSlug,
      updatedAt: new Date().toISOString(),
    };
    writeDomainConfigStore(updated);
    res.json({ ok: true, config: updated });
  });

  app.post('/api/domain/verify', async (req: Request, res: Response) => {
    const authUser = await verifyFirebaseBearerUser(req);
    if (!authUser) {
      res.status(401).json({ error: 'Verified Firebase CRM sign-in is required.' });
      return;
    }
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
      string,
      unknown
    >;
    const current = readDomainConfigStore();
    const targetDomain = (
      typeof body.domain === 'string' ? body.domain : current.primaryDomain
    )
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/\/.*$/, '')
      .replace(/[^a-z0-9.-]/g, '')
      .slice(0, 120);

    if (!targetDomain || !targetDomain.includes('.')) {
      res.status(400).json({ error: 'Invalid domain name for DNS lookup.' });
      return;
    }

    const resolveSafe = async <T>(fn: () => Promise<T>, fallback: T): Promise<T> => {
      try {
        return await Promise.race([
          fn(),
          new Promise<T>((resolve) => setTimeout(() => resolve(fallback), 3500)),
        ]);
      } catch {
        return fallback;
      }
    };

    const [cnameRecords, aRecords, txtChunks] = await Promise.all([
      resolveSafe(() => dns.resolveCname(targetDomain), [] as string[]),
      resolveSafe(() => dns.resolve4(targetDomain), [] as string[]),
      resolveSafe(() => dns.resolveTxt(targetDomain), [] as string[][]),
    ]);

    const txtRecords = txtChunks.map((parts) => parts.join(''));
    const hasValidTxt = txtRecords.some((t) =>
      t.includes(current.txtVerificationToken)
    );
    const hasDnsTarget = cnameRecords.length > 0 || aRecords.length > 0;
    const status =
      hasValidTxt && hasDnsTarget
        ? 'verified'
        : hasDnsTarget || hasValidTxt
          ? 'partial'
          : 'unconfigured';

    const summary =
      status === 'verified'
        ? `${targetDomain} resolves live DNS records and matches your REVINSURE TXT token.`
        : status === 'partial'
          ? `${targetDomain} resolves ${cnameRecords.length} CNAME and ${aRecords.length} A record(s). Add the TXT token if ownership verification is required.`
          : `No live A, CNAME, or matching TXT records detected yet for ${targetDomain}.`;

    const result = {
      domain: targetDomain,
      checkedAt: new Date().toISOString(),
      cnameRecords,
      aRecords,
      txtRecords: txtRecords.slice(0, 10),
      hasValidTxt,
      hasDnsTarget,
      status,
      summary,
    };

    writeDomainConfigStore({
      ...current,
      primaryDomain: targetDomain,
      verifiedAt: status === 'verified' ? result.checkedAt : current.verifiedAt,
      lastDnsResult: result,
      updatedAt: new Date().toISOString(),
    });

    res.json(result);
  });

  // --- Webinar Registry Routes ---
  app.get('/api/webinars', async (req: Request, res: Response) => {
    const authUser = await verifyFirebaseBearerUser(req);
    if (!authUser) {
      res.status(401).json({ error: 'Verified Firebase CRM sign-in is required.' });
      return;
    }
    const webinars = readJsonArrayFile<Record<string, unknown>>(WEBINARS_FILE)
      .slice()
      .reverse();
    res.json({ webinars });
  });

  app.post('/api/webinars', async (req: Request, res: Response) => {
    const authUser = await verifyFirebaseBearerUser(req);
    if (!authUser) {
      res.status(401).json({ error: 'Verified Firebase CRM sign-in is required.' });
      return;
    }
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
      string,
      unknown
    >;
    const title = String(body.title || 'REVINSURE Protection Webinar')
      .trim()
      .slice(0, 140);
    const meetUrl = String(body.meetUrl || '').trim().slice(0, 300);
    if (!meetUrl.startsWith('https://')) {
      res.status(400).json({ error: 'Valid Google Meet URL is required.' });
      return;
    }

    const items = readJsonArrayFile<Record<string, unknown>>(WEBINARS_FILE);
    const id =
      typeof body.id === 'string' && body.id.trim()
        ? body.id.trim().slice(0, 80)
        : `web_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;

    const record = {
      id,
      title,
      topic: String(body.topic || '').trim().slice(0, 400),
      planFocus: String(body.planFocus || 'Sampoorna Raksha Supreme')
        .trim()
        .slice(0, 100),
      startTime: String(body.startTime || new Date().toISOString()).slice(0, 64),
      durationMinutes: Math.min(240, Math.max(15, Number(body.durationMinutes) || 45)),
      meetUrl,
      meetingCode:
        typeof body.meetingCode === 'string' ? body.meetingCode.slice(0, 40) : undefined,
      calendarEventId:
        typeof body.calendarEventId === 'string'
          ? body.calendarEventId.slice(0, 160)
          : undefined,
      calendarHtmlLink:
        typeof body.calendarHtmlLink === 'string'
          ? body.calendarHtmlLink.slice(0, 300)
          : undefined,
      attendeeEmails: Array.isArray(body.attendeeEmails)
        ? body.attendeeEmails
            .filter((e): e is string => typeof e === 'string' && SAFE_EMAIL_REGEX.test(e))
            .slice(0, 50)
        : [],
      hostEmail: authUser.email,
      hostName: authUser.displayName,
      status:
        body.status === 'live' ||
        body.status === 'completed' ||
        body.status === 'cancelled'
          ? body.status
          : 'scheduled',
      createdAt: new Date().toISOString(),
    };

    const filtered = items.filter((item) => item.id !== id);
    writeJsonArrayFile(WEBINARS_FILE, [...filtered, record], 120);
    res.status(201).json({ ok: true, webinar: record });
  });

  app.delete('/api/webinars/:id', async (req: Request, res: Response) => {
    const authUser = await verifyFirebaseBearerUser(req);
    if (!authUser) {
      res.status(401).json({ error: 'Verified Firebase CRM sign-in is required.' });
      return;
    }
    const id = String(req.params.id || '').trim();
    const items = readJsonArrayFile<Record<string, unknown>>(WEBINARS_FILE);
    const next = items.filter((item) => item.id !== id);
    writeJsonArrayFile(WEBINARS_FILE, next, 120);
    res.json({ ok: true, id });
  });

  // --- Workflow Automation Routes ---
  app.get('/api/workflows', async (req: Request, res: Response) => {
    const authUser = await verifyFirebaseBearerUser(req);
    if (!authUser) {
      res.status(401).json({ error: 'Verified Firebase CRM sign-in is required.' });
      return;
    }
    const workflows = readJsonArrayFile<Record<string, unknown>>(
      WORKFLOWS_FILE,
      seedDefaultWorkflows
    );
    res.json({ workflows });
  });

  app.post('/api/workflows', async (req: Request, res: Response) => {
    const authUser = await verifyFirebaseBearerUser(req);
    if (!authUser) {
      res.status(401).json({ error: 'Verified Firebase CRM sign-in is required.' });
      return;
    }
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
      string,
      unknown
    >;
    const name = String(body.name || '').trim().slice(0, 120);
    if (name.length < 3) {
      res.status(400).json({ error: 'Workflow name must be at least 3 characters.' });
      return;
    }
    const items = readJsonArrayFile<Record<string, unknown>>(
      WORKFLOWS_FILE,
      seedDefaultWorkflows
    );
    const id =
      typeof body.id === 'string' && body.id.trim()
        ? body.id.trim().slice(0, 80)
        : `wf_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const existing = items.find((w) => w.id === id);

    const saved = {
      id,
      name,
      description: String(body.description || '').trim().slice(0, 400),
      enabled: typeof body.enabled === 'boolean' ? body.enabled : true,
      trigger: String(body.trigger || 'new_lead_captured').slice(0, 60),
      conditionSummary: String(body.conditionSummary || 'All matching leads')
        .trim()
        .slice(0, 160),
      action: String(body.action || 'ai_voice_call_followup').slice(0, 60),
      targetAgent: String(body.targetAgent || 'global_ai_agent').slice(0, 40),
      autoRun: Boolean(body.autoRun),
      runCount:
        typeof body.runCount === 'number'
          ? body.runCount
          : Number(existing?.runCount || 0),
      lastRunAt:
        typeof body.lastRunAt === 'string'
          ? body.lastRunAt
          : (existing?.lastRunAt as string | undefined),
      createdAt:
        typeof existing?.createdAt === 'string'
          ? existing.createdAt
          : new Date().toISOString(),
    };

    const next = existing
      ? items.map((w) => (w.id === id ? saved : w))
      : [...items, saved];
    writeJsonArrayFile(WORKFLOWS_FILE, next, 100);
    res.json({ ok: true, workflow: saved });
  });

  app.delete('/api/workflows/:id', async (req: Request, res: Response) => {
    const authUser = await verifyFirebaseBearerUser(req);
    if (!authUser) {
      res.status(401).json({ error: 'Verified Firebase CRM sign-in is required.' });
      return;
    }
    const id = String(req.params.id || '').trim();
    const items = readJsonArrayFile<Record<string, unknown>>(
      WORKFLOWS_FILE,
      seedDefaultWorkflows
    );
    writeJsonArrayFile(
      WORKFLOWS_FILE,
      items.filter((w) => w.id !== id),
      100
    );
    res.json({ ok: true, id });
  });

  // --- Global Workflow to AI Agent Orchestrator (Gemini 4 Hydrogen + Structured JSON) ---
  app.post('/api/ai-agent/global-workflow', async (req: Request, res: Response) => {
    const authUser = await verifyFirebaseBearerUser(req);
    if (!authUser) {
      res.status(401).json({ error: 'Verified Firebase CRM sign-in is required.' });
      return;
    }
    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Global AI Workflow Agent requires GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
      directive?: unknown;
      leadsSnapshot?: unknown[];
      webinarCount?: unknown;
      policiesCount?: unknown;
      activeWorkflowNames?: unknown[];
    };

    const directive = String(
      body.directive ||
        'Audit open leads, overdue follow-ups, high-cover NRI opportunities, and upcoming webinars; propose high-conversion next actions.'
    )
      .trim()
      .slice(0, 800);

    const leadsSnapshot = Array.isArray(body.leadsSnapshot)
      ? body.leadsSnapshot.slice(0, 25)
      : [];
    const activeWorkflowNames = Array.isArray(body.activeWorkflowNames)
      ? body.activeWorkflowNames.filter((n): n is string => typeof n === 'string')
      : [];

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: JSON.stringify({
                  advisor: authUser.displayName,
                  todayDate: new Intl.DateTimeFormat('en-CA', {
                    timeZone: 'Asia/Kolkata',
                    year: 'numeric',
                    month: '2-digit',
                    day: '2-digit',
                  }).format(new Date()),
                  directive,
                  activeWorkflows: activeWorkflowNames,
                  upcomingWebinarsCount: Number(body.webinarCount || 0),
                  activePoliciesCount: Number(body.policiesCount || 0),
                  leadsSnapshot,
                }),
              },
            ],
          },
        ],
        config: {
          systemInstruction: `You are the REVINSURE Global Workflow AI Agent for Tata AIA Life Insurance advisors.
Analyze the advisor's live CRM snapshot and active workflows, then generate an actionable cross-module execution plan.
Rules:
- Only reference lead IDs and names present in leadsSnapshot (if empty, propose general webinar/outreach actions with targetLeadId "").
- Pick actionType strictly from: prioritize_lead_high, schedule_followup_tomorrow, queue_ai_call, invite_to_webinar, send_renewal_alert.
- Pick module strictly from: pipeline, webinars, ai_call, whatsapp, policies.
- Keep scripts practical, compliant, and tailored to Tata AIA plans (Sampoorna Raksha Supreme, Param Rakshak IV, Fortune Guarantee Plus, Smart Annuity Plan, NRI 18% GST NRE benefit).`,
          thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              executiveSummary: { type: Type.STRING },
              focusTheme: { type: Type.STRING },
              riskAlerts: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              workflowMatches: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    workflowName: { type: Type.STRING },
                    matchedCount: { type: Type.NUMBER },
                    note: { type: Type.STRING },
                  },
                  required: ['workflowName', 'matchedCount', 'note'],
                },
              },
              actions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    title: { type: Type.STRING },
                    module: { type: Type.STRING },
                    actionType: { type: Type.STRING },
                    targetLeadId: { type: Type.STRING },
                    targetName: { type: Type.STRING },
                    rationale: { type: Type.STRING },
                    suggestedScript: { type: Type.STRING },
                    expectedImpact: { type: Type.STRING },
                  },
                  required: [
                    'id',
                    'title',
                    'module',
                    'actionType',
                    'targetName',
                    'rationale',
                    'suggestedScript',
                    'expectedImpact',
                  ],
                },
              },
            },
            required: [
              'executiveSummary',
              'focusTheme',
              'riskAlerts',
              'workflowMatches',
              'actions',
            ],
          },
        },
      });

      const raw = response.text?.trim() || '{}';
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      res.json({
        ...parsed,
        generatedAt: new Date().toISOString(),
      });
    } catch (err: unknown) {
      res.status(500).json({
        error:
          err instanceof Error
            ? err.message
            : 'Unable to run Global AI Workflow Agent.',
      });
    }
  });

  // --- AI Call Agent Logs & Simulator ---
  app.get('/api/ai-call/logs', async (req: Request, res: Response) => {
    const authUser = await verifyFirebaseBearerUser(req);
    if (!authUser) {
      res.status(401).json({ error: 'Verified Firebase CRM sign-in is required.' });
      return;
    }
    const logs = readJsonArrayFile<Record<string, unknown>>(AI_CALL_LOGS_FILE)
      .slice()
      .reverse();
    res.json({ logs });
  });

  app.post('/api/ai-call/logs', async (req: Request, res: Response) => {
    const authUser = await verifyFirebaseBearerUser(req);
    if (!authUser) {
      res.status(401).json({ error: 'Verified Firebase CRM sign-in is required.' });
      return;
    }
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
      string,
      unknown
    >;
    const logs = readJsonArrayFile<Record<string, unknown>>(AI_CALL_LOGS_FILE);
    const entry = {
      id: `call_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      leadId: typeof body.leadId === 'string' ? body.leadId.slice(0, 128) : undefined,
      leadName: String(body.leadName || 'Prospect').trim().slice(0, 100),
      phone: String(body.phone || '').trim().slice(0, 24),
      planName: String(body.planName || 'Sampoorna Raksha Supreme')
        .trim()
        .slice(0, 100),
      language: String(body.language || 'English').trim().slice(0, 40),
      voiceName: String(body.voiceName || 'Zephyr').trim().slice(0, 40),
      mode: body.mode === 'text_simulation' ? 'text_simulation' : 'live_voice',
      durationSeconds: Math.max(0, Math.round(Number(body.durationSeconds) || 0)),
      disposition: String(body.disposition || 'Callback Requested').slice(0, 60),
      summary: String(body.summary || '').trim().slice(0, 600),
      transcript: Array.isArray(body.transcript) ? body.transcript.slice(-50) : [],
      createdByEmail: authUser.email,
      createdAt: new Date().toISOString(),
    };
    writeJsonArrayFile(AI_CALL_LOGS_FILE, [...logs, entry], 150);
    res.status(201).json({ ok: true, log: entry });
  });

  app.post('/api/ai-call/simulate', async (req: Request, res: Response) => {
    const authUser = await verifyFirebaseBearerUser(req);
    if (!authUser) {
      res.status(401).json({ error: 'Verified Firebase CRM sign-in is required.' });
      return;
    }
    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'AI Call Agent requires GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
      leadName?: unknown;
      planName?: unknown;
      coverCrore?: unknown;
      isNri?: unknown;
      language?: unknown;
      goal?: unknown;
      history?: unknown;
      userUtterance?: unknown;
    };

    const leadName = String(body.leadName || 'Prospect').slice(0, 100);
    const planName = String(body.planName || 'Sampoorna Raksha Supreme').slice(0, 100);
    const coverCrore = Number(body.coverCrore || 1);
    const isNri = Boolean(body.isNri);
    const language = String(body.language || 'English').slice(0, 40);
    const goal = String(body.goal || 'Qualify interest and book Video KYC').slice(0, 200);
    const userUtterance = String(body.userUtterance || 'Hello, tell me about the plan.')
      .trim()
      .slice(0, 600);
    const history = normalizeHistory(body.history);

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [
          ...history.map((h) => ({
            role: h.role,
            parts: [{ text: h.text }],
          })),
          { role: 'user', parts: [{ text: userUtterance }] },
        ],
        config: {
          systemInstruction: `You are REVINSURE's AI Voice Call Agent calling on behalf of Tata AIA Life Insurance Advisor ${authUser.displayName}.
Prospect: ${leadName}, Plan: ${planName} (₹${coverCrore} Cr cover), NRI: ${isNri ? 'Yes (mention 18% GST saving via NRE account)' : 'No'}.
Call Goal: ${goal}.
Respond naturally in ${language} in 2-3 spoken-style sentences (clear, polite, persuasive, no bullet points). Also classify disposition strictly as one of: "Interested - Video KYC", "Webinar Invited", "Callback Requested", "Not Reachable", "Needs Quote PDF".`,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reply: { type: Type.STRING },
              suggestedDisposition: { type: Type.STRING },
              nextAction: { type: Type.STRING },
            },
            required: ['reply', 'suggestedDisposition', 'nextAction'],
          },
        },
      });
      const parsed = JSON.parse(response.text?.trim() || '{}');
      res.json(parsed);
    } catch (err: unknown) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to simulate call turn.',
      });
    }
  });

  // --- Commission Analysis AI Chat (Gemini 4 Hydrogen + Structured JSON) ---
  app.post('/api/ai-agent/commission-chat', async (req: Request, res: Response) => {
    const authUser = await verifyFirebaseBearerUser(req);
    if (!authUser) {
      res.status(401).json({ error: 'Verified Firebase CRM sign-in is required.' });
      return;
    }

    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Commission Analysis Chat requires GEMINI_API_KEY to be configured in Settings > Secrets.',
      });
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
      message?: unknown;
      history?: unknown;
      commissionContext?: unknown;
    };

    const userMessage =
      typeof body.message === 'string' ? body.message.trim().slice(0, 1200) : '';
    if (!userMessage) {
      res.status(400).json({ error: 'Please enter a commission question to analyze.' });
      return;
    }

    const safeHistory = normalizeHistory(body.history);
    const contextJson = (() => {
      try {
        return JSON.stringify(body.commissionContext ?? {}).slice(0, 24000);
      } catch {
        return '{}';
      }
    })();

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [
          ...safeHistory.map((h) => ({
            role: h.role,
            parts: [{ text: h.text }],
          })),
          {
            role: 'user',
            parts: [{ text: userMessage }],
          },
        ],
        config: {
          systemInstruction: `You are the REVINSURE Executive Commission Intelligence Analyst for Tata AIA & Multi-Insurer Life Insurance Advisors.
Analyze ONLY the live CRM commission snapshot below (all figures are in Indian Rupees ₹ / INR, with 1 Crore = ₹1,00,00,000):

LIVE_CRM_COMMISSION_SNAPSHOT:
${contextJson}

Advisor Signed In: ${authUser.displayName} (${authUser.email})
Today's Date: ${new Intl.DateTimeFormat('en-CA', {
            timeZone: 'Asia/Kolkata',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
          }).format(new Date())}

Guidelines:
- Ground every metric, plan name, advisor name, and ₹ amount strictly in LIVE_CRM_COMMISSION_SNAPSHOT. If a category has ₹0 or 0 policies yet, state that clearly and use projectedPipelineCommission or productCommissionRates to model realistic scenarios or explain how to reach the advisor's target.
- Support commission yield analysis, plan-mix optimization (e.g., Pure Term 22-25%, Health/Rider 20%, Guaranteed Income 18%, ULIP 14%, Annuity 12%), persistency / renewal lapse risk recovery, advisor payout comparisons, and goal-based premium gap math.
- Keep "reply" concise, crisp, and practical (3 to 6 short paragraphs or clear bullet-free plain prose lines; avoid markdown clutter like ** or ###).
- Provide 2 to 4 concise "highlights" cards with exact INR or % values.
- Provide 1 to 3 "recommendedActions" with targetModule strictly one of: "policies", "payments", "pipeline", "products", "calculator".
- Provide 2 to 3 natural "followUpPrompts" the advisor can ask next.`,
          thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reply: { type: Type.STRING },
              highlights: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    label: { type: Type.STRING },
                    value: { type: Type.STRING },
                    detail: { type: Type.STRING },
                  },
                  required: ['label', 'value', 'detail'],
                },
              },
              recommendedActions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    title: { type: Type.STRING },
                    targetModule: { type: Type.STRING },
                    impact: { type: Type.STRING },
                  },
                  required: ['id', 'title', 'targetModule', 'impact'],
                },
              },
              followUpPrompts: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ['reply', 'highlights', 'recommendedActions', 'followUpPrompts'],
          },
        },
      });

      const parsed = JSON.parse(response.text?.trim() || '{}') as Record<
        string,
        unknown
      >;
      res.json({
        ...parsed,
        generatedAt: new Date().toISOString(),
      });
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Unable to analyze commission data.';
      console.error('[/api/ai-agent/commission-chat] Error:', msg);

      if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED')) {
        res.status(403).json({
          error:
            'Gemini API key permission issue. Please verify GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }
      if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
        res.status(429).json({
          error:
            'Commission AI quota is temporarily busy. Please wait a moment and retry.',
        });
        return;
      }
      res.status(500).json({ error: msg });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // HTTP server + Gemini 4 Live WebSocket Bridge (/api/ai-call/live)
  const httpServer = http.createServer(app);
  const aiCallWss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', async (req, socket, head) => {
    try {
      const parsedUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      if (parsedUrl.pathname !== '/api/ai-call/live') {
        socket.destroy();
        return;
      }

      const idToken = parsedUrl.searchParams.get('token') || '';
      const authUser = await verifyFirebaseIdToken(idToken);
      if (!authUser) {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        socket.destroy();
        return;
      }

      aiCallWss.handleUpgrade(req, socket, head, (clientWs) => {
        aiCallWss.emit('connection', clientWs, req, authUser);
      });
    } catch {
      socket.destroy();
    }
  });

  aiCallWss.on(
    'connection',
    async (
      clientWs: WebSocket,
      req: http.IncomingMessage,
      authUser: VerifiedFirebaseUser
    ) => {
      const parsedUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      const leadName = (parsedUrl.searchParams.get('leadName') || 'Prospect').slice(0, 100);
      const planName = (
        parsedUrl.searchParams.get('planName') || 'Sampoorna Raksha Supreme'
      ).slice(0, 100);
      const coverCrore = (parsedUrl.searchParams.get('coverCrore') || '1').slice(0, 10);
      const isNri = parsedUrl.searchParams.get('isNri') === '1';
      const language = (parsedUrl.searchParams.get('language') || 'English').slice(0, 40);
      const goal = (
        parsedUrl.searchParams.get('goal') || 'Qualify interest and schedule Video KYC'
      ).slice(0, 200);
      const rawVoice = parsedUrl.searchParams.get('voiceName') || 'Zephyr';
      const allowedVoices = new Set(['Zephyr', 'Kore', 'Puck', 'Charon', 'Fenrir']);
      const voiceName = allowedVoices.has(rawVoice) ? rawVoice : 'Zephyr';

      const liveAi = getLiveGeminiClient();
      if (!liveAi) {
        clientWs.send(
          JSON.stringify({
            error: 'GEMINI_API_KEY is not configured in Settings > Secrets.',
          })
        );
        clientWs.close();
        return;
      }

      let liveSession: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
      let closed = false;
      let sentReady = false;
      let sentError = false;

      const sendToClient = (payload: Record<string, unknown>) => {
        if (!closed && clientWs.readyState === WebSocket.OPEN) {
          clientWs.send(JSON.stringify(payload));
        }
      };

      const markReady = () => {
        if (!sentReady && !closed) {
          sentReady = true;
          sendToClient({ ready: true });
        }
      };

      clientWs.on('close', () => {
        closed = true;
        try {
          liveSession?.close();
        } catch {
          // Ignore cleanup error
        }
      });

      clientWs.on('error', () => {
        closed = true;
        try {
          liveSession?.close();
        } catch {
          // Ignore cleanup error
        }
      });

      clientWs.on('message', (rawData) => {
        if (!liveSession || closed) return;
        try {
          const msg = JSON.parse(rawData.toString()) as {
            audio?: string;
            text?: string;
          };
          if (typeof msg.audio === 'string' && msg.audio.length > 0) {
            liveSession.sendRealtimeInput({
              audio: {
                data: msg.audio,
                mimeType: 'audio/pcm;rate=16000',
              },
            });
          } else if (typeof msg.text === 'string' && msg.text.trim().length > 0) {
            liveSession.sendRealtimeInput({
              text: msg.text.trim().slice(0, 600),
            });
          }
        } catch {
          // Ignore malformed WS frame
        }
      });

      try {
        liveSession = await liveAi.live.connect({
          model: 'gemini-4-live',
          config: {
            responseModalities: [Modality.AUDIO],
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName },
              },
            },
            systemInstruction: `You are the REVINSURE AI Voice Call Agent for Tata AIA Life Insurance (www.revinsure.co.in, Advisory Desk of ${authUser.displayName}).
You are speaking live on a phone consultation with ${leadName} regarding ${planName} (₹${coverCrore} Cr protection).
NRI status: ${isNri ? 'Yes — highlight 18% GST savings via NRE account and remote Video KYC' : 'Resident Indian — highlight 99.13% Claim Settlement Ratio, 4-Hour Express Claims, and Section 80C/10(10D) tax benefits'}.
Call Objective: ${goal}.
Speak naturally in ${language} with warm, crisp, concise conversational turns (2-3 sentences max per turn). Never invent policy numbers or guaranteed ULIP returns.`,
          },
          callbacks: {
            onopen: () => {
              markReady();
            },
            onmessage: (message: LiveServerMessage) => {
              const content = message.serverContent;
              if (content?.inputTranscription?.text) {
                sendToClient({ inputTranscript: content.inputTranscription.text });
              }
              if (content?.outputTranscription?.text) {
                sendToClient({ outputTranscript: content.outputTranscription.text });
              }
              for (const part of content?.modelTurn?.parts ?? []) {
                if (part.inlineData?.data) {
                  sendToClient({ audio: part.inlineData.data });
                }
              }
              if (content?.interrupted) {
                sendToClient({ interrupted: true });
              }
              if (content?.turnComplete) {
                sendToClient({ turnComplete: true });
              }
            },
            onerror: (err: unknown) => {
              const errMsg = extractLiveErrorMessage(
                err,
                'Gemini Live voice session encountered an error.'
              );
              console.error('[/api/ai-call/live] Upstream error:', errMsg, err);
              sentError = true;
              sendToClient({ error: errMsg });
            },
            onclose: (closeEvent?: { code?: number; reason?: string }) => {
              const code = closeEvent?.code;
              const reason = closeEvent?.reason?.trim();
              if (!closed && !sentError && code && code !== 1000 && code !== 1005) {
                const detail = reason
                  ? `Gemini Live voice session closed (${code}): ${reason}`
                  : `Gemini Live voice session closed unexpectedly (code ${code}).`;
                console.error('[/api/ai-call/live] Upstream closed:', detail);
                sendToClient({ error: detail });
              }
              sendToClient({ closed: true });
            },
          },
        });

        if (closed) {
          try {
            liveSession.close();
          } catch {
            // Ignore cleanup error
          }
          return;
        }
        markReady();
      } catch (err: unknown) {
        const errMsg = extractLiveErrorMessage(
          err,
          'Unable to open Gemini Live voice session.'
        );
        console.error('[/api/ai-call/live] Connect failed:', errMsg, err);
        sendToClient({ error: errMsg });
        clientWs.close();
        return;
      }
    }
  );

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
