import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  Copy,
  FileText,
  Mail,
  Plus,
  Search,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  DEFAULT_EMAIL_TEMPLATE_PRESETS,
  EmailTemplateRecord,
  EmailTemplateStage,
  LeadRecord,
  renderEmailTemplate,
  TEMPLATE_STAGE_LABELS,
} from '../services/crmService';

interface EmailTemplatesLibraryProps {
  templates: EmailTemplateRecord[];
  leads: LeadRecord[];
  initialLeadId?: string | null;
  currentUserUid: string;
  currentUserName: string;
  isAdmin: boolean;
  canEdit: boolean;
  onSaveTemplate: (input: {
    id?: string;
    name: string;
    stage: EmailTemplateStage;
    subject: string;
    body: string;
    isActive: boolean;
    autoFollowUpDays: number;
    existingCreatedByUid?: string;
    existingCreatedByName?: string;
  }) => Promise<string>;
  onDeleteTemplate: (templateId: string) => Promise<void>;
  onSeedDefaults: () => Promise<void>;
  onSendTemplateEmail: (input: {
    lead: LeadRecord;
    subject: string;
    body: string;
    template: EmailTemplateRecord;
  }) => Promise<void>;
}

const TEMPLATE_STAGES: EmailTemplateStage[] = [
  'new',
  'contacted',
  'kyc_medical',
  'quote_sent',
  'follow_up',
  'issued',
  'lost',
];

const PLACEHOLDER_TOKENS = [
  '{{leadName}}',
  '{{planName}}',
  '{{coverCrore}}',
  '{{estimatedMonthly}}',
  '{{stageLabel}}',
  '{{nextFollowUp}}',
  '{{advisorName}}',
  '{{nriNote}}',
];

export function EmailTemplatesLibrary({
  templates,
  leads,
  initialLeadId = null,
  currentUserUid,
  currentUserName,
  isAdmin,
  canEdit,
  onSaveTemplate,
  onDeleteTemplate,
  onSeedDefaults,
  onSendTemplateEmail,
}: EmailTemplatesLibraryProps) {
  const [stageFilter, setStageFilter] = useState<'all' | EmailTemplateStage>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(
    null
  );
  const [rightMode, setRightMode] = useState<'edit' | 'preview'>('edit');

  // Editor state
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [tplName, setTplName] = useState('');
  const [tplStage, setTplStage] = useState<EmailTemplateStage>('new');
  const [tplSubject, setTplSubject] = useState('');
  const [tplBody, setTplBody] = useState('');
  const [tplIsActive, setTplIsActive] = useState(true);
  const [tplFollowUpDays, setTplFollowUpDays] = useState('2');
  const [savingTpl, setSavingTpl] = useState(false);
  const [seedingDefaults, setSeedingDefaults] = useState(false);

  // Preview & Send state
  const [previewLeadId, setPreviewLeadId] = useState<string>('');
  const [sendingEmail, setSendingEmail] = useState(false);

  const filteredTemplates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return templates.filter((t) => {
      if (stageFilter !== 'all' && t.stage !== stageFilter) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.subject.toLowerCase().includes(q) ||
        t.body.toLowerCase().includes(q)
      );
    });
  }, [templates, stageFilter, searchQuery]);

  const selectedTemplate = useMemo(
    () => templates.find((t) => t.id === selectedTemplateId) ?? null,
    [templates, selectedTemplateId]
  );

  // Initialize selection when templates load or initialLeadId changes
  useEffect(() => {
    if (initialLeadId && leads.some((l) => l.id === initialLeadId)) {
      setPreviewLeadId(initialLeadId);
      const targetLead = leads.find((l) => l.id === initialLeadId);
      if (targetLead) {
        const stageMatch = templates.find(
          (t) => t.isActive && t.stage === targetLead.stage
        );
        if (stageMatch) {
          setSelectedTemplateId(stageMatch.id);
          setRightMode('preview');
        }
      }
    } else if (!previewLeadId && leads.length > 0) {
      setPreviewLeadId(leads[0].id);
    }
  }, [initialLeadId, leads, templates, previewLeadId]);

  useEffect(() => {
    if (!selectedTemplateId && templates.length > 0) {
      setSelectedTemplateId(templates[0].id);
    }
  }, [templates, selectedTemplateId]);

  // Populate editor fields when selectedTemplate changes
  useEffect(() => {
    if (!selectedTemplate) return;
    setEditingId(selectedTemplate.id);
    setTplName(selectedTemplate.name);
    setTplStage(selectedTemplate.stage);
    setTplSubject(selectedTemplate.subject);
    setTplBody(selectedTemplate.body);
    setTplIsActive(selectedTemplate.isActive);
    setTplFollowUpDays(String(selectedTemplate.autoFollowUpDays ?? 2));
  }, [selectedTemplate]);

  const handleStartNewTemplate = () => {
    setSelectedTemplateId(null);
    setEditingId(undefined);
    setTplName('');
    setTplStage(stageFilter === 'all' ? 'follow_up' : stageFilter);
    setTplSubject('');
    setTplBody('');
    setTplIsActive(true);
    setTplFollowUpDays('2');
    setRightMode('edit');
  };

  const handleDuplicateTemplate = () => {
    if (!selectedTemplate) return;
    setSelectedTemplateId(null);
    setEditingId(undefined);
    setTplName(`${selectedTemplate.name} (Copy)`.slice(0, 100));
    setTplStage(selectedTemplate.stage);
    setTplSubject(selectedTemplate.subject);
    setTplBody(selectedTemplate.body);
    setTplIsActive(true);
    setTplFollowUpDays(String(selectedTemplate.autoFollowUpDays ?? 2));
    setRightMode('edit');
  };

  const handleLoadPresetToDraft = (
    preset: (typeof DEFAULT_EMAIL_TEMPLATE_PRESETS)[number]
  ) => {
    setSelectedTemplateId(null);
    setEditingId(undefined);
    setTplName(preset.name);
    setTplStage(preset.stage);
    setTplSubject(preset.subject);
    setTplBody(preset.body);
    setTplIsActive(true);
    setTplFollowUpDays(String(preset.autoFollowUpDays));
    setRightMode('edit');
  };

  const handleSaveSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSavingTpl(true);
    try {
      const savedId = await onSaveTemplate({
        id: editingId,
        name: tplName,
        stage: tplStage,
        subject: tplSubject,
        body: tplBody,
        isActive: tplIsActive,
        autoFollowUpDays: Number(tplFollowUpDays),
        existingCreatedByUid: selectedTemplate?.createdByUid,
        existingCreatedByName: selectedTemplate?.createdByName,
      });
      setSelectedTemplateId(savedId);
    } finally {
      setSavingTpl(false);
    }
  };

  const handleSeedClick = async () => {
    setSeedingDefaults(true);
    try {
      await onSeedDefaults();
    } finally {
      setSeedingDefaults(false);
    }
  };

  const previewLead =
    leads.find((l) => l.id === previewLeadId) ?? leads[0] ?? null;

  const renderedPreview = useMemo(() => {
    const draftTemplate = {
      subject: tplSubject || selectedTemplate?.subject || '',
      body: tplBody || selectedTemplate?.body || '',
    };
    if (!previewLead) {
      return draftTemplate;
    }
    return renderEmailTemplate(draftTemplate, previewLead, currentUserName);
  }, [tplSubject, tplBody, selectedTemplate, previewLead, currentUserName]);

  const canModifySelected =
    !editingId ||
    isAdmin ||
    (canEdit && selectedTemplate?.createdByUid === currentUserUid);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-card border border-border rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-heading text-lg text-foreground flex items-center gap-2">
            <FileText className="w-4 h-4 text-accent" aria-hidden="true" />
            <span>Email Templates Library</span>
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Standardize and customize stage-specific emails and automated
            follow-ups with dynamic lead variables.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canEdit && (
            <button
              type="button"
              disabled={seedingDefaults}
              onClick={() => void handleSeedClick()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border border-border bg-background text-foreground hover:border-accent cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5 text-accent" aria-hidden="true" />
              <span>
                {seedingDefaults
                  ? 'Loading Presets...'
                  : 'Load Standard Presets'}
              </span>
            </button>
          )}
          {canEdit && (
            <button
              type="button"
              onClick={handleStartNewTemplate}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>New Template</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-card border border-border rounded-lg p-4 space-y-3">
        <div className="relative">
          <Search
            className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search templates by name, subject, or content..."
            aria-label="Search email templates"
            className="w-full pl-9 pr-3 py-2 text-sm bg-background border border-border rounded-md focus:outline-none focus:border-accent"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setStageFilter('all')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
              stageFilter === 'all'
                ? 'bg-navy text-navy-foreground'
                : 'bg-muted text-muted-foreground hover:text-foreground'
            }`}
          >
            All Stages ({templates.length})
          </button>
          {TEMPLATE_STAGES.map((st) => {
            const count = templates.filter((t) => t.stage === st).length;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setStageFilter(st)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors tabular-nums ${
                  stageFilter === st
                    ? 'bg-navy text-navy-foreground'
                    : 'bg-muted text-muted-foreground hover:text-foreground'
                }`}
              >
                {TEMPLATE_STAGE_LABELS[st]} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* Library Split: Template List + Editor / Live Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Saved Templates List */}
        <div className="lg:col-span-5 bg-card border border-border rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-border flex items-center justify-between text-xs font-semibold text-muted-foreground">
            <span>Saved Templates ({filteredTemplates.length})</span>
            <span>Stage</span>
          </div>

          {filteredTemplates.length === 0 ? (
            <div className="p-6 text-center space-y-3">
              <p className="text-xs text-muted-foreground">
                {templates.length === 0
                  ? 'No custom templates saved yet. Load the 7 Tata AIA standard templates or create one from scratch.'
                  : 'No templates match your current filter.'}
              </p>
              {templates.length === 0 && (
                <div className="space-y-2 pt-1 text-left">
                  <div className="text-xs font-semibold text-foreground">
                    Starter Presets (click to customize):
                  </div>
                  {DEFAULT_EMAIL_TEMPLATE_PRESETS.slice(0, 4).map((preset) => (
                    <button
                      key={preset.name}
                      type="button"
                      onClick={() => handleLoadPresetToDraft(preset)}
                      className="w-full text-left p-2.5 rounded border border-border bg-background hover:border-accent text-xs cursor-pointer"
                    >
                      <div className="font-semibold text-foreground">
                        {preset.name}
                      </div>
                      <div className="text-muted-foreground truncate mt-0.5">
                        {preset.subject}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="divide-y divide-border max-h-[620px] overflow-y-auto">
              {filteredTemplates.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => setSelectedTemplateId(tpl.id)}
                  className={`w-full text-left p-4 transition-colors cursor-pointer space-y-1.5 ${
                    selectedTemplateId === tpl.id
                      ? 'bg-accent/5 border-l-4 border-l-accent'
                      : 'hover:bg-muted/50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-semibold text-sm text-foreground">
                      {tpl.name}
                    </div>
                    <span
                      className={`text-xs font-semibold shrink-0 ${
                        tpl.isActive ? 'text-success' : 'text-muted-foreground'
                      }`}
                    >
                      {TEMPLATE_STAGE_LABELS[tpl.stage]}
                    </span>
                  </div>
                  <div className="text-xs text-muted-foreground truncate">
                    {tpl.subject}
                  </div>
                  <div className="flex items-center justify-between text-xs text-muted-foreground pt-0.5 tabular-nums">
                    <span>
                      {tpl.isActive ? 'Active' : 'Draft'} · Updated by{' '}
                      {tpl.updatedByName}
                    </span>
                    <span>
                      {tpl.autoFollowUpDays > 0
                        ? `Follow-up +${tpl.autoFollowUpDays}d`
                        : 'No auto follow-up'}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right: Editor & Live Lead Preview */}
        <div className="lg:col-span-7 bg-card border border-border rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-border flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-md bg-muted border border-border p-0.5">
              <button
                type="button"
                onClick={() => setRightMode('edit')}
                className={`px-3 py-1 text-xs font-semibold rounded cursor-pointer ${
                  rightMode === 'edit'
                    ? 'bg-navy text-navy-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {editingId ? 'Customize Template' : 'Create Template'}
              </button>
              <button
                type="button"
                onClick={() => setRightMode('preview')}
                className={`px-3 py-1 text-xs font-semibold rounded cursor-pointer ${
                  rightMode === 'preview'
                    ? 'bg-navy text-navy-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Preview &amp; Send to Lead
              </button>
            </div>

            {selectedTemplate && (
              <div className="flex items-center gap-2">
                {canEdit && (
                  <button
                    type="button"
                    onClick={handleDuplicateTemplate}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded border border-border bg-background hover:border-accent cursor-pointer"
                  >
                    <Copy className="w-3 h-3" aria-hidden="true" />
                    <span>Duplicate</span>
                  </button>
                )}
                {canModifySelected && editingId && (
                  <button
                    type="button"
                    onClick={() => void onDeleteTemplate(editingId)}
                    aria-label={`Delete ${selectedTemplate.name}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded border border-danger/40 text-danger hover:bg-danger/5 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" aria-hidden="true" />
                    <span>Delete</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {rightMode === 'edit' ? (
            <form onSubmit={handleSaveSubmit} className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="tpl-name"
                    className="block text-xs font-semibold mb-1"
                  >
                    Template Name
                  </label>
                  <input
                    id="tpl-name"
                    type="text"
                    required
                    maxLength={100}
                    disabled={!canModifySelected}
                    value={tplName}
                    onChange={(e) => setTplName(e.target.value)}
                    placeholder="e.g. Negotiation — Benefit Illustration"
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md disabled:opacity-60"
                  />
                </div>

                <div>
                  <label
                    htmlFor="tpl-stage"
                    className="block text-xs font-semibold mb-1"
                  >
                    Lead Stage / Automation Trigger
                  </label>
                  <select
                    id="tpl-stage"
                    disabled={!canModifySelected}
                    value={tplStage}
                    onChange={(e) =>
                      setTplStage(e.target.value as EmailTemplateStage)
                    }
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md disabled:opacity-60"
                  >
                    {TEMPLATE_STAGES.map((st) => (
                      <option key={st} value={st}>
                        {TEMPLATE_STAGE_LABELS[st]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                <div>
                  <label
                    htmlFor="tpl-followup-days"
                    className="block text-xs font-semibold mb-1"
                  >
                    Schedule Next Follow-Up (Days after Send)
                  </label>
                  <input
                    id="tpl-followup-days"
                    type="number"
                    min={0}
                    max={90}
                    disabled={!canModifySelected}
                    value={tplFollowUpDays}
                    onChange={(e) => setTplFollowUpDays(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md tabular-nums disabled:opacity-60"
                  />
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-semibold py-2 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!canModifySelected}
                    checked={tplIsActive}
                    onChange={(e) => setTplIsActive(e.target.checked)}
                    className="rounded accent-primary w-4 h-4"
                  />
                  <span>Active in Team Templates Library</span>
                </label>
              </div>

              <div>
                <label
                  htmlFor="tpl-subject"
                  className="block text-xs font-semibold mb-1"
                >
                  Email Subject Line
                </label>
                <input
                  id="tpl-subject"
                  type="text"
                  required
                  maxLength={180}
                  disabled={!canModifySelected}
                  value={tplSubject}
                  onChange={(e) => setTplSubject(e.target.value)}
                  placeholder="Your Tata AIA {{planName}} Proposal — {{leadName}}"
                  className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md disabled:opacity-60"
                />
              </div>

              {/* Dynamic Variable Insertion Chips */}
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-muted-foreground">
                  Click to insert dynamic variable into email body:
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {PLACEHOLDER_TOKENS.map((token) => (
                    <button
                      key={token}
                      type="button"
                      disabled={!canModifySelected}
                      onClick={() =>
                        setTplBody((prev) =>
                          prev ? `${prev}${prev.endsWith(' ') ? '' : ' '}${token}` : token
                        )
                      }
                      className="px-2 py-1 text-xs font-mono rounded border border-border bg-background text-accent hover:border-accent cursor-pointer disabled:opacity-50"
                    >
                      {token}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label
                  htmlFor="tpl-body"
                  className="block text-xs font-semibold mb-1"
                >
                  Email Body ({tplBody.length}/2000)
                </label>
                <textarea
                  id="tpl-body"
                  rows={10}
                  required
                  maxLength={2000}
                  disabled={!canModifySelected}
                  value={tplBody}
                  onChange={(e) => setTplBody(e.target.value)}
                  placeholder="Write standardized stage email or automated follow-up copy..."
                  className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md leading-relaxed disabled:opacity-60"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setRightMode('preview')}
                  className="px-3.5 py-2 text-xs font-semibold rounded-md border border-border bg-background text-foreground hover:border-accent cursor-pointer"
                >
                  Preview Rendered Email
                </button>

                {canModifySelected && canEdit && (
                  <button
                    type="submit"
                    disabled={savingTpl}
                    className="px-4 py-2 text-xs font-semibold rounded-md bg-navy text-navy-foreground hover:opacity-95 cursor-pointer disabled:opacity-50"
                  >
                    {savingTpl
                      ? 'Saving Template...'
                      : editingId
                        ? 'Save Template Changes'
                        : 'Save New Template'}
                  </button>
                )}
              </div>
            </form>
          ) : (
            <div className="p-5 space-y-4">
              {leads.length === 0 ? (
                <div className="p-6 text-center text-xs text-muted-foreground border border-border rounded-md bg-background">
                  Add or import a lead in the pipeline first to preview and send
                  this template.
                </div>
              ) : (
                <>
                  <div>
                    <label
                      htmlFor="tpl-preview-lead"
                      className="block text-xs font-semibold mb-1"
                    >
                      Select Prospect for Live Preview &amp; Dispatch
                    </label>
                    <select
                      id="tpl-preview-lead"
                      value={previewLead?.id || ''}
                      onChange={(e) => setPreviewLeadId(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                    >
                      {leads.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.fullName} ({l.email}) — {l.planName} [
                          {TEMPLATE_STAGE_LABELS[l.stage]}]
                        </option>
                      ))}
                    </select>
                  </div>

                  {previewLead && (
                    <div className="bg-background border border-border rounded-md p-4 space-y-3 text-sm">
                      <div className="text-xs text-muted-foreground flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-border">
                        <span>
                          To:{' '}
                          <strong className="text-foreground">
                            {previewLead.email}
                          </strong>
                        </span>
                        <span className="tabular-nums">
                          {Number(tplFollowUpDays) > 0
                            ? `Auto-schedules follow-up +${tplFollowUpDays}d`
                            : 'Logs email activity'}
                        </span>
                      </div>

                      <div>
                        <div className="text-xs text-muted-foreground">
                          Subject
                        </div>
                        <div className="font-semibold text-foreground mt-0.5">
                          {renderedPreview.subject || '(No subject entered)'}
                        </div>
                      </div>

                      <div>
                        <div className="text-xs text-muted-foreground mb-1">
                          Rendered Message
                        </div>
                        <div className="whitespace-pre-line text-xs sm:text-sm text-foreground leading-relaxed bg-card border border-border rounded p-3.5">
                          {renderedPreview.body || '(No email body entered)'}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                        <button
                          type="button"
                          onClick={() => setRightMode('edit')}
                          className="px-3.5 py-2 text-xs font-semibold rounded-md border border-border bg-card text-foreground hover:border-accent cursor-pointer"
                        >
                          Back to Edit Template
                        </button>

                        <button
                          type="button"
                          disabled={
                            sendingEmail ||
                            renderedPreview.subject.length < 3 ||
                            renderedPreview.body.length < 10
                          }
                          onClick={async () => {
                            if (!previewLead) return;
                            const fallbackTemplate: EmailTemplateRecord =
                              selectedTemplate || {
                                id: editingId || 'custom_draft',
                                name: tplName || 'Custom Email Template',
                                stage: tplStage,
                                subject: tplSubject,
                                body: tplBody,
                                isActive: tplIsActive,
                                autoFollowUpDays: Number(tplFollowUpDays) || 0,
                                createdByUid: currentUserUid,
                                createdByName: currentUserName,
                                updatedByName: currentUserName,
                              };
                            setSendingEmail(true);
                            try {
                              await onSendTemplateEmail({
                                lead: previewLead,
                                subject: renderedPreview.subject,
                                body: renderedPreview.body,
                                template: fallbackTemplate,
                              });
                            } finally {
                              setSendingEmail(false);
                            }
                          }}
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 cursor-pointer disabled:opacity-50"
                        >
                          <Send className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            {sendingEmail
                              ? 'Sending Email...'
                              : 'Send Email & Log Activity'}
                          </span>
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}

              <div className="text-xs text-muted-foreground flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-accent" aria-hidden="true" />
                <span>
                  Sent template emails appear in the lead&apos;s activity
                  timeline and in the Email Alerts delivery outbox.
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
