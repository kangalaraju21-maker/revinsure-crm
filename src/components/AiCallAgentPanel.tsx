import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  CheckCircle2,
  Mic,
  MicOff,
  PhoneCall,
  PhoneOff,
  Send,
  Sparkles,
  UserCheck,
  Volume2,
} from 'lucide-react';
import { addLeadActivity, LeadRecord } from '../services/crmService';
import {
  AiCallLogRecord,
  fetchAiCallLogs,
  saveAiCallLog,
  simulateAiCallTurn,
} from '../services/googleWorkspaceService';

interface AiCallAgentPanelProps {
  user: User;
  leads: LeadRecord[];
  initialLeadId?: string | null;
  canEdit: boolean;
  onSelectLead?: (leadId: string) => void;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
  onAudit?: (action: string, entityName?: string, details?: string) => void;
}

type VoiceProvider = 'gemini' | 'sarvam';
type VoiceOption = 'Zephyr' | 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Meera' | 'Anbu';

interface TranscriptTurn {
  role: 'agent' | 'prospect';
  text: string;
  at: string;
}

function downsampleFloat32To16k(
  input: Float32Array,
  inputSampleRate: number
): Float32Array {
  if (!inputSampleRate || inputSampleRate === 16000) {
    return input;
  }
  const ratio = inputSampleRate / 16000;
  const outputLength = Math.max(1, Math.round(input.length / ratio));
  const result = new Float32Array(outputLength);
  let offsetResult = 0;
  let offsetBuffer = 0;
  while (offsetResult < result.length) {
    const nextOffsetBuffer = Math.min(
      input.length,
      Math.round((offsetResult + 1) * ratio)
    );
    let accum = 0;
    let count = 0;
    for (let i = offsetBuffer; i < nextOffsetBuffer; i++) {
      accum += input[i];
      count += 1;
    }
    result[offsetResult] = count > 0 ? accum / count : 0;
    offsetResult += 1;
    offsetBuffer = nextOffsetBuffer;
  }
  return result;
}

function float32ToInt16Base64(float32: Float32Array): string {
  const pcm16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const clamped = Math.max(-1, Math.min(1, float32[i]));
    pcm16[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }
  const bytes = new Uint8Array(pcm16.buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64Pcm24kToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const sampleCount = Math.floor(bytes.byteLength / 2);
  const float32 = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    float32[i] = view.getInt16(i * 2, true) / 0x8000;
  }
  return float32;
}

export function AiCallAgentPanel({
  user,
  leads,
  initialLeadId,
  canEdit,
  onSelectLead,
  onNotify,
  onError,
  onAudit,
}: AiCallAgentPanelProps) {
  const activeLeads = useMemo(
    () => leads.filter((l) => l.stage !== 'lost').slice(0, 60),
    [leads]
  );

  const [selectedLeadId, setSelectedLeadId] = useState<string>(
    initialLeadId || activeLeads[0]?.id || ''
  );
  const selectedLead = useMemo(
    () => leads.find((l) => l.id === selectedLeadId) || null,
    [leads, selectedLeadId]
  );

  useEffect(() => {
    if (initialLeadId) {
      setSelectedLeadId(initialLeadId);
    } else if (!selectedLeadId && activeLeads[0]) {
      setSelectedLeadId(activeLeads[0].id);
    }
  }, [initialLeadId, activeLeads, selectedLeadId]);

  const [customName, setCustomName] = useState('Rajesh Sharma');
  const [customPhone, setCustomPhone] = useState('+91 98200 12345');
  const [customPlan, setCustomPlan] = useState('Sampoorna Raksha Supreme');
  const [voiceProvider, setVoiceProvider] = useState<VoiceProvider>('gemini');
  const [sarvamApiKey, setSarvamApiKey] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('revinsure_sarvam_api_key') || '';
    }
    return '';
  });
  const [savedSarvamKey, setSavedSarvamKey] = useState(false);

  useEffect(() => {
    try {
      if (sarvamApiKey.trim()) {
        localStorage.setItem('revinsure_sarvam_api_key', sarvamApiKey.trim());
      }
    } catch {
      // Ignore storage error
    }
  }, [sarvamApiKey]);

  const [voiceName, setVoiceName] = useState<VoiceOption>('Zephyr');
  const [language, setLanguage] = useState('English');
  const [callGoal, setCallGoal] = useState(
    'Qualify term protection interest, explain 99.13% claim ratio & 4-hour express settlement, and book a Video KYC or Google Meet webinar slot.'
  );

  // Live Call WebSocket + Web Audio Refs (to avoid stale closures inside onaudioprocess)
  const [callStatus, setCallStatus] = useState<
    'idle' | 'connecting' | 'live' | 'ended'
  >('idle');
  const [isMuted, setIsMuted] = useState(false);
  const isMutedRef = useRef(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const wsRef = useRef<WebSocket | null>(null);
  const inputAudioCtxRef = useRef<AudioContext | null>(null);
  const outputAudioCtxRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const nextPlayTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const timerRef = useRef<number | null>(null);

  // Transcript & Disposition
  const [transcript, setTranscript] = useState<TranscriptTurn[]>([]);
  const [disposition, setDisposition] =
    useState<AiCallLogRecord['disposition']>('Interested - Video KYC');
  const [nudgeText, setNudgeText] = useState('');

  // Script Simulator fallback mode
  const [simInput, setSimInput] = useState('');
  const [simulating, setSimulating] = useState(false);

  // Saved Call History
  const [callLogs, setCallLogs] = useState<AiCallLogRecord[]>([]);
  const [savingOutcome, setSavingOutcome] = useState(false);

  useEffect(() => {
    void fetchAiCallLogs(user)
      .then(setCallLogs)
      .catch(() => {
        // Non-blocking history fetch
      });
  }, [user]);

  const stopLiveCallResources = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    try {
      processorRef.current?.disconnect();
    } catch {
      // Ignore cleanup
    }
    processorRef.current = null;

    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        track.stop();
      }
      mediaStreamRef.current = null;
    }

    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // Ignore cleanup
      }
    }
    activeSourcesRef.current = [];

    if (inputAudioCtxRef.current) {
      void inputAudioCtxRef.current.close().catch(() => {});
      inputAudioCtxRef.current = null;
    }
    if (outputAudioCtxRef.current) {
      void outputAudioCtxRef.current.close().catch(() => {});
      outputAudioCtxRef.current = null;
    }

    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // Ignore cleanup
      }
      wsRef.current = null;
    }
    nextPlayTimeRef.current = 0;
  };

  useEffect(() => {
    return () => {
      stopLiveCallResources();
    };
  }, []);

  const appendTurn = (role: 'agent' | 'prospect', text: string) => {
    const clean = text.trim();
    if (!clean) return;
    const at = `${new Date().toLocaleTimeString('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    })} IST`;
    setTranscript((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.role === role && prev.length > 0) {
        return [
          ...prev.slice(0, -1),
          { ...last, text: `${last.text} ${clean}`.trim() },
        ];
      }
      return [...prev, { role, text: clean, at }];
    });
  };

  const playPcm24kChunk = (base64: string) => {
    const ctx = outputAudioCtxRef.current;
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    const floatSamples = base64Pcm24kToFloat32(base64);
    if (floatSamples.length === 0) return;

    const buffer = ctx.createBuffer(1, floatSamples.length, 24000);
    buffer.getChannelData(0).set(floatSamples);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);

    const now = ctx.currentTime;
    const startAt = Math.max(now, nextPlayTimeRef.current);
    source.start(startAt);
    nextPlayTimeRef.current = startAt + buffer.duration;

    activeSourcesRef.current.push(source);
    source.onended = () => {
      activeSourcesRef.current = activeSourcesRef.current.filter(
        (s) => s !== source
      );
    };
  };

  const handleStartLiveCall = async () => {
    onError('');
    setTranscript([]);
    setElapsedSeconds(0);
    setCallStatus('connecting');

    try {
      const idToken = await user.getIdToken();
      const targetName = selectedLead?.fullName || customName.trim() || 'Prospect';
      const targetPlan = selectedLead?.planName || customPlan;
      const targetCover = String(selectedLead?.coverCrore || 1);
      const isNri = selectedLead?.isNri ? '1' : '0';

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const inputCtx = new AudioContext({ sampleRate: 16000 });
      const outputCtx = new AudioContext({ sampleRate: 24000 });
      await inputCtx.resume();
      await outputCtx.resume();
      inputAudioCtxRef.current = inputCtx;
      outputAudioCtxRef.current = outputCtx;
      nextPlayTimeRef.current = outputCtx.currentTime;

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const params = new URLSearchParams({
        token: idToken,
        leadName: targetName,
        planName: targetPlan,
        coverCrore: targetCover,
        isNri,
        voiceName,
        language,
        goal: callGoal,
      });

      const ws = new WebSocket(
        `${proto}//${window.location.host}/api/ai-call/live?${params.toString()}`
      );
      wsRef.current = ws;
      let receivedServerError = false;

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data as string) as {
            ready?: boolean;
            audio?: string;
            inputTranscript?: string;
            outputTranscript?: string;
            interrupted?: boolean;
            error?: string;
          };

          if (msg.error) {
            receivedServerError = true;
            onError(msg.error);
            stopLiveCallResources();
            setCallStatus('ended');
            return;
          }

          if (msg.ready) {
            setCallStatus('live');
            timerRef.current = window.setInterval(() => {
              setElapsedSeconds((prev) => prev + 1);
            }, 1000);

            const micSource = inputCtx.createMediaStreamSource(stream);
            const processor = inputCtx.createScriptProcessor(4096, 1, 1);
            processorRef.current = processor;

            processor.onaudioprocess = (audioEvent) => {
              if (
                isMutedRef.current ||
                !wsRef.current ||
                wsRef.current.readyState !== WebSocket.OPEN
              ) {
                return;
              }
              const rawChannelData = audioEvent.inputBuffer.getChannelData(0);
              const pcm16k = downsampleFloat32To16k(
                rawChannelData,
                inputCtx.sampleRate
              );
              const base64 = float32ToInt16Base64(pcm16k);
              wsRef.current.send(JSON.stringify({ audio: base64 }));
            };

            const muteMonitor = inputCtx.createGain();
            muteMonitor.gain.value = 0;
            micSource.connect(processor);
            processor.connect(muteMonitor);
            muteMonitor.connect(inputCtx.destination);

            ws.send(
              JSON.stringify({
                text: `Please greet ${targetName} warmly now and begin the consultation in ${language}.`,
              })
            );
          }

          if (msg.inputTranscript) {
            appendTurn('prospect', msg.inputTranscript);
          }
          if (msg.outputTranscript) {
            appendTurn('agent', msg.outputTranscript);
          }
          if (msg.audio) {
            playPcm24kChunk(msg.audio);
          }
          if (msg.interrupted) {
            for (const src of activeSourcesRef.current) {
              try {
                src.stop();
              } catch {
                // Ignore
              }
            }
            activeSourcesRef.current = [];
            if (outputAudioCtxRef.current) {
              nextPlayTimeRef.current = outputAudioCtxRef.current.currentTime;
            }
          }
        } catch {
          // Ignore parse error
        }
      };

      ws.onerror = () => {
        if (!receivedServerError) {
          onError(
            'Live voice WebSocket connection failed. You can still use the Text Call Simulator below.'
          );
        }
        stopLiveCallResources();
        setCallStatus('ended');
      };

      ws.onclose = () => {
        stopLiveCallResources();
        setCallStatus((prev) => (prev === 'idle' ? 'idle' : 'ended'));
      };
    } catch (err: unknown) {
      stopLiveCallResources();
      setCallStatus('idle');
      onError(
        err instanceof Error
          ? err.message
          : 'Microphone access or Gemini Live connection failed.'
      );
    }
  };

  const handleEndLiveCall = () => {
    stopLiveCallResources();
    setCallStatus('ended');
    onNotify('Live AI Call ended. Review transcript and save outcome to CRM.');
  };

  const handleToggleMute = () => {
    const next = !isMuted;
    setIsMuted(next);
    isMutedRef.current = next;
  };

  const handleSendLiveNudge = (e: FormEvent) => {
    e.preventDefault();
    if (!nudgeText.trim() || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      return;
    }
    wsRef.current.send(JSON.stringify({ text: nudgeText.trim() }));
    appendTurn('prospect', `[Text prompt]: ${nudgeText.trim()}`);
    setNudgeText('');
  };

  const handleSimulateTurn = async (e: FormEvent) => {
    e.preventDefault();
    const utterance = simInput.trim();
    if (!utterance) return;
    setSimulating(true);
    onError('');
    appendTurn('prospect', utterance);
    setSimInput('');

    try {
      const history = transcript.map((t) => ({
        role: (t.role === 'prospect' ? 'user' : 'model') as 'user' | 'model',
        text: t.text,
      }));
      const res = await simulateAiCallTurn(user, {
        leadName: selectedLead?.fullName || customName,
        planName: selectedLead?.planName || customPlan,
        coverCrore: selectedLead?.coverCrore || 1,
        isNri: Boolean(selectedLead?.isNri),
        language,
        goal: callGoal,
        history,
        userUtterance: utterance,
      });
      appendTurn('agent', res.reply);
      if (res.suggestedDisposition) {
        setDisposition(res.suggestedDisposition);
      }
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Unable to simulate call turn.');
    } finally {
      setSimulating(false);
    }
  };

  const handleSaveCallOutcome = async () => {
    if (transcript.length === 0) {
      onError('Start a live voice call or simulated call first before saving.');
      return;
    }
    setSavingOutcome(true);
    onError('');
    try {
      const targetName = selectedLead?.fullName || customName;
      const targetPhone = selectedLead?.phone || customPhone;
      const targetPlan = selectedLead?.planName || customPlan;
      const lastAgentLine =
        [...transcript].reverse().find((t) => t.role === 'agent')?.text ||
        'AI Call completed.';
      const summary = `${disposition} · ${lastAgentLine}`.slice(0, 500);

      const saved = await saveAiCallLog(user, {
        leadId: selectedLead?.id,
        leadName: targetName,
        phone: targetPhone,
        planName: targetPlan,
        language,
        voiceName,
        mode: elapsedSeconds > 0 ? 'live_voice' : 'text_simulation',
        durationSeconds: elapsedSeconds,
        disposition,
        summary,
        transcript,
      });
      setCallLogs((prev) => [saved, ...prev]);

      if (selectedLead && canEdit) {
        await addLeadActivity(user, selectedLead.id, {
          activityType: 'call',
          summary: `AI Call Agent (${language} · ${voiceName}): ${summary}`,
          outcome: disposition,
        });
      }
      onAudit?.('Logged AI Call Outcome', targetName, disposition);
      onNotify(
        selectedLead
          ? `Call log & transcript saved to ${targetName}'s CRM timeline.`
          : 'AI Call log saved.'
      );
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Unable to save call outcome.');
    } finally {
      setSavingOutcome(false);
    }
  };

  const formattedTime = `${String(Math.floor(elapsedSeconds / 60)).padStart(
    2,
    '0'
  )}:${String(elapsedSeconds % 60).padStart(2, '0')}`;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-card border border-border rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-heading text-lg text-foreground flex items-center gap-2">
            <PhoneCall className="w-5 h-5 text-primary" aria-hidden="true" />
            <span>AI Voice Call Agent (Gemini Live)</span>
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Run real-time 2-way voice consultations in English, Telugu, Hindi, or Hinglish, test objection scripts, and save call outcomes straight to your lead timeline.
          </p>
        </div>

        <div className="flex items-center gap-3 text-xs tabular-nums">
          <span
            className={`font-bold uppercase ${
              callStatus === 'live'
                ? 'text-success'
                : callStatus === 'connecting'
                  ? 'text-accent'
                  : 'text-muted-foreground'
            }`}
          >
            {callStatus === 'live'
              ? `Live · ${formattedTime}`
              : callStatus === 'connecting'
                ? 'Connecting Mic & Live AI...'
                : callStatus === 'ended'
                  ? `Call Ended · ${formattedTime}`
                  : 'Standby'}
          </span>
        </div>
      </div>

      {/* Main Grid: Call Setup (Left) + Live Console & Simulator (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 bg-card border border-border rounded-lg p-5 space-y-4">
          <h3 className="font-heading text-base text-foreground">
            Prospect &amp; Voice Configuration
          </h3>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">
                Target CRM Lead
              </label>
              <select
                value={selectedLeadId}
                onChange={(e) => setSelectedLeadId(e.target.value)}
                disabled={callStatus === 'live' || callStatus === 'connecting'}
                className="w-full px-3 py-2 text-xs bg-background border border-border rounded-md"
              >
                <option value="">Custom Caller (Manual Entry)</option>
                {activeLeads.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.fullName} · {l.planName} (₹{l.coverCrore} Cr)
                  </option>
                ))}
              </select>
            </div>

            {!selectedLead && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-foreground mb-1">
                    Caller Name
                  </label>
                  <input
                    type="text"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-background border border-border rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-foreground mb-1">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    value={customPhone}
                    onChange={(e) => setCustomPhone(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-background border border-border rounded-md tabular-nums"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-foreground mb-1">
                    Plan Focus
                  </label>
                  <input
                    type="text"
                    value={customPlan}
                    onChange={(e) => setCustomPlan(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-background border border-border rounded-md"
                  />
                </div>
              </div>
            )}

            {selectedLead && (
              <div className="p-3 rounded-md bg-muted/40 border border-border text-xs space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-foreground">
                    {selectedLead.fullName}
                  </span>
                  {onSelectLead && (
                    <button
                      type="button"
                      onClick={() => onSelectLead(selectedLead.id)}
                      className="text-[11px] font-semibold text-accent hover:underline cursor-pointer"
                    >
                      Inspect Lead
                    </button>
                  )}
                </div>
                <div className="text-muted-foreground tabular-nums">
                  {selectedLead.phone} · {selectedLead.planName} · ₹
                  {selectedLead.coverCrore} Cr
                  {selectedLead.isNri ? ' · NRI (18% NRE GST Waiver)' : ''}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">
                  Voice Engine
                </label>
                <select
                  value={voiceProvider}
                  onChange={(e) => {
                    const prov = e.target.value as VoiceProvider;
                    setVoiceProvider(prov);
                    if (prov === 'sarvam') {
                      setVoiceName('Meera');
                    } else {
                      setVoiceName('Zephyr');
                    }
                  }}
                  disabled={callStatus === 'live' || callStatus === 'connecting'}
                  className="w-full px-3 py-2 text-xs bg-background border border-border rounded-md"
                >
                  <option value="gemini">Gemini Live (Voice AI)</option>
                  <option value="sarvam">Sarvam AI (Bulbul TTS)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">
                  Conversation Language
                </label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  disabled={callStatus === 'live' || callStatus === 'connecting'}
                  className="w-full px-3 py-2 text-xs bg-background border border-border rounded-md"
                >
                  <option value="English">English</option>
                  <option value="Telugu">Telugu</option>
                  <option value="Hindi">Hindi</option>
                  <option value="Hinglish">Hinglish</option>
                </select>
              </div>
            </div>

            {voiceProvider === 'sarvam' && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-semibold text-foreground">
                    Sarvam AI Subscription Key (API Key)
                  </label>
                  {savedSarvamKey && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-success">
                      <CheckCircle2 className="w-3.5 h-3.5 text-success" aria-hidden="true" />
                      <span>Key Saved Successfully</span>
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={sarvamApiKey}
                    onChange={(e) => {
                      setSarvamApiKey(e.target.value);
                      setSavedSarvamKey(false);
                    }}
                    placeholder="Enter your Sarvam AI API subscription key..."
                    className="flex-1 px-3 py-2 text-xs bg-background border border-border rounded-md font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      try {
                        localStorage.setItem('revinsure_sarvam_api_key', sarvamApiKey.trim());
                        setSavedSarvamKey(true);
                        onNotify('Sarvam AI API Key saved successfully.');
                      } catch {
                        onError('Unable to save API key to browser storage.');
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md bg-success text-success-foreground hover:opacity-95 cursor-pointer whitespace-nowrap"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Save Key</span>
                  </button>
                </div>
                <p className="text-[10px] text-muted-foreground">
                  Connects to Sarvam Bulbul TTS real-time WebSocket for Indian language voice synthesis.
                </p>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">
                {voiceProvider === 'sarvam' ? 'Sarvam Voice Speaker' : 'AI Voice Persona'}
              </label>
              <select
                value={voiceName}
                onChange={(e) => setVoiceName(e.target.value as VoiceOption)}
                disabled={callStatus === 'live' || callStatus === 'connecting'}
                className="w-full px-3 py-2 text-xs bg-background border border-border rounded-md"
              >
                {voiceProvider === 'sarvam' ? (
                  <>
                    <option value="Meera">Meera (Warm Indic Voice)</option>
                    <option value="Anbu">Anbu (Clear Professional)</option>
                  </>
                ) : (
                  <>
                    <option value="Zephyr">Zephyr (Warm Advisor)</option>
                    <option value="Kore">Kore (Clear Executive)</option>
                    <option value="Puck">Puck (Energetic)</option>
                    <option value="Charon">Charon (Deep Calm)</option>
                    <option value="Fenrir">Fenrir (Confident)</option>
                  </>
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">
                Call Objective
              </label>
              <textarea
                rows={3}
                value={callGoal}
                onChange={(e) => setCallGoal(e.target.value)}
                disabled={callStatus === 'live' || callStatus === 'connecting'}
                className="w-full px-3 py-2 text-xs bg-background border border-border rounded-md"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border">
            {callStatus === 'live' || callStatus === 'connecting' ? (
              <>
                <button
                  type="button"
                  onClick={handleToggleMute}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 text-xs font-semibold rounded-md border border-border bg-background text-foreground cursor-pointer"
                >
                  {isMuted ? (
                    <>
                      <MicOff className="w-3.5 h-3.5 text-danger" aria-hidden="true" />
                      <span>Unmute Mic</span>
                    </>
                  ) : (
                    <>
                      <Mic className="w-3.5 h-3.5 text-success" aria-hidden="true" />
                      <span>Mute Mic</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleEndLiveCall}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 text-xs font-semibold rounded-md bg-danger text-white cursor-pointer"
                >
                  <PhoneOff className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>End Live Call</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => void handleStartLiveCall()}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 cursor-pointer"
              >
                <Volume2 className="w-4 h-4" aria-hidden="true" />
                <span>Start Live 2-Way Voice Call (Mic)</span>
              </button>
            )}
          </div>
        </div>

        {/* Right: Live Transcript + Text Simulator + Save Disposition */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-card border border-border rounded-lg overflow-hidden">
            <div className="p-4 border-b border-border bg-muted/30 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-heading text-base text-foreground">
                  Real-Time Call Transcript &amp; Simulator
                </h3>
                <p className="text-xs text-muted-foreground">
                  Speak into your microphone during a Live Call or simulate prospect replies below.
                </p>
              </div>
              <span className="text-[11px] text-muted-foreground tabular-nums">
                {transcript.length} turn(s)
              </span>
            </div>

            <div className="p-4 max-h-80 min-h-[220px] overflow-y-auto space-y-3 bg-background/50">
              {transcript.length === 0 ? (
                <div className="py-10 text-center text-xs text-muted-foreground space-y-1">
                  <div>
                    Press &ldquo;Start Live 2-Way Voice Call&rdquo; for real-time audio with Gemini Live, or type a prospect reply below to simulate.
                  </div>
                </div>
              ) : (
                transcript.map((turn, idx) => (
                  <div
                    key={idx}
                    className={`flex flex-col ${
                      turn.role === 'agent' ? 'items-start' : 'items-end'
                    }`}
                  >
                    <div
                      className={`max-w-[85%] rounded-lg px-3.5 py-2 text-xs leading-relaxed ${
                        turn.role === 'agent'
                          ? 'bg-card border border-border text-foreground'
                          : 'bg-navy text-navy-foreground'
                      }`}
                    >
                      <div className="text-[10px] font-bold opacity-75 mb-0.5 tabular-nums">
                        {turn.role === 'agent' ? `AI Agent (${voiceName})` : 'Prospect'} ·{' '}
                        {turn.at}
                      </div>
                      <div>{turn.text}</div>
                    </div>
                  </div>
                ))
              )}
            </div>

            {callStatus === 'live' ? (
              <form
                onSubmit={handleSendLiveNudge}
                className="p-3 border-t border-border flex items-center gap-2 bg-card"
              >
                <input
                  type="text"
                  value={nudgeText}
                  onChange={(e) => setNudgeText(e.target.value)}
                  placeholder="Optional: send text instruction or prospect note mid-call..."
                  className="flex-1 px-3 py-1.5 text-xs bg-background border border-border rounded-md"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-md bg-navy text-navy-foreground cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Send</span>
                </button>
              </form>
            ) : (
              <form
                onSubmit={handleSimulateTurn}
                className="p-3 border-t border-border flex items-center gap-2 bg-card"
              >
                <input
                  type="text"
                  value={simInput}
                  onChange={(e) => setSimInput(e.target.value)}
                  placeholder="Simulate prospect reply (e.g. How do NRIs save 18% GST?)"
                  className="flex-1 px-3 py-1.5 text-xs bg-background border border-border rounded-md"
                />
                <button
                  type="submit"
                  disabled={simulating}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-md bg-navy text-navy-foreground disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{simulating ? 'Replying...' : 'Simulate Turn'}</span>
                </button>
              </form>
            )}

            {/* Save Call Disposition to CRM */}
            <div className="p-4 border-t border-border bg-muted/20 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <label
                  htmlFor="call-disposition"
                  className="text-xs font-semibold text-foreground"
                >
                  Call Outcome:
                </label>
                <select
                  id="call-disposition"
                  value={disposition}
                  onChange={(e) =>
                    setDisposition(e.target.value as AiCallLogRecord['disposition'])
                  }
                  className="px-2.5 py-1.5 text-xs bg-background border border-border rounded-md"
                >
                  <option value="Interested - Video KYC">Interested - Video KYC</option>
                  <option value="Webinar Invited">Webinar Invited</option>
                  <option value="Callback Requested">Callback Requested</option>
                  <option value="Needs Quote PDF">Needs Quote PDF</option>
                  <option value="Not Reachable">Not Reachable</option>
                </select>
              </div>

              <button
                type="button"
                disabled={savingOutcome || transcript.length === 0}
                onClick={() => void handleSaveCallOutcome()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-success text-success-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {savingOutcome
                    ? 'Saving...'
                    : 'Save Call Outcome & Transcript to CRM'}
                </span>
              </button>
            </div>
          </div>

          {/* Saved Call Logs */}
          <div className="bg-card border border-border rounded-lg overflow-hidden">
            <div className="p-4 border-b border-border bg-muted/30 flex items-center justify-between">
              <h3 className="font-heading text-sm text-foreground flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-accent" aria-hidden="true" />
                <span>Recent AI Call Logs ({callLogs.length})</span>
              </h3>
            </div>
            {callLogs.length === 0 ? (
              <div className="p-5 text-xs text-muted-foreground">
                No AI Call sessions logged yet.
              </div>
            ) : (
              <div className="divide-y divide-border max-h-60 overflow-y-auto">
                {callLogs.map((log) => (
                  <div key={log.id} className="p-3.5 space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-foreground">
                        {log.leadName} ({log.planName})
                      </span>
                      <span className="text-[11px] font-semibold text-primary">
                        {log.disposition}
                      </span>
                    </div>
                    <p className="text-muted-foreground">{log.summary}</p>
                    <div className="text-[11px] text-muted-foreground tabular-nums">
                      {log.language} · {log.voiceName} · {log.durationSeconds}s ·{' '}
                      {new Date(log.createdAt).toLocaleString('en-IN')}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
