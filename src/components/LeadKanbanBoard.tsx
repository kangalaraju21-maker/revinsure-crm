import { useState, DragEvent } from 'react';
import {
  BellRing,
  CalendarClock,
  CheckCircle2,
  Flag,
  GripVertical,
  MessageSquare,
  Phone,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  formatIstTimeDisplay,
  formatIstTimestamp,
  getIstTimeInput,
  LeadPriority,
  LeadRecord,
  LeadStage,
  LeadTagRecord,
} from '../services/crmService';
import { LeadScoreResult } from '../utils/leadScoring';
import { getTagColorStyle } from '../utils/leadTags';

interface KanbanColumnDef {
  stage: LeadStage;
  title: string;
  subtitle: string;
  topBorderClass: string;
  dotClass: string;
}

const KANBAN_COLUMNS: KanbanColumnDef[] = [
  {
    stage: 'new',
    title: 'New',
    subtitle: 'New Inquiry',
    topBorderClass: 'border-t-navy',
    dotClass: 'bg-navy',
  },
  {
    stage: 'contacted',
    title: 'Contacted',
    subtitle: 'Outreach Started',
    topBorderClass: 'border-t-accent',
    dotClass: 'bg-accent',
  },
  {
    stage: 'kyc_medical',
    title: 'KYC & Medical',
    subtitle: 'Verification Step',
    topBorderClass: 'border-t-primary',
    dotClass: 'bg-primary',
  },
  {
    stage: 'quote_sent',
    title: 'Negotiation',
    subtitle: 'Quote & Illustration',
    topBorderClass: 'border-t-whatsapp',
    dotClass: 'bg-whatsapp',
  },
  {
    stage: 'issued',
    title: 'Closed · Issued',
    subtitle: 'Policy Issued',
    topBorderClass: 'border-t-success',
    dotClass: 'bg-success',
  },
  {
    stage: 'lost',
    title: 'Closed · Lost',
    subtitle: 'Closed Lost',
    topBorderClass: 'border-t-muted-foreground',
    dotClass: 'bg-muted-foreground',
  },
];

interface LeadKanbanBoardProps {
  leads: LeadRecord[];
  leadScores?: Record<string, LeadScoreResult>;
  leadTagsById?: Record<string, LeadTagRecord>;
  selectedLeadId: string | null;
  todayStr: string;
  isAdmin: boolean;
  movingLeadId: string | null;
  updatingPriorityLeadId?: string | null;
  onSelectLead: (leadId: string) => void;
  onFilterByTag?: (tagId: string) => void;
  onMoveLeadStage: (lead: LeadRecord, targetStage: LeadStage) => Promise<void>;
  onUpdateLeadPriority?: (
    lead: LeadRecord,
    priority: LeadPriority
  ) => Promise<void>;
  onQuickCompleteFollowUp: (lead: LeadRecord, nextDays: number) => Promise<void>;
  onOpenWhatsApp: (lead: LeadRecord) => void;
  onOpenAddLead: () => void;
  onDeleteLead?: (leadId: string) => Promise<void>;
}

export function LeadKanbanBoard({
  leads,
  leadScores,
  leadTagsById,
  selectedLeadId,
  todayStr,
  isAdmin,
  movingLeadId,
  updatingPriorityLeadId,
  onSelectLead,
  onFilterByTag,
  onMoveLeadStage,
  onUpdateLeadPriority,
  onQuickCompleteFollowUp,
  onOpenWhatsApp,
  onOpenAddLead,
  onDeleteLead,
}: LeadKanbanBoardProps) {
  const [draggingLeadId, setDraggingLeadId] = useState<string | null>(null);
  const [dragOverStage, setDragOverStage] = useState<LeadStage | null>(null);

  const canModifyLeadStage = (lead: LeadRecord) =>
    isAdmin || (lead.stage !== 'issued' && lead.stage !== 'lost');

  const handleDragStart = (e: DragEvent<HTMLElement>, lead: LeadRecord) => {
    if (!canModifyLeadStage(lead)) {
      e.preventDefault();
      return;
    }
    setDraggingLeadId(lead.id);
    e.dataTransfer.setData('text/plain', lead.id);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragEnd = () => {
    setDraggingLeadId(null);
    setDragOverStage(null);
  };

  const handleColumnDragOver = (
    e: DragEvent<HTMLDivElement>,
    stage: LeadStage
  ) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverStage !== stage) {
      setDragOverStage(stage);
    }
  };

  const handleColumnDrop = (
    e: DragEvent<HTMLDivElement>,
    targetStage: LeadStage
  ) => {
    e.preventDefault();
    const droppedId = e.dataTransfer.getData('text/plain') || draggingLeadId;
    setDraggingLeadId(null);
    setDragOverStage(null);

    if (!droppedId) return;
    const lead = leads.find((item) => item.id === droppedId);
    if (!lead || lead.stage === targetStage || !canModifyLeadStage(lead)) {
      return;
    }
    void onMoveLeadStage(lead, targetStage);
  };

  const formatFollowUpMeta = (lead: LeadRecord) => {
    if (!lead.nextFollowUp) {
      return { text: 'No follow-up set', toneClass: 'text-muted-foreground' };
    }
    if (lead.stage === 'issued' || lead.stage === 'lost') {
      return { text: lead.nextFollowUp, toneClass: 'text-muted-foreground' };
    }
    if (lead.nextFollowUp < todayStr) {
      return {
        text: `Overdue · ${lead.nextFollowUp}`,
        toneClass: 'text-danger font-semibold',
      };
    }
    if (lead.nextFollowUp === todayStr) {
      return {
        text: `Due Today · ${lead.nextFollowUp}`,
        toneClass: 'text-accent font-semibold',
      };
    }
    return { text: `Next · ${lead.nextFollowUp}`, toneClass: 'text-foreground' };
  };

  return (
    <section
      aria-label="Lead follow-up Kanban board"
      className="space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground px-1">
        <span>
          Drag and drop lead cards across stages or use the stage selector on
          any card to update follow-up progress in real time.
        </span>
        <span className="tabular-nums font-medium text-foreground">
          Showing {leads.length} lead(s) across 6 stages
        </span>
      </div>

      <div className="flex gap-4 overflow-x-auto pb-4 items-start">
        {KANBAN_COLUMNS.map((col) => {
          const columnLeads = leads.filter((l) => l.stage === col.stage);
          const totalMonthly = columnLeads.reduce(
            (sum, l) => sum + (l.estimatedMonthly || 0),
            0
          );
          const isDropTarget = dragOverStage === col.stage;

          return (
            <div
              key={col.stage}
              onDragOver={(e) => handleColumnDragOver(e, col.stage)}
              onDragLeave={() => {
                if (dragOverStage === col.stage) setDragOverStage(null);
              }}
              onDrop={(e) => handleColumnDrop(e, col.stage)}
              className={`w-[290px] shrink-0 bg-muted/60 border border-t-4 rounded-lg flex flex-col max-h-[760px] transition-colors ${
                col.topBorderClass
              } ${
                isDropTarget
                  ? 'border-accent bg-accent/5 ring-2 ring-accent/30'
                  : 'border-border'
              }`}
            >
              {/* Column Header */}
              <div className="p-3.5 border-b border-border bg-card rounded-t-md flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-2.5 h-2.5 rounded-sm shrink-0 ${col.dotClass}`}
                      aria-hidden="true"
                    />
                    <h3 className="font-heading text-sm text-foreground truncate">
                      {col.title}
                    </h3>
                  </div>
                  <div className="text-xs text-muted-foreground mt-0.5 truncate">
                    {col.subtitle}
                  </div>
                </div>

                <div className="text-right shrink-0 tabular-nums">
                  <div className="text-xs font-bold text-foreground">
                    {columnLeads.length}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    ₹{totalMonthly.toLocaleString('en-IN')}/mo
                  </div>
                </div>
              </div>

              {/* Column Cards */}
              <div className="p-2.5 space-y-2.5 overflow-y-auto flex-1">
                {columnLeads.length === 0 ? (
                  <div className="border border-dashed border-border rounded-md bg-background/70 p-4 text-center space-y-2">
                    <p className="text-xs text-muted-foreground">
                      {isDropTarget
                        ? `Drop lead into ${col.title}`
                        : `No leads in ${col.title}`}
                    </p>
                    {col.stage === 'new' && (
                      <button
                        type="button"
                        onClick={onOpenAddLead}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded border border-border bg-card text-foreground hover:border-accent cursor-pointer"
                      >
                        <Plus className="w-3 h-3" aria-hidden="true" />
                        <span>Add Lead</span>
                      </button>
                    )}
                  </div>
                ) : (
                  columnLeads.map((lead) => {
                    const movable = canModifyLeadStage(lead);
                    const isMoving = movingLeadId === lead.id;
                    const isUpdatingPriority = updatingPriorityLeadId === lead.id;
                    const isSelected = selectedLeadId === lead.id;
                    const followUp = formatFollowUpMeta(lead);
                    const isClosed =
                      lead.stage === 'issued' || lead.stage === 'lost';
                    const leadPriority: LeadPriority = lead.priority || 'medium';
                    const priorityBadgeClass =
                      leadPriority === 'high'
                        ? 'bg-danger/10 text-danger border-danger/35'
                        : leadPriority === 'medium'
                          ? 'bg-warning/10 text-warning border-warning/35'
                          : 'bg-muted text-muted-foreground border-border';

                    return (
                      <article
                        key={lead.id}
                        draggable={movable && !isMoving}
                        onDragStart={(e) => handleDragStart(e, lead)}
                        onDragEnd={handleDragEnd}
                        className={`bg-card border rounded-md p-3 space-y-2.5 transition-all ${
                          leadPriority === 'high' && !isClosed
                            ? 'border-l-4 border-l-danger'
                            : ''
                        } ${
                          isSelected
                            ? 'border-accent ring-1 ring-accent'
                            : 'border-border hover:border-accent/60'
                        } ${draggingLeadId === lead.id ? 'opacity-50' : ''} ${
                          isMoving ? 'opacity-70' : ''
                        }`}
                      >
                        {/* Top row: Name + Drag grip + Priority */}
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => onSelectLead(lead.id)}
                            className="text-left min-w-0 flex-1 cursor-pointer group"
                          >
                            <div className="font-semibold text-sm text-foreground group-hover:text-accent truncate">
                              {lead.fullName}
                              {lead.isNri && (
                                <span className="text-xs font-semibold text-accent ml-1">
                                  · NRI
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-muted-foreground tabular-nums truncate">
                              {lead.phone} · Age {lead.age}
                            </div>
                          </button>

                          <div
                            className="flex items-center gap-1 shrink-0"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {onUpdateLeadPriority && movable ? (
                              <select
                                value={leadPriority}
                                disabled={isUpdatingPriority}
                                aria-label={`Priority for ${lead.fullName}`}
                                title="Change lead priority status"
                                onChange={(e) => {
                                  const next = e.target.value as LeadPriority;
                                  if (next !== leadPriority) {
                                    void onUpdateLeadPriority(lead, next);
                                  }
                                }}
                                className={`px-1.5 py-0.5 text-[11px] font-bold rounded border cursor-pointer disabled:opacity-60 ${priorityBadgeClass}`}
                              >
                                <option value="high">High</option>
                                <option value="medium">Medium</option>
                                <option value="low">Low</option>
                              </select>
                            ) : (
                              <span
                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-bold rounded border capitalize ${priorityBadgeClass}`}
                              >
                                <Flag className="w-2.5 h-2.5" aria-hidden="true" />
                                <span>{leadPriority}</span>
                              </span>
                            )}
                            {movable && (
                              <GripVertical
                                className="w-3.5 h-3.5 text-muted-foreground cursor-grab"
                                aria-hidden="true"
                              />
                            )}
                          </div>
                        </div>

                        {/* Plan & Cover Value */}
                        <button
                          type="button"
                          onClick={() => onSelectLead(lead.id)}
                          className="w-full text-left bg-background border border-border rounded px-2.5 py-2 space-y-1 cursor-pointer hover:bg-muted/40"
                        >
                          <div className="text-xs font-semibold text-foreground truncate">
                            {lead.planName}
                          </div>
                          <div className="flex items-center justify-between text-xs tabular-nums">
                            <span className="text-muted-foreground">
                              Cover: ₹{lead.coverCrore} Cr
                            </span>
                            <span className="font-semibold text-primary">
                              ₹{lead.estimatedMonthly.toLocaleString('en-IN')}/mo
                            </span>
                          </div>
                          {leadScores?.[lead.id] && (
                            <div className="pt-1 border-t border-border/70 flex items-center justify-between gap-2 text-[11px] tabular-nums">
                              <span
                                className={`font-semibold ${
                                  leadScores[lead.id].tier === 'hot'
                                    ? 'text-success'
                                    : leadScores[lead.id].tier === 'warm'
                                      ? 'text-accent'
                                      : 'text-muted-foreground'
                                }`}
                              >
                                Score {leadScores[lead.id].score}/100 · {leadScores[lead.id].tierLabel}
                              </span>
                              <span className="w-12 h-1.5 rounded-sm bg-muted overflow-hidden shrink-0">
                                <span
                                  className={`block h-full ${
                                    leadScores[lead.id].tier === 'hot'
                                      ? 'bg-success'
                                      : leadScores[lead.id].tier === 'warm'
                                        ? 'bg-accent'
                                        : 'bg-muted-foreground'
                                  }`}
                                  style={{ width: `${leadScores[lead.id].score}%` }}
                                />
                              </span>
                            </div>
                          )}
                        </button>

                        {/* Follow-up & Reminder status */}
                        <div className="space-y-1 text-xs">
                          <div className="flex items-center justify-between gap-1.5">
                            <span
                              className={`inline-flex items-center gap-1 tabular-nums truncate ${followUp.toneClass}`}
                            >
                              <CalendarClock
                                className="w-3 h-3 shrink-0"
                                aria-hidden="true"
                              />
                              <span className="truncate">{followUp.text}</span>
                            </span>
                            {lead.reminderEnabled && (
                              <span
                                className="inline-flex items-center gap-0.5 text-accent tabular-nums shrink-0"
                                title={`${lead.reminderNote || 'Follow-up reminder active'} · Added ${formatIstTimestamp(lead.createdAt)}`}
                              >
                                <BellRing
                                  className="w-3 h-3"
                                  aria-hidden="true"
                                />
                                <span>
                                  {formatIstTimeDisplay(
                                    lead.reminderTime ||
                                      getIstTimeInput(lead.createdAt)
                                  )}
                                </span>
                              </span>
                            )}
                          </div>

                          <div className="text-muted-foreground truncate">
                            {lead.source}
                            {lead.campaignName ? ` (${lead.campaignName})` : ''}{' '}
                            · {lead.assignedToName}
                          </div>

                          {leadTagsById && (lead.tagIds || []).length > 0 && (
                            <div className="flex flex-wrap items-center gap-1 pt-0.5">
                              {(lead.tagIds || [])
                                .map((tagId) => leadTagsById[tagId])
                                .filter((t): t is LeadTagRecord => Boolean(t))
                                .map((tag) => {
                                  const style = getTagColorStyle(tag.color);
                                  return (
                                    <button
                                      key={tag.id}
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onFilterByTag?.(tag.id);
                                      }}
                                      title={`Filter pipeline by ${tag.name}`}
                                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-semibold rounded border cursor-pointer hover:opacity-85 ${style.surfaceClass} ${style.borderClass} ${style.textClass}`}
                                    >
                                      <span
                                        className={`w-1.5 h-1.5 rounded-[2px] ${style.swatchClass}`}
                                        aria-hidden="true"
                                      />
                                      <span className="truncate max-w-[110px]">
                                        {tag.name}
                                      </span>
                                    </button>
                                  );
                                })}
                            </div>
                          )}
                        </div>

                        {/* Accessible Stage Switcher + Call & WhatsApp Quick Actions */}
                        <div className="pt-2 border-t border-border space-y-2">
                          <label
                            htmlFor={`kanban-stage-${lead.id}`}
                            className="sr-only"
                          >
                            Stage for {lead.fullName}
                          </label>
                          <select
                            id={`kanban-stage-${lead.id}`}
                            value={lead.stage}
                            disabled={!movable || isMoving}
                            onChange={(e) => {
                              const nextStage = e.target.value as LeadStage;
                              if (nextStage !== lead.stage) {
                                void onMoveLeadStage(lead, nextStage);
                              }
                            }}
                            className="w-full px-2 py-1 text-xs font-semibold bg-background border border-border rounded text-foreground disabled:opacity-60 cursor-pointer"
                          >
                            {KANBAN_COLUMNS.map((opt) => (
                              <option key={opt.stage} value={opt.stage}>
                                {opt.title}
                              </option>
                            ))}
                          </select>

                          <div className="flex items-center justify-between gap-1.5">
                            <div className="flex items-center gap-1.5">
                              <a
                                href={`tel:${(lead.phone || '').replace(/[^\d+]/g, '')}`}
                                onClick={(e) => e.stopPropagation()}
                                title={`Call ${lead.fullName} (${lead.phone})`}
                                aria-label={`Call ${lead.fullName}`}
                                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold rounded bg-navy text-navy-foreground hover:opacity-95 whitespace-nowrap shrink-0"
                              >
                                <Phone
                                  className="w-3 h-3"
                                  aria-hidden="true"
                                />
                                <span>Call</span>
                              </a>

                              <button
                                type="button"
                                onClick={() => onOpenWhatsApp(lead)}
                                title={`WhatsApp ${lead.fullName}`}
                                aria-label={`WhatsApp ${lead.fullName}`}
                                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold rounded bg-whatsapp text-whatsapp-foreground hover:opacity-95 cursor-pointer whitespace-nowrap shrink-0"
                              >
                                <MessageSquare
                                  className="w-3 h-3"
                                  aria-hidden="true"
                                />
                                <span>WhatsApp</span>
                              </button>
                            </div>

                            <div className="flex items-center gap-1">
                              {!isClosed && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void onQuickCompleteFollowUp(lead, 3)
                                  }
                                  title="Mark follow-up done & schedule +3 days"
                                  className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold rounded border border-border bg-background text-foreground hover:border-accent cursor-pointer shrink-0"
                                >
                                  <CheckCircle2
                                    className="w-3 h-3 text-success"
                                    aria-hidden="true"
                                  />
                                  <span>+3d</span>
                                </button>
                              )}

                              {onDeleteLead && (
                                <button
                                  type="button"
                                  onClick={() => void onDeleteLead(lead.id)}
                                  title={`Delete lead ${lead.fullName}`}
                                  aria-label={`Delete lead ${lead.fullName}`}
                                  className="p-1.5 rounded border border-border bg-background text-danger hover:border-danger/60 hover:bg-danger/5 cursor-pointer shrink-0"
                                >
                                  <Trash2
                                    className="w-3 h-3"
                                    aria-hidden="true"
                                  />
                                </button>
                              )}
                            </div>
                          </div>

                          {!movable && (
                            <div className="text-xs text-muted-foreground">
                              Closed stage (Admin can reopen)
                            </div>
                          )}
                        </div>
                      </article>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
