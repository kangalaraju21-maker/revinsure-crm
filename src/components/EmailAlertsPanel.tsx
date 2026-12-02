import { BellRing, Mail, RefreshCw, Send, Trash2 } from 'lucide-react';
import {
  EmailNotificationRecord,
  EmailProviderConfig,
} from '../services/crmService';

interface EmailAlertsPanelProps {
  notifications: EmailNotificationRecord[];
  providerConfig: EmailProviderConfig | null;
  loading: boolean;
  sendingTest: boolean;
  retryingId: string | null;
  notifyOnAssigned: boolean;
  notifyOnClosed: boolean;
  onToggleNotifyAssigned: (enabled: boolean) => void;
  onToggleNotifyClosed: (enabled: boolean) => void;
  onSendTestEmail: () => Promise<void>;
  onRefresh: () => Promise<void>;
  onRetryNotification: (id: string) => Promise<void>;
  onDeleteNotification?: (id: string) => Promise<void>;
}

export function EmailAlertsPanel({
  notifications,
  providerConfig,
  loading,
  sendingTest,
  retryingId,
  notifyOnAssigned,
  notifyOnClosed,
  onToggleNotifyAssigned,
  onToggleNotifyClosed,
  onSendTestEmail,
  onRefresh,
  onRetryNotification,
  onDeleteNotification,
}: EmailAlertsPanelProps) {
  const providerLabel =
    providerConfig?.configuredProvider === 'resend'
      ? 'Resend Email API (Live)'
      : providerConfig?.configuredProvider === 'smtp'
        ? 'SMTP Relay (Live)'
        : 'Preview Outbox (Configure SMTP or RESEND_API_KEY in Secrets)';

  return (
    <div className="space-y-6">
      {/* Header & Actions */}
      <div className="bg-card border border-border rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-heading text-lg text-foreground flex items-center gap-2">
            <Mail className="w-4 h-4 text-accent" aria-hidden="true" />
            <span>Automated Team Email Notifications</span>
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Automatically emails assigned advisors and active team members
            whenever a new lead is assigned or a lead transitions to Closed
            (Issued / Lost).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={() => void onRefresh()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border border-border bg-background text-foreground hover:border-accent cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            disabled={sendingTest}
            onClick={() => void onSendTestEmail()}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md bg-navy text-navy-foreground hover:opacity-95 cursor-pointer disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{sendingTest ? 'Sending Test...' : 'Send Test Email'}</span>
          </button>
        </div>
      </div>

      {/* Automation Triggers & Provider Status */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-card border border-border rounded-lg p-5 space-y-3">
          <div className="text-sm font-heading text-foreground flex items-center gap-2">
            <BellRing className="w-4 h-4 text-accent" aria-hidden="true" />
            <span>Notification Triggers</span>
          </div>

          <label className="flex items-start gap-2.5 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={notifyOnAssigned}
              onChange={(e) => onToggleNotifyAssigned(e.target.checked)}
              className="rounded accent-primary w-4 h-4 mt-0.5"
            />
            <span>
              <strong className="text-foreground block">
                New Lead Assigned / Reassigned
              </strong>
              <span className="text-muted-foreground">
                Notifies the assigned advisor whenever a manual, website quote,
                Facebook/Instagram ad, or reassigned lead is allocated.
              </span>
            </span>
          </label>

          <label className="flex items-start gap-2.5 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={notifyOnClosed}
              onChange={(e) => onToggleNotifyClosed(e.target.checked)}
              className="rounded accent-primary w-4 h-4 mt-0.5"
            />
            <span>
              <strong className="text-foreground block">
                Lead Status Changed to Closed
              </strong>
              <span className="text-muted-foreground">
                Notifies active team members and admins whenever a lead moves to
                Closed · Issued or Closed · Lost via Kanban or Inspector.
              </span>
            </span>
          </label>
        </div>

        <div className="bg-card border border-border rounded-lg p-5 space-y-2.5 text-xs">
          <div className="text-sm font-heading text-foreground">
            Delivery Channel
          </div>
          <div className="flex items-center justify-between gap-2 py-1 border-b border-border">
            <span className="text-muted-foreground">Active Transport:</span>
            <span
              className={`font-semibold ${
                providerConfig?.configuredProvider === 'none'
                  ? 'text-accent'
                  : 'text-success'
              }`}
            >
              {providerLabel}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 py-1 border-b border-border">
            <span className="text-muted-foreground">Sender Identity:</span>
            <span className="font-medium text-foreground truncate">
              {providerConfig?.fromAddress ||
                'REVINSURE CRM <notifications@revinsure.co.in>'}
            </span>
          </div>
          <p className="text-muted-foreground leading-relaxed pt-1">
            To send live inbox emails via Gmail/Workspace SMTP or Resend, set{' '}
            <code>RESEND_API_KEY</code> or{' '}
            <code>SMTP_HOST</code>, <code>SMTP_PORT</code>,{' '}
            <code>SMTP_USER</code>, and <code>SMTP_PASS</code> in Settings &gt;
            Secrets.
          </p>
        </div>
      </div>

      {/* Email Notification History Log */}
      <div className="bg-card border border-border rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-border flex items-center justify-between">
          <h3 className="font-heading text-base text-foreground">
            Notification Outbox &amp; Delivery Log ({notifications.length})
          </h3>
        </div>

        {loading && notifications.length === 0 ? (
          <div className="p-6 text-xs text-muted-foreground">
            Loading notification delivery log...
          </div>
        ) : notifications.length === 0 ? (
          <div className="p-8 text-center text-xs text-muted-foreground">
            No automated emails dispatched yet. Create/assign a lead, move a
            lead to Closed on the Kanban board, or tap Send Test Email.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-muted border-b border-border font-semibold text-muted-foreground">
                  <th className="py-2.5 px-4">Event</th>
                  <th className="py-2.5 px-4">Lead &amp; Subject</th>
                  <th className="py-2.5 px-4">Recipients</th>
                  <th className="py-2.5 px-4">Delivery Status</th>
                  <th className="py-2.5 px-4 text-right">Time &amp; Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {notifications.map((item) => (
                  <tr key={item.id} className="hover:bg-muted/40">
                    <td className="py-3 px-4 whitespace-nowrap font-semibold text-foreground">
                      {item.eventType === 'lead_assigned'
                        ? 'Lead Assigned'
                        : item.eventType === 'lead_closed'
                          ? 'Lead Closed'
                          : 'Test Alert'}
                      <div className="text-muted-foreground font-normal">
                        {item.stageLabel}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-foreground">
                        {item.leadName}
                      </div>
                      <div className="text-muted-foreground">{item.subject}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-foreground break-all">
                        {item.recipients.join(', ')}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`font-semibold ${
                          item.status === 'sent'
                            ? 'text-success'
                            : item.status === 'failed'
                              ? 'text-danger'
                              : 'text-accent'
                        }`}
                      >
                        {item.status === 'sent'
                          ? `Sent (${item.provider})`
                          : item.status === 'failed'
                            ? 'Failed'
                            : 'Queued Preview'}
                      </span>
                      {item.errorMessage && (
                        <div className="text-muted-foreground mt-0.5 max-w-[240px]">
                          {item.errorMessage}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap tabular-nums">
                      <div className="text-muted-foreground mb-1">
                        {new Date(item.createdAt).toLocaleString('en-IN', {
                          timeZone: 'Asia/Kolkata',
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                          hour12: true,
                        })}{' '}
                        IST
                      </div>
                      <div className="inline-flex items-center gap-1.5">
                        {item.status !== 'sent' && (
                          <button
                            type="button"
                            disabled={retryingId === item.id}
                            onClick={() => void onRetryNotification(item.id)}
                            className="px-2.5 py-1 text-xs font-semibold rounded border border-border bg-background text-foreground hover:border-accent cursor-pointer disabled:opacity-50"
                          >
                            {retryingId === item.id ? 'Retrying...' : 'Retry'}
                          </button>
                        )}
                        {onDeleteNotification && (
                          <button
                            type="button"
                            onClick={() => void onDeleteNotification(item.id)}
                            aria-label={`Delete email alert ${item.subject}`}
                            className="p-1.5 rounded border border-border bg-background text-danger hover:border-danger/60 hover:bg-danger/5 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
