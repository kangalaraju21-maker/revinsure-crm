import { useState, useEffect, useCallback, useRef } from 'react';
import { Volume2, VolumeX } from 'lucide-react';

const STORAGE_KEY = 'revinsure_crm_voice_announcements_enabled';

export function useVoiceAnnouncements() {
  const [enabled, setEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored === null ? true : stored === 'true';
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, String(enabled));
    } catch {
      // Ignore storage error
    }
  }, [enabled]);

  const speakLeadAnnouncement = useCallback(
    (leadName: string, planName: string, coverCrore: number, source: string) => {
      if (!enabled || typeof window === 'undefined' || !('speechSynthesis' in window)) {
        return;
      }
      try {
        window.speechSynthesis.cancel(); // Stop any overlapping speech
        const text = `New lead received from ${source}. Prospect ${leadName} for ${planName}, ${coverCrore} crore cover. Please check CRM pipeline.`;
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.rate = 1.0;
        utterance.pitch = 1.0;
        utterance.volume = 1.0;

        // Try to pick an Indian English voice if available
        const voices = window.speechSynthesis.getVoices();
        const preferredVoice =
          voices.find((v) => v.lang === 'en-IN') ||
          voices.find((v) => v.lang.startsWith('en')) ||
          voices[0];
        if (preferredVoice) {
          utterance.voice = preferredVoice;
        }

        window.speechSynthesis.speak(utterance);
      } catch {
        // Ignore speech synthesis error
      }
    },
    [enabled]
  );

  return {
    voiceEnabled: enabled,
    setVoiceEnabled: setEnabled,
    speakLeadAnnouncement,
  };
}

interface VoiceAnnouncementToggleProps {
  enabled: boolean;
  onToggle: (enabled: boolean) => void;
}

export function VoiceAnnouncementToggle({
  enabled,
  onToggle,
}: VoiceAnnouncementToggleProps) {
  return (
    <button
      type="button"
      onClick={() => onToggle(!enabled)}
      aria-label={enabled ? 'Disable AI Voice Lead Announcements' : 'Enable AI Voice Lead Announcements'}
      title={
        enabled
          ? 'AI Voice Lead Announcements active (Click to mute)'
          : 'AI Voice Lead Announcements muted (Click to enable)'
      }
      className={`relative inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-md border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
        enabled
          ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-100 hover:bg-emerald-500/25'
          : 'border-white/20 bg-white/5 text-white/70 hover:bg-white/15'
      }`}
    >
      {enabled ? (
        <Volume2 className="w-3.5 h-3.5 text-emerald-300 animate-pulse" aria-hidden="true" />
      ) : (
        <VolumeX className="w-3.5 h-3.5 text-white/60" aria-hidden="true" />
      )}
      <span className="hidden md:inline">
        {enabled ? 'Voice Alerts On' : 'Voice Alerts Muted'}
      </span>
    </button>
  );
}
