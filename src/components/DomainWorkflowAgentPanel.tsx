import { FormEvent, useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Bot,
  CheckCircle2,
  Copy,
  Globe,
  PhoneCall,
  Play,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  Video,
  Workflow,
} from 'lucide-react';
import {
  addDaysToDateInput,
  addLeadActivity,
  LeadRecord,
  updateLeadRecord,
} from '../services/crmService';
import {
  CrmWorkflowRule,
  deleteWorkflow,
  DomainIntegrationConfig,
  DomainVerifyResponse,
  fetchDomainConfig,
  fetchServerWebinars,
  fetchWorkflows,
  GlobalAgentPlanResponse,
  GlobalAgentProposedAction,
  runGlobalWorkflowAiAgent,
  saveDomainConfig,
  saveWorkflow,
  verifyDomainDns,
  WorkflowActionType,
  WorkflowTriggerType,
} from '../services/googleWorkspaceService';
import { CrmTab } from './CrmSideNav';

interface DomainWorkflowAgentPanelProps {
  user: User;
  leads: LeadRecord[];
  policiesCount: number;
  isAdmin: boolean;
  canEdit: boolean;
  todayStr: string;
  initialSubTab?: 'global_agent' | 'workflows' | 'domain';
  onNavigateTab: (tab: CrmTab) => void;
  onStartAiCallForLead: (lead: LeadRecord) => void;
  onSelectLead: (leadId: string) => void;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
  onAudit?: (action: string, entityName?: string, details?: string) => void;
}

type SubTab = 'global_agent' | 'workflows' | 'domain';

const TRIGGER_LABELS: Record<WorkflowTriggerType, string> = {
  new_lead_captured: 'New Lead Captured (Quote / Ads / Form)',
  high_cover_nri_lead: 'High-Cover (₹2 Cr+) or NRI Prospect',
  followup_overdue: 'Follow-Up Overdue Past Scheduled Date',
  webinar_registered: 'Google Meet Webinar Invitee',
  policy_renewal_due: 'Policy Renewal Due Within 30 Days',
  stalled_negotiation: 'Proposal / Negotiation Stalled > 3 Days',
};

const ACTION_LABELS: Record<WorkflowActionType, string> = {
  ai_voice_call_followup: 'Dispatch AI Call Agent Follow-Up',
  send_whatsapp_template: 'Trigger WhatsApp Template Outreach',
  schedule_google_meet_webinar: 'Invite to Google Meet Webinar',
  assign_senior_advisor: 'Route to Senior Executive Advisor',
  escalate_priority_high: 'Escalate Priority & Schedule Next-Day Callback',
};

export function DomainWorkflowAgentPanel({
  user,
  leads,
  policiesCount,
  isAdmin,
  canEdit,
  todayStr,
  initialSubTab = 'global_agent',
  onNavigateTab,
  onStartAiCallForLead,
  onSelectLead,
  onNotify,
  onError,
  onAudit,
}: DomainWorkflowAgentPanelProps) {
  const [subTab, setSubTab] = useState<SubTab>(initialSubTab);

  // Global AI Agent state
  const [directive, setDirective] = useState(
    'Analyze all open leads, overdue follow-ups, and ₹2 Cr+ / NRI prospects. Recommend prioritized cross-module actions across AI Call Agent, Google Meet Webinars, and Pipeline.'
  );
  const [runningAgent, setRunningAgent] = useState(false);
  const [agentPlan, setAgentPlan] = useState<GlobalAgentPlanResponse | null>(null);
  const [executingActionId, setExecutingActionId] = useState<string | null>(null);
  const [completedActionIds, setCompletedActionIds] = useState<string[]>([]);
  const [webinarCount, setWebinarCount] = useState(0);

  // Workflow Automation state
  const [workflows, setWorkflows] = useState<CrmWorkflowRule[]>([]);
  const [loadingWorkflows, setLoadingWorkflows] = useState(false);
  const [wfName, setWfName] = useState('');
  const [wfDescription, setWfDescription] = useState('');
  const [wfTrigger, setWfTrigger] =
    useState<WorkflowTriggerType>('high_cover_nri_lead');
  const [wfCondition, setWfCondition] = useState('coverCrore >= 2 OR isNri === true');
  const [wfAction, setWfAction] =
    useState<WorkflowActionType>('ai_voice_call_followup');
  const [wfTargetAgent, setWfTargetAgent] =
    useState<CrmWorkflowRule['targetAgent']>('global_ai_agent');
  const [wfAutoRun, setWfAutoRun] = useState(true);
  const [savingWf, setSavingWf] = useState(false);

  // Domain Integration state
  const [domainCfg, setDomainCfg] = useState<DomainIntegrationConfig | null>(null);
  const [primaryDomain, setPrimaryDomain] = useState('www.revinsure.co.in');
  const [brandTitle, setBrandTitle] = useState(
    'REVINSURE · Tata AIA Executive Advisory'
  );
  const [supportEmail, setSupportEmail] = useState('advisory@revinsure.co.in');
  const [cnameTarget, setCnameTarget] = useState('ghs.googlehosted.com');
  const [customWebinarSlug, setCustomWebinarSlug] = useState(
    'tata-aia-wealth-webinar'
  );
  const [forceHttps, setForceHttps] = useState(true);
  const [savingDomain, setSavingDomain] = useState(false);
  const [verifyingDns, setVerifyingDns] = useState(false);
  const [dnsResult, setDnsResult] = useState<DomainVerifyResponse | null>(null);
  const [copiedTxt, setCopiedTxt] = useState(false);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    let cancelled = false;
    setLoadingWorkflows(true);
    Promise.all([
      fetchWorkflows(user),
      fetchDomainConfig(user),
      fetchServerWebinars(user).catch(() => []),
    ])
      .then(([wfList, dom, webs]) => {
        if (cancelled) return;
        setWorkflows(wfList);
        setDomainCfg(dom);
        setPrimaryDomain(dom.primaryDomain);
        setBrandTitle(dom.brandTitle);
        setSupportEmail(dom.supportEmail);
        setCnameTarget(dom.cnameTarget);
        setCustomWebinarSlug(dom.customWebinarSlug);
        setForceHttps(dom.forceHttps);
        if (dom.lastDnsResult) setDnsResult(dom.lastDnsResult);
        setWebinarCount(webs.length);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          onError(
            err instanceof Error
              ? err.message
              : 'Unable to load workflows and domain configuration.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingWorkflows(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  const crmMetrics = useMemo(() => {
    const openLeads = leads.filter((l) => l.stage !== 'issued' && l.stage !== 'lost');
    const overdue = openLeads.filter(
      (l) => l.nextFollowUp && l.nextFollowUp < todayStr
    );
    const highNri = openLeads.filter((l) => l.isNri || l.coverCrore >= 2);
    return {
      openCount: openLeads.length,
      overdueCount: overdue.length,
      highNriCount: highNri.length,
      activeWorkflowsCount: workflows.filter((w) => w.enabled).length,
    };
  }, [leads, workflows, todayStr]);

  const handleRunGlobalAgent = async () => {
    setRunningAgent(true);
    onError('');
    try {
      const snapshot = leads
        .filter((l) => l.stage !== 'issued' && l.stage !== 'lost')
        .slice(0, 20)
        .map((l) => ({
          id: l.id,
          fullName: l.fullName,
          planName: l.planName,
          coverCrore: l.coverCrore,
          estimatedMonthly: l.estimatedMonthly,
          stage: l.stage,
          priority: l.priority,
          isNri: l.isNri,
          nextFollowUp: l.nextFollowUp || '',
          source: l.source,
        }));

      const plan = await runGlobalWorkflowAiAgent(user, {
        directive: directive.trim(),
        leadsSnapshot: snapshot,
        webinarCount,
        policiesCount,
        activeWorkflowNames: workflows
          .filter((w) => w.enabled)
          .map((w) => `${w.name} (${w.trigger} -> ${w.action})`),
      });
      setAgentPlan(plan);
      setCompletedActionIds([]);
      onAudit?.(
        'Ran Global Workflow AI Agent',
        plan.focusTheme || 'Cross-Module Plan',
        `${plan.actions?.length || 0} proposed action(s)`
      );
      onNotify(
        `Global AI Workflow Agent generated ${plan.actions?.length || 0} cross-module actions.`
      );
    } catch (err: unknown) {
      onError(
        err instanceof Error
          ? err.message
          : 'Unable to run Global AI Workflow Agent.'
      );
    } finally {
      setRunningAgent(false);
    }
  };

  const handleExecuteProposedAction = async (action: GlobalAgentProposedAction) => {
    const targetLead = action.targetLeadId
      ? leads.find((l) => l.id === action.targetLeadId)
      : leads.find(
          (l) => l.fullName.toLowerCase() === action.targetName.toLowerCase()
        );

    setExecutingActionId(action.id);
    onError('');
    try {
      if (action.actionType === 'queue_ai_call' || action.module === 'ai_call') {
        if (targetLead) {
          onStartAiCallForLead(targetLead);
        } else {
          onNavigateTab('ai_call');
        }
        setCompletedActionIds((prev) => [...prev, action.id]);
        return;
      }

      if (action.actionType === 'invite_to_webinar' || action.module === 'webinars') {
        if (targetLead && canEdit) {
          await addLeadActivity(user, targetLead.id, {
            activityType: 'note',
            summary: `Global AI Agent queued Google Meet webinar invite: ${action.suggestedScript}`,
          });
        }
        setCompletedActionIds((prev) => [...prev, action.id]);
        onNavigateTab('webinars');
        return;
      }

      if (targetLead && canEdit) {
        const tomorrow = addDaysToDateInput(1);
        await updateLeadRecord(
          user,
          targetLead,
          {
            priority:
              action.actionType === 'prioritize_lead_high'
                ? 'high'
                : targetLead.priority,
            nextFollowUp:
              action.actionType === 'schedule_followup_tomorrow'
                ? tomorrow
                : targetLead.nextFollowUp || tomorrow,
            reminderEnabled: true,
          },
          isAdmin
        );
        await addLeadActivity(user, targetLead.id, {
          activityType: 'note',
          summary: `Global AI Agent Action (${action.title}): ${action.suggestedScript}`,
        });
        onAudit?.(
          'Executed AI Workflow Action',
          targetLead.fullName,
          action.title
        );
        onNotify(`Executed "${action.title}" for ${targetLead.fullName}.`);
      } else if (action.module === 'whatsapp') {
        onNavigateTab('whatsapp');
      } else if (action.module === 'policies') {
        onNavigateTab('policies');
      } else if (targetLead) {
        onSelectLead(targetLead.id);
        onNavigateTab('pipeline');
      }
      setCompletedActionIds((prev) => [...prev, action.id]);
    } catch (err: unknown) {
      onError(
        err instanceof Error
          ? err.message
          : 'Unable to execute workflow action on lead.'
      );
    } finally {
      setExecutingActionId(null);
    }
  };

  const handleSaveNewWorkflow = async (e: FormEvent) => {
    e.preventDefault();
    if (wfName.trim().length < 3) {
      onError('Workflow name must be at least 3 characters.');
      return;
    }
    setSavingWf(true);
    onError('');
    try {
      const saved = await saveWorkflow(user, {
        name: wfName.trim(),
        description:
          wfDescription.trim() ||
          `${TRIGGER_LABELS[wfTrigger]} -> ${ACTION_LABELS[wfAction]}`,
        enabled: true,
        trigger: wfTrigger,
        conditionSummary: wfCondition.trim() || 'All matching CRM records',
        action: wfAction,
        targetAgent: wfTargetAgent,
        autoRun: wfAutoRun,
      });
      setWorkflows((prev) => [...prev.filter((w) => w.id !== saved.id), saved]);
      setWfName('');
      setWfDescription('');
      onAudit?.('Created CRM Workflow Rule', saved.name, saved.trigger);
      onNotify(`Workflow "${saved.name}" saved and enabled.`);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Failed to save workflow.');
    } finally {
      setSavingWf(false);
    }
  };

  const handleToggleWorkflow = async (wf: CrmWorkflowRule) => {
    try {
      const updated = await saveWorkflow(user, {
        ...wf,
        enabled: !wf.enabled,
      });
      setWorkflows((prev) => prev.map((w) => (w.id === updated.id ? updated : w)));
      onNotify(
        `Workflow "${updated.name}" ${updated.enabled ? 'enabled' : 'paused'}.`
      );
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Unable to update workflow.');
    }
  };

  const handleRunWorkflowNow = async (wf: CrmWorkflowRule) => {
    try {
      const updated = await saveWorkflow(user, {
        ...wf,
        runCount: (wf.runCount || 0) + 1,
        lastRunAt: new Date().toISOString(),
      });
      setWorkflows((prev) => prev.map((w) => (w.id === updated.id ? updated : w)));
      setSubTab('global_agent');
      setDirective(
        `Execute workflow "${wf.name}" (${TRIGGER_LABELS[wf.trigger]} -> ${ACTION_LABELS[wf.action]}) across matching leads and prepare immediate advisor actions.`
      );
      onNotify(`Loaded "${wf.name}" into Global AI Agent for execution.`);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Unable to run workflow.');
    }
  };

  const handleDeleteWorkflow = async (id: string) => {
    try {
      await deleteWorkflow(user, id);
      setWorkflows((prev) => prev.filter((w) => w.id !== id));
      onNotify('Workflow deleted.');
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Failed to delete workflow.');
    }
  };

  const handleSaveDomain = async (e: FormEvent) => {
    e.preventDefault();
    setSavingDomain(true);
    onError('');
    try {
      const saved = await saveDomainConfig(user, {
        primaryDomain,
        brandTitle,
        supportEmail,
        cnameTarget,
        customWebinarSlug,
        forceHttps,
      });
      setDomainCfg(saved);
      setPrimaryDomain(saved.primaryDomain);
      onAudit?.('Saved Domain Integration', saved.primaryDomain, saved.cnameTarget);
      onNotify(`Domain integration saved for ${saved.primaryDomain}.`);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Unable to save domain settings.');
    } finally {
      setSavingDomain(false);
    }
  };

  const handleVerifyDns = async () => {
    setVerifyingDns(true);
    onError('');
    try {
      const res = await verifyDomainDns(user, primaryDomain);
      setDnsResult(res);
      onAudit?.('Verified Domain DNS', res.domain, res.status);
      onNotify(res.summary);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'DNS lookup failed.');
    } finally {
      setVerifyingDns(false);
    }
  };

  const handleCopyTxt = async (val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedTxt(true);
      window.setTimeout(() => setCopiedTxt(false), 2000);
    } catch {
      onError('Unable to copy DNS token.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Section Switcher */}
      <div className="bg-card border border-border rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="font-heading text-lg text-foreground flex items-center gap-2">
              <Bot className="w-5 h-5 text-primary" aria-hidden="true" />
              <span>Global AI Workflow Agent, Automations &amp; Domain</span>
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Connect custom domain branding, configure multi-step CRM workflows, and orchestrate the Global AI Agent across Leads, Webinars, WhatsApp, and AI Voice Calls.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground tabular-nums">
            <span>{crmMetrics.openCount} open leads</span>
            <span aria-hidden="true">·</span>
            <span>{crmMetrics.activeWorkflowsCount} active workflows</span>
            <span aria-hidden="true">·</span>
            <span className="font-semibold text-foreground">{primaryDomain}</span>
          </div>
        </div>

        <div
          role="tablist"
          aria-label="Workflows, Global AI Agent, and Domain sections"
          className="flex flex-wrap items-center gap-1 p-1 bg-muted/60 border border-border rounded-lg w-fit"
        >
          {(
            [
              {
                id: 'global_agent',
                label: 'Global Workflow to AI Agent',
                icon: Sparkles,
              },
              {
                id: 'workflows',
                label: `CRM Workflows (${workflows.length})`,
                icon: Workflow,
              },
              {
                id: 'domain',
                label: 'Domain Integration & DNS',
                icon: Globe,
              },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = subTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSubTab(item.id)}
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

      {/* TAB 1: GLOBAL WORKFLOW TO AI AGENT */}
      {subTab === 'global_agent' && (
        <div className="space-y-6">
          <div className="bg-card border border-border rounded-lg p-5 space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-border border border-border rounded-md bg-muted/20">
              <div className="p-3.5">
                <div className="text-[11px] text-muted-foreground">Open Pipeline</div>
                <div className="font-heading text-xl text-foreground tabular-nums">
                  {crmMetrics.openCount}
                </div>
              </div>
              <div className="p-3.5">
                <div className="text-[11px] text-muted-foreground">High-Cover / NRI</div>
                <div className="font-heading text-xl text-primary tabular-nums">
                  {crmMetrics.highNriCount}
                </div>
              </div>
              <div className="p-3.5">
                <div className="text-[11px] text-muted-foreground">Overdue Follow-Ups</div>
                <div className="font-heading text-xl text-danger tabular-nums">
                  {crmMetrics.overdueCount}
                </div>
              </div>
              <div className="p-3.5">
                <div className="text-[11px] text-muted-foreground">Active Rules</div>
                <div className="font-heading text-xl text-accent tabular-nums">
                  {crmMetrics.activeWorkflowsCount}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <label
                htmlFor="global-ai-directive"
                className="block text-xs font-semibold text-foreground"
              >
                Global AI Agent Directive
              </label>
              <textarea
                id="global-ai-directive"
                rows={3}
                value={directive}
                onChange={(e) => setDirective(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
              />
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    'Prioritize ₹2 Cr+ NRI leads & queue AI voice callbacks',
                    'Recover overdue follow-ups & invite warm leads to Google Meet webinar',
                    'Prepare renewal retention plan & high-priority escalations',
                  ].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setDirective(preset)}
                      className="px-2.5 py-1 text-[11px] font-medium rounded border border-border bg-background text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      {preset}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={runningAgent}
                  onClick={() => void handleRunGlobalAgent()}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {runningAgent
                      ? 'Analyzing CRM & Workflows...'
                      : 'Run Global AI Workflow Agent'}
                  </span>
                </button>
              </div>
            </div>
          </div>

          {agentPlan && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 bg-card border border-border rounded-lg p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-heading text-base text-foreground">
                      Executive AI Plan · {agentPlan.focusTheme}
                    </h3>
                    <span className="text-[11px] text-muted-foreground tabular-nums">
                      {new Date(agentPlan.generatedAt).toLocaleTimeString('en-IN')}
                    </span>
                  </div>
                  <p className="text-xs text-foreground leading-relaxed">
                    {agentPlan.executiveSummary}
                  </p>

                  {agentPlan.riskAlerts?.length > 0 && (
                    <div className="pt-2 border-t border-border space-y-1">
                      <div className="text-[11px] font-bold uppercase tracking-wide text-danger">
                        Pipeline Risk Alerts
                      </div>
                      <ul className="list-disc pl-4 space-y-1 text-xs text-muted-foreground">
                        {agentPlan.riskAlerts.map((risk, idx) => (
                          <li key={idx}>{risk}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                <div className="lg:col-span-5 bg-card border border-border rounded-lg p-5 space-y-3">
                  <h3 className="font-heading text-base text-foreground">
                    Triggered Workflow Matches
                  </h3>
                  <div className="divide-y divide-border">
                    {(agentPlan.workflowMatches || []).map((wm, idx) => (
                      <div key={idx} className="py-2 text-xs space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-foreground">
                            {wm.workflowName}
                          </span>
                          <span className="font-bold text-primary tabular-nums">
                            {wm.matchedCount} match(es)
                          </span>
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          {wm.note}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="bg-card border border-border rounded-lg overflow-hidden">
                <div className="p-4 border-b border-border bg-muted/30">
                  <h3 className="font-heading text-base text-foreground">
                    Proposed Cross-Module Actions ({agentPlan.actions?.length || 0})
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Approve individual actions to update lead priority/follow-up in Firestore or launch AI Call Agent / Google Meet Webinars directly.
                  </p>
                </div>

                <div className="divide-y divide-border">
                  {(agentPlan.actions || []).map((act) => {
                    const isDone = completedActionIds.includes(act.id);
                    const isBusy = executingActionId === act.id;
                    return (
                      <div
                        key={act.id}
                        className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                      >
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-bold uppercase text-accent">
                              {act.module.replace('_', ' ')}
                            </span>
                            <span className="text-muted-foreground">·</span>
                            <span className="font-bold text-foreground">
                              {act.title}
                            </span>
                            <span className="text-muted-foreground">·</span>
                            <span className="text-primary font-semibold">
                              {act.targetName}
                            </span>
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {act.rationale} ({act.expectedImpact})
                          </p>
                          <div className="text-xs bg-muted/40 border border-border rounded px-3 py-2 text-foreground">
                            <span className="font-semibold">Suggested Script: </span>
                            {act.suggestedScript}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleExecuteProposedAction(act)}
                            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                              isDone
                                ? 'bg-success text-success-foreground'
                                : 'bg-navy text-navy-foreground hover:opacity-95'
                            }`}
                          >
                            {isDone ? (
                              <>
                                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Approved &amp; Executed</span>
                              </>
                            ) : act.module === 'ai_call' ? (
                              <>
                                <PhoneCall className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Launch AI Call</span>
                              </>
                            ) : act.module === 'webinars' ? (
                              <>
                                <Video className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Open Webinars</span>
                              </>
                            ) : (
                              <>
                                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>{isBusy ? 'Executing...' : 'Approve & Execute'}</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: WORKFLOW AUTOMATION BUILDER */}
      {subTab === 'workflows' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleSaveNewWorkflow}
            className="lg:col-span-5 bg-card border border-border rounded-lg p-5 space-y-4"
          >
            <h3 className="font-heading text-base text-foreground flex items-center gap-2">
              <Plus className="w-4 h-4 text-primary" aria-hidden="true" />
              <span>Create CRM Automation Workflow</span>
            </h3>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">
                  Workflow Name *
                </label>
                <input
                  type="text"
                  required
                  value={wfName}
                  onChange={(e) => setWfName(e.target.value)}
                  placeholder="e.g. Instant NRI AI Voice Follow-Up"
                  className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">
                  Trigger Event
                </label>
                <select
                  value={wfTrigger}
                  onChange={(e) => setWfTrigger(e.target.value as WorkflowTriggerType)}
                  className="w-full px-3 py-2 text-xs bg-background border border-border rounded-md"
                >
                  {Object.entries(TRIGGER_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">
                  Filter Condition
                </label>
                <input
                  type="text"
                  value={wfCondition}
                  onChange={(e) => setWfCondition(e.target.value)}
                  placeholder="e.g. coverCrore >= 2 OR isNri === true"
                  className="w-full px-3 py-2 text-xs font-mono bg-background border border-border rounded-md"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">
                  Automated Action
                </label>
                <select
                  value={wfAction}
                  onChange={(e) => setWfAction(e.target.value as WorkflowActionType)}
                  className="w-full px-3 py-2 text-xs bg-background border border-border rounded-md"
                >
                  {Object.entries(ACTION_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">
                  Connected Execution Agent
                </label>
                <select
                  value={wfTargetAgent}
                  onChange={(e) =>
                    setWfTargetAgent(
                      e.target.value as CrmWorkflowRule['targetAgent']
                    )
                  }
                  className="w-full px-3 py-2 text-xs bg-background border border-border rounded-md"
                >
                  <option value="global_ai_agent">Global Workflow AI Agent</option>
                  <option value="ai_call_agent">AI Voice Call Agent</option>
                  <option value="meet_webinar">Google Meet Webinar Desk</option>
                  <option value="whatsapp_desk">WhatsApp Business Desk</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={wfDescription}
                  onChange={(e) => setWfDescription(e.target.value)}
                  placeholder="Describe business goal and SLA..."
                  className="w-full px-3 py-2 text-xs bg-background border border-border rounded-md"
                />
              </div>

              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={wfAutoRun}
                  onChange={(e) => setWfAutoRun(e.target.checked)}
                  className="rounded accent-primary"
                />
                <span>Include automatically in Global AI Agent sweeps</span>
              </label>
            </div>

            <button
              type="submit"
              disabled={savingWf}
              className="w-full py-2.5 px-4 text-xs font-semibold rounded-md bg-navy text-navy-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer"
            >
              {savingWf ? 'Saving Workflow...' : 'Save Workflow Rule'}
            </button>
          </form>

          <div className="lg:col-span-7 bg-card border border-border rounded-lg overflow-hidden">
            <div className="p-4 border-b border-border bg-muted/30 flex items-center justify-between">
              <h3 className="font-heading text-base text-foreground">
                Active Workflow Rules ({workflows.length})
              </h3>
              {loadingWorkflows && (
                <span className="text-xs text-muted-foreground">Loading...</span>
              )}
            </div>

            <div className="divide-y divide-border">
              {workflows.map((wf) => (
                <div key={wf.id} className="p-4 space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="text-sm font-bold text-foreground">
                        {wf.name}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {wf.description}
                      </div>
                    </div>
                    <span
                      className={`text-xs font-bold ${
                        wf.enabled ? 'text-success' : 'text-muted-foreground'
                      }`}
                    >
                      {wf.enabled ? 'Active' : 'Paused'}
                    </span>
                  </div>

                  <div className="text-[11px] font-mono bg-muted/40 border border-border rounded px-2.5 py-1.5 text-foreground">
                    WHEN {TRIGGER_LABELS[wf.trigger]} IF ({wf.conditionSummary}) THEN{' '}
                    {ACTION_LABELS[wf.action]}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                    <span className="text-muted-foreground tabular-nums">
                      Runs: {wf.runCount} · Target: {wf.targetAgent.replace(/_/g, ' ')}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleRunWorkflowNow(wf)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded border border-border bg-background text-primary hover:border-primary cursor-pointer"
                      >
                        <Play className="w-3 h-3" aria-hidden="true" />
                        <span>Send to AI Agent</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleWorkflow(wf)}
                        className="px-2.5 py-1 text-xs font-semibold rounded border border-border bg-background text-foreground hover:border-accent cursor-pointer"
                      >
                        {wf.enabled ? 'Pause' : 'Enable'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteWorkflow(wf.id)}
                        aria-label={`Delete workflow ${wf.name}`}
                        className="p-1.5 rounded border border-border bg-background text-danger hover:border-danger/60 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: DOMAIN INTEGRATION */}
      {subTab === 'domain' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleSaveDomain}
            className="lg:col-span-6 bg-card border border-border rounded-lg p-5 space-y-4"
          >
            <div>
              <h3 className="font-heading text-base text-foreground flex items-center gap-2">
                <Globe className="w-4 h-4 text-primary" aria-hidden="true" />
                <span>Custom Domain &amp; Portal Routing</span>
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Bind your custom advisory domain for webinar registration pages, public quote links, and webhook callbacks.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">
                  Primary Custom Domain *
                </label>
                <input
                  type="text"
                  required
                  value={primaryDomain}
                  onChange={(e) => setPrimaryDomain(e.target.value)}
                  placeholder="www.revinsure.co.in"
                  className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">
                  CNAME Routing Target
                </label>
                <input
                  type="text"
                  value={cnameTarget}
                  onChange={(e) => setCnameTarget(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">
                  Portal Brand Title
                </label>
                <input
                  type="text"
                  value={brandTitle}
                  onChange={(e) => setBrandTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">
                  Advisory Support Email
                </label>
                <input
                  type="email"
                  value={supportEmail}
                  onChange={(e) => setSupportEmail(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-foreground mb-1">
                  Custom Webinar Registration Slug
                </label>
                <input
                  type="text"
                  value={customWebinarSlug}
                  onChange={(e) => setCustomWebinarSlug(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono bg-background border border-border rounded-md"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={forceHttps}
                onChange={(e) => setForceHttps(e.target.checked)}
                className="rounded accent-primary"
              />
              <span>Enforce canonical HTTPS redirect (apex &rarr; www)</span>
            </label>

            <div className="pt-2 border-t border-border flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                disabled={verifyingDns}
                onClick={() => void handleVerifyDns()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md border border-border bg-background text-foreground hover:border-accent disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${verifyingDns ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>{verifyingDns ? 'Checking DNS...' : 'Verify Live DNS'}</span>
              </button>

              <button
                type="submit"
                disabled={savingDomain}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{savingDomain ? 'Saving...' : 'Save Domain Config'}</span>
              </button>
            </div>
          </form>

          <div className="lg:col-span-6 space-y-6">
            <div className="bg-card border border-border rounded-lg p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-heading text-base text-foreground flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-success" aria-hidden="true" />
                  <span>DNS Records &amp; Live Verification</span>
                </h3>
                {dnsResult && (
                  <span
                    className={`text-xs font-bold uppercase ${
                      dnsResult.status === 'verified'
                        ? 'text-success'
                        : dnsResult.status === 'partial'
                          ? 'text-accent'
                          : 'text-warning'
                    }`}
                  >
                    {dnsResult.status}
                  </span>
                )}
              </div>

              <div className="border border-border rounded-md overflow-hidden text-xs divide-y divide-border">
                <div className="px-3 py-2.5 bg-muted/30 grid grid-cols-12 font-semibold text-muted-foreground">
                  <span className="col-span-2">Type</span>
                  <span className="col-span-3">Host</span>
                  <span className="col-span-7">Value</span>
                </div>
                <div className="px-3 py-2.5 grid grid-cols-12 items-center gap-2">
                  <span className="col-span-2 font-mono font-bold">CNAME</span>
                  <span className="col-span-3 font-mono truncate">{primaryDomain}</span>
                  <span className="col-span-7 font-mono truncate">{cnameTarget}</span>
                </div>
                <div className="px-3 py-2.5 grid grid-cols-12 items-center gap-2">
                  <span className="col-span-2 font-mono font-bold">TXT</span>
                  <span className="col-span-3 font-mono">@</span>
                  <div className="col-span-7 flex items-center justify-between gap-2">
                    <span className="font-mono truncate">
                      {domainCfg?.txtVerificationToken ||
                        'revinsure-site-verification=rev2026trust'}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopyTxt(
                          domainCfg?.txtVerificationToken ||
                            'revinsure-site-verification=rev2026trust'
                        )
                      }
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-border bg-background text-[11px] font-semibold cursor-pointer shrink-0"
                    >
                      <Copy className="w-3 h-3" aria-hidden="true" />
                      <span>{copiedTxt ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                </div>
              </div>

              {dnsResult && (
                <div className="p-3 rounded-md bg-muted/40 border border-border space-y-1.5 text-xs">
                  <div className="font-semibold text-foreground">
                    {dnsResult.summary}
                  </div>
                  <div className="text-[11px] text-muted-foreground font-mono">
                    A: {dnsResult.aRecords.join(', ') || 'None'} · CNAME:{' '}
                    {dnsResult.cnameRecords.join(', ') || 'None'} · TXT:{' '}
                    {dnsResult.txtRecords.length} record(s)
                  </div>
                </div>
              )}
            </div>

            <div className="bg-card border border-border rounded-lg p-5 space-y-3">
              <h3 className="font-heading text-sm text-foreground">
                Canonical Domain Endpoints &amp; OAuth Checklist
              </h3>
              <div className="space-y-1.5 text-[11px] font-mono text-muted-foreground">
                <div>Quote Intake: https://{primaryDomain}/api/public/quote-leads</div>
                <div>Meta Webhook: https://{primaryDomain}/api/webhooks/meta-leads</div>
                <div>WhatsApp Webhook: https://{primaryDomain}/api/webhooks/whatsapp</div>
                <div>
                  Webinar Link: https://{primaryDomain}/?webinar={customWebinarSlug}
                </div>
              </div>
              <p className="text-xs text-muted-foreground pt-1">
                Remember to add <span className="font-mono text-foreground">{primaryDomain}</span> under Firebase Authentication &rarr; Settings &rarr; Authorized domains and Google Cloud OAuth Authorized JavaScript origins when deploying to production.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
