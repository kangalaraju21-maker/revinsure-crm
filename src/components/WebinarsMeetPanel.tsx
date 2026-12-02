import { FormEvent, useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  CalendarDays,
  Check,
  Copy,
  Edit3,
  ExternalLink,
  Link2,
  MessageSquare,
  Plus,
  RefreshCw,
  Trash2,
  Users,
  Video,
  X,
} from 'lucide-react';
import {
  connectGoogleWorkspaceMeetCalendar,
  getWorkspaceAccessToken,
} from '../firebase';
import { INSURANCE_PLANS } from '../data/insuranceData';
import { LeadRecord } from '../services/crmService';
import {
  CalendarWebinarEvent,
  cancelCalendarWebinar,
  createInstantMeetSpace,
  DomainIntegrationConfig,
  fetchDomainConfig,
  fetchServerWebinars,
  listCalendarWebinars,
  saveServerWebinar,
  scheduleCalendarWebinar,
  ServerWebinarRecord,
  updateCalendarWebinar,
  deleteServerWebinar,
} from '../services/googleWorkspaceService';

interface WebinarsMeetPanelProps {
  user: User;
  leads: LeadRecord[];
  onSelectLead?: (leadId: string) => void;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
  onAudit?: (action: string, entityName?: string, details?: string) => void;
}

type ConfirmActionState =
  | {
      type: 'cancel_webinar';
      webinar: ServerWebinarRecord;
    }
  | {
      type: 'update_webinar';
      webinar: ServerWebinarRecord;
      nextTitle: string;
      nextStartLocal: string;
      nextDuration: number;
    };

function getDefaultLocalDateTime(): string {
  const dt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  dt.setHours(18, 0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
}

function toLocalDateTimeInput(isoStr: string): string {
  const dt = new Date(isoStr);
  if (Number.isNaN(dt.getTime())) return getDefaultLocalDateTime();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
}

export function WebinarsMeetPanel({
  user,
  leads,
  onSelectLead,
  onNotify,
  onError,
  onAudit,
}: WebinarsMeetPanelProps) {
  const [accessToken, setAccessToken] = useState<string | null>(() =>
    getWorkspaceAccessToken()
  );
  const [connectingGoogle, setConnectingGoogle] = useState(false);

  const [webinars, setWebinars] = useState<ServerWebinarRecord[]>([]);
  const [calendarEvents, setCalendarEvents] = useState<CalendarWebinarEvent[]>([]);
  const [domainConfig, setDomainConfig] = useState<DomainIntegrationConfig | null>(
    null
  );
  const [loadingList, setLoadingList] = useState(false);

  // Instant Meet state
  const [creatingInstant, setCreatingInstant] = useState(false);
  const [instantTitle, setInstantTitle] = useState(
    'Tata AIA Live Advisory & Video KYC Room'
  );

  // Scheduled Webinar Form state
  const [title, setTitle] = useState(
    'Tata AIA ₹2 Cr Protection & NRI 18% GST Savings Webinar'
  );
  const [planFocus, setPlanFocus] = useState(INSURANCE_PLANS[0].name);
  const [topic, setTopic] = useState(
    'Covers Sampoorna Raksha Supreme, 4-Hour Express Claim Settlement, Section 80C/10(10D) tax benefits, and live Q&A.'
  );
  const [startLocal, setStartLocal] = useState(getDefaultLocalDateTime);
  const [durationMinutes, setDurationMinutes] = useState(45);
  const [selectedLeadEmails, setSelectedLeadEmails] = useState<string[]>([]);
  const [customEmailsInput, setCustomEmailsInput] = useState('');
  const [scheduling, setScheduling] = useState(false);

  // Edit / Confirm modal state
  const [editingWebinar, setEditingWebinar] = useState<ServerWebinarRecord | null>(
    null
  );
  const [editTitle, setEditTitle] = useState('');
  const [editStartLocal, setEditStartLocal] = useState('');
  const [editDuration, setEditDuration] = useState(45);
  const [confirmAction, setConfirmAction] = useState<ConfirmActionState | null>(
    null
  );
  const [executingConfirm, setExecutingConfirm] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const invitableLeads = useMemo(
    () =>
      leads
        .filter((l) => l.stage !== 'lost' && l.email && l.email.includes('@'))
        .slice(0, 30),
    [leads]
  );

  const loadWorkspaceData = async (tokenOverride?: string | null) => {
    setLoadingList(true);
    try {
      const [serverList, domCfg] = await Promise.all([
        fetchServerWebinars(user),
        fetchDomainConfig(user).catch(() => null),
      ]);
      setWebinars(serverList);
      if (domCfg) setDomainConfig(domCfg);

      const tok = tokenOverride !== undefined ? tokenOverride : getWorkspaceAccessToken();
      if (tok) {
        setAccessToken(tok);
        const events = await listCalendarWebinars(tok).catch(() => []);
        setCalendarEvents(events);
      }
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Unable to load webinars.');
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    void loadWorkspaceData(getWorkspaceAccessToken());
  }, [user]);

  const handleConnectGoogleWorkspace = async () => {
    setConnectingGoogle(true);
    onError('');
    try {
      const token = await connectGoogleWorkspaceMeetCalendar();
      setAccessToken(token);
      onNotify(
        'Connected to Google Meet & Google Calendar. Ready to create webinar rooms.'
      );
      await loadWorkspaceData(token);
    } catch (err: unknown) {
      onError(
        err instanceof Error
          ? err.message
          : 'Unable to connect Google Meet & Calendar permissions.'
      );
    } finally {
      setConnectingGoogle(false);
    }
  };

  const handleEnsureToken = async (): Promise<string> => {
    const existing = accessToken || getWorkspaceAccessToken();
    if (existing) return existing;
    const fresh = await connectGoogleWorkspaceMeetCalendar();
    setAccessToken(fresh);
    return fresh;
  };

  const handleCreateInstantMeet = async () => {
    setCreatingInstant(true);
    onError('');
    try {
      const tok = await handleEnsureToken();
      const space = await createInstantMeetSpace(tok);
      const saved = await saveServerWebinar(user, {
        title: instantTitle.trim() || 'Instant Google Meet Consultation',
        topic: 'Instant advisor-led Google Meet consultation room',
        planFocus,
        startTime: new Date().toISOString(),
        durationMinutes: 30,
        meetUrl: space.meetingUri,
        meetingCode: space.meetingCode,
        attendeeEmails: [],
        hostEmail: user.email || '',
        hostName: user.displayName || 'Advisor',
        status: 'live',
      });
      setWebinars((prev) => [saved, ...prev.filter((w) => w.id !== saved.id)]);
      onAudit?.('Created Instant Google Meet', saved.title, saved.meetUrl);
      onNotify(`Instant Google Meet room created: ${saved.meetUrl}`);
    } catch (err: unknown) {
      onError(
        err instanceof Error ? err.message : 'Failed to create Google Meet room.'
      );
    } finally {
      setCreatingInstant(false);
    }
  };

  const handleScheduleWebinar = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !startLocal) {
      onError('Webinar title and start date/time are required.');
      return;
    }
    const startDt = new Date(startLocal);
    if (Number.isNaN(startDt.getTime())) {
      onError('Please choose a valid webinar date and time.');
      return;
    }
    const endDt = new Date(startDt.getTime() + durationMinutes * 60 * 1000);
    const manualEmails = customEmailsInput
      .split(/[\s,;]+/)
      .map((s) => s.trim().toLowerCase())
      .filter((s) => s.includes('@'));
    const attendeeEmails = Array.from(
      new Set([...selectedLeadEmails, ...manualEmails])
    ).slice(0, 40);

    setScheduling(true);
    onError('');
    try {
      const tok = await handleEnsureToken();
      const calEvent = await scheduleCalendarWebinar(tok, {
        summary: title.trim(),
        description: `${topic.trim()}\n\nPlan Focus: ${planFocus}\nHosted via REVINSURE (${domainConfig?.primaryDomain || 'www.revinsure.co.in'})`,
        startIso: startDt.toISOString(),
        endIso: endDt.toISOString(),
        attendeeEmails,
      });

      const meetUrl = calEvent.hangoutLink || calEvent.htmlLink || '';
      if (!meetUrl) {
        throw new Error(
          'Calendar event created, but Google Meet conference link was not returned.'
        );
      }

      const saved = await saveServerWebinar(user, {
        title: title.trim(),
        topic: topic.trim(),
        planFocus,
        startTime: startDt.toISOString(),
        durationMinutes,
        meetUrl,
        calendarEventId: calEvent.id,
        calendarHtmlLink: calEvent.htmlLink,
        attendeeEmails,
        hostEmail: user.email || '',
        hostName: user.displayName || 'Advisor',
        status: 'scheduled',
      });

      setWebinars((prev) => [saved, ...prev.filter((w) => w.id !== saved.id)]);
      setCalendarEvents((prev) => [
        calEvent,
        ...prev.filter((ev) => ev.id !== calEvent.id),
      ]);
      onAudit?.(
        'Scheduled Google Meet Webinar',
        saved.title,
        `${attendeeEmails.length} invitee(s) · ${saved.meetUrl}`
      );
      onNotify(
        `Webinar scheduled on Google Calendar with Google Meet link (${attendeeEmails.length} invitee(s) notified).`
      );
    } catch (err: unknown) {
      onError(
        err instanceof Error
          ? err.message
          : 'Unable to schedule Google Meet webinar.'
      );
    } finally {
      setScheduling(false);
    }
  };

  const handleOpenEditModal = (webinar: ServerWebinarRecord) => {
    setEditingWebinar(webinar);
    setEditTitle(webinar.title);
    setEditStartLocal(toLocalDateTimeInput(webinar.startTime));
    setEditDuration(webinar.durationMinutes || 45);
  };

  const handleRequestEditConfirmation = (e: FormEvent) => {
    e.preventDefault();
    if (!editingWebinar) return;
    setConfirmAction({
      type: 'update_webinar',
      webinar: editingWebinar,
      nextTitle: editTitle.trim() || editingWebinar.title,
      nextStartLocal: editStartLocal,
      nextDuration: editDuration,
    });
  };

  const handleConfirmExecute = async () => {
    if (!confirmAction) return;
    setExecutingConfirm(true);
    onError('');
    try {
      const tok =
        confirmAction.webinar.calendarEventId ? await handleEnsureToken() : null;

      if (confirmAction.type === 'cancel_webinar') {
        if (confirmAction.webinar.calendarEventId && tok) {
          await cancelCalendarWebinar(tok, confirmAction.webinar.calendarEventId);
        }
        await deleteServerWebinar(user, confirmAction.webinar.id);
        setWebinars((prev) =>
          prev.filter((w) => w.id !== confirmAction.webinar.id)
        );
        if (confirmAction.webinar.calendarEventId) {
          setCalendarEvents((prev) =>
            prev.filter((ev) => ev.id !== confirmAction.webinar.calendarEventId)
          );
        }
        onAudit?.(
          'Cancelled Webinar Event',
          confirmAction.webinar.title,
          confirmAction.webinar.calendarEventId || confirmAction.webinar.id
        );
        onNotify(
          `Cancelled "${confirmAction.webinar.title}" and notified Google Calendar attendees.`
        );
      } else {
        const startDt = new Date(confirmAction.nextStartLocal);
        const endDt = new Date(
          startDt.getTime() + confirmAction.nextDuration * 60 * 1000
        );
        if (confirmAction.webinar.calendarEventId && tok) {
          await updateCalendarWebinar(tok, confirmAction.webinar.calendarEventId, {
            summary: confirmAction.nextTitle,
            startIso: startDt.toISOString(),
            endIso: endDt.toISOString(),
          });
        }
        const saved = await saveServerWebinar(user, {
          ...confirmAction.webinar,
          title: confirmAction.nextTitle,
          startTime: startDt.toISOString(),
          durationMinutes: confirmAction.nextDuration,
        });
        setWebinars((prev) =>
          prev.map((w) => (w.id === saved.id ? saved : w))
        );
        setEditingWebinar(null);
        onAudit?.(
          'Updated Webinar Schedule',
          saved.title,
          new Date(saved.startTime).toLocaleString('en-IN')
        );
        onNotify(`Updated "${saved.title}" and synced Google Calendar invites.`);
      }
      setConfirmAction(null);
    } catch (err: unknown) {
      onError(
        err instanceof Error
          ? err.message
          : 'Unable to complete Google Calendar change.'
      );
    } finally {
      setExecutingConfirm(false);
    }
  };

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      onError('Unable to copy link to clipboard.');
    }
  };

  const registrationUrl = `https://${
    domainConfig?.primaryDomain || 'www.revinsure.co.in'
  }/?webinar=${encodeURIComponent(
    domainConfig?.customWebinarSlug || 'tata-aia-wealth-webinar'
  )}`;

  const toggleLeadInvite = (email: string) => {
    const clean = email.trim().toLowerCase();
    setSelectedLeadEmails((prev) =>
      prev.includes(clean) ? prev.filter((e) => e !== clean) : [...prev, clean]
    );
  };

  return (
    <div className="space-y-6">
      {/* Header & Google Workspace OAuth Connection */}
      <div className="bg-card border border-border rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-heading text-lg text-foreground flex items-center gap-2">
            <Video className="w-5 h-5 text-primary" aria-hidden="true" />
            <span>Google Meet Webinars &amp; Live Calendar Desk</span>
          </h2>
          <p className="text-xs text-muted-foreground">
            Create instant Google Meet consultation rooms or schedule Tata AIA client webinars synced directly to Google Calendar with automatic Meet links.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!accessToken ? (
            <button
              type="button"
              disabled={connectingGoogle}
              onClick={() => void handleConnectGoogleWorkspace()}
              className="inline-flex items-center gap-2.5 px-4 py-2 text-xs font-medium rounded-md bg-white text-[#1F1F1F] border border-[#747775] hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-8.97Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
              <span>
                {connectingGoogle
                  ? 'Connecting Google Meet & Calendar...'
                  : 'Connect Google Meet & Calendar'}
              </span>
            </button>
          ) : (
            <>
              <span className="text-xs font-semibold text-success">
                Google Meet &amp; Calendar Connected
              </span>
              <button
                type="button"
                disabled={loadingList}
                onClick={() => void loadWorkspaceData(accessToken)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border border-border bg-background text-foreground hover:border-accent cursor-pointer whitespace-nowrap shrink-0"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${loadingList ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>Refresh Calendar</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Instant Meet + Branded Registration URL Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-card border border-border rounded-lg p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-heading text-base text-foreground">
              Instant Google Meet Consultation Room
            </h3>
            <span className="text-[11px] font-semibold text-muted-foreground">
              meet.googleapis.com/v2/spaces
            </span>
          </div>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={instantTitle}
              onChange={(e) => setInstantTitle(e.target.value)}
              aria-label="Instant Google Meet room title"
              placeholder="Room title (e.g. NRI Video KYC Desk)"
              className="flex-1 px-3 py-2 text-sm bg-background border border-border rounded-md"
            />
            <button
              type="button"
              disabled={creatingInstant}
              onClick={() => void handleCreateInstantMeet()}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Video className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {creatingInstant ? 'Creating Room...' : 'Launch Instant Meet'}
              </span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 bg-card border border-border rounded-lg p-5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-heading text-base text-foreground flex items-center gap-1.5">
              <Link2 className="w-4 h-4 text-accent" aria-hidden="true" />
              <span>Branded Domain Webinar Link</span>
            </h3>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={registrationUrl}
              aria-label="Branded webinar registration URL"
              className="flex-1 px-3 py-2 text-xs font-mono bg-muted/40 border border-border rounded-md text-foreground"
            />
            <button
              type="button"
              onClick={() => void handleCopy('reg_url', registrationUrl)}
              className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold rounded-md border border-border bg-background text-foreground hover:border-accent cursor-pointer whitespace-nowrap shrink-0"
            >
              {copiedId === 'reg_url' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-success" aria-hidden="true" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>
          <p className="text-[11px] text-muted-foreground">
            Powered by Domain Integration ({domainConfig?.primaryDomain || 'www.revinsure.co.in'}).
          </p>
        </div>
      </div>

      {/* Main Split: Schedule Webinar Form + Upcoming Webinars & Calendar List */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleScheduleWebinar}
          className="lg:col-span-5 bg-card border border-border rounded-lg p-5 space-y-4"
        >
          <div>
            <h3 className="font-heading text-base text-foreground flex items-center gap-2">
              <CalendarDays className="w-4 h-4 text-primary" aria-hidden="true" />
              <span>Schedule Google Meet Webinar</span>
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Creates a Google Calendar event with an auto-attached Google Meet room and sends invites to selected prospects.
            </p>
          </div>

          <div className="space-y-3">
            <div>
              <label
                htmlFor="webinar-title"
                className="block text-xs font-semibold text-foreground mb-1"
              >
                Webinar Title *
              </label>
              <input
                id="webinar-title"
                type="text"
                required
                maxLength={140}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="webinar-start"
                  className="block text-xs font-semibold text-foreground mb-1"
                >
                  Start Date &amp; Time *
                </label>
                <input
                  id="webinar-start"
                  type="datetime-local"
                  required
                  value={startLocal}
                  onChange={(e) => setStartLocal(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-background border border-border rounded-md tabular-nums"
                />
              </div>

              <div>
                <label
                  htmlFor="webinar-duration"
                  className="block text-xs font-semibold text-foreground mb-1"
                >
                  Duration
                </label>
                <select
                  id="webinar-duration"
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md tabular-nums"
                >
                  <option value={30}>30 Minutes</option>
                  <option value={45}>45 Minutes</option>
                  <option value={60}>60 Minutes</option>
                  <option value={90}>90 Minutes</option>
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="webinar-plan"
                className="block text-xs font-semibold text-foreground mb-1"
              >
                Featured Tata AIA Plan
              </label>
              <select
                id="webinar-plan"
                value={planFocus}
                onChange={(e) => setPlanFocus(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
              >
                {INSURANCE_PLANS.map((p) => (
                  <option key={p.id} value={p.name}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="webinar-topic"
                className="block text-xs font-semibold text-foreground mb-1"
              >
                Agenda &amp; Calendar Invite Notes
              </label>
              <textarea
                id="webinar-topic"
                rows={3}
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-background border border-border rounded-md"
              />
            </div>

            {/* Invite CRM Prospects */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-foreground flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-accent" aria-hidden="true" />
                  <span>Invite CRM Leads ({selectedLeadEmails.length} selected)</span>
                </span>
                {selectedLeadEmails.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedLeadEmails([])}
                    className="text-[11px] font-semibold text-accent hover:underline cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>

              <div className="max-h-36 overflow-y-auto border border-border rounded-md divide-y divide-border bg-background">
                {invitableLeads.length === 0 ? (
                  <div className="p-3 text-xs text-muted-foreground">
                    No active leads with email addresses yet.
                  </div>
                ) : (
                  invitableLeads.map((lead) => {
                    const emailLower = lead.email.trim().toLowerCase();
                    const checked = selectedLeadEmails.includes(emailLower);
                    return (
                      <label
                        key={lead.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 text-xs hover:bg-muted/40 cursor-pointer"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleLeadInvite(emailLower)}
                            className="rounded accent-primary"
                          />
                          <span className="truncate font-medium text-foreground">
                            {lead.fullName}
                          </span>
                        </span>
                        <span className="text-[11px] text-muted-foreground truncate max-w-[160px]">
                          {lead.email}
                        </span>
                      </label>
                    );
                  })
                )}
              </div>

              <input
                type="text"
                value={customEmailsInput}
                onChange={(e) => setCustomEmailsInput(e.target.value)}
                placeholder="Additional invitee emails (comma-separated)"
                aria-label="Additional invitee emails"
                className="w-full px-3 py-2 text-xs bg-background border border-border rounded-md"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={scheduling}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold rounded-md bg-navy text-navy-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {scheduling
                ? 'Creating Calendar Webinar & Meet Link...'
                : 'Schedule Webinar + Send Google Meet Invites'}
            </span>
          </button>
        </form>

        {/* Right: Scheduled Webinars & Live Calendar Events */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-card border border-border rounded-lg overflow-hidden">
            <div className="p-4 border-b border-border bg-muted/30 flex items-center justify-between gap-3">
              <div>
                <h3 className="font-heading text-base text-foreground">
                  Scheduled Google Meet Webinars ({webinars.length})
                </h3>
                <p className="text-xs text-muted-foreground">
                  Join live rooms, copy Meet links for WhatsApp broadcasts, or reschedule with attendee notification.
                </p>
              </div>
            </div>

            {webinars.length === 0 ? (
              <div className="p-8 text-center text-xs text-muted-foreground space-y-2">
                <Video className="w-8 h-8 text-muted-foreground/60 mx-auto" aria-hidden="true" />
                <div>
                  No Google Meet webinars created yet. Launch an Instant Meet room or schedule a webinar on the left.
                </div>
              </div>
            ) : (
              <div className="divide-y divide-border">
                {webinars.map((webinar) => {
                  const waInviteMsg = encodeURIComponent(
                    `Namaste! You are invited to the REVINSURE Tata AIA Advisory Webinar: "${webinar.title}" on ${new Date(
                      webinar.startTime
                    ).toLocaleString('en-IN')}.\n\nJoin via Google Meet: ${webinar.meetUrl}`
                  );
                  return (
                    <div key={webinar.id} className="p-4 space-y-2.5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 space-y-0.5">
                          <div className="text-sm font-bold text-foreground">
                            {webinar.title}
                          </div>
                          <div className="text-xs text-muted-foreground tabular-nums">
                            {new Date(webinar.startTime).toLocaleString('en-IN')} ·{' '}
                            {webinar.durationMinutes} min · {webinar.planFocus}
                          </div>
                        </div>
                        <span className="text-[11px] font-semibold uppercase tracking-wide text-accent">
                          {webinar.status}
                        </span>
                      </div>

                      {webinar.topic && (
                        <p className="text-xs text-muted-foreground leading-relaxed">
                          {webinar.topic}
                        </p>
                      )}

                      <div className="text-[11px] font-mono text-foreground bg-muted/40 border border-border rounded px-2.5 py-1.5 flex items-center justify-between gap-2">
                        <span className="truncate">{webinar.meetUrl}</span>
                        <span className="text-muted-foreground shrink-0 tabular-nums">
                          {webinar.attendeeEmails.length} invitee(s)
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <a
                          href={webinar.meetUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 whitespace-nowrap"
                        >
                          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Join Google Meet</span>
                        </a>

                        <button
                          type="button"
                          onClick={() => void handleCopy(webinar.id, webinar.meetUrl)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md border border-border bg-background text-foreground hover:border-accent cursor-pointer whitespace-nowrap"
                        >
                          {copiedId === webinar.id ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-success" aria-hidden="true" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Copy Link</span>
                            </>
                          )}
                        </button>

                        <a
                          href={`https://wa.me/?text=${waInviteMsg}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md border border-border bg-background text-whatsapp hover:border-whatsapp whitespace-nowrap"
                        >
                          <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Share on WhatsApp</span>
                        </a>

                        <button
                          type="button"
                          onClick={() => handleOpenEditModal(webinar)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md border border-border bg-background text-foreground hover:border-accent cursor-pointer whitespace-nowrap"
                        >
                          <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Edit</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setConfirmAction({
                              type: 'cancel_webinar',
                              webinar,
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md border border-border bg-background text-danger hover:border-danger/60 cursor-pointer whitespace-nowrap"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Cancel Webinar</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Live Google Calendar Upcoming Events */}
          {accessToken && (
            <div className="bg-card border border-border rounded-lg overflow-hidden">
              <div className="p-4 border-b border-border bg-muted/30 flex items-center justify-between">
                <h3 className="font-heading text-sm text-foreground">
                  Synced Google Calendar Events ({calendarEvents.length})
                </h3>
                <span className="text-[11px] text-muted-foreground">
                  Primary Calendar
                </span>
              </div>
              {calendarEvents.length === 0 ? (
                <div className="p-5 text-xs text-muted-foreground">
                  No upcoming events returned from your primary Google Calendar.
                </div>
              ) : (
                <div className="divide-y divide-border max-h-64 overflow-y-auto">
                  {calendarEvents.map((ev) => (
                    <div
                      key={ev.id}
                      className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-foreground truncate">
                          {ev.summary}
                        </div>
                        <div className="text-[11px] text-muted-foreground tabular-nums">
                          {ev.startTime
                            ? new Date(ev.startTime).toLocaleString('en-IN')
                            : 'All-day'}{' '}
                          · {ev.attendees.length} attendee(s)
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {ev.hangoutLink && (
                          <a
                            href={ev.hangoutLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs font-semibold text-primary hover:underline whitespace-nowrap"
                          >
                            Open Meet
                          </a>
                        )}
                        {ev.htmlLink && (
                          <a
                            href={ev.htmlLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs font-semibold text-accent hover:underline whitespace-nowrap"
                          >
                            Calendar
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Quick Lead Selector Link */}
          {onSelectLead && invitableLeads.length > 0 && (
            <div className="text-[11px] text-muted-foreground">
              Tip: Selecting leads above automatically emails them Google Calendar &amp; Google Meet join invitations.
            </div>
          )}
        </div>
      </div>

      {/* Edit Webinar Schedule Modal */}
      {editingWebinar && (
        <div className="fixed inset-0 z-50 bg-navy/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleRequestEditConfirmation}
            className="w-full max-w-md bg-card border border-border rounded-lg shadow-xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-heading text-base text-foreground">
                Reschedule Google Calendar Webinar
              </h3>
              <button
                type="button"
                onClick={() => setEditingWebinar(null)}
                aria-label="Close reschedule dialog"
                className="p-1 text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">
                  Webinar Title
                </label>
                <input
                  type="text"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">
                  New Date &amp; Time
                </label>
                <input
                  type="datetime-local"
                  required
                  value={editStartLocal}
                  onChange={(e) => setEditStartLocal(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-background border border-border rounded-md tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">
                  Duration (Minutes)
                </label>
                <input
                  type="number"
                  min={15}
                  max={240}
                  value={editDuration}
                  onChange={(e) => setEditDuration(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md tabular-nums"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-border">
              <button
                type="button"
                onClick={() => setEditingWebinar(null)}
                className="px-3 py-1.5 text-xs font-semibold rounded-md border border-border bg-background text-foreground cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 text-xs font-semibold rounded-md bg-primary text-primary-foreground cursor-pointer"
              >
                Review &amp; Confirm Update
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Explicit Confirmation Modal for Mutating / Cancelling Google Calendar Event */}
      {confirmAction && (
        <div className="fixed inset-0 z-50 bg-navy/60 flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Confirm Google Calendar modification"
            className="w-full max-w-md bg-card border border-border rounded-lg shadow-xl p-5 space-y-4"
          >
            <h3 className="font-heading text-base text-foreground">
              {confirmAction.type === 'cancel_webinar'
                ? 'Confirm Webinar Cancellation'
                : 'Confirm Google Calendar Update'}
            </h3>
            <p className="text-xs text-muted-foreground leading-relaxed">
              {confirmAction.type === 'cancel_webinar'
                ? `This will permanently cancel "${confirmAction.webinar.title}" in Google Calendar and send cancellation notices to ${confirmAction.webinar.attendeeEmails.length} invited attendee(s).`
                : `This will update "${confirmAction.nextTitle}" on Google Calendar for ${new Date(
                    confirmAction.nextStartLocal
                  ).toLocaleString('en-IN')} and notify all attendees.`}
            </p>
            <div className="flex justify-end gap-2 pt-2 border-t border-border">
              <button
                type="button"
                disabled={executingConfirm}
                onClick={() => setConfirmAction(null)}
                className="px-3 py-1.5 text-xs font-semibold rounded-md border border-border bg-background text-foreground cursor-pointer"
              >
                Keep Existing
              </button>
              <button
                type="button"
                disabled={executingConfirm}
                onClick={() => void handleConfirmExecute()}
                className={`px-4 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                  confirmAction.type === 'cancel_webinar'
                    ? 'bg-danger text-white'
                    : 'bg-primary text-primary-foreground'
                }`}
              >
                {executingConfirm
                  ? 'Applying...'
                  : confirmAction.type === 'cancel_webinar'
                    ? 'Yes, Cancel Webinar'
                    : 'Yes, Update Calendar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
