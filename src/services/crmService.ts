import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  ADMIN_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import { LeadTagColor } from '../utils/leadTags';

export type LeadStage =
  | 'new'
  | 'contacted'
  | 'kyc_medical'
  | 'quote_sent'
  | 'issued'
  | 'lost';

export type LeadPriority = 'high' | 'medium' | 'low';

export type LeadSource =
  | 'Hero Estimator'
  | 'Plan Explorer'
  | 'Calculator'
  | 'WhatsApp AI'
  | 'Manual Entry'
  | 'Header CTA'
  | 'Website Form'
  | 'Facebook Ads'
  | 'Instagram Ads'
  | 'Google Forms'
  | 'Referral';

export type LeadStatusLabel =
  | 'New'
  | 'Contacted'
  | 'Interested'
  | 'Follow-up'
  | 'Proposal'
  | 'Converted'
  | 'Not Interested';

export type FollowUpCadence = 'day_1' | 'day_3' | 'day_5' | 'day_7' | 'custom';

export type CustomerReplyStatus = 'awaiting' | 'replied' | 'opted_out';

export type ActivityType =
  | 'call'
  | 'whatsapp'
  | 'email'
  | 'note'
  | 'stage_change';

export type WhatsAppAutoStatus = 'idle' | 'scheduled' | 'sent';

export type TeamMemberRole = 'admin' | 'advisor' | 'staff';

export type CrmPortalRole = 'staff' | 'advisor' | 'admin';

export interface LeadRecord {
  id: string;
  fullName: string;
  phone: string;
  whatsappNumber?: string;
  email: string;
  age: number;
  planName: string;
  coverCrore: number;
  estimatedMonthly: number;
  isNri: boolean;
  source: LeadSource;
  stage: LeadStage;
  leadStatus?: LeadStatusLabel;
  priority: LeadPriority;
  assignedToUid: string;
  assignedToName: string;
  nextFollowUp?: string;
  lastFollowUpAt?: string;
  reminderEnabled?: boolean;
  reminderTime?: string;
  reminderNote?: string;
  whatsappAutoStatus?: WhatsAppAutoStatus;
  whatsappConsent?: boolean;
  referredBy?: string;
  followUpCadence?: FollowUpCadence;
  customerReplyStatus?: CustomerReplyStatus;
  campaignName?: string;
  notesSummary?: string;
  tagIds?: string[];
  createdByUid: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface LeadTagRecord {
  id: string;
  name: string;
  color: LeadTagColor;
  isTeamTag: boolean;
  createdByUid: string;
  createdByName: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface InboundLeadRecord {
  id: string;
  fullName: string;
  phone: string;
  email: string;
  age: number;
  planName: string;
  coverCrore: number;
  estimatedMonthly: number;
  isNri: boolean;
  source: LeadSource;
  campaignName?: string;
  notesSummary?: string;
  createdAt?: Timestamp | null;
}

export interface MetaQueuedLead {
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

export interface LeadActivityRecord {
  id: string;
  leadId: string;
  activityType: ActivityType;
  summary: string;
  outcome?: string;
  authorUid: string;
  authorName: string;
  createdAt?: Timestamp | null;
}

export interface AdvisorProfileRecord {
  id: string;
  uid: string;
  email: string;
  displayName: string;
  role: TeamMemberRole;
  active: boolean;
  territory?: string;
  phone?: string;
  designation?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface TeamInviteRecord {
  id: string;
  email: string;
  displayName: string;
  role: TeamMemberRole;
  active: boolean;
  territory?: string;
  phone?: string;
  designation?: string;
  invitedByUid: string;
  invitedByName: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

const PHONE_REGEX = /^[+0-9\s\-()]{8,20}$/;
const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

function sanitizeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export const IST_TIMEZONE = 'Asia/Kolkata';

export function parseTimestampToDate(
  input?: Date | string | number | { toDate?: () => Date } | null
): Date | null {
  if (!input) return null;
  if (input instanceof Date) {
    return Number.isNaN(input.getTime()) ? null : input;
  }
  if (
    typeof input === 'object' &&
    typeof input.toDate === 'function'
  ) {
    const dt = input.toDate();
    return dt instanceof Date && !Number.isNaN(dt.getTime()) ? dt : null;
  }
  if (typeof input === 'string' || typeof input === 'number') {
    const dt = new Date(input);
    return Number.isNaN(dt.getTime()) ? null : dt;
  }
  return null;
}

export function formatIstDateInput(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const year = parts.find((p) => p.type === 'year')?.value || '2026';
  const month = parts.find((p) => p.type === 'month')?.value || '01';
  const day = parts.find((p) => p.type === 'day')?.value || '01';
  return `${year}-${month}-${day}`;
}

export function getTodayDateInput(): string {
  return formatIstDateInput(new Date());
}

export function addDaysToDateInput(days: number): string {
  const todayIst = getTodayDateInput();
  const base = new Date(`${todayIst}T12:00:00+05:30`);
  base.setUTCDate(base.getUTCDate() + days);
  return formatIstDateInput(base);
}

export function getIstTimeInput(
  input?: Date | string | number | { toDate?: () => Date } | null,
  addMinutes = 0
): string {
  const base = parseTimestampToDate(input) || new Date();
  const target = addMinutes
    ? new Date(base.getTime() + addMinutes * 60_000)
    : base;
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: IST_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(target);
  const hour = (parts.find((p) => p.type === 'hour')?.value || '00').replace(
    '24',
    '00'
  );
  const minute = parts.find((p) => p.type === 'minute')?.value || '00';
  return `${hour}:${minute}`;
}

export function getIstDateTimeInput(
  input?: Date | string | number | { toDate?: () => Date } | null,
  addMinutes = 0
): { date: string; time: string } {
  const base = parseTimestampToDate(input) || new Date();
  const target = addMinutes
    ? new Date(base.getTime() + addMinutes * 60_000)
    : base;
  return {
    date: formatIstDateInput(target),
    time: getIstTimeInput(target),
  };
}

export function formatIstTimeDisplay(timeStr?: string | null): string {
  const raw = (timeStr || '').trim();
  if (!raw) return '—';
  const match = raw.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return raw;
  const hour24 = Number(match[1]);
  const minute = match[2];
  if (Number.isNaN(hour24) || hour24 < 0 || hour24 > 23) return raw;
  const period = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${String(hour12).padStart(2, '0')}:${minute} ${period} IST`;
}

export function formatIstTimestamp(
  input?: Date | string | number | { toDate?: () => Date } | null,
  includeTime = true
): string {
  const dt = parseTimestampToDate(input);
  if (!dt) return 'Just now';
  if (!includeTime) {
    return dt.toLocaleDateString('en-IN', {
      timeZone: IST_TIMEZONE,
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }
  const formatted = dt.toLocaleString('en-IN', {
    timeZone: IST_TIMEZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  return `${formatted} IST`;
}

export function isBootstrapAdminEmail(email?: string | null): boolean {
  return Boolean(email && email.toLowerCase() === ADMIN_EMAIL.toLowerCase());
}

export function isUserAdmin(
  user: User | null,
  advisorProfile?: AdvisorProfileRecord | null
): boolean {
  if (!user || !user.emailVerified) return false;
  if (isBootstrapAdminEmail(user.email)) return true;
  return Boolean(advisorProfile?.active && advisorProfile?.role === 'admin');
}

export async function checkUserIsActiveCrmMember(
  user: User | null
): Promise<boolean> {
  if (!user || !user.emailVerified) return false;
  if (isBootstrapAdminEmail(user.email)) return true;
  try {
    const snap = await getDoc(doc(db, 'advisors', user.uid));
    if (!snap.exists()) return false;
    const data = snap.data() as { active?: boolean };
    return Boolean(data?.active);
  } catch {
    return false;
  }
}

export async function ensureAdvisorProfile(
  user: User,
  preferredRole: 'staff' | 'advisor' = 'advisor'
): Promise<AdvisorProfileRecord | null> {
  if (!user.emailVerified || !user.email) return null;
  const path = `advisors/${user.uid}`;
  const ref = doc(db, 'advisors', user.uid);
  const emailLower = user.email.trim().toLowerCase();

  let activeInvite: TeamInviteRecord | null = null;
  try {
    const inviteSnap = await getDoc(doc(db, 'team_invites', emailLower));
    if (inviteSnap.exists()) {
      const data = inviteSnap.data() as Omit<TeamInviteRecord, 'id'>;
      if (data.active) {
        activeInvite = { id: inviteSnap.id, ...data };
      }
    }
  } catch {
    // Invite lookup is optional; non-invited users fall back to pending approval.
  }

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const current = {
        id: snap.id,
        ...(snap.data() as Omit<AdvisorProfileRecord, 'id'>),
      };

      // Auto-claim pre-authorized invite if advisor was previously pending
      if (activeInvite && (!current.active || current.role !== activeInvite.role)) {
        const claimPatch: Record<string, unknown> = {
          active: true,
          role: activeInvite.role,
          displayName: (activeInvite.displayName || current.displayName).slice(0, 100),
          updatedAt: serverTimestamp(),
        };
        if (activeInvite.territory?.trim()) {
          claimPatch.territory = activeInvite.territory.trim().slice(0, 80);
        }
        if (activeInvite.phone?.trim()) {
          claimPatch.phone = activeInvite.phone.trim().slice(0, 20);
        }
        if (activeInvite.designation?.trim()) {
          claimPatch.designation = activeInvite.designation.trim().slice(0, 80);
        }
        await updateDoc(ref, claimPatch);
        const refreshed = await getDoc(ref);
        if (refreshed.exists()) {
          return {
            id: refreshed.id,
            ...(refreshed.data() as Omit<AdvisorProfileRecord, 'id'>),
          };
        }
      }
      return current;
    }

    const isBootstrapAdmin = isBootstrapAdminEmail(user.email);
    const fallbackRole: 'staff' | 'advisor' =
      preferredRole === 'staff' ? 'staff' : 'advisor';
    const displayName = (
      activeInvite?.displayName ||
      user.displayName ||
      user.email.split('@')[0] ||
      (fallbackRole === 'staff' ? 'Staff' : 'Advisor')
    )
      .trim()
      .slice(0, 100);

    const payload: Record<string, unknown> = {
      uid: user.uid,
      email: user.email.trim().slice(0, 120),
      displayName,
      role: isBootstrapAdmin
        ? ('admin' as const)
        : activeInvite?.role || fallbackRole,
      active: isBootstrapAdmin || Boolean(activeInvite?.active),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (activeInvite?.territory?.trim()) {
      payload.territory = activeInvite.territory.trim().slice(0, 80);
    }
    if (activeInvite?.phone?.trim()) {
      payload.phone = activeInvite.phone.trim().slice(0, 20);
    }
    if (activeInvite?.designation?.trim()) {
      payload.designation = activeInvite.designation.trim().slice(0, 80);
    }

    await setDoc(ref, payload);
    const createdSnap = await getDoc(ref);
    if (createdSnap.exists()) {
      return {
        id: createdSnap.id,
        ...(createdSnap.data() as Omit<AdvisorProfileRecord, 'id'>),
      };
    }
    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeToLeads(
  user: User,
  admin: boolean,
  activeAdvisor: boolean,
  onData: (leads: LeadRecord[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = 'leads';
  const leadsCol = collection(db, path);
  const canListAll = isBootstrapAdminEmail(user.email);
  const q = canListAll
    ? query(leadsCol, orderBy('updatedAt', 'desc'))
    : activeAdvisor || admin
      ? query(leadsCol, where('assignedToUid', '==', user.uid))
      : query(leadsCol, where('createdByUid', '==', user.uid));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: LeadRecord[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<LeadRecord, 'id'>),
      }));
      items.sort((a, b) => {
        const ta = a.updatedAt?.toMillis?.() ?? 0;
        const tb = b.updatedAt?.toMillis?.() ?? 0;
        return tb - ta;
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export interface CreateLeadInput {
  fullName: string;
  phone: string;
  whatsappNumber?: string;
  email: string;
  age: number;
  planName: string;
  coverCrore: number;
  estimatedMonthly: number;
  isNri: boolean;
  source: LeadSource;
  priority?: LeadPriority;
  stage?: LeadStage;
  leadStatus?: LeadStatusLabel;
  nextFollowUp?: string;
  lastFollowUpAt?: string;
  reminderEnabled?: boolean;
  reminderTime?: string;
  reminderNote?: string;
  whatsappAutoStatus?: WhatsAppAutoStatus;
  whatsappConsent?: boolean;
  referredBy?: string;
  followUpCadence?: FollowUpCadence;
  customerReplyStatus?: CustomerReplyStatus;
  campaignName?: string;
  notesSummary?: string;
  tagIds?: string[];
  assignedToUid?: string;
  assignedToName?: string;
  customId?: string;
}

export function findDuplicateLeads(
  leads: LeadRecord[],
  phone: string,
  email: string,
  excludeId?: string
): LeadRecord[] {
  const normPhone = phone.replace(/\D/g, '').slice(-10);
  const normEmail = email.trim().toLowerCase();
  if (!normPhone && !normEmail) return [];

  return leads.filter((lead) => {
    if (excludeId && lead.id === excludeId) return false;
    const leadPhone = (lead.phone || '').replace(/\D/g, '').slice(-10);
    const leadEmail = (lead.email || '').trim().toLowerCase();
    const phoneMatch = normPhone.length >= 8 && leadPhone === normPhone;
    const emailMatch = normEmail.length >= 5 && leadEmail === normEmail;
    return phoneMatch || emailMatch;
  });
}

export interface DuplicateLeadGroup {
  key: string;
  keeper: LeadRecord;
  duplicates: LeadRecord[];
}

const STAGE_KEEP_RANK: Record<LeadStage, number> = {
  issued: 5,
  quote_sent: 4,
  kyc_medical: 3,
  contacted: 2,
  new: 1,
  lost: 0,
};

const PRIORITY_KEEP_RANK: Record<LeadPriority, number> = {
  high: 3,
  medium: 2,
  low: 1,
};

export function groupDuplicateLeads(leads: LeadRecord[]): DuplicateLeadGroup[] {
  if (leads.length < 2) return [];

  const parent = leads.map((_, idx) => idx);
  const find = (i: number): number => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]];
      i = parent[i];
    }
    return i;
  };
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };

  const byPhone = new Map<string, number>();
  const byEmail = new Map<string, number>();

  leads.forEach((lead, idx) => {
    const normPhone = (lead.phone || '').replace(/\D/g, '').slice(-10);
    if (normPhone.length >= 8) {
      const prev = byPhone.get(normPhone);
      if (prev !== undefined) {
        union(prev, idx);
      } else {
        byPhone.set(normPhone, idx);
      }
    }
    const normEmail = (lead.email || '').trim().toLowerCase();
    if (normEmail.length >= 5 && normEmail.includes('@')) {
      const prev = byEmail.get(normEmail);
      if (prev !== undefined) {
        union(prev, idx);
      } else {
        byEmail.set(normEmail, idx);
      }
    }
  });

  const clusters = new Map<number, LeadRecord[]>();
  leads.forEach((lead, idx) => {
    const root = find(idx);
    const arr = clusters.get(root) || [];
    arr.push(lead);
    clusters.set(root, arr);
  });

  const groups: DuplicateLeadGroup[] = [];
  for (const [, cluster] of clusters.entries()) {
    if (cluster.length < 2) continue;
    const sorted = [...cluster].sort((a, b) => {
      const stageDiff =
        (STAGE_KEEP_RANK[b.stage] ?? 0) - (STAGE_KEEP_RANK[a.stage] ?? 0);
      if (stageDiff !== 0) return stageDiff;
      const prioDiff =
        (PRIORITY_KEEP_RANK[b.priority || 'medium'] ?? 0) -
        (PRIORITY_KEEP_RANK[a.priority || 'medium'] ?? 0);
      if (prioDiff !== 0) return prioDiff;
      const tagDiff = (b.tagIds?.length ?? 0) - (a.tagIds?.length ?? 0);
      if (tagDiff !== 0) return tagDiff;
      const tb = b.updatedAt?.toMillis?.() ?? b.createdAt?.toMillis?.() ?? 0;
      const ta = a.updatedAt?.toMillis?.() ?? a.createdAt?.toMillis?.() ?? 0;
      return tb - ta;
    });
    const [keeper, ...duplicates] = sorted;
    groups.push({
      key: keeper.id,
      keeper,
      duplicates,
    });
  }

  return groups;
}

export async function createLeadRecord(
  user: User,
  input: CreateLeadInput
): Promise<string> {
  const customClean = input.customId
    ? input.customId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128)
    : '';
  const leadId = customClean.length >= 1 ? customClean : sanitizeId('lead');
  const path = `leads/${leadId}`;

  const cleanName = input.fullName.trim().slice(0, 100);
  const cleanPhone = input.phone.trim().slice(0, 20);
  const cleanEmail = input.email.trim().slice(0, 120);
  const cleanPlan = input.planName.trim().slice(0, 100);

  if (cleanName.length < 2) {
    throw new Error('Full name must be at least 2 characters.');
  }
  if (!PHONE_REGEX.test(cleanPhone)) {
    throw new Error('Phone number must be 8–20 digits/characters.');
  }
  if (cleanEmail.length < 5 || !cleanEmail.includes('@')) {
    throw new Error('Valid email address is required.');
  }

  const safeAge = Math.min(85, Math.max(18, Math.round(input.age || 30)));
  const safeCover = Math.min(100, Math.max(0.1, Number(input.coverCrore || 1)));
  const safeMonthly = Math.min(
    10000000,
    Math.max(100, Math.round(input.estimatedMonthly || 488))
  );

  const assignedUid = (input.assignedToUid || user.uid).trim().slice(0, 128);
  const assignedName = (
    input.assignedToName ||
    user.displayName ||
    user.email?.split('@')[0] ||
    'Advisor'
  )
    .trim()
    .slice(0, 100);

  const stageToDefaultStatus: Record<LeadStage, LeadStatusLabel> = {
    new: 'New',
    contacted: 'Contacted',
    kyc_medical: 'Follow-up',
    quote_sent: 'Proposal',
    issued: 'Converted',
    lost: 'Not Interested',
  };

  const resolvedStage: LeadStage = input.stage || 'new';

  const payload: Record<string, unknown> = {
    fullName: cleanName,
    phone: cleanPhone,
    email: cleanEmail,
    age: safeAge,
    planName: cleanPlan,
    coverCrore: safeCover,
    estimatedMonthly: safeMonthly,
    isNri: Boolean(input.isNri),
    source: input.source,
    stage: resolvedStage,
    leadStatus: input.leadStatus || stageToDefaultStatus[resolvedStage],
    priority: input.priority || 'medium',
    assignedToUid: assignedUid,
    assignedToName: assignedName,
    whatsappAutoStatus: input.whatsappAutoStatus || 'idle',
    whatsappConsent: input.whatsappConsent ?? true,
    followUpCadence: input.followUpCadence || 'day_1',
    customerReplyStatus: input.customerReplyStatus || 'awaiting',
    createdByUid: user.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.whatsappNumber?.trim()) {
    payload.whatsappNumber = input.whatsappNumber.trim().slice(0, 20);
  }
  if (input.referredBy?.trim()) {
    payload.referredBy = input.referredBy.trim().slice(0, 100);
  }
  if (input.nextFollowUp?.trim()) {
    payload.nextFollowUp = input.nextFollowUp.trim().slice(0, 40);
  }
  if (input.lastFollowUpAt?.trim()) {
    payload.lastFollowUpAt = input.lastFollowUpAt.trim().slice(0, 40);
  }
  if (input.reminderEnabled !== undefined) {
    payload.reminderEnabled = Boolean(input.reminderEnabled);
  }
  if (input.reminderTime?.trim()) {
    payload.reminderTime = input.reminderTime.trim().slice(0, 40);
  }
  if (input.reminderNote?.trim()) {
    payload.reminderNote = input.reminderNote.trim().slice(0, 200);
  }
  if (input.campaignName?.trim()) {
    payload.campaignName = input.campaignName.trim().slice(0, 140);
  }
  if (input.notesSummary?.trim()) {
    payload.notesSummary = input.notesSummary.trim().slice(0, 500);
  }
  if (Array.isArray(input.tagIds) && input.tagIds.length > 0) {
    const cleanTags = Array.from(
      new Set(
        input.tagIds
          .map((t) => String(t).trim().slice(0, 128))
          .filter((t) => t.length > 0)
      )
    ).slice(0, 10);
    if (cleanTags.length > 0) {
      payload.tagIds = cleanTags;
    }
  }

  try {
    await setDoc(doc(db, 'leads', leadId), payload);
    return leadId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

const inFlightLeadSyncTokens = new Set<string>();
const recentlySyncedLeadTokens = new Map<string, number>();

function buildLeadSyncTokens(input: {
  sourceKey?: string;
  quoteRef?: string;
  phone?: string;
  email?: string;
  planName?: string;
}): string[] {
  const tokens: string[] = [];
  if (input.sourceKey) tokens.push(`src:${input.sourceKey}`);
  if (input.quoteRef) tokens.push(`ref:${input.quoteRef.toUpperCase()}`);
  const normPhone = (input.phone || '').replace(/\D/g, '').slice(-10);
  const normPlan = (input.planName || '').trim().toLowerCase();
  if (normPhone.length >= 8) {
    tokens.push(`phone:${normPhone}:${normPlan}`);
  }
  const normEmail = (input.email || '').trim().toLowerCase();
  if (normEmail.length >= 5 && normEmail.includes('@')) {
    tokens.push(`email:${normEmail}:${normPlan}`);
  }
  return tokens;
}

function isTokenRecentlyHandled(tokens: string[], ttlMs = 30000): boolean {
  const now = Date.now();
  for (const token of tokens) {
    if (inFlightLeadSyncTokens.has(token)) return true;
    const ts = recentlySyncedLeadTokens.get(token);
    if (ts && now - ts < ttlMs) return true;
  }
  return false;
}

function markTokensInFlight(tokens: string[]) {
  for (const token of tokens) {
    inFlightLeadSyncTokens.add(token);
  }
}

function releaseTokens(tokens: string[], succeeded: boolean) {
  const now = Date.now();
  for (const token of tokens) {
    inFlightLeadSyncTokens.delete(token);
    if (succeeded) {
      recentlySyncedLeadTokens.set(token, now);
    }
  }
}

export async function upsertOrCreateLeadRecord(
  user: User,
  existingLeads: LeadRecord[],
  input: CreateLeadInput & {
    quoteRef?: string;
    activitySummary?: string;
    activityOutcome?: string;
    activityType?: ActivityType;
  },
  options?: {
    isAdmin?: boolean;
    customId?: string;
    skipActivityIfSameRef?: boolean;
  }
): Promise<{ leadId: string; deduplicated: boolean; leadSnapshot?: LeadRecord }> {
  const quoteRefMatch =
    input.quoteRef ||
    input.notesSummary?.match(/\b(?:REV|TAIA)-\d{6}\b/i)?.[0];

  const existingByRef = quoteRefMatch
    ? existingLeads.find((l) => l.notesSummary?.includes(quoteRefMatch))
    : undefined;
  const existingMatch =
    existingByRef ||
    findDuplicateLeads(existingLeads, input.phone, input.email)[0];

  if (existingMatch) {
    const sameRefAlreadyLogged = Boolean(
      quoteRefMatch && existingMatch.notesSummary?.includes(quoteRefMatch)
    );
    const canUpdateExisting =
      Boolean(options?.isAdmin || isBootstrapAdminEmail(user.email)) ||
      (existingMatch.assignedToUid === user.uid &&
        existingMatch.stage !== 'issued' &&
        existingMatch.stage !== 'lost');

    if (!sameRefAlreadyLogged && canUpdateExisting) {
      const mergedNoteParts = [
        existingMatch.notesSummary?.trim(),
        input.notesSummary?.trim(),
      ].filter((part): part is string => Boolean(part));
      const mergedNotes = mergedNoteParts
        .join(' | ')
        .slice(-500);

      try {
        await updateLeadRecord(
          user,
          existingMatch,
          {
            planName: input.planName || existingMatch.planName,
            coverCrore: input.coverCrore || existingMatch.coverCrore,
            estimatedMonthly:
              input.estimatedMonthly || existingMatch.estimatedMonthly,
            notesSummary: mergedNotes,
          },
          Boolean(options?.isAdmin || isBootstrapAdminEmail(user.email))
        );
        await addLeadActivity(user, existingMatch.id, {
          activityType: input.activityType || 'note',
          summary:
            input.activitySummary ||
            `Repeat ${input.source} inquiry merged (${input.planName}, ₹${input.coverCrore} Cr).`,
          outcome: input.activityOutcome || `${input.source} (Merged)`,
        });
      } catch {
        // Non-blocking enrichment on existing lead
      }
    }
    return { leadId: existingMatch.id, deduplicated: true };
  }

  const leadId = await createLeadRecord(user, {
    ...input,
    customId: options?.customId,
  });

  if (input.activitySummary) {
    await addLeadActivity(user, leadId, {
      activityType: input.activityType || 'note',
      summary: input.activitySummary,
      outcome: input.activityOutcome || input.source,
    });
  }

  return {
    leadId,
    deduplicated: false,
    leadSnapshot: {
      id: leadId,
      fullName: input.fullName,
      phone: input.phone,
      email: input.email,
      age: input.age,
      planName: input.planName,
      coverCrore: input.coverCrore,
      estimatedMonthly: input.estimatedMonthly,
      isNri: input.isNri,
      source: input.source,
      stage: input.stage || 'new',
      priority: input.priority || 'medium',
      assignedToUid: input.assignedToUid || user.uid,
      assignedToName:
        input.assignedToName ||
        user.displayName ||
        user.email?.split('@')[0] ||
        'Advisor',
      notesSummary: input.notesSummary,
      createdByUid: user.uid,
    },
  };
}

export async function submitCrmMemberQuoteLead(
  user: User,
  input: CreateLeadInput & {
    quoteRef?: string;
    activitySummary?: string;
    activityOutcome?: string;
  },
  isAdmin = false
): Promise<{ leadId: string; deduplicated: boolean }> {
  let existingLeads: LeadRecord[] = [];
  try {
    const col = collection(db, 'leads');
    const q = isBootstrapAdminEmail(user.email)
      ? query(col)
      : query(col, where('assignedToUid', '==', user.uid));
    const snap = await getDocs(q);
    existingLeads = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<LeadRecord, 'id'>),
    }));
  } catch {
    existingLeads = [];
  }

  const result = await upsertOrCreateLeadRecord(user, existingLeads, input, {
    isAdmin: isAdmin || isBootstrapAdminEmail(user.email),
    customId: input.quoteRef ? `lead_${input.quoteRef}` : undefined,
  });
  return { leadId: result.leadId, deduplicated: result.deduplicated };
}

const INBOUND_LEAD_ALLOWED_SOURCES = new Set<LeadSource>([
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

export async function submitPublicInboundLead(input: {
  fullName: string;
  phone: string;
  email: string;
  age: number;
  planName: string;
  coverCrore: number;
  estimatedMonthly: number;
  isNri: boolean;
  source: LeadSource;
  quoteRef?: string;
  campaignName?: string;
  notesSummary?: string;
}): Promise<string> {
  const inboundId = sanitizeId('inb');
  const path = `inbound_leads/${inboundId}`;

  const cleanName = input.fullName.trim().slice(0, 100);
  const cleanPhone = input.phone
    .trim()
    .replace(/[^\d+\s\-()]/g, '')
    .slice(0, 20);
  const cleanEmail = input.email.trim().slice(0, 120);
  const cleanPlan = input.planName.trim().slice(0, 100);

  if (cleanName.length < 2) {
    throw new Error('Full name must be at least 2 characters.');
  }
  if (!PHONE_REGEX.test(cleanPhone)) {
    throw new Error('Phone number must be 8–20 digits/characters.');
  }
  if (cleanEmail.length < 5 || !cleanEmail.includes('@')) {
    throw new Error('Valid email address is required.');
  }

  const safeAge = Math.min(85, Math.max(18, Math.round(input.age || 30)));
  const safeCover = Math.min(100, Math.max(0.1, Number(input.coverCrore || 1)));
  const safeMonthly = Math.min(
    10000000,
    Math.max(100, Math.round(input.estimatedMonthly || 488))
  );
  const safeSource: LeadSource = INBOUND_LEAD_ALLOWED_SOURCES.has(input.source)
    ? input.source
    : 'Website Form';

  const payload: Record<string, unknown> = {
    fullName: cleanName,
    phone: cleanPhone,
    email: cleanEmail,
    age: safeAge,
    planName: cleanPlan,
    coverCrore: safeCover,
    estimatedMonthly: safeMonthly,
    isNri: Boolean(input.isNri),
    source: safeSource,
    createdAt: serverTimestamp(),
  };

  if (input.campaignName?.trim()) {
    payload.campaignName = input.campaignName.trim().slice(0, 140);
  }
  if (input.notesSummary?.trim()) {
    payload.notesSummary = input.notesSummary.trim().slice(0, 500);
  }

  let firestoreOk = false;
  let firestoreError: unknown = null;
  try {
    await setDoc(doc(db, 'inbound_leads', inboundId), payload);
    firestoreOk = true;
  } catch (error) {
    firestoreError = error;
  }

  let serverOk = false;
  try {
    const resp = await fetch('/api/public/quote-leads', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: inboundId,
        quoteRef: input.quoteRef,
        fullName: cleanName,
        phone: cleanPhone,
        email: cleanEmail,
        age: safeAge,
        planName: cleanPlan,
        coverCrore: safeCover,
        estimatedMonthly: safeMonthly,
        isNri: Boolean(input.isNri),
        source: safeSource,
        campaignName: input.campaignName?.trim().slice(0, 140),
        notesSummary: input.notesSummary?.trim().slice(0, 500),
      }),
    });
    serverOk = resp.ok;
  } catch {
    serverOk = false;
  }

  if (firestoreOk || serverOk) {
    return inboundId;
  }

  if (firestoreError) {
    handleFirestoreError(firestoreError, OperationType.CREATE, path);
  }
  throw new Error('Unable to submit quote to Advisor CRM right now.');
}

export async function updateLeadRecord(
  user: User,
  lead: LeadRecord,
  patch: Partial<{
    fullName: string;
    phone: string;
    whatsappNumber: string;
    email: string;
    age: number;
    planName: string;
    coverCrore: number;
    estimatedMonthly: number;
    isNri: boolean;
    source: LeadSource;
    stage: LeadStage;
    leadStatus: LeadStatusLabel;
    priority: LeadPriority;
    nextFollowUp: string;
    lastFollowUpAt: string;
    reminderEnabled: boolean;
    reminderTime: string;
    reminderNote: string;
    whatsappAutoStatus: WhatsAppAutoStatus;
    whatsappConsent: boolean;
    referredBy: string;
    followUpCadence: FollowUpCadence;
    customerReplyStatus: CustomerReplyStatus;
    notesSummary: string;
    tagIds: string[];
    assignedToUid: string;
    assignedToName: string;
  }>,
  admin: boolean
): Promise<void> {
  const path = `leads/${lead.id}`;
  const updateData: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (patch.fullName !== undefined) {
    const cleanName = patch.fullName.trim().slice(0, 100);
    if (cleanName.length < 2) throw new Error('Full name must be at least 2 characters.');
    updateData.fullName = cleanName;
  }
  if (patch.phone !== undefined) {
    const cleanPhone = patch.phone.trim().slice(0, 20);
    if (!PHONE_REGEX.test(cleanPhone)) {
      throw new Error('Phone number must be 8–20 digits/characters.');
    }
    updateData.phone = cleanPhone;
  }
  if (patch.whatsappNumber !== undefined) {
    updateData.whatsappNumber = patch.whatsappNumber.trim().slice(0, 20);
  }
  if (patch.email !== undefined) {
    const cleanEmail = patch.email.trim().slice(0, 120);
    if (cleanEmail.length < 5 || !cleanEmail.includes('@')) {
      throw new Error('Valid email address is required.');
    }
    updateData.email = cleanEmail;
  }
  if (patch.age !== undefined) {
    updateData.age = Math.min(85, Math.max(18, Math.round(Number(patch.age) || 30)));
  }
  if (patch.planName !== undefined) {
    const cleanPlan = patch.planName.trim().slice(0, 100);
    if (cleanPlan.length >= 2) updateData.planName = cleanPlan;
  }
  if (patch.coverCrore !== undefined) {
    updateData.coverCrore = Math.min(100, Math.max(0.1, Number(patch.coverCrore) || 1));
  }
  if (patch.estimatedMonthly !== undefined) {
    updateData.estimatedMonthly = Math.min(
      10000000,
      Math.max(100, Math.round(Number(patch.estimatedMonthly) || 488))
    );
  }
  if (patch.isNri !== undefined) updateData.isNri = Boolean(patch.isNri);
  if (patch.source !== undefined) updateData.source = patch.source;
  if (patch.stage !== undefined) updateData.stage = patch.stage;
  if (patch.leadStatus !== undefined) updateData.leadStatus = patch.leadStatus;
  if (patch.priority !== undefined) updateData.priority = patch.priority;
  if (patch.nextFollowUp !== undefined) {
    updateData.nextFollowUp = patch.nextFollowUp.trim().slice(0, 40);
  }
  if (patch.lastFollowUpAt !== undefined) {
    updateData.lastFollowUpAt = patch.lastFollowUpAt.trim().slice(0, 40);
  }
  if (patch.reminderEnabled !== undefined) {
    updateData.reminderEnabled = Boolean(patch.reminderEnabled);
  }
  if (patch.reminderTime !== undefined) {
    updateData.reminderTime = patch.reminderTime.trim().slice(0, 40);
  }
  if (patch.reminderNote !== undefined) {
    updateData.reminderNote = patch.reminderNote.trim().slice(0, 200);
  }
  if (patch.whatsappAutoStatus !== undefined) {
    updateData.whatsappAutoStatus = patch.whatsappAutoStatus;
  }
  if (patch.whatsappConsent !== undefined) {
    updateData.whatsappConsent = Boolean(patch.whatsappConsent);
  }
  if (patch.referredBy !== undefined) {
    updateData.referredBy = patch.referredBy.trim().slice(0, 100);
  }
  if (patch.followUpCadence !== undefined) {
    updateData.followUpCadence = patch.followUpCadence;
  }
  if (patch.customerReplyStatus !== undefined) {
    updateData.customerReplyStatus = patch.customerReplyStatus;
  }
  if (patch.notesSummary !== undefined) {
    updateData.notesSummary = patch.notesSummary.trim().slice(0, 500);
  }
  if (patch.tagIds !== undefined) {
    updateData.tagIds = Array.from(
      new Set(
        patch.tagIds
          .map((t) => String(t).trim().slice(0, 128))
          .filter((t) => t.length > 0)
      )
    ).slice(0, 10);
  }
  if (admin && patch.assignedToUid && patch.assignedToName) {
    updateData.assignedToUid = patch.assignedToUid.trim().slice(0, 128);
    updateData.assignedToName = patch.assignedToName.trim().slice(0, 100);
  }

  try {
    await updateDoc(doc(db, 'leads', lead.id), updateData);
    if (patch.stage && patch.stage !== lead.stage) {
      await addLeadActivity(user, lead.id, {
        activityType: 'stage_change',
        summary: `Moved pipeline stage from "${lead.stage}" to "${patch.stage}".`,
        outcome: patch.stage,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function completeFollowUpAndScheduleNext(
  user: User,
  lead: LeadRecord,
  input: {
    summary: string;
    activityType: ActivityType;
    nextFollowUp: string;
    reminderEnabled: boolean;
    reminderTime?: string;
    reminderNote?: string;
    followUpCadence?: FollowUpCadence;
  },
  admin: boolean
): Promise<void> {
  const today = getTodayDateInput();
  await updateLeadRecord(
    user,
    lead,
    {
      lastFollowUpAt: today,
      nextFollowUp: input.nextFollowUp.trim().slice(0, 40),
      reminderEnabled: input.reminderEnabled,
      reminderTime: (input.reminderTime || getIstTimeInput()).trim().slice(0, 40),
      reminderNote: (input.reminderNote || '').trim().slice(0, 200),
      ...(input.followUpCadence ? { followUpCadence: input.followUpCadence } : {}),
    },
    admin
  );

  await addLeadActivity(user, lead.id, {
    activityType: input.activityType,
    summary: input.summary,
    outcome: input.nextFollowUp ? `Next: ${input.nextFollowUp}` : 'Completed',
  });
}

export async function recordAutomatedWhatsApp(
  user: User,
  lead: LeadRecord,
  input: {
    message: string;
    nextFollowUp?: string;
    reminderEnabled?: boolean;
    reminderTime?: string;
    reminderNote?: string;
  },
  admin: boolean
): Promise<void> {
  const today = getTodayDateInput();
  const patch: Partial<{
    whatsappAutoStatus: WhatsAppAutoStatus;
    lastFollowUpAt: string;
    nextFollowUp: string;
    reminderEnabled: boolean;
    reminderTime: string;
    reminderNote: string;
    stage: LeadStage;
  }> = {
    whatsappAutoStatus: 'sent',
    lastFollowUpAt: today,
  };

  if (lead.stage === 'new') {
    patch.stage = 'contacted';
  }
  if (input.nextFollowUp?.trim()) {
    patch.nextFollowUp = input.nextFollowUp.trim().slice(0, 40);
  }
  if (input.reminderEnabled !== undefined) {
    patch.reminderEnabled = input.reminderEnabled;
  }
  if (input.reminderTime?.trim()) {
    patch.reminderTime = input.reminderTime.trim().slice(0, 40);
  }
  if (input.reminderNote !== undefined) {
    patch.reminderNote = input.reminderNote.trim().slice(0, 200);
  }

  await updateLeadRecord(user, lead, patch, admin);
  await addLeadActivity(user, lead.id, {
    activityType: 'whatsapp',
    summary: `WhatsApp sent: ${input.message.trim().slice(0, 560)}`,
    outcome: input.nextFollowUp ? `Next follow-up: ${input.nextFollowUp}` : 'Sent',
  });
}

export async function generateAiWhatsAppDraft(
  lead: LeadRecord,
  templateContext: string
): Promise<string> {
  const prompt = `Lead Name: ${lead.fullName}
Plan: ${lead.planName}
Cover: ₹${lead.coverCrore} Cr
Estimated Monthly Premium: ₹${lead.estimatedMonthly}
Stage: ${lead.stage}
NRI Status: ${lead.isNri ? 'Yes (NRI eligible for 18% NRE GST waiver)' : 'Resident Indian'}
Next Follow-Up: ${lead.nextFollowUp || 'Flexible'}
Advisor Notes: ${lead.notesSummary || 'None'}
Template Intent: ${templateContext}

Write a personalized ready-to-send WhatsApp message for this prospect.`;

  const res = await fetch('/api/auto-reply', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: prompt,
      purpose: 'crm_draft',
    }),
  });

  const data = (await res.json()) as { reply?: string; error?: string };
  if (!res.ok || !data.reply) {
    throw new Error(data.error || 'Unable to draft WhatsApp message with AI.');
  }
  return data.reply.trim();
}

export interface WhatsAppApiStatus {
  configured: boolean;
  mode: 'cloud_api' | 'wa_web_handoff';
  graphApiVersion: string;
  phoneNumberIdMasked: string;
  businessAccountIdMasked: string;
  webhookUrl: string;
  hasCustomVerifyToken?: boolean;
  verifiedDisplayPhone?: string;
  verifiedName?: string;
  verificationError?: string;
  sameAsWabaWarning?: boolean;
}

export async function fetchWhatsAppApiStatus(
  user: User,
  verifyWithMeta = false
): Promise<WhatsAppApiStatus> {
  const token = await user.getIdToken();
  const res = await fetch(
    `/api/whatsapp/status${verifyWithMeta ? '?verify=1' : ''}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }
  );
  const data = (await res.json()) as Partial<WhatsAppApiStatus> & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Unable to check WhatsApp Business API status.');
  }
  return {
    configured: Boolean(data.configured),
    mode: data.mode === 'cloud_api' ? 'cloud_api' : 'wa_web_handoff',
    graphApiVersion: data.graphApiVersion || 'v20.0',
    phoneNumberIdMasked: data.phoneNumberIdMasked || '',
    businessAccountIdMasked: data.businessAccountIdMasked || '',
    webhookUrl: data.webhookUrl || '/api/webhooks/whatsapp',
    hasCustomVerifyToken: Boolean(data.hasCustomVerifyToken),
    verifiedDisplayPhone: data.verifiedDisplayPhone || '',
    verifiedName: data.verifiedName || '',
    verificationError: data.verificationError || '',
    sameAsWabaWarning: Boolean(data.sameAsWabaWarning),
  };
}

export async function dispatchWhatsAppBusinessMessage(
  user: User,
  payload: {
    to: string;
    message: string;
    templateName?: string;
    templateApproved: boolean;
    consentVerified: boolean;
    dispatchKind: 'template' | 'session_chat';
  }
): Promise<{
  ok: boolean;
  mode: 'cloud_api' | 'wa_web_handoff';
  messageId: string;
  to: string;
  status: string;
}> {
  if (!payload.consentVerified) {
    throw new Error(
      'Customer opt-in consent is required before sending WhatsApp automation messages.'
    );
  }
  if (payload.dispatchKind === 'template' && !payload.templateApproved) {
    throw new Error(
      'Meta WhatsApp Template approval is required before dispatching automated template messages.'
    );
  }
  const token = await user.getIdToken();
  const res = await fetch('/api/whatsapp/send', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as {
    ok?: boolean;
    mode?: 'cloud_api' | 'wa_web_handoff';
    messageId?: string;
    to?: string;
    status?: string;
    error?: string;
  };
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Unable to dispatch WhatsApp Business message.');
  }
  return {
    ok: true,
    mode: data.mode === 'cloud_api' ? 'cloud_api' : 'wa_web_handoff',
    messageId: data.messageId || `wamid_${Date.now()}`,
    to: data.to || payload.to,
    status: data.status || 'sent',
  };
}

export interface WhatsAppAlertConfig {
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

export interface WhatsAppInstantAlertLogEntry {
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

export async function fetchWhatsAppAlertConfig(
  user: User
): Promise<{ config: WhatsAppAlertConfig; cloudApiConfigured: boolean }> {
  const token = await user.getIdToken();
  const res = await fetch('/api/whatsapp/alerts/config', {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = (await res.json()) as {
    config?: WhatsAppAlertConfig;
    cloudApiConfigured?: boolean;
    error?: string;
  };
  if (!res.ok || !data.config) {
    throw new Error(data.error || 'Unable to load WhatsApp alert settings.');
  }
  return {
    config: data.config,
    cloudApiConfigured: Boolean(data.cloudApiConfigured),
  };
}

export async function saveWhatsAppAlertConfig(
  user: User,
  patch: Partial<{
    adminNumbers: string[] | string;
    staffNumbers: string[] | string;
    alertAdminOnNewLead: boolean;
    alertStaffOnNewLead: boolean;
    notifyAllStaffOnNewLead: boolean;
    autoWelcomeLead: boolean;
    welcomeTemplateText: string;
    teamAlertTemplateText: string;
  }>
): Promise<WhatsAppAlertConfig> {
  const token = await user.getIdToken();
  const res = await fetch('/api/whatsapp/alerts/config', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(patch),
  });
  const data = (await res.json()) as {
    ok?: boolean;
    config?: WhatsAppAlertConfig;
    error?: string;
  };
  if (!res.ok || !data.config) {
    throw new Error(data.error || 'Unable to save WhatsApp alert settings.');
  }
  return data.config;
}

export async function syncWhatsAppAlertTeamDirectory(
  user: User,
  payload: { adminNumbers: string[]; staffNumbers: string[] }
): Promise<void> {
  const token = await user.getIdToken();
  await fetch('/api/whatsapp/alerts/sync-team', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
}

export async function fetchWhatsAppInstantAlertLogs(
  user: User
): Promise<WhatsAppInstantAlertLogEntry[]> {
  const token = await user.getIdToken();
  const res = await fetch('/api/whatsapp/alerts/logs', {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = (await res.json()) as {
    logs?: WhatsAppInstantAlertLogEntry[];
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || 'Unable to load WhatsApp alert logs.');
  }
  return Array.isArray(data.logs) ? data.logs : [];
}

export async function dispatchInstantWhatsAppAlerts(
  user: User,
  payload: {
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
    adminRecipients?: Array<{ name?: string; phone: string }>;
    staffRecipients?: Array<{ name?: string; phone: string }>;
  }
): Promise<{
  deduplicated: boolean;
  logs: WhatsAppInstantAlertLogEntry[];
}> {
  const token = await user.getIdToken();
  const res = await fetch('/api/whatsapp/alerts/dispatch', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as {
    ok?: boolean;
    deduplicated?: boolean;
    logs?: WhatsAppInstantAlertLogEntry[];
    error?: string;
  };
  if (!res.ok) {
    throw new Error(
      data.error || 'Unable to dispatch instant WhatsApp alerts.'
    );
  }
  return {
    deduplicated: Boolean(data.deduplicated),
    logs: Array.isArray(data.logs) ? data.logs : [],
  };
}

export async function retryWhatsAppInstantAlert(
  user: User,
  alertId: string
): Promise<WhatsAppInstantAlertLogEntry> {
  const token = await user.getIdToken();
  const res = await fetch(
    `/api/whatsapp/alerts/${encodeURIComponent(alertId)}/retry`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  const data = (await res.json()) as {
    ok?: boolean;
    log?: WhatsAppInstantAlertLogEntry;
    error?: string;
  };
  if (!res.ok || !data.log) {
    throw new Error(data.error || 'Unable to retry WhatsApp alert.');
  }
  return data.log;
}

export async function deleteWhatsAppInstantAlert(
  user: User,
  alertId: string
): Promise<void> {
  const token = await user.getIdToken();
  const res = await fetch(`/api/whatsapp/alerts/${encodeURIComponent(alertId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    throw new Error('Unable to delete WhatsApp alert log entry.');
  }
}

export async function deleteLeadRecord(leadId: string): Promise<void> {
  const path = `leads/${leadId}`;
  try {
    await deleteDoc(doc(db, 'leads', leadId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeToActivities(
  leadId: string,
  user: User,
  admin: boolean,
  onData: (activities: LeadActivityRecord[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = `leads/${leadId}/activities`;
  const col = collection(db, 'leads', leadId, 'activities');
  const q =
    admin && isBootstrapAdminEmail(user.email)
      ? query(col, orderBy('createdAt', 'desc'))
      : query(col, where('authorUid', '==', user.uid));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: LeadActivityRecord[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<LeadActivityRecord, 'id'>),
      }));
      items.sort((a, b) => {
        const ta = a.createdAt?.toMillis?.() ?? 0;
        const tb = b.createdAt?.toMillis?.() ?? 0;
        return tb - ta;
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function addLeadActivity(
  user: User,
  leadId: string,
  input: {
    activityType: ActivityType;
    summary: string;
    outcome?: string;
  }
): Promise<void> {
  const activityId = sanitizeId('act');
  const path = `leads/${leadId}/activities/${activityId}`;
  const cleanSummary = input.summary.trim().slice(0, 600);
  if (cleanSummary.length < 2) {
    throw new Error('Activity summary must be at least 2 characters.');
  }

  const payload: Record<string, unknown> = {
    leadId,
    activityType: input.activityType,
    summary: cleanSummary,
    authorUid: user.uid,
    authorName: (user.displayName || user.email?.split('@')[0] || 'Advisor')
      .trim()
      .slice(0, 100),
    createdAt: serverTimestamp(),
  };
  if (input.outcome?.trim()) {
    payload.outcome = input.outcome.trim().slice(0, 120);
  }

  try {
    await setDoc(doc(db, 'leads', leadId, 'activities', activityId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchLeadActivityCounts(
  leads: LeadRecord[],
  user: User,
  admin: boolean
): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  if (leads.length === 0) return counts;

  const isAdminUser = admin && isBootstrapAdminEmail(user.email);
  const BATCH_SIZE = 10;

  for (let i = 0; i < leads.length; i += BATCH_SIZE) {
    const batch = leads.slice(i, i + BATCH_SIZE);
    const entries = await Promise.all(
      batch.map(async (lead) => {
        try {
          const col = collection(db, 'leads', lead.id, 'activities');
          const q = isAdminUser
            ? query(col)
            : query(col, where('authorUid', '==', user.uid));
          const snap = await getDocs(q);
          return [lead.id, snap.size] as const;
        } catch {
          return [lead.id, 0] as const;
        }
      })
    );
    for (const [leadId, count] of entries) {
      counts[leadId] = count;
    }
  }

  return counts;
}

export function subscribeToAdvisors(
  user: User,
  onData: (advisors: AdvisorProfileRecord[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = 'advisors';
  const col = collection(db, path);
  const q = isBootstrapAdminEmail(user.email)
    ? query(col)
    : query(col, where('uid', '==', user.uid));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: AdvisorProfileRecord[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<AdvisorProfileRecord, 'id'>),
      }));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeToTeamInvites(
  user: User,
  onData: (invites: TeamInviteRecord[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = 'team_invites';
  const col = collection(db, path);
  const emailLower = (user.email || '').trim().toLowerCase();
  const q = isBootstrapAdminEmail(user.email)
    ? query(col)
    : query(col, where('email', '==', emailLower));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: TeamInviteRecord[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<TeamInviteRecord, 'id'>),
      }));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function inviteTeamMember(
  adminUser: User,
  input: {
    email: string;
    displayName: string;
    role: TeamMemberRole;
    territory?: string;
    phone?: string;
    designation?: string;
    existingAdvisorId?: string;
    addToRosterNow?: boolean;
  }
): Promise<string> {
  const emailLower = input.email.trim().toLowerCase().slice(0, 120);
  const cleanName = input.displayName.trim().slice(0, 100);
  const cleanTerritory = (input.territory || '').trim().slice(0, 80);
  const cleanPhone = (input.phone || '').trim().slice(0, 20);
  const cleanDesignation = (input.designation || '').trim().slice(0, 80);

  if (!EMAIL_REGEX.test(emailLower)) {
    throw new Error('Please enter a valid Google email address for the staff member.');
  }
  if (cleanName.length < 2) {
    throw new Error('Staff / Advisor name must be at least 2 characters.');
  }
  if (cleanPhone && !PHONE_REGEX.test(cleanPhone)) {
    throw new Error('Please enter a valid phone number (8–20 digits).');
  }

  const path = `team_invites/${emailLower}`;
  const payload: Record<string, unknown> = {
    email: emailLower,
    displayName: cleanName,
    role: input.role,
    active: true,
    invitedByUid: adminUser.uid,
    invitedByName: (
      adminUser.displayName ||
      adminUser.email?.split('@')[0] ||
      'Admin'
    )
      .trim()
      .slice(0, 100),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (cleanTerritory) {
    payload.territory = cleanTerritory;
  }
  if (cleanPhone) {
    payload.phone = cleanPhone;
  }
  if (cleanDesignation) {
    payload.designation = cleanDesignation;
  }

  try {
    await setDoc(doc(db, 'team_invites', emailLower), payload);
    if (input.existingAdvisorId) {
      const advPatch: Record<string, unknown> = {
        active: true,
        role: input.role,
        displayName: cleanName,
        updatedAt: serverTimestamp(),
      };
      if (cleanTerritory) advPatch.territory = cleanTerritory;
      if (cleanPhone) advPatch.phone = cleanPhone;
      if (cleanDesignation) advPatch.designation = cleanDesignation;
      await updateDoc(doc(db, 'advisors', input.existingAdvisorId), advPatch);
      return input.existingAdvisorId;
    }

    if (input.addToRosterNow !== false) {
      const staffDocId = sanitizeId('staff');
      const rosterPayload: Record<string, unknown> = {
        uid: staffDocId,
        email: emailLower,
        displayName: cleanName,
        role: input.role,
        active: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (cleanTerritory) rosterPayload.territory = cleanTerritory;
      if (cleanPhone) rosterPayload.phone = cleanPhone;
      if (cleanDesignation) rosterPayload.designation = cleanDesignation;
      await setDoc(doc(db, 'advisors', staffDocId), rosterPayload);
      return staffDocId;
    }

    return emailLower;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function revokeTeamInvite(inviteEmailId: string): Promise<void> {
  const path = `team_invites/${inviteEmailId}`;
  try {
    await deleteDoc(doc(db, 'team_invites', inviteEmailId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function updateAdvisorAccess(
  advisorId: string,
  patch: {
    active?: boolean;
    role?: TeamMemberRole;
    territory?: string;
    phone?: string;
    designation?: string;
    displayName?: string;
  }
): Promise<void> {
  const path = `advisors/${advisorId}`;
  const updateData: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.active !== undefined) updateData.active = patch.active;
  if (patch.role !== undefined) updateData.role = patch.role;
  if (patch.displayName !== undefined) {
    const clean = patch.displayName.trim().slice(0, 100);
    if (clean.length >= 1) updateData.displayName = clean;
  }
  if (patch.territory !== undefined) {
    updateData.territory = patch.territory.trim().slice(0, 80);
  }
  if (patch.designation !== undefined) {
    updateData.designation = patch.designation.trim().slice(0, 80);
  }
  if (patch.phone !== undefined) {
    const cleanPhone = patch.phone.trim().slice(0, 20);
    if (cleanPhone && PHONE_REGEX.test(cleanPhone)) {
      updateData.phone = cleanPhone;
    }
  }
  try {
    await updateDoc(doc(db, 'advisors', advisorId), updateData);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function restoreAdvisorAccess(
  adminUser: User,
  advisor: AdvisorProfileRecord,
  duplicateAdvisorIds?: string[]
): Promise<void> {
  const path = `advisors/${advisor.id}`;
  try {
    await updateDoc(doc(db, 'advisors', advisor.id), {
      active: true,
      role: advisor.role || 'advisor',
      updatedAt: serverTimestamp(),
    });
    if (duplicateAdvisorIds && duplicateAdvisorIds.length > 0) {
      for (const dupId of duplicateAdvisorIds) {
        if (dupId !== advisor.id) {
          await updateDoc(doc(db, 'advisors', dupId), {
            active: true,
            role: advisor.role || 'advisor',
            updatedAt: serverTimestamp(),
          });
        }
      }
    }
    const emailLower = (advisor.email || '').trim().toLowerCase().slice(0, 120);
    if (emailLower && EMAIL_REGEX.test(emailLower)) {
      const invitePayload: Record<string, unknown> = {
        email: emailLower,
        displayName: (advisor.displayName || emailLower.split('@')[0] || 'Advisor')
          .trim()
          .slice(0, 100),
        role: advisor.role || 'advisor',
        active: true,
        invitedByUid: adminUser.uid,
        invitedByName: (
          adminUser.displayName ||
          adminUser.email?.split('@')[0] ||
          'Admin'
        )
          .trim()
          .slice(0, 100),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (advisor.territory?.trim()) {
        invitePayload.territory = advisor.territory.trim().slice(0, 80);
      }
      if (advisor.phone?.trim() && PHONE_REGEX.test(advisor.phone.trim())) {
        invitePayload.phone = advisor.phone.trim().slice(0, 20);
      }
      if (advisor.designation?.trim()) {
        invitePayload.designation = advisor.designation.trim().slice(0, 80);
      }
      await setDoc(doc(db, 'team_invites', emailLower), invitePayload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncAdvisorRoleAndInvite(
  adminUser: User,
  advisor: AdvisorProfileRecord,
  nextRole: TeamMemberRole,
  duplicateAdvisorIds?: string[]
): Promise<void> {
  const path = `advisors/${advisor.id}`;
  try {
    await updateDoc(doc(db, 'advisors', advisor.id), {
      role: nextRole,
      updatedAt: serverTimestamp(),
    });
    if (duplicateAdvisorIds && duplicateAdvisorIds.length > 0) {
      for (const dupId of duplicateAdvisorIds) {
        if (dupId !== advisor.id) {
          await updateDoc(doc(db, 'advisors', dupId), {
            role: nextRole,
            updatedAt: serverTimestamp(),
          });
        }
      }
    }
    if (advisor.active) {
      await restoreAdvisorAccess(
        adminUser,
        { ...advisor, role: nextRole },
        duplicateAdvisorIds
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function approveAdvisorAsRole(
  adminUser: User,
  advisor: AdvisorProfileRecord,
  role: TeamMemberRole,
  duplicateAdvisorIds?: string[]
): Promise<void> {
  return restoreAdvisorAccess(
    adminUser,
    { ...advisor, role, active: true },
    duplicateAdvisorIds
  );
}

export async function migratePlaceholderStaffAssignments(
  placeholderUids: string[],
  realUid: string,
  realName: string
): Promise<number> {
  const targets = placeholderUids.filter(
    (uid) => uid.startsWith('staff_') && uid !== realUid
  );
  if (targets.length === 0) return 0;

  let migratedCount = 0;
  const collectionsToSync = [
    'leads',
    'customers',
    'policies',
    'claims',
    'grievances',
    'payments',
    'appointments',
  ];

  for (const oldUid of targets) {
    for (const colName of collectionsToSync) {
      try {
        const snap = await getDocs(
          query(collection(db, colName), where('assignedToUid', '==', oldUid))
        );
        for (const item of snap.docs) {
          await updateDoc(doc(db, colName, item.id), {
            assignedToUid: realUid,
            assignedToName: realName.slice(0, 100),
            updatedAt: serverTimestamp(),
          });
          migratedCount += 1;
        }
      } catch {
        // Non-blocking best-effort migration across CRM modules
      }
    }
    try {
      await deleteDoc(doc(db, 'advisors', oldUid));
    } catch {
      // Ignore if placeholder doc was already removed
    }
  }
  return migratedCount;
}

export async function revokeAdvisorAccess(
  advisorId: string,
  email?: string,
  duplicateAdvisorIds?: string[]
): Promise<void> {
  const path = `advisors/${advisorId}`;
  try {
    await updateDoc(doc(db, 'advisors', advisorId), {
      active: false,
      updatedAt: serverTimestamp(),
    });
    if (duplicateAdvisorIds && duplicateAdvisorIds.length > 0) {
      for (const dupId of duplicateAdvisorIds) {
        if (dupId !== advisorId) {
          await updateDoc(doc(db, 'advisors', dupId), {
            active: false,
            updatedAt: serverTimestamp(),
          });
        }
      }
    }
    const cleanEmail = (email || '').trim().toLowerCase();
    if (cleanEmail && EMAIL_REGEX.test(cleanEmail)) {
      await deleteDoc(doc(db, 'team_invites', cleanEmail));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeAdvisorAccess(
  advisorId: string,
  email?: string,
  duplicateAdvisorIds?: string[]
): Promise<void> {
  const path = `advisors/${advisorId}`;
  try {
    await deleteDoc(doc(db, 'advisors', advisorId));
    if (duplicateAdvisorIds && duplicateAdvisorIds.length > 0) {
      for (const dupId of duplicateAdvisorIds) {
        if (dupId !== advisorId) {
          await deleteDoc(doc(db, 'advisors', dupId));
        }
      }
    }
    const cleanEmail = (email || '').trim().toLowerCase();
    if (cleanEmail && EMAIL_REGEX.test(cleanEmail)) {
      await deleteDoc(doc(db, 'team_invites', cleanEmail));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeToInboundLeads(
  user: User,
  onData: (items: InboundLeadRecord[]) => void,
  onError: (err: Error) => void
): () => void {
  if (!isBootstrapAdminEmail(user.email)) {
    onData([]);
    return () => {};
  }
  const path = 'inbound_leads';
  return onSnapshot(
    collection(db, path),
    (snapshot) => {
      const items: InboundLeadRecord[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<InboundLeadRecord, 'id'>),
      }));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function syncInboundLeadToPipeline(
  adminUser: User,
  inbound: InboundLeadRecord,
  existingLeads: LeadRecord[] = [],
  isAdmin = true
): Promise<{ leadId: string; deduplicated: boolean }> {
  const refMatch = inbound.notesSummary?.match(/\b(?:REV|TAIA)-\d{6}\b/i)?.[0];
  const tokens = buildLeadSyncTokens({
    sourceKey: inbound.id,
    quoteRef: refMatch,
    phone: inbound.phone,
    email: inbound.email,
    planName: inbound.planName,
  });

  if (isTokenRecentlyHandled(tokens, 45000)) {
    const existing = findDuplicateLeads(existingLeads, inbound.phone, inbound.email)[0];
    try {
      await deleteDoc(doc(db, 'inbound_leads', inbound.id));
    } catch {
      // Ignore cleanup race
    }
    await ackPublicQuoteLeads(
      adminUser,
      refMatch ? [inbound.id, refMatch] : [inbound.id]
    );
    return { leadId: existing?.id || inbound.id, deduplicated: true };
  }

  markTokensInFlight(tokens);
  let succeeded = false;

  try {
    const isWhatsApp = inbound.source === 'WhatsApp AI';
    const isOptOut = Boolean(
      inbound.notesSummary &&
        /\[OPT-OUT REQUEST\]|\b(stop|unsubscribe|opt\s*out)\b/i.test(
          inbound.notesSummary
        )
    );
    const cleanWaMsg = (inbound.notesSummary || 'Inbound WhatsApp enquiry')
      .replace(/^(\[OPT-OUT REQUEST\]\s*)?WhatsApp Message:\s*/i, '')
      .trim();

    const result = await upsertOrCreateLeadRecord(
      adminUser,
      existingLeads,
      {
        fullName: inbound.fullName,
        phone: inbound.phone,
        whatsappNumber: isWhatsApp ? inbound.phone : undefined,
        email: inbound.email,
        age: inbound.age,
        planName: inbound.planName,
        coverCrore: inbound.coverCrore,
        estimatedMonthly: inbound.estimatedMonthly,
        isNri: inbound.isNri,
        source: inbound.source,
        priority: inbound.coverCrore >= 2 || inbound.isNri ? 'high' : 'medium',
        stage: 'new',
        nextFollowUp: getIstDateTimeInput(inbound.createdAt).date,
        reminderEnabled: true,
        reminderTime: getIstDateTimeInput(inbound.createdAt).time,
        reminderNote: `Follow up on ${inbound.source} inquiry`,
        whatsappConsent: !isOptOut,
        customerReplyStatus: isWhatsApp
          ? isOptOut
            ? 'opted_out'
            : 'replied'
          : 'awaiting',
        campaignName: inbound.campaignName,
        notesSummary: inbound.notesSummary,
        quoteRef: refMatch,
        activityType: isWhatsApp ? 'whatsapp' : 'note',
        activitySummary: isWhatsApp
          ? `[CUSTOMER REPLY] ${cleanWaMsg}`
          : `Lead captured automatically from ${inbound.source}${
              inbound.campaignName ? ` (${inbound.campaignName})` : ''
            }.`,
        activityOutcome: isWhatsApp
          ? isOptOut
            ? 'Opted Out via Webhook'
            : 'WhatsApp Webhook Lead'
          : inbound.source,
      },
      {
        isAdmin,
        customId: `lead_${refMatch || inbound.id}`,
      }
    );

    try {
      await deleteDoc(doc(db, 'inbound_leads', inbound.id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `inbound_leads/${inbound.id}`);
    }

    await ackPublicQuoteLeads(
      adminUser,
      refMatch ? [inbound.id, refMatch] : [inbound.id]
    );

    succeeded = true;
    return { leadId: result.leadId, deduplicated: result.deduplicated };
  } finally {
    releaseTokens(tokens, succeeded);
  }
}

export async function deleteInboundLeadRecord(inboundId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'inbound_leads', inboundId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `inbound_leads/${inboundId}`);
  }
}

export async function ackPublicQuoteLeads(
  user: User,
  idsOrRefs: string[]
): Promise<void> {
  if (idsOrRefs.length === 0) return;
  try {
    const token = await user.getIdToken();
    await fetch('/api/public/quote-leads/ack', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ ids: idsOrRefs }),
    });
  } catch {
    // Non-blocking cleanup
  }
}

export interface PublicQuoteQueueItem {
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
  source: LeadSource;
  campaignName?: string;
  notesSummary?: string;
  receivedAt: string;
}

let syncingPublicQuotesPromise: Promise<{
  syncedCount: number;
  syncedLeads: PublicQuoteQueueItem[];
}> | null = null;

export async function fetchAndSyncPublicQuoteLeads(
  user: User,
  existingLeads: LeadRecord[],
  isAdmin = false
): Promise<{ syncedCount: number; syncedLeads: PublicQuoteQueueItem[] }> {
  if (syncingPublicQuotesPromise) {
    return syncingPublicQuotesPromise;
  }

  syncingPublicQuotesPromise = (async () => {
    const token = await user.getIdToken();
    const res = await fetch('/api/public/quote-leads/pending', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      return { syncedCount: 0, syncedLeads: [] };
    }
    const data = (await res.json()) as { leads?: PublicQuoteQueueItem[] };
    const pending = Array.isArray(data.leads) ? data.leads : [];
    if (pending.length === 0) {
      return { syncedCount: 0, syncedLeads: [] };
    }

    const syncedIds: string[] = [];
    const syncedLeads: PublicQuoteQueueItem[] = [];
    const batchLeads: LeadRecord[] = [...existingLeads];

    for (const item of pending) {
      const tokens = buildLeadSyncTokens({
        sourceKey: item.id,
        quoteRef: item.quoteRef,
        phone: item.phone,
        email: item.email,
        planName: item.planName,
      });

      if (isTokenRecentlyHandled(tokens, 45000)) {
        syncedIds.push(item.id);
        if (item.quoteRef) syncedIds.push(item.quoteRef);
        continue;
      }

      markTokensInFlight(tokens);
      let succeeded = false;
      try {
        const result = await upsertOrCreateLeadRecord(
          user,
          batchLeads,
          {
            fullName: item.fullName,
            phone: item.phone,
            email: item.email,
            age: item.age,
            planName: item.planName,
            coverCrore: item.coverCrore,
            estimatedMonthly: item.estimatedMonthly,
            isNri: item.isNri,
            source: item.source,
            priority: item.coverCrore >= 2 || item.isNri ? 'high' : 'medium',
            stage: 'new',
            nextFollowUp: getIstDateTimeInput(item.receivedAt).date,
            reminderEnabled: true,
            reminderTime: getIstDateTimeInput(item.receivedAt).time,
            reminderNote: `Follow up on ${item.source} quote request`,
            campaignName: item.campaignName,
            notesSummary: item.notesSummary,
            quoteRef: item.quoteRef,
            activityType: 'note',
            activitySummary: `Customer quote captured from ${item.source}${
              item.campaignName ? ` (${item.campaignName})` : ''
            }.`,
            activityOutcome: item.source,
          },
          {
            isAdmin,
            customId: `lead_${item.quoteRef || item.id}`,
          }
        );

        if (result.leadSnapshot) {
          batchLeads.push(result.leadSnapshot);
        }
        if (!result.deduplicated) {
          syncedLeads.push(item);
        }
        syncedIds.push(item.id);
        if (item.quoteRef) syncedIds.push(item.quoteRef);
        succeeded = true;
      } finally {
        releaseTokens(tokens, succeeded);
      }
    }

    if (syncedIds.length > 0) {
      await ackPublicQuoteLeads(user, syncedIds);
    }

    return { syncedCount: syncedLeads.length, syncedLeads };
  })().finally(() => {
    syncingPublicQuotesPromise = null;
  });

  return syncingPublicQuotesPromise;
}

let syncingMetaPromise: Promise<{
  syncedCount: number;
  mergedCount: number;
  syncedLeads: MetaQueuedLead[];
  configured: {
    verifyTokenCustom: boolean;
    hasAppSecret: boolean;
    hasPageToken: boolean;
  };
}> | null = null;

export async function fetchAndSyncMetaWebhookLeads(
  adminUser: User,
  existingLeads: LeadRecord[] = [],
  isAdmin = true
): Promise<{
  syncedCount: number;
  mergedCount: number;
  syncedLeads: MetaQueuedLead[];
  configured: {
    verifyTokenCustom: boolean;
    hasAppSecret: boolean;
    hasPageToken: boolean;
  };
}> {
  if (syncingMetaPromise) {
    return syncingMetaPromise;
  }

  syncingMetaPromise = (async () => {
    const res = await fetch('/api/webhooks/meta-leads/pending');
    if (!res.ok) {
      throw new Error('Unable to check Meta Lead Ads webhook queue.');
    }
    const data = (await res.json()) as {
      leads: MetaQueuedLead[];
      configured: {
        verifyTokenCustom: boolean;
        hasAppSecret: boolean;
        hasPageToken: boolean;
      };
    };

    if (!data.leads || data.leads.length === 0) {
      return { syncedCount: 0, mergedCount: 0, syncedLeads: [], configured: data.configured };
    }

    const syncedIds: string[] = [];
    const syncedLeads: MetaQueuedLead[] = [];
    const batchLeads: LeadRecord[] = [...existingLeads];
    let createdCount = 0;
    let mergedCount = 0;

    for (const meta of data.leads) {
      const tokens = buildLeadSyncTokens({
        sourceKey: meta.id,
        phone: meta.phone,
        email: meta.email,
        planName: meta.planName,
      });

      if (isTokenRecentlyHandled(tokens, 30000)) {
        syncedIds.push(meta.id);
        continue;
      }

      markTokensInFlight(tokens);
      let succeeded = false;
      try {
        const result = await upsertOrCreateLeadRecord(
          adminUser,
          batchLeads,
          {
            fullName: meta.fullName,
            phone: meta.phone,
            email: meta.email,
            age: meta.age,
            planName: meta.planName,
            coverCrore: meta.coverCrore,
            estimatedMonthly: meta.estimatedMonthly,
            isNri: meta.isNri,
            source: meta.source,
            priority: meta.coverCrore >= 2 || meta.isNri ? 'high' : 'medium',
            stage: 'new',
            nextFollowUp: getIstDateTimeInput(meta.receivedAt).date,
            reminderEnabled: true,
            reminderTime: getIstDateTimeInput(meta.receivedAt).time,
            reminderNote: `Instant ${meta.source} Lead Form outreach`,
            campaignName: meta.campaignName,
            notesSummary: meta.notesSummary,
            activityType: 'note',
            activitySummary: `Captured via ${meta.source} Instant Form (${meta.campaignName}).`,
            activityOutcome: meta.source,
          },
          {
            isAdmin,
            customId: `lead_${meta.id}`,
          }
        );

        if (result.leadSnapshot) {
          batchLeads.push(result.leadSnapshot);
        }
        if (result.deduplicated) {
          mergedCount += 1;
        } else {
          createdCount += 1;
          syncedLeads.push(meta);
        }
        syncedIds.push(meta.id);
        succeeded = true;
      } finally {
        releaseTokens(tokens, succeeded);
      }
    }

    if (syncedIds.length > 0) {
      await fetch('/api/webhooks/meta-leads/ack', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: syncedIds }),
      });
    }

    return {
      syncedCount: createdCount,
      mergedCount,
      syncedLeads,
      configured: data.configured,
    };
  })().finally(() => {
    syncingMetaPromise = null;
  });

  return syncingMetaPromise;
}

export async function triggerTestMetaAdLead(
  platform: 'facebook' | 'instagram',
  campaignName?: string
): Promise<MetaQueuedLead> {
  const res = await fetch('/api/webhooks/meta-leads/test', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ platform, campaignName }),
  });
  const data = (await res.json()) as { ok?: boolean; lead?: MetaQueuedLead; error?: string };
  if (!res.ok || !data.lead) {
    throw new Error(data.error || 'Unable to trigger test Meta lead.');
  }
  return data.lead;
}

export interface WhatsAppWebhookLogItem {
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

let syncingWhatsAppPromise: Promise<{
  syncedCount: number;
  syncedLeads: WhatsAppWebhookLogItem[];
}> | null = null;

export async function fetchAndSyncWhatsAppWebhookLeads(
  user: User,
  existingLeads: LeadRecord[] = [],
  isAdmin = true
): Promise<{ syncedCount: number; syncedLeads: WhatsAppWebhookLogItem[] }> {
  if (syncingWhatsAppPromise) {
    return syncingWhatsAppPromise;
  }

  syncingWhatsAppPromise = (async () => {
    const token = await user.getIdToken();
    const res = await fetch('/api/webhooks/whatsapp/pending', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      return { syncedCount: 0, syncedLeads: [] };
    }
    const data = (await res.json()) as { leads?: WhatsAppWebhookLogItem[] };
    const pending = Array.isArray(data.leads) ? data.leads : [];
    if (pending.length === 0) return { syncedCount: 0, syncedLeads: [] };

    const syncedIds: string[] = [];
    const syncedLeads: WhatsAppWebhookLogItem[] = [];
    const batchLeads: LeadRecord[] = [...existingLeads];
    let createdCount = 0;

    for (const item of pending) {
      const tokens = buildLeadSyncTokens({
        sourceKey: item.waMessageId || item.id,
        phone: item.phone,
        email: item.email,
        planName: item.planName,
      });

      if (isTokenRecentlyHandled(tokens, 45000)) {
        syncedIds.push(item.id);
        continue;
      }

      markTokensInFlight(tokens);
      let succeeded = false;
      try {
        const result = await upsertOrCreateLeadRecord(
          user,
          batchLeads,
          {
            fullName: item.fullName,
            phone: item.phone,
            whatsappNumber: item.phone,
            email: item.email,
            age: item.age,
            planName: item.planName,
            coverCrore: item.coverCrore,
            estimatedMonthly: item.estimatedMonthly,
            isNri: item.isNri,
            source: 'WhatsApp AI',
            priority: item.coverCrore >= 2 || item.isNri ? 'high' : 'medium',
            stage: 'new',
            nextFollowUp: getIstDateTimeInput(item.receivedAt).date,
            reminderEnabled: true,
            reminderTime: getIstDateTimeInput(item.receivedAt).time,
            reminderNote: 'Follow up on incoming WhatsApp Webhook message',
            whatsappConsent: !item.isOptOut,
            customerReplyStatus: item.isOptOut ? 'opted_out' : 'replied',
            campaignName: item.campaignName,
            notesSummary: item.notesSummary,
            activityType: 'whatsapp',
            activitySummary: `[CUSTOMER REPLY] ${item.messageText}`,
            activityOutcome: item.isOptOut
              ? 'Opted Out via Webhook'
              : 'WhatsApp Webhook Lead',
          },
          {
            isAdmin,
            customId: `lead_${item.id}`,
          }
        );

        if (result.leadSnapshot) {
          batchLeads.push(result.leadSnapshot);
        }
        if (!result.deduplicated) {
          createdCount += 1;
          syncedLeads.push(item);
        }
        syncedIds.push(item.id);
        succeeded = true;
      } finally {
        releaseTokens(tokens, succeeded);
      }
    }

    if (syncedIds.length > 0) {
      await fetch('/api/webhooks/whatsapp/ack', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ ids: syncedIds }),
      });
    }
    return { syncedCount: createdCount, syncedLeads };
  })().finally(() => {
    syncingWhatsAppPromise = null;
  });

  return syncingWhatsAppPromise;
}

export async function fetchWhatsAppWebhookLogs(
  user: User
): Promise<WhatsAppWebhookLogItem[]> {
  const token = await user.getIdToken();
  const res = await fetch('/api/webhooks/whatsapp/logs', {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    throw new Error('Unable to load WhatsApp webhook event logs.');
  }
  const data = (await res.json()) as { logs?: WhatsAppWebhookLogItem[] };
  return Array.isArray(data.logs) ? data.logs : [];
}

export async function sendTestWhatsAppWebhook(payload: {
  verifyToken: string;
  name: string;
  phone: string;
  message: string;
}): Promise<{
  ok: boolean;
  savedCount: number;
  savedToFirestoreCount: number;
  leads: Array<{ id: string; fullName: string; phone: string; messageText: string }>;
}> {
  const res = await fetch('/api/webhooks/whatsapp', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-verify-token': payload.verifyToken,
    },
    body: JSON.stringify({
      verify_token: payload.verifyToken,
      name: payload.name,
      from: payload.phone,
      message: payload.message,
    }),
  });
  const data = (await res.json()) as {
    ok?: boolean;
    savedCount?: number;
    savedToFirestoreCount?: number;
    leads?: Array<{ id: string; fullName: string; phone: string; messageText: string }>;
    error?: string;
  };
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'WhatsApp webhook verification failed.');
  }
  return {
    ok: true,
    savedCount: data.savedCount || 0,
    savedToFirestoreCount: data.savedToFirestoreCount || 0,
    leads: data.leads || [],
  };
}

export type EmailNotificationEvent =
  | 'lead_assigned'
  | 'lead_closed'
  | 'template_email'
  | 'test_notification';

export interface EmailProviderConfig {
  configuredProvider: 'resend' | 'smtp' | 'none';
  hasResend: boolean;
  hasSmtp: boolean;
  fromAddress: string;
}

export interface EmailNotificationRecord {
  id: string;
  eventType: EmailNotificationEvent;
  recipients: string[];
  subject: string;
  textBody: string;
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

export async function fetchEmailNotifications(user: User): Promise<{
  notifications: EmailNotificationRecord[];
  providerConfig: EmailProviderConfig;
}> {
  const token = await user.getIdToken();
  const res = await fetch('/api/notifications/email', {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  const data = (await res.json()) as {
    notifications?: EmailNotificationRecord[];
    providerConfig?: EmailProviderConfig;
    error?: string;
  };
  if (!res.ok || !data.providerConfig) {
    throw new Error(data.error || 'Unable to load email notification log.');
  }
  return {
    notifications: data.notifications || [],
    providerConfig: data.providerConfig,
  };
}

export async function sendTeamEmailNotification(
  user: User,
  input: {
    eventType: EmailNotificationEvent;
    recipients: string[];
    leadId: string;
    leadName: string;
    leadPhone?: string;
    planName: string;
    coverCrore: number;
    estimatedMonthly: number;
    source: string;
    stageLabel: string;
    previousStageLabel?: string;
    assignedToName: string;
    customSubject?: string;
    customBody?: string;
  }
): Promise<{
  notification: EmailNotificationRecord;
  providerConfig: EmailProviderConfig;
}> {
  const token = await user.getIdToken();
  const res = await fetch('/api/notifications/email', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(input),
  });
  const data = (await res.json()) as {
    ok?: boolean;
    notification?: EmailNotificationRecord;
    providerConfig?: EmailProviderConfig;
    error?: string;
  };
  if (!res.ok || !data.notification || !data.providerConfig) {
    throw new Error(data.error || 'Unable to send team email notification.');
  }
  return {
    notification: data.notification,
    providerConfig: data.providerConfig,
  };
}

export async function retryTeamEmailNotification(
  user: User,
  notificationId: string
): Promise<{
  notification: EmailNotificationRecord;
  providerConfig: EmailProviderConfig;
}> {
  const token = await user.getIdToken();
  const res = await fetch('/api/notifications/email/retry', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ id: notificationId }),
  });
  const data = (await res.json()) as {
    ok?: boolean;
    notification?: EmailNotificationRecord;
    providerConfig?: EmailProviderConfig;
    error?: string;
  };
  if (!res.ok || !data.notification || !data.providerConfig) {
    throw new Error(data.error || 'Unable to retry email notification.');
  }
  return {
    notification: data.notification,
    providerConfig: data.providerConfig,
  };
}

export async function deleteTeamEmailNotification(
  user: User,
  notificationId: string
): Promise<void> {
  const token = await user.getIdToken();
  const res = await fetch(
    `/api/notifications/email/${encodeURIComponent(notificationId)}`,
    {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }
  );
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || 'Unable to delete email notification.');
  }
}

export type EmailTemplateStage = LeadStage | 'follow_up';

export interface EmailTemplateRecord {
  id: string;
  name: string;
  stage: EmailTemplateStage;
  subject: string;
  body: string;
  isActive: boolean;
  autoFollowUpDays: number;
  createdByUid: string;
  createdByName: string;
  updatedByName: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export const TEMPLATE_STAGE_LABELS: Record<EmailTemplateStage, string> = {
  new: 'New Lead',
  contacted: 'Contacted',
  kyc_medical: 'KYC & Medical',
  quote_sent: 'Negotiation',
  follow_up: 'Automated Follow-Up',
  issued: 'Closed · Issued',
  lost: 'Closed · Lost',
};

export const DEFAULT_EMAIL_TEMPLATE_PRESETS: Array<{
  name: string;
  stage: EmailTemplateStage;
  subject: string;
  body: string;
  autoFollowUpDays: number;
}> = [
  {
    name: 'New Lead — Welcome & Quote Snapshot',
    stage: 'new',
    subject:
      'Your Tata AIA {{planName}} Quote Snapshot (₹{{coverCrore}} Cr Cover) — REVINSURE',
    body: `Dear {{leadName}},

Thank you for requesting a Tata AIA {{planName}} illustration on REVINSURE.

Here is your initial quote summary:
- Life Cover: ₹{{coverCrore}} Crore
- Estimated Premium: ₹{{estimatedMonthly}}/month
- Claim Settlement Proof: 99.13% FY 2023-24 & 4-Hour Express Claims (up to ₹1 Cr)
{{nriNote}}

Reply with your preferred callback window today, or let me know if you would like a 10-year monthly income vs. lump-sum payout comparison.

Warm regards,
{{advisorName}}
REVINSURE Tata AIA Advisory Desk`,
    autoFollowUpDays: 1,
  },
  {
    name: 'Contacted — First Consultation Recap',
    stage: 'contacted',
    subject:
      'Next Steps for Your {{planName}} Proposal — {{leadName}}',
    body: `Dear {{leadName}},

It was great speaking with you regarding your family's ₹{{coverCrore}} Crore protection plan under Tata AIA {{planName}} (est. ₹{{estimatedMonthly}}/month).

As discussed, our next step is completing your digital benefit illustration review and confirming your preferred payment mode & critical illness riders.
{{nriNote}}

I have scheduled our next check-in for {{nextFollowUp}}. Please reply here anytime if you would like to finalize earlier.

Warm regards,
{{advisorName}}
REVINSURE Tata AIA Advisory Desk`,
    autoFollowUpDays: 2,
  },
  {
    name: 'KYC & Medical — Video KYC & Tele-Medical Guide',
    stage: 'kyc_medical',
    subject:
      'Action Checklist: Video KYC & Medical Verification for {{leadName}}',
    body: `Dear {{leadName}},

Your Tata AIA {{planName}} application (₹{{coverCrore}} Cr cover) is now at the KYC & Medical verification stage.

To complete issuance smoothly, please keep these handy:
1. PAN Card & Aadhaar / Passport copy
2. Recent income proof / ITR or salary slips (if requested by underwriting)
3. Convenient 15-minute slot for Tele-Medical / Video KYC
{{nriNote}}

Reply with your preferred time on or before {{nextFollowUp}} and I will lock the slot with Tata AIA's underwriting team.

Warm regards,
{{advisorName}}
REVINSURE Tata AIA Advisory Desk`,
    autoFollowUpDays: 2,
  },
  {
    name: 'Negotiation — Benefit Illustration & Tax Review',
    stage: 'quote_sent',
    subject:
      'Updated Illustration & Payout Options: Tata AIA {{planName}} (₹{{coverCrore}} Cr)',
    body: `Dear {{leadName}},

I have shared your customized Tata AIA {{planName}} benefit illustration for ₹{{coverCrore}} Crore protection at an estimated ₹{{estimatedMonthly}}/month.

Key highlights to review before locking rates:
- Section 80C & Section 10(10D) tax advantages as per prevailing Income Tax laws
- Flexible payout options (Lump Sum, Monthly Income, or Whole Life up to age 100)
- Optional Return of Premium & Critical Illness riders
{{nriNote}}

Let us connect on {{nextFollowUp}} to finalize your preferred structure.

Warm regards,
{{advisorName}}
REVINSURE Tata AIA Advisory Desk`,
    autoFollowUpDays: 3,
  },
  {
    name: 'Automated Follow-Up — Friendly Reminder Check-In',
    stage: 'follow_up',
    subject:
      'Quick Follow-Up on Your Tata AIA {{planName}} Quote — {{leadName}}',
    body: `Dear {{leadName}},

Following up gently regarding your Tata AIA {{planName}} inquiry (₹{{coverCrore}} Crore cover, approx. ₹{{estimatedMonthly}}/month).

If you had any questions about medical scheduling, premium payment frequency, or rider coverage, please reply to this email and I will clarify right away.
{{nriNote}}

Next scheduled reminder: {{nextFollowUp}}.

Warm regards,
{{advisorName}}
REVINSURE Tata AIA Advisory Desk`,
    autoFollowUpDays: 4,
  },
  {
    name: 'Closed · Issued — Policy Welcome & Servicing Desk',
    stage: 'issued',
    subject:
      'Congratulations {{leadName}}! Your Tata AIA {{planName}} Policy Is Issued',
    body: `Dear {{leadName}},

Congratulations on securing ₹{{coverCrore}} Crore of financial protection with Tata AIA {{planName}}!

Your policy document, premium receipt (Section 80C eligible), and e-Insurance Account details are now active. Please save our dedicated servicing desk details for nominee updates, annual statements, or priority claim assistance.

Thank you for trusting REVINSURE.

Warm regards,
{{advisorName}}
REVINSURE Tata AIA Advisory Desk`,
    autoFollowUpDays: 0,
  },
  {
    name: 'Closed · Lost — Re-Engagement & Future Check-In',
    stage: 'lost',
    subject:
      'Keeping Your Tata AIA {{planName}} Quote Option Open — REVINSURE',
    body: `Dear {{leadName}},

Thank you for considering Tata AIA {{planName}} with REVINSURE. We have marked your current inquiry as closed for now, with zero obligation.

Whenever you decide to revisit ₹{{coverCrore}} Crore protection or compare updated rates, simply reply to this email and we will prepare a fresh illustration immediately.

Warm regards,
{{advisorName}}
REVINSURE Tata AIA Advisory Desk`,
    autoFollowUpDays: 0,
  },
];

export function renderEmailTemplate(
  template: Pick<EmailTemplateRecord, 'subject' | 'body'>,
  lead: LeadRecord,
  advisorName: string
): { subject: string; body: string } {
  const stageMap: Record<LeadStage, string> = {
    new: 'New',
    contacted: 'Contacted',
    kyc_medical: 'KYC & Medical',
    quote_sent: 'Negotiation',
    issued: 'Closed · Issued',
    lost: 'Closed · Lost',
  };

  const nriNote = lead.isNri
    ? '- NRI Benefit: Save 18% GST via NRE bank account payment + remote Video KYC.'
    : '';

  const replacements: Record<string, string> = {
    '{{leadName}}': lead.fullName,
    '{{planName}}': lead.planName,
    '{{coverCrore}}': String(lead.coverCrore),
    '{{estimatedMonthly}}': (lead.estimatedMonthly || 0).toLocaleString('en-IN'),
    '{{stageLabel}}': stageMap[lead.stage] || lead.stage,
    '{{nextFollowUp}}': lead.nextFollowUp || 'your earliest convenience',
    '{{advisorName}}': advisorName || lead.assignedToName || 'Advisor',
    '{{nriNote}}': nriNote,
  };

  let subject = template.subject;
  let body = template.body;
  for (const [token, val] of Object.entries(replacements)) {
    subject = subject.split(token).join(val);
    body = body.split(token).join(val);
  }
  body = body.replace(/\n{3,}/g, '\n\n').trim();
  return { subject: subject.trim(), body };
}

export function subscribeToEmailTemplates(
  user: User,
  admin: boolean,
  onData: (templates: EmailTemplateRecord[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = 'email_templates';
  const col = collection(db, path);
  const q =
    admin && isBootstrapAdminEmail(user.email)
      ? query(col, orderBy('updatedAt', 'desc'))
      : query(col, where('isActive', '==', true));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: EmailTemplateRecord[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<EmailTemplateRecord, 'id'>),
      }));
      items.sort((a, b) => {
        const ta = a.updatedAt?.toMillis?.() ?? 0;
        const tb = b.updatedAt?.toMillis?.() ?? 0;
        return tb - ta;
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function saveEmailTemplate(
  user: User,
  input: {
    id?: string;
    name: string;
    stage: EmailTemplateStage;
    subject: string;
    body: string;
    isActive: boolean;
    autoFollowUpDays: number;
    existingCreatedByUid?: string;
    existingCreatedByName?: string;
  }
): Promise<string> {
  const cleanName = input.name.trim().slice(0, 100);
  const cleanSubject = input.subject.trim().slice(0, 180);
  const cleanBody = input.body.trim().slice(0, 2000);
  const safeDays = Math.min(90, Math.max(0, Math.round(input.autoFollowUpDays || 0)));
  const actorName = (
    user.displayName ||
    user.email?.split('@')[0] ||
    'Advisor'
  )
    .trim()
    .slice(0, 100);

  if (cleanName.length < 2) {
    throw new Error('Template name must be at least 2 characters.');
  }
  if (cleanSubject.length < 3) {
    throw new Error('Email subject must be at least 3 characters.');
  }
  if (cleanBody.length < 10) {
    throw new Error('Email body must be at least 10 characters.');
  }

  const templateId = input.id ? input.id : sanitizeId('tpl');
  const path = `email_templates/${templateId}`;

  try {
    if (input.id) {
      await updateDoc(doc(db, 'email_templates', templateId), {
        name: cleanName,
        stage: input.stage,
        subject: cleanSubject,
        body: cleanBody,
        isActive: Boolean(input.isActive),
        autoFollowUpDays: safeDays,
        createdByUid: input.existingCreatedByUid || user.uid,
        createdByName: input.existingCreatedByName || actorName,
        updatedByName: actorName,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'email_templates', templateId), {
        name: cleanName,
        stage: input.stage,
        subject: cleanSubject,
        body: cleanBody,
        isActive: Boolean(input.isActive),
        autoFollowUpDays: safeDays,
        createdByUid: user.uid,
        createdByName: actorName,
        updatedByName: actorName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return templateId;
  } catch (error) {
    handleFirestoreError(
      error,
      input.id ? OperationType.UPDATE : OperationType.CREATE,
      path
    );
  }
}

export async function deleteEmailTemplate(templateId: string): Promise<void> {
  const path = `email_templates/${templateId}`;
  try {
    await deleteDoc(doc(db, 'email_templates', templateId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function seedDefaultEmailTemplates(user: User): Promise<number> {
  let created = 0;
  for (const preset of DEFAULT_EMAIL_TEMPLATE_PRESETS) {
    await saveEmailTemplate(user, {
      name: preset.name,
      stage: preset.stage,
      subject: preset.subject,
      body: preset.body,
      isActive: true,
      autoFollowUpDays: preset.autoFollowUpDays,
    });
    created += 1;
  }
  return created;
}

export type CrmFileCategory =
  | 'aadhaar'
  | 'pan'
  | 'photo'
  | 'address_proof'
  | 'income_proof'
  | 'medical_reports'
  | 'policy_copy'
  | 'proposal_form'
  | 'payment_receipt'
  | 'kyc_document'
  | 'quote_illustration'
  | 'policy_brochure'
  | 'lead_import_csv'
  | 'medical_form'
  | 'other';

export type CrmFileStorageMode = 'server_file' | 'external_link' | 'inline_text';

export interface CrmFileRecord {
  id: string;
  title: string;
  fileName: string;
  category: CrmFileCategory;
  mimeType: string;
  fileSizeBytes: number;
  storageMode: CrmFileStorageMode;
  fileUrl?: string;
  textContent?: string;
  leadId: string;
  leadName: string;
  assignedToUid: string;
  isTeamResource: boolean;
  notes?: string;
  uploadedByUid: string;
  uploadedByName: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export function subscribeToCrmFiles(
  user: User,
  admin: boolean,
  onData: (files: CrmFileRecord[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = 'crm_files';
  const col = collection(db, path);

  const sortFiles = (list: CrmFileRecord[]) =>
    list.sort((a, b) => {
      const ta = a.updatedAt?.toMillis?.() ?? 0;
      const tb = b.updatedAt?.toMillis?.() ?? 0;
      return tb - ta;
    });

  if (admin && isBootstrapAdminEmail(user.email)) {
    const q = query(col, orderBy('updatedAt', 'desc'));
    return onSnapshot(
      q,
      (snapshot) => {
        const items: CrmFileRecord[] = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<CrmFileRecord, 'id'>),
        }));
        onData(sortFiles(items));
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, path);
        } catch (wrapped) {
          onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );
  }

  // Scoped queries aligned with Firestore Pillar 8 security rules
  const buckets = {
    team: new Map<string, CrmFileRecord>(),
    assigned: new Map<string, CrmFileRecord>(),
    mine: new Map<string, CrmFileRecord>(),
  };

  const emitMerged = () => {
    const merged = new Map<string, CrmFileRecord>();
    for (const d of buckets.team.values()) merged.set(d.id, d);
    for (const d of buckets.assigned.values()) merged.set(d.id, d);
    for (const d of buckets.mine.values()) merged.set(d.id, d);
    onData(sortFiles(Array.from(merged.values())));
  };

  const handleErr = (error: unknown) => {
    try {
      handleFirestoreError(error, OperationType.LIST, path);
    } catch (wrapped) {
      onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
    }
  };

  const unsubTeam = onSnapshot(
    query(col, where('isTeamResource', '==', true)),
    (snap) => {
      buckets.team.clear();
      snap.docs.forEach((d) =>
        buckets.team.set(d.id, {
          id: d.id,
          ...(d.data() as Omit<CrmFileRecord, 'id'>),
        })
      );
      emitMerged();
    },
    handleErr
  );

  const unsubAssigned = onSnapshot(
    query(col, where('assignedToUid', '==', user.uid)),
    (snap) => {
      buckets.assigned.clear();
      snap.docs.forEach((d) =>
        buckets.assigned.set(d.id, {
          id: d.id,
          ...(d.data() as Omit<CrmFileRecord, 'id'>),
        })
      );
      emitMerged();
    },
    handleErr
  );

  const unsubMine = onSnapshot(
    query(col, where('uploadedByUid', '==', user.uid)),
    (snap) => {
      buckets.mine.clear();
      snap.docs.forEach((d) =>
        buckets.mine.set(d.id, {
          id: d.id,
          ...(d.data() as Omit<CrmFileRecord, 'id'>),
        })
      );
      emitMerged();
    },
    handleErr
  );

  return () => {
    unsubTeam();
    unsubAssigned();
    unsubMine();
  };
}

export async function uploadCrmFileToServer(
  user: User,
  fileName: string,
  mimeType: string,
  base64Data: string
): Promise<{ fileUrl: string; fileSizeBytes: number; fileName: string }> {
  const token = await user.getIdToken();
  const res = await fetch('/api/crm-files/upload', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ fileName, mimeType, base64Data }),
  });
  const data = (await res.json()) as {
    error?: string;
    fileUrl?: string;
    fileSizeBytes?: number;
    fileName?: string;
  };
  if (!res.ok || !data.fileUrl) {
    throw new Error(data.error || 'Could not upload CRM file to server.');
  }
  return {
    fileUrl: data.fileUrl,
    fileSizeBytes: data.fileSizeBytes || 0,
    fileName: data.fileName || fileName,
  };
}

export async function downloadServerCrmFile(
  user: User,
  fileUrl: string,
  downloadName: string
): Promise<void> {
  const token = await user.getIdToken();
  const res = await fetch(fileUrl, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    throw new Error('CRM file could not be downloaded from server.');
  }
  const blob = await res.blob();
  const blobUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = blobUrl;
  anchor.setAttribute('download', downloadName);
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
}

export async function createCrmFileRecord(
  user: User,
  input: {
    title: string;
    fileName: string;
    category: CrmFileCategory;
    mimeType: string;
    fileSizeBytes: number;
    storageMode: CrmFileStorageMode;
    fileUrl?: string;
    textContent?: string;
    leadId?: string;
    leadName?: string;
    assignedToUid?: string;
    isTeamResource: boolean;
    notes?: string;
  }
): Promise<string> {
  const fileId = sanitizeId('crmfile');
  const path = `crm_files/${fileId}`;

  const cleanTitle = input.title.trim().slice(0, 120);
  const cleanFileName = input.fileName.trim().slice(0, 180);
  const cleanMime = (input.mimeType || 'application/octet-stream')
    .trim()
    .slice(0, 120);
  const cleanLeadId = input.isTeamResource
    ? ''
    : (input.leadId || '').trim().slice(0, 128);
  const cleanLeadName = input.isTeamResource
    ? ''
    : (input.leadName || '').trim().slice(0, 100);
  const assignedToUid = (input.assignedToUid || user.uid).trim().slice(0, 128);
  const actorName = (
    user.displayName ||
    user.email?.split('@')[0] ||
    'Advisor'
  )
    .trim()
    .slice(0, 100);

  if (cleanTitle.length < 2) {
    throw new Error('File title must be at least 2 characters.');
  }
  if (!cleanFileName) {
    throw new Error('File name is required.');
  }

  const payload: Record<string, unknown> = {
    title: cleanTitle,
    fileName: cleanFileName,
    category: input.category,
    mimeType: cleanMime.length >= 3 ? cleanMime : 'application/octet-stream',
    fileSizeBytes: Math.min(10485760, Math.max(0, Math.round(input.fileSizeBytes || 0))),
    storageMode: input.storageMode,
    leadId: cleanLeadId,
    leadName: cleanLeadName,
    assignedToUid,
    isTeamResource: Boolean(input.isTeamResource && !cleanLeadId),
    uploadedByUid: user.uid,
    uploadedByName: actorName,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.fileUrl?.trim()) {
    payload.fileUrl = input.fileUrl.trim().slice(0, 500);
  }
  if (input.textContent?.trim()) {
    payload.textContent = input.textContent.slice(0, 30000);
  }
  if (input.notes?.trim()) {
    payload.notes = input.notes.trim().slice(0, 500);
  }

  try {
    await setDoc(doc(db, 'crm_files', fileId), payload);
    return fileId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCrmFileRecord(
  fileId: string,
  file: CrmFileRecord,
  patch: Partial<{
    title: string;
    category: CrmFileCategory;
    notes: string;
  }>
): Promise<void> {
  const path = `crm_files/${fileId}`;
  const cleanTitle = (patch.title ?? file.title).trim().slice(0, 120);
  if (cleanTitle.length < 2) {
    throw new Error('Document title must be at least 2 characters.');
  }
  const updateData: Record<string, unknown> = {
    title: cleanTitle,
    category: patch.category ?? file.category,
    notes: (patch.notes ?? file.notes ?? '').trim().slice(0, 500),
    updatedAt: serverTimestamp(),
  };
  try {
    await updateDoc(doc(db, 'crm_files', fileId), updateData);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCrmFileRecord(fileId: string): Promise<void> {
  const path = `crm_files/${fileId}`;
  try {
    await deleteDoc(doc(db, 'crm_files', fileId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export type PaymentFrequency = 'monthly' | 'quarterly' | 'half_yearly' | 'annual';
export type PolicyStatus = 'active' | 'grace_period' | 'lapsed' | 'matured';

export interface PolicyRecord {
  id: string;
  policyNumber: string;
  leadId?: string;
  customerName: string;
  phone: string;
  email: string;
  insuranceCompany?: string;
  planName: string;
  policyTermYears?: number;
  premiumPaymentTermYears?: number;
  maturityDate?: string;
  pendingPaymentAmount?: number;
  sumAssuredCrore: number;
  annualPremium: number;
  paymentFrequency: PaymentFrequency;
  status: PolicyStatus;
  issueDate: string;
  nextDueDate: string;
  lastPaymentDate?: string;
  nomineeName: string;
  nomineeRelation: string;
  commissionEarned: number;
  assignedToUid: string;
  assignedToName: string;
  notes?: string;
  createdByUid: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type ClaimType =
  | 'death'
  | 'critical_illness'
  | 'maturity'
  | 'rider'
  | 'express_4hr';
export type ClaimStatus = 'submitted' | 'under_review' | 'approved' | 'settled';

export interface ClaimRecord {
  id: string;
  claimNumber: string;
  policyId?: string;
  policyNumber: string;
  planName: string;
  customerName: string;
  claimantName: string;
  claimantRelation: string;
  claimantPhone: string;
  claimantEmail: string;
  claimType: ClaimType;
  amountClaimed: number;
  status: ClaimStatus;
  submittedDate: string;
  settlementTargetDate?: string;
  requiredDocsSummary?: string;
  notes?: string;
  assignedToUid: string;
  assignedToName: string;
  createdByUid: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export function computeNextRenewalDate(
  currentDueDate: string,
  frequency: PaymentFrequency
): string {
  const base = /^\d{4}-\d{2}-\d{2}$/.test(currentDueDate)
    ? new Date(`${currentDueDate}T00:00:00`)
    : new Date();
  const monthsToAdd =
    frequency === 'monthly'
      ? 1
      : frequency === 'quarterly'
        ? 3
        : frequency === 'half_yearly'
          ? 6
          : 12;
  base.setMonth(base.getMonth() + monthsToAdd);
  const y = base.getFullYear();
  const m = String(base.getMonth() + 1).padStart(2, '0');
  const d = String(base.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function subscribeToPolicies(
  user: User,
  admin: boolean,
  activeAdvisor: boolean,
  onData: (policies: PolicyRecord[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = 'policies';
  const col = collection(db, path);
  const canListAll = isBootstrapAdminEmail(user.email);
  const q = canListAll
    ? query(col, orderBy('updatedAt', 'desc'))
    : activeAdvisor || admin
      ? query(col, where('assignedToUid', '==', user.uid))
      : query(col, where('createdByUid', '==', user.uid));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: PolicyRecord[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<PolicyRecord, 'id'>),
      }));
      items.sort((a, b) => (a.nextDueDate || '').localeCompare(b.nextDueDate || ''));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function createPolicyRecord(
  user: User,
  input: {
    policyNumber: string;
    leadId?: string;
    customerName: string;
    phone: string;
    email: string;
    insuranceCompany?: string;
    planName: string;
    policyTermYears?: number;
    premiumPaymentTermYears?: number;
    maturityDate?: string;
    pendingPaymentAmount?: number;
    sumAssuredCrore: number;
    annualPremium: number;
    paymentFrequency: PaymentFrequency;
    status?: PolicyStatus;
    issueDate: string;
    nextDueDate: string;
    lastPaymentDate?: string;
    nomineeName: string;
    nomineeRelation: string;
    commissionEarned?: number;
    assignedToUid?: string;
    assignedToName?: string;
    notes?: string;
  }
): Promise<string> {
  const policyId = sanitizeId('pol');
  const path = `policies/${policyId}`;

  const cleanPolicyNo = input.policyNumber.trim().slice(0, 40);
  const cleanName = input.customerName.trim().slice(0, 100);
  const cleanPhone = input.phone.trim().slice(0, 20);
  const cleanEmail = input.email.trim().slice(0, 120);
  const cleanPlan = input.planName.trim().slice(0, 100);
  const cleanNominee = input.nomineeName.trim().slice(0, 100);
  const cleanRelation = input.nomineeRelation.trim().slice(0, 60);

  if (cleanPolicyNo.length < 3) {
    throw new Error('Policy number must be at least 3 characters.');
  }
  if (cleanName.length < 2) {
    throw new Error('Customer name must be at least 2 characters.');
  }
  if (!PHONE_REGEX.test(cleanPhone)) {
    throw new Error('Phone number must be 8–20 digits/characters.');
  }
  if (!EMAIL_REGEX.test(cleanEmail)) {
    throw new Error('Please enter a valid customer email.');
  }
  if (cleanNominee.length < 2 || cleanRelation.length < 2) {
    throw new Error('Nominee name and relation are required.');
  }

  const safeSumAssured = Math.min(
    100,
    Math.max(0.1, Number(input.sumAssuredCrore) || 1)
  );
  const safeAnnual = Math.min(
    100000000,
    Math.max(1000, Math.round(Number(input.annualPremium) || 12000))
  );
  const safeCommission = Math.min(
    10000000,
    Math.max(
      0,
      Math.round(
        input.commissionEarned !== undefined
          ? Number(input.commissionEarned)
          : safeAnnual * 0.15
      )
    )
  );

  const actorName = (
    user.displayName ||
    user.email?.split('@')[0] ||
    'Advisor'
  )
    .trim()
    .slice(0, 100);

  const payload: Record<string, unknown> = {
    policyNumber: cleanPolicyNo,
    customerName: cleanName,
    phone: cleanPhone,
    email: cleanEmail,
    insuranceCompany: (input.insuranceCompany || 'Tata AIA Life Insurance').trim().slice(0, 80),
    planName: cleanPlan,
    sumAssuredCrore: safeSumAssured,
    annualPremium: safeAnnual,
    paymentFrequency: input.paymentFrequency,
    status: input.status || 'active',
    issueDate: input.issueDate.trim().slice(0, 40) || getTodayDateInput(),
    nextDueDate:
      input.nextDueDate.trim().slice(0, 40) ||
      computeNextRenewalDate(getTodayDateInput(), input.paymentFrequency),
    nomineeName: cleanNominee,
    nomineeRelation: cleanRelation,
    commissionEarned: safeCommission,
    assignedToUid: (input.assignedToUid || user.uid).trim().slice(0, 128),
    assignedToName: (input.assignedToName || actorName).trim().slice(0, 100),
    createdByUid: user.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.policyTermYears && Number.isFinite(input.policyTermYears)) {
    payload.policyTermYears = Math.min(100, Math.max(1, Math.round(input.policyTermYears)));
  }
  if (input.premiumPaymentTermYears && Number.isFinite(input.premiumPaymentTermYears)) {
    payload.premiumPaymentTermYears = Math.min(
      100,
      Math.max(1, Math.round(input.premiumPaymentTermYears))
    );
  }
  if (input.maturityDate?.trim()) {
    payload.maturityDate = input.maturityDate.trim().slice(0, 40);
  }
  if (input.pendingPaymentAmount !== undefined && Number.isFinite(input.pendingPaymentAmount)) {
    payload.pendingPaymentAmount = Math.min(
      100000000,
      Math.max(0, Math.round(input.pendingPaymentAmount))
    );
  }
  if (input.leadId?.trim()) {
    payload.leadId = input.leadId.trim().slice(0, 128);
  }
  if (input.lastPaymentDate?.trim()) {
    payload.lastPaymentDate = input.lastPaymentDate.trim().slice(0, 40);
  }
  if (input.notes?.trim()) {
    payload.notes = input.notes.trim().slice(0, 500);
  }

  try {
    await setDoc(doc(db, 'policies', policyId), payload);
    return policyId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updatePolicyRecord(
  user: User,
  policy: PolicyRecord,
  patch: Partial<{
    policyNumber: string;
    customerName: string;
    phone: string;
    email: string;
    insuranceCompany: string;
    planName: string;
    policyTermYears: number;
    premiumPaymentTermYears: number;
    maturityDate: string;
    pendingPaymentAmount: number;
    sumAssuredCrore: number;
    annualPremium: number;
    paymentFrequency: PaymentFrequency;
    status: PolicyStatus;
    issueDate: string;
    nextDueDate: string;
    lastPaymentDate: string;
    nomineeName: string;
    nomineeRelation: string;
    notes: string;
    commissionEarned: number;
    assignedToUid: string;
    assignedToName: string;
  }>,
  isAdminUser: boolean
): Promise<void> {
  const path = `policies/${policy.id}`;
  const ref = doc(db, 'policies', policy.id);

  const nextPolicyNo =
    isAdminUser && patch.policyNumber !== undefined
      ? patch.policyNumber.trim().slice(0, 40)
      : policy.policyNumber;
  const nextName = (patch.customerName ?? policy.customerName).trim().slice(0, 100);
  const nextPhone = (patch.phone ?? policy.phone).trim().slice(0, 20);
  const nextEmail = (patch.email ?? policy.email).trim().slice(0, 120);
  const nextPlan = (patch.planName ?? policy.planName).trim().slice(0, 100);
  const nextNominee = (patch.nomineeName ?? policy.nomineeName).trim().slice(0, 100);
  const nextRelation = (patch.nomineeRelation ?? policy.nomineeRelation).trim().slice(0, 60);

  if (nextPolicyNo.length < 3) throw new Error('Policy number must be at least 3 characters.');
  if (nextName.length < 2) throw new Error('Customer name must be at least 2 characters.');
  if (!PHONE_REGEX.test(nextPhone)) throw new Error('Phone must be 8–20 digits.');
  if (!EMAIL_REGEX.test(nextEmail)) throw new Error('Valid customer email is required.');
  if (nextNominee.length < 2 || nextRelation.length < 2) {
    throw new Error('Nominee name and relation are required.');
  }

  const nextData: Record<string, unknown> = {
    policyNumber: nextPolicyNo,
    customerName: nextName,
    phone: nextPhone,
    email: nextEmail,
    insuranceCompany: (
      patch.insuranceCompany ??
      policy.insuranceCompany ??
      'Tata AIA Life Insurance'
    )
      .trim()
      .slice(0, 80),
    planName: nextPlan,
    sumAssuredCrore: Math.min(
      100,
      Math.max(0.1, Number(patch.sumAssuredCrore ?? policy.sumAssuredCrore) || 1)
    ),
    annualPremium: Math.min(
      100000000,
      Math.max(1000, Math.round(Number(patch.annualPremium ?? policy.annualPremium) || 12000))
    ),
    paymentFrequency: patch.paymentFrequency ?? policy.paymentFrequency,
    status: patch.status ?? policy.status,
    issueDate: (patch.issueDate ?? policy.issueDate).trim().slice(0, 40),
    nextDueDate: (patch.nextDueDate ?? policy.nextDueDate).trim().slice(0, 40),
    nomineeName: nextNominee,
    nomineeRelation: nextRelation,
    commissionEarned: Math.min(
      10000000,
      Math.max(0, Math.round(Number(patch.commissionEarned ?? policy.commissionEarned) || 0))
    ),
    assignedToUid: policy.assignedToUid,
    assignedToName: policy.assignedToName,
    createdByUid: policy.createdByUid,
    createdAt: policy.createdAt ?? serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const termYrs = patch.policyTermYears ?? policy.policyTermYears;
  if (termYrs && Number.isFinite(termYrs)) {
    nextData.policyTermYears = Math.min(100, Math.max(1, Math.round(termYrs)));
  }
  const pptYrs = patch.premiumPaymentTermYears ?? policy.premiumPaymentTermYears;
  if (pptYrs && Number.isFinite(pptYrs)) {
    nextData.premiumPaymentTermYears = Math.min(100, Math.max(1, Math.round(pptYrs)));
  }
  const matDate = patch.maturityDate ?? policy.maturityDate;
  if (matDate !== undefined) nextData.maturityDate = matDate.trim().slice(0, 40);
  const pendAmt = patch.pendingPaymentAmount ?? policy.pendingPaymentAmount;
  if (pendAmt !== undefined && Number.isFinite(pendAmt)) {
    nextData.pendingPaymentAmount = Math.min(100000000, Math.max(0, Math.round(pendAmt)));
  }

  if (policy.leadId) nextData.leadId = policy.leadId;
  const lastPaid = patch.lastPaymentDate ?? policy.lastPaymentDate;
  if (lastPaid) nextData.lastPaymentDate = lastPaid.slice(0, 40);
  const notes = patch.notes ?? policy.notes;
  if (notes !== undefined) nextData.notes = notes.trim().slice(0, 500);

  if (isAdminUser && patch.assignedToUid && patch.assignedToName) {
    nextData.assignedToUid = patch.assignedToUid;
    nextData.assignedToName = patch.assignedToName;
  }

  void user;
  try {
    await updateDoc(ref, nextData);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePolicyRecord(policyId: string): Promise<void> {
  const path = `policies/${policyId}`;
  try {
    await deleteDoc(doc(db, 'policies', policyId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeToClaims(
  user: User,
  admin: boolean,
  activeAdvisor: boolean,
  onData: (claims: ClaimRecord[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = 'claims';
  const col = collection(db, path);
  const canListAll = isBootstrapAdminEmail(user.email);
  const q = canListAll
    ? query(col, orderBy('updatedAt', 'desc'))
    : activeAdvisor || admin
      ? query(col, where('assignedToUid', '==', user.uid))
      : query(col, where('createdByUid', '==', user.uid));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: ClaimRecord[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ClaimRecord, 'id'>),
      }));
      items.sort((a, b) => {
        const ta = a.updatedAt?.toMillis?.() ?? 0;
        const tb = b.updatedAt?.toMillis?.() ?? 0;
        return tb - ta;
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function createClaimRecord(
  user: User,
  input: {
    claimNumber: string;
    policyId?: string;
    policyNumber: string;
    planName: string;
    customerName: string;
    claimantName: string;
    claimantRelation: string;
    claimantPhone: string;
    claimantEmail: string;
    claimType: ClaimType;
    amountClaimed: number;
    status?: ClaimStatus;
    submittedDate?: string;
    settlementTargetDate?: string;
    requiredDocsSummary?: string;
    notes?: string;
    assignedToUid?: string;
    assignedToName?: string;
  }
): Promise<string> {
  const claimId = sanitizeId('clm');
  const path = `claims/${claimId}`;

  const cleanClaimNo = input.claimNumber.trim().slice(0, 40);
  const cleanPolicyNo = input.policyNumber.trim().slice(0, 40);
  const cleanCustomer = input.customerName.trim().slice(0, 100);
  const cleanClaimant = input.claimantName.trim().slice(0, 100);
  const cleanRelation = input.claimantRelation.trim().slice(0, 60);
  const cleanPhone = input.claimantPhone.trim().slice(0, 20);
  const cleanEmail = input.claimantEmail.trim().slice(0, 120);

  if (cleanClaimNo.length < 3 || cleanPolicyNo.length < 3) {
    throw new Error('Claim number and policy number are required.');
  }
  if (cleanCustomer.length < 2 || cleanClaimant.length < 2) {
    throw new Error('Customer and claimant names are required.');
  }
  if (!PHONE_REGEX.test(cleanPhone)) {
    throw new Error('Claimant phone must be 8–20 digits/characters.');
  }
  if (!EMAIL_REGEX.test(cleanEmail)) {
    throw new Error('Valid claimant email is required.');
  }

  const safeAmount = Math.min(
    1000000000,
    Math.max(1000, Math.round(Number(input.amountClaimed) || 100000))
  );

  const actorName = (
    user.displayName ||
    user.email?.split('@')[0] ||
    'Advisor'
  )
    .trim()
    .slice(0, 100);

  const payload: Record<string, unknown> = {
    claimNumber: cleanClaimNo,
    policyNumber: cleanPolicyNo,
    planName: input.planName.trim().slice(0, 100),
    customerName: cleanCustomer,
    claimantName: cleanClaimant,
    claimantRelation: cleanRelation || 'Nominee',
    claimantPhone: cleanPhone,
    claimantEmail: cleanEmail,
    claimType: input.claimType,
    amountClaimed: safeAmount,
    status: input.status || 'submitted',
    submittedDate: input.submittedDate || getTodayDateInput(),
    assignedToUid: (input.assignedToUid || user.uid).trim().slice(0, 128),
    assignedToName: (input.assignedToName || actorName).trim().slice(0, 100),
    createdByUid: user.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.policyId?.trim()) payload.policyId = input.policyId.trim().slice(0, 128);
  if (input.settlementTargetDate?.trim()) {
    payload.settlementTargetDate = input.settlementTargetDate.trim().slice(0, 40);
  }
  if (input.requiredDocsSummary?.trim()) {
    payload.requiredDocsSummary = input.requiredDocsSummary.trim().slice(0, 300);
  }
  if (input.notes?.trim()) payload.notes = input.notes.trim().slice(0, 500);

  try {
    await setDoc(doc(db, 'claims', claimId), payload);
    return claimId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateClaimRecord(
  user: User,
  claim: ClaimRecord,
  patch: Partial<{
    claimantName: string;
    claimantRelation: string;
    claimantPhone: string;
    claimantEmail: string;
    claimType: ClaimType;
    amountClaimed: number;
    status: ClaimStatus;
    settlementTargetDate: string;
    requiredDocsSummary: string;
    notes: string;
  }>
): Promise<void> {
  const path = `claims/${claim.id}`;
  const ref = doc(db, 'claims', claim.id);

  const nextData: Record<string, unknown> = {
    claimNumber: claim.claimNumber,
    policyNumber: claim.policyNumber,
    planName: claim.planName,
    customerName: claim.customerName,
    claimantName: (patch.claimantName ?? claim.claimantName).trim().slice(0, 100),
    claimantRelation: (patch.claimantRelation ?? claim.claimantRelation)
      .trim()
      .slice(0, 60),
    claimantPhone: (patch.claimantPhone ?? claim.claimantPhone)
      .trim()
      .slice(0, 20),
    claimantEmail: (patch.claimantEmail ?? claim.claimantEmail)
      .trim()
      .slice(0, 120),
    claimType: patch.claimType ?? claim.claimType,
    amountClaimed: Math.min(
      1000000000,
      Math.max(1000, Math.round(Number(patch.amountClaimed ?? claim.amountClaimed) || 100000))
    ),
    status: patch.status ?? claim.status,
    submittedDate: claim.submittedDate,
    assignedToUid: claim.assignedToUid,
    assignedToName: claim.assignedToName,
    createdByUid: claim.createdByUid,
    createdAt: claim.createdAt ?? serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (claim.policyId) nextData.policyId = claim.policyId;
  const targetDate = patch.settlementTargetDate ?? claim.settlementTargetDate;
  if (targetDate !== undefined) nextData.settlementTargetDate = targetDate.slice(0, 40);
  const docsSummary = patch.requiredDocsSummary ?? claim.requiredDocsSummary;
  if (docsSummary !== undefined) nextData.requiredDocsSummary = docsSummary.trim().slice(0, 300);
  const notes = patch.notes ?? claim.notes;
  if (notes !== undefined) nextData.notes = notes.trim().slice(0, 500);

  void user;
  try {
    await updateDoc(ref, nextData);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteClaimRecord(claimId: string): Promise<void> {
  const path = `claims/${claimId}`;
  try {
    await deleteDoc(doc(db, 'claims', claimId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export type GrievanceCategory =
  | 'billing'
  | 'policy_servicing'
  | 'nominee_update'
  | 'claim_delay'
  | 'mis_selling'
  | 'portal_access';

export type GrievancePriority = 'high' | 'medium' | 'low';

export type GrievanceStatus = 'open' | 'in_progress' | 'resolved' | 'escalated';

export interface GrievanceRecord {
  id: string;
  ticketNumber: string;
  policyId?: string;
  policyNumber?: string;
  customerName: string;
  phone: string;
  email: string;
  category: GrievanceCategory;
  subject: string;
  description: string;
  priority: GrievancePriority;
  status: GrievanceStatus;
  slaDueDate: string;
  resolutionNotes?: string;
  assignedToUid: string;
  assignedToName: string;
  createdByUid: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export function subscribeToGrievances(
  user: User,
  admin: boolean,
  activeAdvisor: boolean,
  onData: (grievances: GrievanceRecord[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = 'grievances';
  const col = collection(db, path);
  const canListAll = isBootstrapAdminEmail(user.email);
  const q = canListAll
    ? query(col, orderBy('updatedAt', 'desc'))
    : activeAdvisor || admin
      ? query(col, where('assignedToUid', '==', user.uid))
      : query(col, where('createdByUid', '==', user.uid));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: GrievanceRecord[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<GrievanceRecord, 'id'>),
      }));
      items.sort((a, b) => {
        const ta = a.updatedAt?.toMillis?.() ?? 0;
        const tb = b.updatedAt?.toMillis?.() ?? 0;
        return tb - ta;
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function createGrievanceRecord(
  user: User,
  input: {
    ticketNumber: string;
    policyId?: string;
    policyNumber?: string;
    customerName: string;
    phone: string;
    email: string;
    category: GrievanceCategory;
    subject: string;
    description: string;
    priority: GrievancePriority;
    slaDueDate?: string;
    assignedToUid?: string;
    assignedToName?: string;
  }
): Promise<string> {
  const grievanceId = sanitizeId('grv');
  const path = `grievances/${grievanceId}`;

  const cleanTicket = input.ticketNumber.trim().slice(0, 40);
  const cleanName = input.customerName.trim().slice(0, 100);
  const cleanPhone = input.phone.trim().slice(0, 20);
  const cleanEmail = input.email.trim().slice(0, 120);
  const cleanSubject = input.subject.trim().slice(0, 160);
  const cleanDesc = input.description.trim().slice(0, 800);

  if (cleanTicket.length < 3 || cleanName.length < 2) {
    throw new Error('Ticket number and customer name are required.');
  }
  if (!PHONE_REGEX.test(cleanPhone)) {
    throw new Error('Phone number must be 8–20 digits/characters.');
  }
  if (!EMAIL_REGEX.test(cleanEmail)) {
    throw new Error('Valid customer email is required.');
  }
  if (cleanSubject.length < 3 || cleanDesc.length < 3) {
    throw new Error('Subject and issue description must be at least 3 characters.');
  }

  const actorName = (
    user.displayName ||
    user.email?.split('@')[0] ||
    'Advisor'
  )
    .trim()
    .slice(0, 100);

  const payload: Record<string, unknown> = {
    ticketNumber: cleanTicket,
    customerName: cleanName,
    phone: cleanPhone,
    email: cleanEmail,
    category: input.category,
    subject: cleanSubject,
    description: cleanDesc,
    priority: input.priority,
    status: 'open',
    slaDueDate: input.slaDueDate?.trim().slice(0, 40) || addDaysToDateInput(3),
    assignedToUid: (input.assignedToUid || user.uid).trim().slice(0, 128),
    assignedToName: (input.assignedToName || actorName).trim().slice(0, 100),
    createdByUid: user.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.policyId?.trim()) payload.policyId = input.policyId.trim().slice(0, 128);
  if (input.policyNumber?.trim()) {
    payload.policyNumber = input.policyNumber.trim().slice(0, 40);
  }

  try {
    await setDoc(doc(db, 'grievances', grievanceId), payload);
    return grievanceId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateGrievanceRecord(
  user: User,
  grievance: GrievanceRecord,
  patch: Partial<{
    category: GrievanceCategory;
    subject: string;
    description: string;
    priority: GrievancePriority;
    status: GrievanceStatus;
    slaDueDate: string;
    resolutionNotes: string;
  }>
): Promise<void> {
  const path = `grievances/${grievance.id}`;
  const ref = doc(db, 'grievances', grievance.id);

  const nextData: Record<string, unknown> = {
    ticketNumber: grievance.ticketNumber,
    customerName: grievance.customerName,
    phone: grievance.phone,
    email: grievance.email,
    category: patch.category ?? grievance.category,
    subject: (patch.subject ?? grievance.subject).trim().slice(0, 160),
    description: (patch.description ?? grievance.description).trim().slice(0, 800),
    priority: patch.priority ?? grievance.priority,
    status: patch.status ?? grievance.status,
    slaDueDate: (patch.slaDueDate ?? grievance.slaDueDate).slice(0, 40),
    assignedToUid: grievance.assignedToUid,
    assignedToName: grievance.assignedToName,
    createdByUid: grievance.createdByUid,
    createdAt: grievance.createdAt ?? serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (grievance.policyId) nextData.policyId = grievance.policyId;
  if (grievance.policyNumber) nextData.policyNumber = grievance.policyNumber;
  const resolutionNotes = patch.resolutionNotes ?? grievance.resolutionNotes;
  if (resolutionNotes !== undefined) {
    nextData.resolutionNotes = resolutionNotes.trim().slice(0, 500);
  }

  void user;
  try {
    await updateDoc(ref, nextData);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteGrievanceRecord(grievanceId: string): Promise<void> {
  const path = `grievances/${grievanceId}`;
  try {
    await deleteDoc(doc(db, 'grievances', grievanceId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeToLeadTags(
  user: User,
  admin: boolean,
  activeAdvisor: boolean,
  onData: (tags: LeadTagRecord[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = 'lead_tags';
  const col = collection(db, path);
  const q = isBootstrapAdminEmail(user.email)
    ? query(col)
    : activeAdvisor || admin
      ? query(col, where('isTeamTag', '==', true))
      : query(col, where('createdByUid', '==', user.uid));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: LeadTagRecord[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<LeadTagRecord, 'id'>),
      }));
      items.sort((a, b) => a.name.localeCompare(b.name));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function createLeadTag(
  user: User,
  input: {
    name: string;
    color: LeadTagColor;
    isTeamTag?: boolean;
  }
): Promise<string> {
  const tagId = sanitizeId('tag');
  const path = `lead_tags/${tagId}`;
  const cleanName = input.name.trim().slice(0, 32);
  if (cleanName.length < 1) {
    throw new Error('Tag name is required (1–32 characters).');
  }

  const actorName = (
    user.displayName ||
    user.email?.split('@')[0] ||
    'Advisor'
  )
    .trim()
    .slice(0, 100);

  const payload = {
    name: cleanName,
    color: input.color,
    isTeamTag: input.isTeamTag ?? true,
    createdByUid: user.uid,
    createdByName: actorName,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'lead_tags', tagId), payload);
    return tagId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateLeadTag(
  tagId: string,
  tag: LeadTagRecord,
  patch: { name: string; color: LeadTagColor }
): Promise<void> {
  const path = `lead_tags/${tagId}`;
  const cleanName = patch.name.trim().slice(0, 32);
  if (cleanName.length < 1) {
    throw new Error('Tag name is required (1–32 characters).');
  }

  try {
    await updateDoc(doc(db, 'lead_tags', tagId), {
      name: cleanName,
      color: patch.color,
      isTeamTag: tag.isTeamTag,
      createdByUid: tag.createdByUid,
      createdByName: tag.createdByName,
      createdAt: tag.createdAt ?? serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteLeadTag(tagId: string): Promise<void> {
  const path = `lead_tags/${tagId}`;
  try {
    await deleteDoc(doc(db, 'lead_tags', tagId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/* ==========================================================================
   CUSTOMER MANAGEMENT (/customers)
   ========================================================================== */

export type CustomerGender = 'Male' | 'Female' | 'Other';

export interface CustomerRecord {
  id: string;
  fullName: string;
  phone: string;
  whatsappNumber?: string;
  email: string;
  dateOfBirth?: string;
  anniversaryDate?: string;
  age?: number;
  gender?: CustomerGender;
  address?: string;
  city?: string;
  occupation?: string;
  annualIncome?: number;
  familyDetails?: string;
  nomineeName?: string;
  nomineeRelation?: string;
  previousPoliciesSummary?: string;
  whatsappConsent?: boolean;
  notes?: string;
  assignedToUid: string;
  assignedToName: string;
  createdByUid: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type CreateCustomerInput = {
  fullName: string;
  phone: string;
  whatsappNumber?: string;
  email: string;
  dateOfBirth?: string;
  anniversaryDate?: string;
  age?: number;
  gender?: CustomerGender;
  address?: string;
  city?: string;
  occupation?: string;
  annualIncome?: number;
  familyDetails?: string;
  nomineeName?: string;
  nomineeRelation?: string;
  previousPoliciesSummary?: string;
  whatsappConsent?: boolean;
  notes?: string;
  assignedToUid?: string;
  assignedToName?: string;
};

export function subscribeToCustomers(
  user: User,
  admin: boolean,
  activeAdvisor: boolean,
  onData: (customers: CustomerRecord[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = 'customers';
  const col = collection(db, path);
  const canListAll = isBootstrapAdminEmail(user.email);
  const q = canListAll
    ? query(col, orderBy('updatedAt', 'desc'))
    : activeAdvisor || admin
      ? query(col, where('assignedToUid', '==', user.uid))
      : query(col, where('createdByUid', '==', user.uid));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: CustomerRecord[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<CustomerRecord, 'id'>),
      }));
      items.sort((a, b) => {
        const ta = a.updatedAt?.toMillis?.() ?? 0;
        const tb = b.updatedAt?.toMillis?.() ?? 0;
        return tb - ta;
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function createCustomerRecord(
  user: User,
  input: CreateCustomerInput
): Promise<string> {
  const customerId = sanitizeId('cust');
  const path = `customers/${customerId}`;
  const cleanName = input.fullName.trim().slice(0, 100);
  const cleanPhone = input.phone.trim().slice(0, 20);
  const cleanEmail = input.email.trim().slice(0, 120);

  if (cleanName.length < 2) throw new Error('Customer name must be at least 2 characters.');
  if (!PHONE_REGEX.test(cleanPhone)) throw new Error('Phone must be 8–20 digits/characters.');
  if (cleanEmail.length < 5 || !cleanEmail.includes('@')) {
    throw new Error('Valid email address is required.');
  }

  const actorName = (
    user.displayName ||
    user.email?.split('@')[0] ||
    'Advisor'
  )
    .trim()
    .slice(0, 100);

  const payload: Record<string, unknown> = {
    fullName: cleanName,
    phone: cleanPhone,
    email: cleanEmail,
    whatsappConsent: input.whatsappConsent ?? true,
    assignedToUid: (input.assignedToUid || user.uid).trim().slice(0, 128),
    assignedToName: (input.assignedToName || actorName).trim().slice(0, 100),
    createdByUid: user.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.whatsappNumber?.trim()) payload.whatsappNumber = input.whatsappNumber.trim().slice(0, 20);
  if (input.dateOfBirth?.trim()) payload.dateOfBirth = input.dateOfBirth.trim().slice(0, 20);
  if (input.anniversaryDate?.trim()) {
    payload.anniversaryDate = input.anniversaryDate.trim().slice(0, 20);
  }
  if (input.age !== undefined && Number.isFinite(input.age)) {
    payload.age = Math.min(110, Math.max(0, Math.round(input.age)));
  }
  if (input.gender) payload.gender = input.gender;
  if (input.address?.trim()) payload.address = input.address.trim().slice(0, 240);
  if (input.city?.trim()) payload.city = input.city.trim().slice(0, 80);
  if (input.occupation?.trim()) payload.occupation = input.occupation.trim().slice(0, 100);
  if (input.annualIncome !== undefined && Number.isFinite(input.annualIncome)) {
    payload.annualIncome = Math.min(1000000000, Math.max(0, Math.round(input.annualIncome)));
  }
  if (input.familyDetails?.trim()) payload.familyDetails = input.familyDetails.trim().slice(0, 400);
  if (input.nomineeName?.trim()) payload.nomineeName = input.nomineeName.trim().slice(0, 100);
  if (input.nomineeRelation?.trim()) {
    payload.nomineeRelation = input.nomineeRelation.trim().slice(0, 60);
  }
  if (input.previousPoliciesSummary?.trim()) {
    payload.previousPoliciesSummary = input.previousPoliciesSummary.trim().slice(0, 400);
  }
  if (input.notes?.trim()) payload.notes = input.notes.trim().slice(0, 500);

  try {
    await setDoc(doc(db, 'customers', customerId), payload);
    return customerId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCustomerRecord(
  customer: CustomerRecord,
  patch: Partial<CreateCustomerInput>,
  isAdminUser: boolean
): Promise<void> {
  const path = `customers/${customer.id}`;
  const cleanName = (patch.fullName ?? customer.fullName).trim().slice(0, 100);
  const cleanPhone = (patch.phone ?? customer.phone).trim().slice(0, 20);
  const cleanEmail = (patch.email ?? customer.email).trim().slice(0, 120);

  if (cleanName.length < 2) throw new Error('Customer name must be at least 2 characters.');
  if (!PHONE_REGEX.test(cleanPhone)) throw new Error('Phone must be 8–20 digits/characters.');
  if (cleanEmail.length < 5 || !cleanEmail.includes('@')) {
    throw new Error('Valid email address is required.');
  }

  const updateData: Record<string, unknown> = {
    fullName: cleanName,
    phone: cleanPhone,
    email: cleanEmail,
    whatsappNumber: (patch.whatsappNumber ?? customer.whatsappNumber ?? '').trim().slice(0, 20),
    dateOfBirth: (patch.dateOfBirth ?? customer.dateOfBirth ?? '').trim().slice(0, 20),
    anniversaryDate: (patch.anniversaryDate ?? customer.anniversaryDate ?? '').trim().slice(0, 20),
    address: (patch.address ?? customer.address ?? '').trim().slice(0, 240),
    city: (patch.city ?? customer.city ?? '').trim().slice(0, 80),
    occupation: (patch.occupation ?? customer.occupation ?? '').trim().slice(0, 100),
    familyDetails: (patch.familyDetails ?? customer.familyDetails ?? '').trim().slice(0, 400),
    nomineeName: (patch.nomineeName ?? customer.nomineeName ?? '').trim().slice(0, 100),
    nomineeRelation: (patch.nomineeRelation ?? customer.nomineeRelation ?? '').trim().slice(0, 60),
    previousPoliciesSummary: (
      patch.previousPoliciesSummary ??
      customer.previousPoliciesSummary ??
      ''
    )
      .trim()
      .slice(0, 400),
    whatsappConsent: patch.whatsappConsent ?? customer.whatsappConsent ?? true,
    notes: (patch.notes ?? customer.notes ?? '').trim().slice(0, 500),
    updatedAt: serverTimestamp(),
  };

  if (patch.age !== undefined && Number.isFinite(patch.age)) {
    updateData.age = Math.min(110, Math.max(0, Math.round(patch.age)));
  }
  if (patch.gender) updateData.gender = patch.gender;
  if (patch.annualIncome !== undefined && Number.isFinite(patch.annualIncome)) {
    updateData.annualIncome = Math.min(1000000000, Math.max(0, Math.round(patch.annualIncome)));
  }
  if (isAdminUser && patch.assignedToUid && patch.assignedToName) {
    updateData.assignedToUid = patch.assignedToUid.trim().slice(0, 128);
    updateData.assignedToName = patch.assignedToName.trim().slice(0, 100);
  }

  try {
    await updateDoc(doc(db, 'customers', customer.id), updateData);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCustomerRecord(customerId: string): Promise<void> {
  const path = `customers/${customerId}`;
  try {
    await deleteDoc(doc(db, 'customers', customerId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/* ==========================================================================
   INSURANCE PRODUCTS CATALOG (/products) - ALL 8 CATEGORIES + MULTI-INSURER
   ========================================================================== */

export type InsuranceProductCategory =
  | 'protection'
  | 'life'
  | 'savings'
  | 'guaranteed'
  | 'child'
  | 'retirement'
  | 'investment'
  | 'other';

export interface InsuranceProductRecord {
  id: string;
  name: string;
  insuranceCompany: string;
  category: InsuranceProductCategory;
  uin?: string;
  entryAge?: string;
  coverMax?: string;
  startingPremiumMonthly: number;
  policyTermOptions?: string;
  commissionRatePct?: number;
  tagline?: string;
  taxBenefit?: string;
  highlightsText?: string;
  nriEligible?: boolean;
  isActive: boolean;
  createdByUid: string;
  createdByName: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type CreateInsuranceProductInput = {
  name: string;
  insuranceCompany: string;
  category: InsuranceProductCategory;
  uin?: string;
  entryAge?: string;
  coverMax?: string;
  startingPremiumMonthly: number;
  policyTermOptions?: string;
  commissionRatePct?: number;
  tagline?: string;
  taxBenefit?: string;
  highlightsText?: string;
  nriEligible?: boolean;
  isActive?: boolean;
};

export const DEFAULT_ALL_CATEGORY_PRODUCTS: CreateInsuranceProductInput[] = [
  {
    name: 'Sampoorna Raksha Supreme',
    insuranceCompany: 'Tata AIA Life Insurance',
    category: 'protection',
    uin: '110N160V05',
    entryAge: '18–65 Yrs',
    coverMax: 'No Upper Limit (Up to ₹25 Cr+)',
    startingPremiumMonthly: 488,
    policyTermOptions: '10–40 Years / Whole Life (Age 100)',
    commissionRatePct: 25,
    tagline: 'Pure Term Insurance with Terminal Illness & 4-Hr Express Claims',
    taxBenefit: '80C & 10(10D) Tax-Free Payout',
    highlightsText: 'Life Stage cover increment | Spouse cover rider | 18% GST waiver for NRIs',
    nriEligible: true,
    isActive: true,
  },
  {
    name: 'NRI Global Term & Wealth Shield',
    insuranceCompany: 'Tata AIA Life Insurance',
    category: 'life',
    uin: '110N171V02',
    entryAge: '18–60 Yrs',
    coverMax: '₹1 Cr – ₹25 Cr Global Cover',
    startingPremiumMonthly: 1250,
    policyTermOptions: '15–40 Years',
    commissionRatePct: 22,
    tagline: 'Life Protection tailored for NRIs & resident families via Video KYC',
    taxBenefit: '18% GST Waiver on NRE + 10(10D) Tax-Free',
    highlightsText: 'Worldwide accidental protection | Remote Tele-Medical | Multi-currency payout view',
    nriEligible: true,
    isActive: true,
  },
  {
    name: 'Fortune Guarantee Plus',
    insuranceCompany: 'Tata AIA Life Insurance',
    category: 'guaranteed',
    uin: '110N158V08',
    entryAge: '5–65 Yrs',
    coverMax: '10x Annualized Premium',
    startingPremiumMonthly: 2500,
    policyTermOptions: '20–45 Years Guaranteed Income',
    commissionRatePct: 18,
    tagline: '100% Guaranteed Regular Income + Whole Life Cover',
    taxBenefit: '100% Tax-Free Maturity u/s 10(10D)',
    highlightsText: 'Locked income for 20–45 yrs | 100% return of total premiums paid | Loan facility',
    nriEligible: true,
    isActive: true,
  },
  {
    name: 'Sanchay Plus Savings Builder',
    insuranceCompany: 'HDFC Life Insurance',
    category: 'savings',
    uin: '101N134V18',
    entryAge: '5–60 Yrs',
    coverMax: '10x–15x Annual Premium',
    startingPremiumMonthly: 3000,
    policyTermOptions: '10–25 Years',
    commissionRatePct: 16,
    tagline: 'Disciplined Long-Term Savings with Guaranteed Bonus Additions',
    taxBenefit: 'Sec 80C & Sec 10(10D) Eligible',
    highlightsText: 'Flexible PPT (5/7/10/12 yrs) | Lump sum or income payout | Joint life option',
    nriEligible: true,
    isActive: true,
  },
  {
    name: 'SmartKid Future Education Shield',
    insuranceCompany: 'ICICI Prudential Life',
    category: 'child',
    uin: '105N188V03',
    entryAge: '0–17 Yrs (Child) / 20–55 Yrs (Parent)',
    coverMax: '₹50 Lakh – ₹5 Cr Milestone Fund',
    startingPremiumMonthly: 2200,
    policyTermOptions: '10–25 Years',
    commissionRatePct: 18,
    tagline: 'Child Future Plans with Automatic Waiver of Premium on Parent Risk',
    taxBenefit: '10(10D) Education Corpus Exempt',
    highlightsText: 'Guaranteed college milestones at age 18 & 21 | Waiver of future premiums | Top-up option',
    nriEligible: true,
    isActive: true,
  },
  {
    name: 'Saral Pension & Guaranteed Annuity',
    insuranceCompany: 'Tata AIA Life Insurance',
    category: 'retirement',
    uin: '110N166V03',
    entryAge: '40–80 Yrs',
    coverMax: 'Lifelong Guaranteed Pension',
    startingPremiumMonthly: 4000,
    policyTermOptions: 'Whole Life Annuity',
    commissionRatePct: 12,
    tagline: 'Guaranteed Lifetime Retirement Pension for Self & Spouse',
    taxBenefit: '80CCC Tax Deduction on Contributions',
    highlightsText: 'Immediate & deferred annuity | Joint-life 100% spouse pension | Return of purchase price',
    nriEligible: true,
    isActive: true,
  },
  {
    name: 'Param Rakshak IV (ULIP)',
    insuranceCompany: 'Tata AIA Life Insurance',
    category: 'investment',
    uin: '110L164V02',
    entryAge: '18–60 Yrs',
    coverMax: '10x Annual Premium + Market Growth',
    startingPremiumMonthly: 3500,
    policyTermOptions: '10–30 Years',
    commissionRatePct: 14,
    tagline: 'ULIP Plans combining Life Protection & Tax-Free Equity Wealth Growth',
    taxBenefit: 'Tax-Free Wealth Switch & 10(10D)',
    highlightsText: 'Zero premium allocation charge | 11 equity/debt fund choices | Loyalty additions',
    nriEligible: true,
    isActive: true,
  },
  {
    name: 'Health & Critical Illness Rider Suite',
    insuranceCompany: 'Max Life / Multi-Insurer Desk',
    category: 'other',
    uin: 'REV-CUSTOM-2026',
    entryAge: '18–65 Yrs',
    coverMax: '₹25 Lakh – ₹2 Cr Lump Sum',
    startingPremiumMonthly: 650,
    policyTermOptions: '5–35 Years',
    commissionRatePct: 20,
    tagline: 'Custom Insurance Products & Critical Illness Cancer/Cardiac Riders',
    taxBenefit: '80D Health Premium Deduction',
    highlightsText: 'Covers 40+ critical illnesses | Lump-sum payout on diagnosis | Zero hospitalization billing hassle',
    nriEligible: true,
    isActive: true,
  },
];

export const TATA_AIA_ALL_CATEGORY_PRODUCTS: CreateInsuranceProductInput[] = [
  // 1. PROTECTION · TERM INSURANCE
  {
    name: 'Sampoorna Raksha Supreme',
    insuranceCompany: 'Tata AIA Life Insurance',
    category: 'protection',
    uin: '110N160V05',
    entryAge: '18–65 Yrs',
    coverMax: '₹50 Lakh – ₹25 Cr+',
    startingPremiumMonthly: 488,
    policyTermOptions: '10–40 Yrs / Whole Life (Age 100)',
    commissionRatePct: 25,
    tagline: 'Pure Term Protection with Terminal Illness & 4-Hr Express Claims',
    taxBenefit: 'Sec 80C & 10(10D) Tax-Free Payout',
    highlightsText: 'Life Stage cover increment | Pay Till 60 / Limited Pay | 18% GST waiver for NRIs',
    nriEligible: true,
    isActive: true,
  },
  {
    name: 'Sampoorna Raksha Supreme (TROP)',
    insuranceCompany: 'Tata AIA Life Insurance',
    category: 'protection',
    uin: '110N160V05-TROP',
    entryAge: '18–60 Yrs',
    coverMax: '₹50 Lakh – ₹10 Cr',
    startingPremiumMonthly: 1120,
    policyTermOptions: '10–40 Years',
    commissionRatePct: 24,
    tagline: '105% Return of Total Base Premiums Paid on Survival',
    taxBenefit: 'Sec 80C & 10(10D) Exempt',
    highlightsText: '105% refund on maturity | Optional Critical Illness rider | Premium payment holiday option',
    nriEligible: true,
    isActive: true,
  },
  {
    name: 'Sampoorna Raksha Promise',
    insuranceCompany: 'Tata AIA Life Insurance',
    category: 'protection',
    uin: '110N176V01',
    entryAge: '18–65 Yrs',
    coverMax: '₹25 Lakh – ₹25 Cr',
    startingPremiumMonthly: 525,
    policyTermOptions: '10–45 Yrs / Whole Life',
    commissionRatePct: 25,
    tagline: 'Instant Claim Payout on Intimation + Zero-Cost Exit Option',
    taxBenefit: 'Sec 80C & 10(10D) Tax-Free',
    highlightsText: '₹3L instant payout within 1 day | Family Income option | In-built Terminal Illness benefit',
    nriEligible: true,
    isActive: true,
  },
  {
    name: 'Shubh Shakti (Term Plan for Women)',
    insuranceCompany: 'Tata AIA Life Insurance',
    category: 'protection',
    uin: '110N171V02',
    entryAge: '18–60 Yrs',
    coverMax: '₹25 Lakh – ₹10 Cr',
    startingPremiumMonthly: 425,
    policyTermOptions: '10–40 Years',
    commissionRatePct: 24,
    tagline: '15% Lower Female Mortality Rates + Women Cancer & Maternity Shield',
    taxBenefit: 'Sec 80C & 10(10D) Exempt',
    highlightsText: '15% women discount | Eligible for homemakers & professionals | Child education add-on',
    nriEligible: true,
    isActive: true,
  },
  {
    name: 'Maha Raksha Supreme Select',
    insuranceCompany: 'Tata AIA Life Insurance',
    category: 'protection',
    uin: '110N174V01',
    entryAge: '18–65 Yrs',
    coverMax: '₹2 Cr – ₹50 Cr+ HNI Cover',
    startingPremiumMonthly: 1380,
    policyTermOptions: '10–40 Yrs / Age 100',
    commissionRatePct: 25,
    tagline: 'High-Sum-Assured Term Protection for HNIs, Founders & NRIs',
    taxBenefit: 'MWP Act Protection + 10(10D)',
    highlightsText: 'MWP Act creditor protection | Terminal illness payout | Flexible increasing cover',
    nriEligible: true,
    isActive: true,
  },
  {
    name: 'Saral Jeevan Bima',
    insuranceCompany: 'Tata AIA Life Insurance',
    category: 'protection',
    uin: '110N159V01',
    entryAge: '18–65 Yrs',
    coverMax: '₹5 Lakh – ₹25 Lakh',
    startingPremiumMonthly: 390,
    policyTermOptions: '5–40 Years',
    commissionRatePct: 18,
    tagline: 'Standardized Simple Pure Term Life Cover for First-Time Buyers',
    taxBenefit: 'Sec 80C & 10(10D) Eligible',
    highlightsText: 'Simple underwriting | Affordable ₹5L–₹25L cover | Regular, Limited & Single Pay',
    nriEligible: false,
    isActive: true,
  },

  // 2. LIFE INSURANCE · LIFE PROTECTION
  {
    name: 'NRI Global Term & Wealth Shield',
    insuranceCompany: 'Tata AIA Life Insurance',
    category: 'life',
    uin: '110N160V04-NRI',
    entryAge: '18–60 Yrs',
    coverMax: '₹1 Cr – ₹25 Cr Global Cover',
    startingPremiumMonthly: 1250,
    policyTermOptions: '15–40 Years',
    commissionRatePct: 22,
    tagline: 'Global NRI/OCI Protection via Video KYC & NRE 18% GST Benefit',
    taxBenefit: '18% GST Waiver on NRE + 10(10D)',
    highlightsText: 'Worldwide death cover | Remote Tele-Medical | Repatriation to NRE/NRO',
    nriEligible: true,
    isActive: true,
  },
  {
    name: 'POS Bhagya Raksha',
    insuranceCompany: 'Tata AIA Life Insurance',
    category: 'life',
    uin: '110N143V02',
    entryAge: '18–55 Yrs',
    coverMax: '₹50,000 – ₹25 Lakh',
    startingPremiumMonthly: 550,
    policyTermOptions: '5–20 Years',
    commissionRatePct: 16,
    tagline: 'Hassle-Free Over-the-Counter Life Protection Without Medical Tests',
    taxBenefit: 'Sec 80C & 10(10D) Eligible',
    highlightsText: 'No medical examination | Instant policy issuance | Return of premium variant',
    nriEligible: false,
    isActive: true,
  },
  {
    name: 'Shubh Muhurat (Whole Life Protection)',
    insuranceCompany: 'Tata AIA Life Insurance',
    category: 'life',
    uin: '110N169V01',
    entryAge: '18–60 Yrs',
    coverMax: '10x–15x Annualized Premium',
    startingPremiumMonthly: 2400,
    policyTermOptions: 'Whole Life (Up to Age 100)',
    commissionRatePct: 18,
    tagline: 'Lifelong Protection Paired with Family Milestone & Legacy Payouts',
    taxBenefit: 'Sec 80C & 10(10D) Tax-Free',
    highlightsText: 'Legacy corpus up to age 100 | Waiver of premium option | Guaranteed milestone additions',
    nriEligible: true,
    isActive: true,
  },
  {
    name: 'Suraksha Kosh Whole Life',
    insuranceCompany: 'Tata AIA Life Insurance',
    category: 'life',
    uin: '110N141V03',
    entryAge: '18–60 Yrs',
    coverMax: '11x Annualized Premium',
    startingPremiumMonthly: 1850,
    policyTermOptions: 'Whole Life Cover',
    commissionRatePct: 18,
    tagline: 'Lifelong Family Protection with Participating Bonus Accumulation',
    taxBenefit: 'Sec 80C & 10(10D) Eligible',
    highlightsText: 'Covers life up to 100 years | Reversionary & terminal bonuses | Policy loan support',
    nriEligible: true,
    isActive: true,
  },

  // 3. SAVINGS · SAVINGS PLANS
  {
    name: 'Diamond Savings Plan',
    insuranceCompany: 'Tata AIA Life Insurance',
    category: 'savings',
    uin: '110N133V05',
    entryAge: '0–60 Yrs',
    coverMax: '10x Annualized Premium',
    startingPremiumMonthly: 2500,
    policyTermOptions: '12–25 Years',
    commissionRatePct: 17,
    tagline: 'Guaranteed Additions + Cash Bonuses for Long-Term Family Savings',
    taxBenefit: 'Sec 80C & 10(10D) Exempt',
    highlightsText: 'Guaranteed income payouts | Reversionary bonus accumulation | Short 5/8/12 yr pay',
    nriEligible: true,
    isActive: true,
  },
  {
    name: 'Gold Income Plan',
    insuranceCompany: 'Tata AIA Life Insurance',
    category: 'savings',
    uin: '110N131V05',
    entryAge: '0–60 Yrs',
    coverMax: '10x Annualized Premium',
    startingPremiumMonthly: 3000,
    policyTermOptions: '15–30 Years',
    commissionRatePct: 17,
    tagline: 'Participating Endowment Offering Regular Cash Income + Life Cover',
    taxBenefit: 'Sec 80C & 10(10D) Eligible',
    highlightsText: 'Annual cash bonus payouts | Lump-sum maturity benefit | Flexible payment terms',
    nriEligible: true,
    isActive: true,
  },
  {
    name: 'Value Income Plan',
    insuranceCompany: 'Tata AIA Life Insurance',
    category: 'savings',
    uin: '110N153V03',
    entryAge: '30 Days – 65 Yrs',
    coverMax: '10x Annualized Premium',
    startingPremiumMonthly: 2800,
    policyTermOptions: '15–40 Years',
    commissionRatePct: 18,
    tagline: 'Cash Bonus Starting From 1st Policy Year + Whole Life Option',
    taxBenefit: 'Sec 80C & 10(10D) Tax-Free',
    highlightsText: 'Early cash bonus liquidity | Accumulation option | High-premium booster additions',
    nriEligible: true,
    isActive: true,
  },
  {
    name: 'Positivity Savings Plan',
    insuranceCompany: 'Tata AIA Life Insurance',
    category: 'savings',
    uin: '110N156V02',
    entryAge: '30 Days – 60 Yrs',
    coverMax: '10x Annualized Premium',
    startingPremiumMonthly: 2200,
    policyTermOptions: '10–25 Years',
    commissionRatePct: 16,
    tagline: 'Disciplined Short-Pay Savings Plan with Loyalty Additions',
    taxBenefit: 'Sec 80C & 10(10D) Eligible',
    highlightsText: 'Guaranteed lump sum on maturity | Policy loan up to 80% | Rider flexibility',
    nriEligible: true,
    isActive: true,
  },

  // 4. GUARANTEED · GUARANTEED INCOME
  {
    name: 'Fortune Guarantee Plus',
    insuranceCompany: 'Tata AIA Life Insurance',
    category: 'guaranteed',
    uin: '110N158V08',
    entryAge: '18–60 Yrs',
    coverMax: '11x Annualized Premium',
    startingPremiumMonthly: 4167,
    policyTermOptions: '20–45 Years Guaranteed Income',
    commissionRatePct: 18,
    tagline: '100% Guaranteed Tax-Free Regular Income + Return of Premium',
    taxBenefit: '100% Tax-Free u/s 10(10D)',
    highlightsText: 'Rate locked from Day 1 | 20–45 yr regular income | 100% total premium return',
    nriEligible: true,
    isActive: true,
  },
  {
    name: 'Fortune Guarantee Supreme',
    insuranceCompany: 'Tata AIA Life Insurance',
    category: 'guaranteed',
    uin: '110N172V02',
    entryAge: '0–65 Yrs',
    coverMax: '10x Annualized Premium',
    startingPremiumMonthly: 3500,
    policyTermOptions: '10–40 Years',
    commissionRatePct: 18,
    tagline: 'Immediate or Deferred Guaranteed Income + Joint Life Cover',
    taxBenefit: 'Sec 80C & 10(10D) Exempt',
    highlightsText: 'Immediate income from Year 1 | Step-up income option | 100% ROP at end of term',
    nriEligible: true,
    isActive: true,
  },
  {
    name: 'Guaranteed Return Insurance Plan (GRIP)',
    insuranceCompany: 'Tata AIA Life Insurance',
    category: 'guaranteed',
    uin: '110N152V11',
    entryAge: '30 Days – 65 Yrs',
    coverMax: '10x Annualized Premium',
    startingPremiumMonthly: 3000,
    policyTermOptions: '10–40 Years',
    commissionRatePct: 17,
    tagline: '3 Guaranteed Payout Variants: Endowment, Regular Income & Whole Life',
    taxBenefit: 'Sec 80C & 10(10D) Tax-Free',
    highlightsText: 'Zero market risk | Guaranteed additions every year | Single, Limited & Regular pay',
    nriEligible: true,
    isActive: true,
  },
  {
    name: 'Samarth Raksha & Guaranteed Income',
    insuranceCompany: 'Tata AIA Life Insurance',
    category: 'guaranteed',
    uin: '110N168V02',
    entryAge: '18–60 Yrs',
    coverMax: '₹50 Lakh – ₹5 Cr + Income',
    startingPremiumMonthly: 3200,
    policyTermOptions: '15–35 Years',
    commissionRatePct: 18,
    tagline: 'High Protection + Guaranteed Maturity Income Shield for Families',
    taxBenefit: 'Sec 80C & 10(10D) Eligible',
    highlightsText: 'Dual protection & savings | Guaranteed income stream | Waiver of premium support',
    nriEligible: true,
    isActive: true,
  },

  // 5. CHILD · CHILD FUTURE PLANS
  {
    name: 'Shubh Mahurat Child Education Plan',
    insuranceCompany: 'Tata AIA Life Insurance',
    category: 'child',
    uin: '110N167V01',
    entryAge: '0–17 Yrs (Child) / 18–55 Yrs (Parent)',
    coverMax: '₹25 Lakh – ₹5 Cr Milestone Corpus',
    startingPremiumMonthly: 2500,
    policyTermOptions: '10–25 Years',
    commissionRatePct: 18,
    tagline: 'Guaranteed Child College & Wedding Corpus + Parent Risk Waiver',
    taxBenefit: '10(10D) Child Corpus Tax-Free',
    highlightsText: 'Waiver of all future premiums on parent risk | Timed college payouts | Family income benefit',
    nriEligible: true,
    isActive: true,
  },
  {
    name: 'Value Income Child Education Shield',
    insuranceCompany: 'Tata AIA Life Insurance',
    category: 'child',
    uin: '110N153V03-CH',
    entryAge: '0–15 Yrs (Child) / 21–55 Yrs (Parent)',
    coverMax: '10x Annual Premium + Bonuses',
    startingPremiumMonthly: 2800,
    policyTermOptions: '12–25 Years',
    commissionRatePct: 17,
    tagline: 'Annual School/Tuition Cashbacks + Lump-Sum Graduation Fund',
    taxBenefit: 'Sec 80C & 10(10D) Exempt',
    highlightsText: 'Annual cash bonus for school fees | Graduation lump sum at 18/21 | Parent cover built-in',
    nriEligible: true,
    isActive: true,
  },
  {
    name: 'Fortune Pro Child Milestone ULIP',
    insuranceCompany: 'Tata AIA Life Insurance',
    category: 'child',
    uin: '110L112V05-CH',
    entryAge: '0–17 Yrs (Child) / 20–55 Yrs (Parent)',
    coverMax: '10x Annual Premium + Equity Corpus',
    startingPremiumMonthly: 3500,
    policyTermOptions: '10–25 Years',
    commissionRatePct: 15,
    tagline: 'High-Growth Equity Corpus for Higher Education with Fee Milestones',
    taxBenefit: 'Tax-Free 10(10D) Growth',
    highlightsText: '11 equity & balanced funds | Partial withdrawals for college fees | Return of mortality charges',
    nriEligible: true,
    isActive: true,
  },

  // 6. RETIREMENT · PENSION PLANS
  {
    name: 'Smart Annuity Plan',
    insuranceCompany: 'Tata AIA Life Insurance',
    category: 'retirement',
    uin: '110N150V11',
    entryAge: '45–85 Yrs',
    coverMax: '100% Purchase Price Return',
    startingPremiumMonthly: 8333,
    policyTermOptions: 'Immediate / Deferred Lifelong Annuity',
    commissionRatePct: 12,
    tagline: 'Lifelong Guaranteed Pension with Joint-Life Spouse Continuity',
    taxBenefit: 'Sec 80CCC Tax Benefit',
    highlightsText: '100% spouse pension option | Defer up to 10 yrs for higher rates | Top-up facility',
    nriEligible: true,
    isActive: true,
  },
  {
    name: 'Saral Pension & Guaranteed Annuity',
    insuranceCompany: 'Tata AIA Life Insurance',
    category: 'retirement',
    uin: '110N166V03',
    entryAge: '40–80 Yrs',
    coverMax: 'Lifelong Guaranteed Pension',
    startingPremiumMonthly: 4000,
    policyTermOptions: 'Whole Life Annuity',
    commissionRatePct: 12,
    tagline: 'IRDAI Standardized Immediate Annuity with 100% Purchase Return',
    taxBenefit: 'Sec 80CCC Eligible',
    highlightsText: 'Single or Joint Life 100% | Critical illness surrender value | Instant monthly pension',
    nriEligible: true,
    isActive: true,
  },
  {
    name: 'Fortune Guarantee Pension',
    insuranceCompany: 'Tata AIA Life Insurance',
    category: 'retirement',
    uin: '110N162V04',
    entryAge: '30–75 Yrs',
    coverMax: '100% Purchase Return + Additions',
    startingPremiumMonthly: 5000,
    policyTermOptions: 'Deferred / Immediate Annuity',
    commissionRatePct: 13,
    tagline: 'Lock Today’s High Annuity Rates for Future Retirement Paychecks',
    taxBenefit: 'Sec 80CCC Deduction',
    highlightsText: 'Guaranteed pension additions | Joint-life continuity | Monthly/Quarterly/Annual payout',
    nriEligible: true,
    isActive: true,
  },
  {
    name: 'Guaranteed Monthly Income Plan',
    insuranceCompany: 'Tata AIA Life Insurance',
    category: 'retirement',
    uin: '110N147V05',
    entryAge: '30–65 Yrs',
    coverMax: '10x Annualized Premium',
    startingPremiumMonthly: 6500,
    policyTermOptions: '15–30 Years Income',
    commissionRatePct: 16,
    tagline: 'Second Salary & Retirement Monthly Cashflow Shielded From Markets',
    taxBenefit: 'Sec 80C & 10(10D) Tax-Free',
    highlightsText: 'Guaranteed monthly cashflow | Annual guaranteed additions | Loan facility up to 80%',
    nriEligible: true,
    isActive: true,
  },
  {
    name: 'Smart Pension Secure (ULIP)',
    insuranceCompany: 'Tata AIA Life Insurance',
    category: 'retirement',
    uin: '110L165V01',
    entryAge: '25–65 Yrs',
    coverMax: 'Market-Linked Pension Corpus',
    startingPremiumMonthly: 4500,
    policyTermOptions: '10–35 Years',
    commissionRatePct: 14,
    tagline: 'Market-Linked Retirement Accumulation + 60% Tax-Free Commutation',
    taxBenefit: 'Sec 80CCC & 10(10A) Commutation',
    highlightsText: 'Equity & debt retirement funds | Systematic pension buildup | Guaranteed vesting benefit',
    nriEligible: true,
    isActive: true,
  },

  // 7. INVESTMENT · ULIP PLANS
  {
    name: 'Param Rakshak IV (ULIP)',
    insuranceCompany: 'Tata AIA Life Insurance',
    category: 'investment',
    uin: '110L164V02',
    entryAge: '18–55 Yrs',
    coverMax: 'Up to 40x Annual Premium',
    startingPremiumMonthly: 5000,
    policyTermOptions: '10–40 Years',
    commissionRatePct: 15,
    tagline: 'Term-Level High Cover Combined with 11 Equity & Debt Funds',
    taxBenefit: 'Tax-Free Switches & 10(10D)*',
    highlightsText: '40x life cover | Return of Mortality Charges | Unlimited free fund switches',
    nriEligible: true,
    isActive: true,
  },
  {
    name: 'Fortune Pro ULIP',
    insuranceCompany: 'Tata AIA Life Insurance',
    category: 'investment',
    uin: '110L112V05',
    entryAge: '0–65 Yrs',
    coverMax: '10x Annualized Premium',
    startingPremiumMonthly: 3000,
    policyTermOptions: '10–30 Years',
    commissionRatePct: 14,
    tagline: 'Zero Allocation Charge Online Wealth Builder & Large/Mid Cap Funds',
    taxBenefit: 'Sec 80C & 10(10D)* Exempt',
    highlightsText: '0% allocation fee online | Return of Mortality Charges | Partial withdrawal after 5 yrs',
    nriEligible: true,
    isActive: true,
  },
  {
    name: 'Fortune Maxima (Whole Life ULIP)',
    insuranceCompany: 'Tata AIA Life Insurance',
    category: 'investment',
    uin: '110L113V04',
    entryAge: '0–60 Yrs',
    coverMax: '10x Annualized Premium (To Age 100)',
    startingPremiumMonthly: 4500,
    policyTermOptions: 'Whole Life (Age 100)',
    commissionRatePct: 14,
    tagline: 'Whole-Life Wealth Compounding + Tax-Free Systematic Withdrawals',
    taxBenefit: 'Sec 80C & 10(10D)*',
    highlightsText: 'Wealth compounding till age 100 | Loyalty additions | Regular SWP post 5-yr lock-in',
    nriEligible: true,
    isActive: true,
  },
  {
    name: 'Shubh Invest (Wealth ULIP)',
    insuranceCompany: 'Tata AIA Life Insurance',
    category: 'investment',
    uin: '110L170V01',
    entryAge: '18–60 Yrs',
    coverMax: '10x Annualized Premium',
    startingPremiumMonthly: 2500,
    policyTermOptions: '10–30 Years',
    commissionRatePct: 14,
    tagline: 'Low-Charge Digital ULIP for Goal-Based Equity & Flexi Allocation',
    taxBenefit: 'Sec 80C & 10(10D)*',
    highlightsText: 'Top-up premium flexibility | Multi-cap & momentum funds | Systematic withdrawal option',
    nriEligible: true,
    isActive: true,
  },
  {
    name: 'Param Rakshak Plus',
    insuranceCompany: 'Tata AIA Life Insurance',
    category: 'investment',
    uin: '110L166V02',
    entryAge: '18–55 Yrs',
    coverMax: 'Up to 40x + Critical Illness',
    startingPremiumMonthly: 6000,
    policyTermOptions: '15–40 Yrs / Whole Life',
    commissionRatePct: 15,
    tagline: 'Term Cover + 40 Critical Illness Shield + Market-Linked Growth',
    taxBenefit: '80C, 80D & 10(10D)* Benefits',
    highlightsText: 'All-in-one life + CI + wealth | Return of mortality & admin charges | Whole life cover',
    nriEligible: true,
    isActive: true,
  },

  // 8. OTHER · HEALTH & RIDERS
  {
    name: 'Sampoorna Raksha Vitality Protect',
    insuranceCompany: 'Tata AIA Life Insurance',
    category: 'other',
    uin: '110N160V05-VP',
    entryAge: '18–65 Yrs',
    coverMax: '₹50 Lakh – ₹15 Cr + Wellness',
    startingPremiumMonthly: 690,
    policyTermOptions: '10–40 Years',
    commissionRatePct: 24,
    tagline: 'Up to 15% Premium Discount via Tata AIA Vitality Wellness Rewards',
    taxBenefit: 'Sec 80C & 80D Eligible',
    highlightsText: 'Free annual health checkups | Up to 15% wellness discount | 40 critical illnesses covered',
    nriEligible: true,
    isActive: true,
  },
  {
    name: 'CritiCare Plus Rider (40 Illnesses)',
    insuranceCompany: 'Tata AIA Life Insurance',
    category: 'other',
    uin: '110B034V02',
    entryAge: '18–65 Yrs',
    coverMax: '₹10 Lakh – ₹2 Cr Lump Sum',
    startingPremiumMonthly: 450,
    policyTermOptions: '5–40 Years',
    commissionRatePct: 20,
    tagline: 'Lump-Sum Payout on Cancer, Cardiac, Stroke & 40 Critical Illnesses',
    taxBenefit: 'Sec 80D Health Deduction',
    highlightsText: '100% lump sum on diagnosis | Zero hospital bills needed | Attaches to base Tata AIA plans',
    nriEligible: true,
    isActive: true,
  },
  {
    name: 'Accidental Death & Dismemberment Rider',
    insuranceCompany: 'Tata AIA Life Insurance',
    category: 'other',
    uin: '110B027V02',
    entryAge: '18–65 Yrs',
    coverMax: 'Up to ₹2 Cr Extra Cover',
    startingPremiumMonthly: 250,
    policyTermOptions: '5–40 Years',
    commissionRatePct: 20,
    tagline: 'Double Indemnity Accidental Death & Permanent Disability Benefit',
    taxBenefit: '10(10D) Tax-Free Benefit',
    highlightsText: 'Extra payout on accidental death | Total/partial disability support | Low monthly cost',
    nriEligible: true,
    isActive: true,
  },
  {
    name: 'Hospicare Benefit Rider',
    insuranceCompany: 'Tata AIA Life Insurance',
    category: 'other',
    uin: '110B032V02',
    entryAge: '18–65 Yrs',
    coverMax: 'Fixed Daily Hospital & ICU Cash',
    startingPremiumMonthly: 320,
    policyTermOptions: '5–30 Years',
    commissionRatePct: 18,
    tagline: 'Daily Cash & Double ICU Allowance Regardless of Mediclaim Policy',
    taxBenefit: 'Sec 80D Health Deduction',
    highlightsText: '0.5%–1% sum assured daily cash | 2x ICU payout | Recuperation lump-sum benefit',
    nriEligible: true,
    isActive: true,
  },
];

export function subscribeToInsuranceProducts(
  user: User,
  onData: (products: InsuranceProductRecord[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = 'products';
  const col = collection(db, path);
  const canListAll = isBootstrapAdminEmail(user.email);
  const q = canListAll ? query(col) : query(col, where('isActive', '==', true));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: InsuranceProductRecord[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<InsuranceProductRecord, 'id'>),
      }));
      items.sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function createInsuranceProductRecord(
  user: User,
  input: CreateInsuranceProductInput
): Promise<string> {
  const productId = sanitizeId('prod');
  const path = `products/${productId}`;
  const cleanName = input.name.trim().slice(0, 120);
  const cleanCompany = input.insuranceCompany.trim().slice(0, 80);

  if (cleanName.length < 2) throw new Error('Product name must be at least 2 characters.');
  if (cleanCompany.length < 2) {
    throw new Error('Insurance company must be at least 2 characters.');
  }

  const actorName = (
    user.displayName ||
    user.email?.split('@')[0] ||
    'Advisor'
  )
    .trim()
    .slice(0, 100);

  const payload: Record<string, unknown> = {
    name: cleanName,
    insuranceCompany: cleanCompany,
    category: input.category,
    startingPremiumMonthly: Math.min(
      10000000,
      Math.max(50, Math.round(Number(input.startingPremiumMonthly) || 500))
    ),
    isActive: input.isActive ?? true,
    nriEligible: input.nriEligible ?? true,
    createdByUid: user.uid,
    createdByName: actorName,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.uin?.trim()) payload.uin = input.uin.trim().slice(0, 40);
  if (input.entryAge?.trim()) payload.entryAge = input.entryAge.trim().slice(0, 40);
  if (input.coverMax?.trim()) payload.coverMax = input.coverMax.trim().slice(0, 60);
  if (input.policyTermOptions?.trim()) {
    payload.policyTermOptions = input.policyTermOptions.trim().slice(0, 80);
  }
  if (input.commissionRatePct !== undefined && Number.isFinite(input.commissionRatePct)) {
    payload.commissionRatePct = Math.min(60, Math.max(0, Number(input.commissionRatePct)));
  }
  if (input.tagline?.trim()) payload.tagline = input.tagline.trim().slice(0, 200);
  if (input.taxBenefit?.trim()) payload.taxBenefit = input.taxBenefit.trim().slice(0, 200);
  if (input.highlightsText?.trim()) {
    payload.highlightsText = input.highlightsText.trim().slice(0, 500);
  }

  try {
    await setDoc(doc(db, 'products', productId), payload);
    return productId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateInsuranceProductRecord(
  product: InsuranceProductRecord,
  patch: Partial<CreateInsuranceProductInput>
): Promise<void> {
  const path = `products/${product.id}`;
  const cleanName = (patch.name ?? product.name).trim().slice(0, 120);
  const cleanCompany = (patch.insuranceCompany ?? product.insuranceCompany).trim().slice(0, 80);
  if (cleanName.length < 2) throw new Error('Product name must be at least 2 characters.');
  if (cleanCompany.length < 2) {
    throw new Error('Insurance company must be at least 2 characters.');
  }

  const updateData: Record<string, unknown> = {
    name: cleanName,
    insuranceCompany: cleanCompany,
    category: patch.category ?? product.category,
    uin: (patch.uin ?? product.uin ?? '').trim().slice(0, 40),
    entryAge: (patch.entryAge ?? product.entryAge ?? '').trim().slice(0, 40),
    coverMax: (patch.coverMax ?? product.coverMax ?? '').trim().slice(0, 60),
    startingPremiumMonthly: Math.min(
      10000000,
      Math.max(
        50,
        Math.round(Number(patch.startingPremiumMonthly ?? product.startingPremiumMonthly) || 500)
      )
    ),
    policyTermOptions: (patch.policyTermOptions ?? product.policyTermOptions ?? '').trim().slice(0, 80),
    commissionRatePct: Math.min(
      60,
      Math.max(0, Number(patch.commissionRatePct ?? product.commissionRatePct ?? 15))
    ),
    tagline: (patch.tagline ?? product.tagline ?? '').trim().slice(0, 200),
    taxBenefit: (patch.taxBenefit ?? product.taxBenefit ?? '').trim().slice(0, 200),
    highlightsText: (patch.highlightsText ?? product.highlightsText ?? '').trim().slice(0, 500),
    nriEligible: patch.nriEligible ?? product.nriEligible ?? true,
    isActive: patch.isActive ?? product.isActive,
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(doc(db, 'products', product.id), updateData);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteInsuranceProductRecord(productId: string): Promise<void> {
  const path = `products/${productId}`;
  try {
    await deleteDoc(doc(db, 'products', productId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function seedDefaultAllCategoryProducts(
  user: User,
  existingProducts: InsuranceProductRecord[]
): Promise<number> {
  const existingNames = new Set(existingProducts.map((p) => p.name.trim().toLowerCase()));
  let created = 0;
  for (const prod of DEFAULT_ALL_CATEGORY_PRODUCTS) {
    if (!existingNames.has(prod.name.trim().toLowerCase())) {
      await createInsuranceProductRecord(user, prod);
      created += 1;
    }
  }
  return created;
}

export async function seedAllTataAiaCategoryProducts(
  user: User,
  existingProducts: InsuranceProductRecord[],
  targetCategory?: InsuranceProductCategory
): Promise<number> {
  const existingNames = new Set(
    existingProducts.map((p) => p.name.trim().toLowerCase())
  );
  const candidates = TATA_AIA_ALL_CATEGORY_PRODUCTS.filter((prod) => {
    if (targetCategory && prod.category !== targetCategory) return false;
    return !existingNames.has(prod.name.trim().toLowerCase());
  });

  if (candidates.length === 0) return 0;

  let created = 0;
  const chunkSize = 6;
  for (let i = 0; i < candidates.length; i += chunkSize) {
    const chunk = candidates.slice(i, i + chunkSize);
    await Promise.all(
      chunk.map((prod) => createInsuranceProductRecord(user, prod))
    );
    created += chunk.length;
  }
  return created;
}

/* ==========================================================================
   PAYMENTS & RECEIPTS (/payments)
   ========================================================================== */

export type PaymentMode =
  | 'UPI'
  | 'NRE / NetBanking'
  | 'Card'
  | 'Auto-Debit / NACH'
  | 'Cheque';

export type PaymentRecordStatus = 'paid' | 'pending' | 'overdue';

export interface PolicyPaymentRecord {
  id: string;
  receiptNumber: string;
  policyId?: string;
  policyNumber: string;
  customerName: string;
  phone: string;
  insuranceCompany?: string;
  planName: string;
  amount: number;
  paymentDate?: string;
  dueDate: string;
  paymentMode: PaymentMode;
  status: PaymentRecordStatus;
  notes?: string;
  assignedToUid: string;
  assignedToName: string;
  createdByUid: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type CreatePolicyPaymentInput = {
  receiptNumber: string;
  policyId?: string;
  policyNumber: string;
  customerName: string;
  phone: string;
  insuranceCompany?: string;
  planName: string;
  amount: number;
  paymentDate?: string;
  dueDate: string;
  paymentMode: PaymentMode;
  status: PaymentRecordStatus;
  notes?: string;
  assignedToUid?: string;
  assignedToName?: string;
};

export function subscribeToPolicyPayments(
  user: User,
  admin: boolean,
  activeAdvisor: boolean,
  onData: (payments: PolicyPaymentRecord[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = 'payments';
  const col = collection(db, path);
  const canListAll = isBootstrapAdminEmail(user.email);
  const q = canListAll
    ? query(col, orderBy('updatedAt', 'desc'))
    : activeAdvisor || admin
      ? query(col, where('assignedToUid', '==', user.uid))
      : query(col, where('createdByUid', '==', user.uid));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: PolicyPaymentRecord[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<PolicyPaymentRecord, 'id'>),
      }));
      items.sort((a, b) => (b.dueDate || '').localeCompare(a.dueDate || ''));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function createPolicyPaymentRecord(
  user: User,
  input: CreatePolicyPaymentInput
): Promise<string> {
  const paymentId = sanitizeId('pay');
  const path = `payments/${paymentId}`;
  const cleanReceipt = input.receiptNumber.trim().slice(0, 50);
  const cleanPolicyNo = input.policyNumber.trim().slice(0, 40);
  const cleanCustomer = input.customerName.trim().slice(0, 100);
  const cleanPhone = input.phone.trim().slice(0, 20);
  const cleanPlan = input.planName.trim().slice(0, 100);

  if (cleanReceipt.length < 3) throw new Error('Receipt number must be at least 3 characters.');
  if (cleanPolicyNo.length < 3) throw new Error('Policy number is required.');
  if (cleanCustomer.length < 2) throw new Error('Customer name is required.');
  if (!PHONE_REGEX.test(cleanPhone)) throw new Error('Phone must be 8–20 digits/characters.');
  if (cleanPlan.length < 2) throw new Error('Plan name is required.');

  const actorName = (
    user.displayName ||
    user.email?.split('@')[0] ||
    'Advisor'
  )
    .trim()
    .slice(0, 100);

  const payload: Record<string, unknown> = {
    receiptNumber: cleanReceipt,
    policyNumber: cleanPolicyNo,
    customerName: cleanCustomer,
    phone: cleanPhone,
    insuranceCompany: (input.insuranceCompany || 'Tata AIA Life Insurance').trim().slice(0, 80),
    planName: cleanPlan,
    amount: Math.min(100000000, Math.max(100, Math.round(Number(input.amount) || 1000))),
    dueDate: input.dueDate.trim().slice(0, 40) || getTodayDateInput(),
    paymentMode: input.paymentMode,
    status: input.status,
    assignedToUid: (input.assignedToUid || user.uid).trim().slice(0, 128),
    assignedToName: (input.assignedToName || actorName).trim().slice(0, 100),
    createdByUid: user.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.policyId?.trim()) payload.policyId = input.policyId.trim().slice(0, 128);
  if (input.paymentDate?.trim()) payload.paymentDate = input.paymentDate.trim().slice(0, 40);
  if (input.notes?.trim()) payload.notes = input.notes.trim().slice(0, 400);

  try {
    await setDoc(doc(db, 'payments', paymentId), payload);
    return paymentId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updatePolicyPaymentRecord(
  payment: PolicyPaymentRecord,
  patch: Partial<CreatePolicyPaymentInput>,
  isAdminUser: boolean
): Promise<void> {
  const path = `payments/${payment.id}`;
  const updateData: Record<string, unknown> = {
    amount: Math.min(
      100000000,
      Math.max(100, Math.round(Number(patch.amount ?? payment.amount) || 1000))
    ),
    paymentDate: (patch.paymentDate ?? payment.paymentDate ?? '').trim().slice(0, 40),
    dueDate: (patch.dueDate ?? payment.dueDate).trim().slice(0, 40),
    paymentMode: patch.paymentMode ?? payment.paymentMode,
    status: patch.status ?? payment.status,
    notes: (patch.notes ?? payment.notes ?? '').trim().slice(0, 400),
    updatedAt: serverTimestamp(),
  };

  if (isAdminUser) {
    if (patch.receiptNumber?.trim()) {
      updateData.receiptNumber = patch.receiptNumber.trim().slice(0, 50);
    }
    if (patch.customerName?.trim()) updateData.customerName = patch.customerName.trim().slice(0, 100);
    if (patch.planName?.trim()) updateData.planName = patch.planName.trim().slice(0, 100);
  }

  try {
    await updateDoc(doc(db, 'payments', payment.id), updateData);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePolicyPaymentRecord(paymentId: string): Promise<void> {
  const path = `payments/${paymentId}`;
  try {
    await deleteDoc(doc(db, 'payments', paymentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/* ==========================================================================
   APPOINTMENTS BOOKING (/appointments)
   ========================================================================== */

export type AppointmentChannel =
  | 'Video KYC'
  | 'Phone Consultation'
  | 'Branch Visit'
  | 'Home Visit';

export type AppointmentStatus = 'scheduled' | 'completed' | 'cancelled';

export interface AppointmentRecord {
  id: string;
  customerName: string;
  phone: string;
  email?: string;
  appointmentDate: string;
  appointmentTime: string;
  channel: AppointmentChannel;
  topic: string;
  status: AppointmentStatus;
  notes?: string;
  assignedToUid: string;
  assignedToName: string;
  createdByUid: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type CreateAppointmentInput = {
  customerName: string;
  phone: string;
  email?: string;
  appointmentDate: string;
  appointmentTime: string;
  channel: AppointmentChannel;
  topic: string;
  status?: AppointmentStatus;
  notes?: string;
  assignedToUid?: string;
  assignedToName?: string;
};

export function subscribeToAppointments(
  user: User,
  admin: boolean,
  activeAdvisor: boolean,
  onData: (appointments: AppointmentRecord[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = 'appointments';
  const col = collection(db, path);
  const canListAll = isBootstrapAdminEmail(user.email);
  const q = canListAll
    ? query(col, orderBy('updatedAt', 'desc'))
    : activeAdvisor || admin
      ? query(col, where('assignedToUid', '==', user.uid))
      : query(col, where('createdByUid', '==', user.uid));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: AppointmentRecord[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<AppointmentRecord, 'id'>),
      }));
      items.sort((a, b) => (a.appointmentDate || '').localeCompare(b.appointmentDate || ''));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function createAppointmentRecord(
  user: User,
  input: CreateAppointmentInput
): Promise<string> {
  const apptId = sanitizeId('appt');
  const path = `appointments/${apptId}`;
  const cleanName = input.customerName.trim().slice(0, 100);
  const cleanPhone = input.phone.trim().slice(0, 20);
  const cleanTopic = input.topic.trim().slice(0, 160);

  if (cleanName.length < 2) throw new Error('Customer name is required.');
  if (!PHONE_REGEX.test(cleanPhone)) throw new Error('Phone must be 8–20 digits/characters.');
  if (cleanTopic.length < 2) throw new Error('Consultation topic is required.');

  const actorName = (
    user.displayName ||
    user.email?.split('@')[0] ||
    'Advisor'
  )
    .trim()
    .slice(0, 100);

  const payload: Record<string, unknown> = {
    customerName: cleanName,
    phone: cleanPhone,
    appointmentDate: input.appointmentDate.trim().slice(0, 20) || getTodayDateInput(),
    appointmentTime: input.appointmentTime.trim().slice(0, 20) || '11:00',
    channel: input.channel,
    topic: cleanTopic,
    status: input.status || 'scheduled',
    assignedToUid: (input.assignedToUid || user.uid).trim().slice(0, 128),
    assignedToName: (input.assignedToName || actorName).trim().slice(0, 100),
    createdByUid: user.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.email?.trim()) payload.email = input.email.trim().slice(0, 120);
  if (input.notes?.trim()) payload.notes = input.notes.trim().slice(0, 400);

  try {
    await setDoc(doc(db, 'appointments', apptId), payload);
    return apptId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAppointmentRecord(
  appointment: AppointmentRecord,
  patch: Partial<CreateAppointmentInput>
): Promise<void> {
  const path = `appointments/${appointment.id}`;
  const cleanName = (patch.customerName ?? appointment.customerName).trim().slice(0, 100);
  const cleanPhone = (patch.phone ?? appointment.phone).trim().slice(0, 20);
  const cleanTopic = (patch.topic ?? appointment.topic).trim().slice(0, 160);

  if (cleanName.length < 2) throw new Error('Customer name is required.');
  if (!PHONE_REGEX.test(cleanPhone)) throw new Error('Phone must be 8–20 digits.');
  if (cleanTopic.length < 2) throw new Error('Topic must be at least 2 characters.');

  const updateData: Record<string, unknown> = {
    customerName: cleanName,
    phone: cleanPhone,
    email: (patch.email ?? appointment.email ?? '').trim().slice(0, 120),
    appointmentDate: (patch.appointmentDate ?? appointment.appointmentDate).trim().slice(0, 20),
    appointmentTime: (patch.appointmentTime ?? appointment.appointmentTime).trim().slice(0, 20),
    channel: patch.channel ?? appointment.channel,
    topic: cleanTopic,
    status: patch.status ?? appointment.status,
    notes: (patch.notes ?? appointment.notes ?? '').trim().slice(0, 400),
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(doc(db, 'appointments', appointment.id), updateData);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAppointmentRecord(appointmentId: string): Promise<void> {
  const path = `appointments/${appointmentId}`;
  try {
    await deleteDoc(doc(db, 'appointments', appointmentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/* ==========================================================================
   ACTIVITY & SECURITY AUDIT LOGS (/crm_audit_logs)
   ========================================================================== */

export interface AuditLogRecord {
  id: string;
  action: string;
  module: string;
  entityName?: string;
  details?: string;
  actorUid: string;
  actorName: string;
  actorEmail?: string;
  createdAt?: Timestamp | null;
}

export function subscribeToAuditLogs(
  user: User,
  onData: (logs: AuditLogRecord[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = 'crm_audit_logs';
  const col = collection(db, path);
  const q = isBootstrapAdminEmail(user.email)
    ? query(col, orderBy('createdAt', 'desc'))
    : query(col, where('actorUid', '==', user.uid));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: AuditLogRecord[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<AuditLogRecord, 'id'>),
      }));
      items.sort((a, b) => {
        const ta = a.createdAt?.toMillis?.() ?? 0;
        const tb = b.createdAt?.toMillis?.() ?? 0;
        return tb - ta;
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function recordCrmAuditLog(
  user: User,
  input: {
    action: string;
    module: string;
    entityName?: string;
    details?: string;
  }
): Promise<void> {
  const logId = sanitizeId('log');
  const actorName = (
    user.displayName ||
    user.email?.split('@')[0] ||
    'Advisor'
  )
    .trim()
    .slice(0, 100);

  const payload: Record<string, unknown> = {
    action: input.action.trim().slice(0, 60) || 'Action',
    module: input.module.trim().slice(0, 60) || 'CRM',
    actorUid: user.uid,
    actorName,
    createdAt: serverTimestamp(),
  };
  if (input.entityName?.trim()) {
    payload.entityName = input.entityName.trim().slice(0, 120);
  }
  if (input.details?.trim()) {
    payload.details = input.details.trim().slice(0, 400);
  }
  if (user.email?.trim()) {
    payload.actorEmail = user.email.trim().slice(0, 120);
  }

  try {
    await setDoc(doc(db, 'crm_audit_logs', logId), payload);
  } catch {
    // Non-blocking audit log write
  }
}

export async function deleteAuditLogRecord(logId: string): Promise<void> {
  const path = `crm_audit_logs/${logId}`;
  try {
    await deleteDoc(doc(db, 'crm_audit_logs', logId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}


