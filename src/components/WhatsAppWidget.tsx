import { useState, useEffect, useRef, FormEvent } from 'react';
import { Send, X, ExternalLink, RotateCcw } from 'lucide-react';

interface ChatMessage {
  id: string;
  sender: 'agent' | 'user';
  text: string;
  time: string;
}

const SUPPORT_TOPICS = [
  {
    id: 'quote',
    label: 'Buy / Quote a Plan',
    prompt: 'Hi, I would like a quote for a ₹1 Crore Term Insurance plan.',
  },
  {
    id: 'claims',
    label: '4-Hr Claim Help',
    prompt: 'I need assistance with intimating or tracking a claim.',
  },
  {
    id: 'nri',
    label: 'NRI Support',
    prompt: 'I am an NRI and want to know about NRE GST benefits and video KYC.',
  },
  {
    id: 'service',
    label: 'Policy Service',
    prompt: 'How do I download my premium receipt or update nominee details?',
  },
];

const WHATSAPP_NUMBER = '919441900505';

function getCurrentTimeLabel() {
  return new Date().toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function WhatsAppWidget() {
  const [isOpen, setIsOpen] = useState(false);
  const [autoReplyEnabled, setAutoReplyEnabled] = useState(true);
  const [draft, setDraft] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [lastFailedState, setLastFailedState] = useState<{
    text: string;
    priorMessages: ChatMessage[];
  } | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome-1',
      sender: 'agent',
      text: 'Namaste! Welcome to Tata AIA Life Insurance AI Auto-Reply Desk. Ask any question about term plans, ULIPs, claims, or NRI benefits—or continue directly on WhatsApp (+91 94419 00505).',
      time: 'Now',
    },
  ]);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isLoading, isOpen]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        setIsOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  const requestAiReply = async (
    userText: string,
    priorMessages: ChatMessage[]
  ) => {
    setIsLoading(true);
    setErrorMsg('');
    setLastFailedState(null);

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 30000);

    try {
      const historyPayload = priorMessages
        .filter((m) => m.id !== 'welcome-1')
        .map((m) => ({
          role: m.sender === 'user' ? ('user' as const) : ('model' as const),
          text: m.text,
        }));

      const res = await fetch('/api/auto-reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          message: userText,
          history: historyPayload,
        }),
      });

      const data = (await res.json()) as {
        reply?: string;
        timestamp?: string;
        error?: string;
      };

      if (!res.ok || !data.reply) {
        throw new Error(
          data.error || 'Unable to generate an AI auto-reply right now.'
        );
      }

      const agentMsg: ChatMessage = {
        id: `agent-${Date.now()}`,
        sender: 'agent',
        text: data.reply,
        time: data.timestamp || getCurrentTimeLabel(),
      };
      setMessages((prev) => [...prev, agentMsg]);
    } catch (err: unknown) {
      const message =
        err instanceof DOMException && err.name === 'AbortError'
          ? 'The AI response took longer than expected. Please tap Retry or continue on WhatsApp.'
          : err instanceof Error
            ? err.message
            : 'Unable to reach AI Auto-Reply service.';
      setErrorMsg(message);
      setLastFailedState({ text: userText, priorMessages });
    } finally {
      window.clearTimeout(timeoutId);
      setIsLoading(false);
    }
  };

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || isLoading) return;

    const time = getCurrentTimeLabel();
    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      sender: 'user',
      text: trimmed,
      time,
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setDraft('');

    if (autoReplyEnabled) {
      await requestAiReply(trimmed, messages);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage(draft);
  };

  const latestUserText =
    [...messages].reverse().find((m) => m.sender === 'user')?.text ??
    'Hi Tata AIA Support, I would like assistance with life insurance plans.';

  const whatsappHref = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
    latestUserText
  )}`;

  return (
    <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-3">
      {isOpen && (
        <div
          role="dialog"
          aria-label="Tata AIA WhatsApp AI Auto-Reply Support"
          className="w-[calc(100vw-2.5rem)] sm:w-[370px] bg-card border border-border rounded-lg shadow-xl overflow-hidden flex flex-col"
        >
          {/* Header */}
          <div className="bg-navy text-navy-foreground px-4 py-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-9 h-9 rounded-full bg-whatsapp text-whatsapp-foreground flex items-center justify-center shrink-0">
                <WhatsAppIcon className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <div className="text-sm font-bold leading-tight truncate">
                  Tata AIA AI Support Agent
                </div>
                <div className="text-[11px] text-navy-foreground/75 tabular-nums truncate">
                  WhatsApp Desk · +91 94419 00505
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Close WhatsApp support chat"
              className="w-8 h-8 rounded-md flex items-center justify-center text-navy-foreground/80 hover:text-navy-foreground hover:bg-navy-foreground/10 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {/* Auto-Reply Control + Quick Topics */}
          <div className="bg-muted px-3.5 py-2.5 border-b border-border space-y-2">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="font-medium text-muted-foreground">
                Instant AI Auto-Reply
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={autoReplyEnabled}
                onClick={() => setAutoReplyEnabled((prev) => !prev)}
                className={`px-2.5 py-0.5 rounded font-semibold transition-colors cursor-pointer ${
                  autoReplyEnabled
                    ? 'bg-accent text-accent-foreground'
                    : 'bg-card border border-border text-muted-foreground'
                }`}
              >
                {autoReplyEnabled ? 'On' : 'Off'}
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {SUPPORT_TOPICS.map((topic) => (
                <button
                  key={topic.id}
                  type="button"
                  disabled={isLoading}
                  onClick={() => void sendMessage(topic.prompt)}
                  className="px-2.5 py-1 text-xs font-medium rounded-md bg-card border border-border text-foreground hover:border-accent hover:text-accent disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {topic.label}
                </button>
              ))}
            </div>
          </div>

          {/* Conversation Thread */}
          <div className="p-3.5 space-y-3 max-h-68 overflow-y-auto bg-background">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.sender === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`max-w-[85%] rounded-lg px-3 py-2 text-xs leading-relaxed ${
                    msg.sender === 'user'
                      ? 'bg-accent text-accent-foreground'
                      : 'bg-card border border-border text-foreground'
                  }`}
                >
                  {msg.text}
                </div>
                <span className="text-[10px] text-muted-foreground mt-1 tabular-nums">
                  {msg.sender === 'agent' ? 'AI Agent · ' : ''}
                  {msg.time}
                </span>
              </div>
            ))}

            {isLoading && (
              <div className="flex flex-col items-start">
                <div className="rounded-lg px-3 py-2 text-xs bg-card border border-border text-muted-foreground">
                  AI Agent is typing a reply...
                </div>
              </div>
            )}

            {errorMsg && (
              <div className="rounded-md border border-danger/40 bg-danger/5 p-2.5 text-xs text-danger space-y-1.5">
                <p>{errorMsg}</p>
                {lastFailedState && (
                  <button
                    type="button"
                    onClick={() =>
                      void requestAiReply(
                        lastFailedState.text,
                        lastFailedState.priorMessages
                      )
                    }
                    className="inline-flex items-center gap-1 font-semibold text-accent hover:underline cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" aria-hidden="true" />
                    <span>Retry AI Reply</span>
                  </button>
                )}
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Input + Direct WhatsApp Handoff */}
          <div className="bg-card border-t border-border p-3 space-y-2.5">
            <form onSubmit={handleSubmit} className="flex items-center gap-2">
              <input
                type="text"
                value={draft}
                disabled={isLoading}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Ask about plans, claims, or tax benefits..."
                aria-label="Message to Tata AIA AI support agent"
                className="flex-1 px-3 py-2 text-xs bg-background border border-border rounded-md text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-accent disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={isLoading || !draft.trim()}
                aria-label="Send message"
                className="w-9 h-9 rounded-md bg-navy text-navy-foreground flex items-center justify-center hover:opacity-95 disabled:opacity-50 transition-opacity cursor-pointer shrink-0"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
              </button>
            </form>

            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full inline-flex items-center justify-center gap-2 py-2 px-3 text-xs font-semibold rounded-md bg-whatsapp text-whatsapp-foreground hover:opacity-95 transition-opacity"
            >
              <WhatsAppIcon className="w-4 h-4" />
              <span>Continue on WhatsApp</span>
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          </div>
        </div>
      )}

      {/* Floating WhatsApp Trigger Button */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-label={
          isOpen
            ? 'Close Tata AIA WhatsApp AI support chat'
            : 'Chat with Tata AIA AI support agent on WhatsApp'
        }
        className="h-13 sm:h-14 px-4 sm:px-5 rounded-full bg-whatsapp text-whatsapp-foreground shadow-lg border border-whatsapp-foreground/15 inline-flex items-center gap-2.5 hover:opacity-95 transition-transform duration-150 hover:scale-[1.02] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        {isOpen ? (
          <>
            <X className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span className="text-xs sm:text-sm font-semibold whitespace-nowrap">
              Close Chat
            </span>
          </>
        ) : (
          <>
            <WhatsAppIcon className="w-6 h-6 shrink-0" />
            <span className="hidden sm:inline text-sm font-semibold whitespace-nowrap">
              WhatsApp AI Agent
            </span>
          </>
        )}
      </button>
    </div>
  );
}

function WhatsAppIcon({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2Zm5.76 14.07c-.24.68-1.4 1.3-1.93 1.38-.51.08-1.15.11-1.85-.11-.43-.14-.98-.32-1.69-.63-2.98-1.29-4.92-4.3-5.07-4.5-.15-.2-1.21-1.61-1.21-3.07 0-1.46.76-2.18 1.03-2.48.27-.3.59-.37.79-.37.2 0 .39.01.56.01.18 0 .42-.07.66.5.24.58.83 2.02.9 2.17.07.15.12.33.02.53-.1.2-.15.33-.3.51-.15.18-.31.4-.45.54-.15.15-.31.31-.13.61.18.3.79 1.3 1.7 2.11 1.17 1.04 2.15 1.36 2.45 1.51.3.15.48.13.66-.08.18-.21.75-.87.95-1.17.2-.3.4-.25.67-.15.27.1 1.73.82 2.03.97.3.15.5.22.57.34.08.12.08.7-.16 1.38Z" />
    </svg>
  );
}
