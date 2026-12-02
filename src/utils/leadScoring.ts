import { LeadRecord, LeadSource, LeadStage } from '../services/crmService';

export type LeadScoreTier = 'hot' | 'warm' | 'early';

export interface LeadScoreBreakdown {
  stage: number; // max 40
  activityFrequency: number; // max 35
  planInteraction: number; // max 25
}

export interface LeadScoreResult {
  score: number; // 1-100
  tier: LeadScoreTier;
  tierLabel: 'Hot Lead' | 'Warm Lead' | 'Early Stage';
  breakdown: LeadScoreBreakdown;
  reasons: string[];
}

export interface LeadScoreInputOptions {
  activityCount?: number;
  fileCount?: number;
  emailCount?: number;
  todayStr?: string;
}

const STAGE_WEIGHTS: Record<LeadStage, number> = {
  issued: 40,
  quote_sent: 32,
  kyc_medical: 25,
  contacted: 16,
  new: 8,
  lost: 2,
};

const SOURCE_INTERACTION_WEIGHTS: Record<LeadSource, number> = {
  Calculator: 10,
  'Plan Explorer': 10,
  'Hero Estimator': 10,
  Referral: 9,
  'WhatsApp AI': 8,
  'Website Form': 8,
  'Google Forms': 8,
  'Facebook Ads': 6,
  'Instagram Ads': 6,
  'Header CTA': 6,
  'Manual Entry': 4,
};

function daysBetweenDateStrings(fromDate: string, toDate: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fromDate) || !/^\d{4}-\d{2}-\d{2}$/.test(toDate)) {
    return null;
  }
  const fromMs = Date.parse(`${fromDate}T00:00:00Z`);
  const toMs = Date.parse(`${toDate}T00:00:00Z`);
  if (Number.isNaN(fromMs) || Number.isNaN(toMs)) return null;
  return Math.round((toMs - fromMs) / (1000 * 60 * 60 * 24));
}

export function computeLeadScore(
  lead: LeadRecord,
  options: LeadScoreInputOptions = {}
): LeadScoreResult {
  const activityCount = Math.max(0, options.activityCount ?? 0);
  const fileCount = Math.max(0, options.fileCount ?? 0);
  const emailCount = Math.max(0, options.emailCount ?? 0);
  const todayStr = options.todayStr || new Date().toISOString().slice(0, 10);

  const reasons: string[] = [];

  // 1. Stage Weight (0 - 40 pts)
  const stageScore = STAGE_WEIGHTS[lead.stage] ?? 8;
  reasons.push(`Stage (${stageScore}/40)`);

  // 2. Activity Frequency & Follow-Up Weight (0 - 35 pts)
  let rawActivityScore = 0;

  // Logged activities (calls, WhatsApp messages, emails, notes, stage updates): up to 12 pts
  const loggedPts = Math.min(12, activityCount * 4);
  rawActivityScore += loggedPts;
  if (activityCount > 0) {
    reasons.push(`${activityCount} activity log${activityCount === 1 ? '' : 's'} (+${loggedPts})`);
  }

  // Recent / recorded follow-up: up to 9 pts
  if (lead.lastFollowUpAt) {
    rawActivityScore += 6;
    const daysSince = daysBetweenDateStrings(lead.lastFollowUpAt, todayStr);
    if (daysSince !== null && daysSince >= 0 && daysSince <= 7) {
      rawActivityScore += 3;
      reasons.push('Followed up within 7d (+9)');
    } else {
      reasons.push('Follow-up recorded (+6)');
    }
  }

  // Scheduled next follow-up & reminder: up to 7 pts
  if (lead.nextFollowUp) {
    rawActivityScore += 4;
    if (lead.reminderEnabled) {
      rawActivityScore += 3;
      reasons.push('Next follow-up + reminder (+7)');
    } else {
      reasons.push('Next follow-up scheduled (+4)');
    }
  }

  // Automated WhatsApp engagement: up to 6 pts
  if (lead.whatsappAutoStatus === 'sent') {
    rawActivityScore += 6;
    reasons.push('WhatsApp sent (+6)');
  } else if (lead.whatsappAutoStatus === 'scheduled') {
    rawActivityScore += 3;
    reasons.push('WhatsApp queued (+3)');
  }

  // Automated email alerts linked to lead: +3 pts
  if (emailCount > 0) {
    rawActivityScore += 3;
    reasons.push(`${emailCount} email alert${emailCount === 1 ? '' : 's'} (+3)`);
  }

  // Advisor notes context: +2 pts
  if ((lead.notesSummary || '').trim().length > 15) {
    rawActivityScore += 2;
  }

  const activityFrequencyScore = Math.min(35, rawActivityScore);

  // 3. Plan Interaction & Intent Weight (0 - 25 pts)
  let rawPlanScore = SOURCE_INTERACTION_WEIGHTS[lead.source] ?? 4;
  reasons.push(`${lead.source} (+${rawPlanScore})`);

  // Coverage size signal: up to 7 pts
  const coverCrore = Number(lead.coverCrore) || 0;
  if (coverCrore >= 2) {
    rawPlanScore += 7;
  } else if (coverCrore >= 1) {
    rawPlanScore += 5;
  } else {
    rawPlanScore += 2;
  }

  // Monthly premium commitment signal: up to 4 pts
  const monthly = Number(lead.estimatedMonthly) || 0;
  if (monthly >= 3000) {
    rawPlanScore += 4;
  } else if (monthly >= 1000) {
    rawPlanScore += 2;
  } else {
    rawPlanScore += 1;
  }

  // Vault quotes / KYC documents attached: +3 pts
  if (fileCount > 0) {
    rawPlanScore += 3;
    reasons.push(`${fileCount} CRM file${fileCount === 1 ? '' : 's'} (+3)`);
  }

  // High priority flag: +1 pt
  if (lead.priority === 'high') {
    rawPlanScore += 1;
  }

  const planInteractionScore = Math.min(25, rawPlanScore);

  const totalScore = Math.min(
    100,
    Math.max(1, stageScore + activityFrequencyScore + planInteractionScore)
  );

  const tier: LeadScoreTier =
    totalScore >= 70 ? 'hot' : totalScore >= 40 ? 'warm' : 'early';

  const tierLabel: LeadScoreResult['tierLabel'] =
    tier === 'hot'
      ? 'Hot Lead'
      : tier === 'warm'
        ? 'Warm Lead'
        : 'Early Stage';

  return {
    score: totalScore,
    tier,
    tierLabel,
    breakdown: {
      stage: stageScore,
      activityFrequency: activityFrequencyScore,
      planInteraction: planInteractionScore,
    },
    reasons,
  };
}
