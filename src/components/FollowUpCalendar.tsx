import { useMemo, useState } from 'react';
import {
  BellRing,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  MessageSquare,
  Trash2,
} from 'lucide-react';
import { LeadRecord, LeadStage } from '../services/crmService';

interface FollowUpCalendarProps {
  leads: LeadRecord[];
  todayStr: string;
  onSelectLead: (leadId: string) => void;
  onQuickCompleteFollowUp: (lead: LeadRecord, nextDays: number) => Promise<void>;
  onOpenWhatsApp: (lead: LeadRecord) => void;
  onDeleteLead?: (leadId: string) => Promise<void>;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

const STAGE_LABELS: Record<LeadStage, string> = {
  new: 'New',
  contacted: 'Contacted',
  kyc_medical: 'KYC & Medical',
  quote_sent: 'Negotiation',
  issued: 'Closed · Issued',
  lost: 'Closed · Lost',
};

function toDateKey(year: number, monthZeroIdx: number, day: number): string {
  const mm = String(monthZeroIdx + 1).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${year}-${mm}-${dd}`;
}

function parseYearMonth(dateStr: string): { year: number; month: number } {
  const parts = dateStr.split('-');
  if (parts.length >= 2) {
    const y = Number(parts[0]);
    const m = Number(parts[1]) - 1;
    if (!Number.isNaN(y) && !Number.isNaN(m) && m >= 0 && m <= 11) {
      return { year: y, month: m };
    }
  }
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() };
}

function formatMonthLabel(year: number, monthZeroIdx: number): string {
  return new Date(year, monthZeroIdx, 1).toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
  });
}

function formatDayHeading(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function FollowUpCalendar({
  leads,
  todayStr,
  onSelectLead,
  onQuickCompleteFollowUp,
  onOpenWhatsApp,
  onDeleteLead,
}: FollowUpCalendarProps) {
  const initialYm = parseYearMonth(todayStr);
  const [viewYear, setViewYear] = useState(initialYm.year);
  const [viewMonth, setViewMonth] = useState(initialYm.month);
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [includeClosed, setIncludeClosed] = useState(false);

  const visibleScheduledLeads = useMemo(() => {
    return leads.filter((lead) => {
      if (!lead.nextFollowUp) return false;
      if (!includeClosed && (lead.stage === 'issued' || lead.stage === 'lost')) {
        return false;
      }
      return true;
    });
  }, [leads, includeClosed]);

  const leadsByDate = useMemo(() => {
    const map: Record<string, LeadRecord[]> = {};
    for (const lead of visibleScheduledLeads) {
      const key = lead.nextFollowUp || '';
      if (!key) continue;
      if (!map[key]) map[key] = [];
      map[key].push(lead);
    }
    for (const key of Object.keys(map)) {
      map[key].sort((a, b) =>
        (a.reminderTime || '23:59').localeCompare(b.reminderTime || '23:59')
      );
    }
    return map;
  }, [visibleScheduledLeads]);

  const monthPrefix = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}`;

  const monthStats = useMemo(() => {
    const inMonth = visibleScheduledLeads.filter((l) =>
      (l.nextFollowUp || '').startsWith(monthPrefix)
    );
    const overdue = visibleScheduledLeads.filter(
      (l) =>
        l.stage !== 'issued' &&
        l.stage !== 'lost' &&
        Boolean(l.nextFollowUp) &&
        (l.nextFollowUp as string) < todayStr
    ).length;
    const dueToday = (leadsByDate[todayStr] || []).filter(
      (l) => l.stage !== 'issued' && l.stage !== 'lost'
    ).length;
    const withReminders = inMonth.filter((l) => Boolean(l.reminderEnabled)).length;
    return {
      monthTotal: inMonth.length,
      overdue,
      dueToday,
      withReminders,
    };
  }, [visibleScheduledLeads, monthPrefix, todayStr, leadsByDate]);

  const calendarCells = useMemo(() => {
    const firstDayWeekday = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(viewYear, viewMonth, 0).getDate();

    const cells: Array<{
      dateKey: string;
      dayNum: number;
      inCurrentMonth: boolean;
    }> = [];

    for (let i = firstDayWeekday - 1; i >= 0; i -= 1) {
      const prevDay = daysInPrevMonth - i;
      const prevDate = new Date(viewYear, viewMonth - 1, prevDay);
      cells.push({
        dateKey: toDateKey(
          prevDate.getFullYear(),
          prevDate.getMonth(),
          prevDate.getDate()
        ),
        dayNum: prevDay,
        inCurrentMonth: false,
      });
    }

    for (let d = 1; d <= daysInMonth; d += 1) {
      cells.push({
        dateKey: toDateKey(viewYear, viewMonth, d),
        dayNum: d,
        inCurrentMonth: true,
      });
    }

    const totalSlots = Math.ceil(cells.length / 7) * 7;
    let nextDay = 1;
    while (cells.length < totalSlots) {
      const nextDate = new Date(viewYear, viewMonth + 1, nextDay);
      cells.push({
        dateKey: toDateKey(
          nextDate.getFullYear(),
          nextDate.getMonth(),
          nextDate.getDate()
        ),
        dayNum: nextDay,
        inCurrentMonth: false,
      });
      nextDay += 1;
    }

    return cells;
  }, [viewYear, viewMonth]);

  const unscheduledActive = useMemo(
    () =>
      leads.filter(
        (l) =>
          l.stage !== 'issued' &&
          l.stage !== 'lost' &&
          !l.nextFollowUp
      ),
    [leads]
  );

  const selectedDayLeads = leadsByDate[selectedDate] || [];

  const handleShiftMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  const handleJumpToday = () => {
    const ym = parseYearMonth(todayStr);
    setViewYear(ym.year);
    setViewMonth(ym.month);
    setSelectedDate(todayStr);
  };

  const getDeadlineTone = (lead: LeadRecord, dateKey: string) => {
    if (lead.stage === 'issued') {
      return {
        label: 'Issued',
        textClass: 'text-success',
        surfaceClass: 'bg-success/10 border-success/30 text-success',
      };
    }
    if (lead.stage === 'lost') {
      return {
        label: 'Closed',
        textClass: 'text-muted-foreground',
        surfaceClass: 'bg-muted border-border text-muted-foreground',
      };
    }
    if (dateKey < todayStr) {
      return {
        label: 'Overdue',
        textClass: 'text-danger',
        surfaceClass: 'bg-danger/10 border-danger/30 text-danger',
      };
    }
    if (dateKey === todayStr) {
      return {
        label: 'Today',
        textClass: 'text-accent',
        surfaceClass: 'bg-accent/10 border-accent/35 text-accent',
      };
    }
    return {
      label: 'Scheduled',
      textClass: 'text-foreground',
      surfaceClass: 'bg-muted border-border text-foreground',
    };
  };

  return (
    <div className="space-y-6">
      {/* Header Toolbar */}
      <div className="bg-card border border-border rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-heading text-lg text-foreground flex items-center gap-2">
            <CalendarDays className="w-5 h-5 text-accent" aria-hidden="true" />
            <span>Monthly Follow-Up &amp; Appointment Calendar</span>
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5 tabular-nums">
            Track scheduled advisor appointments, Video KYC slots, and callback deadlines.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-foreground px-2.5 py-1.5 rounded-md border border-border bg-background cursor-pointer">
            <input
              type="checkbox"
              checked={includeClosed}
              onChange={(e) => setIncludeClosed(e.target.checked)}
              className="rounded accent-primary w-3.5 h-3.5"
            />
            <span>Include Closed</span>
          </label>

          <div className="inline-flex items-center rounded-md border border-border bg-background">
            <button
              type="button"
              onClick={() => handleShiftMonth(-1)}
              aria-label="Previous month"
              className="p-2 text-foreground hover:bg-muted cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            </button>
            <span className="px-3 text-xs sm:text-sm font-semibold text-foreground min-w-[138px] text-center tabular-nums">
              {formatMonthLabel(viewYear, viewMonth)}
            </span>
            <button
              type="button"
              onClick={() => handleShiftMonth(1)}
              aria-label="Next month"
              className="p-2 text-foreground hover:bg-muted cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleJumpToday}
            className="px-3 py-2 text-xs font-semibold rounded-md bg-navy text-navy-foreground hover:opacity-95 cursor-pointer whitespace-nowrap"
          >
            Today
          </button>
        </div>
      </div>

      {/* Month Summary KPI Strip */}
      <div className="bg-card border border-border rounded-lg grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-border">
        <div className="p-4">
          <div className="text-xs text-muted-foreground">Appointments This Month</div>
          <div className="font-heading text-2xl text-foreground mt-1 tabular-nums">
            {monthStats.monthTotal}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-muted-foreground">Overdue Deadlines</div>
          <div className="font-heading text-2xl text-danger mt-1 tabular-nums">
            {monthStats.overdue}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-muted-foreground">Due Today</div>
          <div className="font-heading text-2xl text-accent mt-1 tabular-nums">
            {monthStats.dueToday}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-muted-foreground">Active Timed Reminders</div>
          <div className="font-heading text-2xl text-success mt-1 tabular-nums">
            {monthStats.withReminders}
          </div>
        </div>
      </div>

      {/* Calendar Grid + Selected Day Agenda */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 bg-card border border-border rounded-lg overflow-hidden">
          <div className="grid grid-cols-7 border-b border-border bg-muted/60">
            {WEEKDAYS.map((day) => (
              <div
                key={day}
                className="py-2.5 px-2 text-center text-xs font-semibold text-muted-foreground"
              >
                {day}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 divide-x divide-y divide-border">
            {calendarCells.map((cell) => {
              const items = leadsByDate[cell.dateKey] || [];
              const isToday = cell.dateKey === todayStr;
              const isSelected = cell.dateKey === selectedDate;
              const hasOverdue = items.some(
                (l) =>
                  l.stage !== 'issued' &&
                  l.stage !== 'lost' &&
                  cell.dateKey < todayStr
              );

              return (
                <button
                  key={cell.dateKey}
                  type="button"
                  onClick={() => setSelectedDate(cell.dateKey)}
                  className={`min-h-[96px] sm:min-h-[112px] p-1.5 sm:p-2 text-left flex flex-col justify-between transition-colors cursor-pointer align-top ${
                    isSelected
                      ? 'bg-accent/10 ring-1 ring-inset ring-accent'
                      : !cell.inCurrentMonth
                        ? 'bg-muted/25 text-muted-foreground/70 hover:bg-muted/40'
                        : 'bg-card hover:bg-muted/35'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 w-full">
                    <span
                      className={`text-xs font-semibold tabular-nums inline-flex items-center justify-center w-6 h-6 rounded ${
                        isToday
                          ? 'bg-primary text-primary-foreground'
                          : cell.inCurrentMonth
                            ? 'text-foreground'
                            : 'text-muted-foreground'
                      }`}
                    >
                      {cell.dayNum}
                    </span>
                    {items.length > 0 && (
                      <span
                        className={`text-[11px] font-semibold tabular-nums ${
                          hasOverdue
                            ? 'text-danger'
                            : isToday
                              ? 'text-accent'
                              : 'text-muted-foreground'
                        }`}
                      >
                        {items.length}
                      </span>
                    )}
                  </div>

                  <div className="space-y-1 mt-1.5 w-full overflow-hidden">
                    {items.slice(0, 2).map((lead) => {
                      const tone = getDeadlineTone(lead, cell.dateKey);
                      return (
                        <div
                          key={lead.id}
                          className={`px-1.5 py-0.5 rounded border text-[11px] leading-tight truncate ${tone.surfaceClass}`}
                          title={`${lead.fullName} · ${lead.reminderTime || 'Scheduled'} · ${lead.planName}`}
                        >
                          <span className="font-semibold tabular-nums">
                            {lead.reminderTime ? `${lead.reminderTime} ` : ''}
                          </span>
                          <span>{lead.fullName}</span>
                        </div>
                      );
                    })}
                    {items.length > 2 && (
                      <div className="text-[11px] font-semibold text-accent px-1 tabular-nums">
                        +{items.length - 2} more
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Day Schedule & Actions */}
        <div className="xl:col-span-4 bg-card border border-border rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-border bg-muted/50 flex items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-accent">
                {selectedDate === todayStr
                  ? 'Today’s Agenda'
                  : selectedDate < todayStr
                    ? 'Past Due Date'
                    : 'Upcoming Schedule'}
              </div>
              <h3 className="font-heading text-base text-foreground tabular-nums">
                {formatDayHeading(selectedDate)}
              </h3>
            </div>
            <span className="text-xs font-semibold text-muted-foreground tabular-nums">
              {selectedDayLeads.length} item(s)
            </span>
          </div>

          {selectedDayLeads.length === 0 ? (
            <div className="p-6 text-xs text-muted-foreground space-y-2">
              <p>No follow-up deadlines or appointments scheduled for {selectedDate}.</p>
              <p>
                Click any date with highlighted entries or open a lead from the
                pipeline to schedule a callback time.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border max-h-[540px] overflow-y-auto">
              {selectedDayLeads.map((lead) => {
                const tone = getDeadlineTone(lead, selectedDate);
                return (
                  <div key={lead.id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-sm text-foreground truncate">
                          {lead.fullName}
                        </div>
                        <div className="text-xs text-muted-foreground tabular-nums">
                          {lead.phone} · {lead.planName}
                        </div>
                      </div>
                      <span
                        className={`text-xs font-semibold shrink-0 ${tone.textClass}`}
                      >
                        {tone.label}
                      </span>
                    </div>

                    <div className="text-xs text-muted-foreground space-y-1">
                      <div className="flex items-center gap-1.5 tabular-nums">
                        <Clock className="w-3.5 h-3.5 text-accent shrink-0" aria-hidden="true" />
                        <span>
                          {lead.reminderEnabled && lead.reminderTime
                            ? `Appointment at ${lead.reminderTime}`
                            : 'Scheduled follow-up deadline'}
                          {' · '}
                          {STAGE_LABELS[lead.stage]}
                        </span>
                      </div>
                      <div className="text-muted-foreground">
                        Advisor: {lead.assignedToName}
                      </div>
                      {lead.reminderNote && (
                        <div className="text-foreground bg-muted/60 rounded px-2.5 py-1.5 text-xs">
                          <BellRing
                            className="w-3 h-3 inline mr-1.5 text-accent"
                            aria-hidden="true"
                          />
                          {lead.reminderNote}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => onSelectLead(lead.id)}
                        className="px-3 py-1.5 text-xs font-semibold rounded-md bg-navy text-navy-foreground cursor-pointer"
                      >
                        Open Lead
                      </button>
                      {lead.stage !== 'issued' && lead.stage !== 'lost' && (
                        <button
                          type="button"
                          onClick={() => void onQuickCompleteFollowUp(lead, 3)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md border border-border bg-background text-foreground hover:border-success hover:text-success cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Done +3d</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onOpenWhatsApp(lead)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md border border-border bg-background text-foreground hover:border-whatsapp hover:text-whatsapp cursor-pointer"
                      >
                        <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>WhatsApp</span>
                      </button>
                      {onDeleteLead && (
                        <button
                          type="button"
                          onClick={() => void onDeleteLead(lead.id)}
                          aria-label={`Delete lead ${lead.fullName}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md border border-border bg-background text-danger hover:border-danger/60 hover:bg-danger/5 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Delete</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Unscheduled Active Leads Helper */}
      {unscheduledActive.length > 0 && (
        <div className="bg-card border border-border rounded-lg p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-heading text-sm text-foreground">
                Unscheduled Active Leads ({unscheduledActive.length})
              </h3>
              <p className="text-xs text-muted-foreground">
                Select any lead below to assign a follow-up deadline and appointment time on the calendar.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {unscheduledActive.slice(0, 8).map((lead) => (
              <button
                key={lead.id}
                type="button"
                onClick={() => onSelectLead(lead.id)}
                className="px-3 py-1.5 text-xs font-semibold rounded-md border border-border bg-background text-foreground hover:border-accent hover:text-accent cursor-pointer"
              >
                {lead.fullName} · {STAGE_LABELS[lead.stage]}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
