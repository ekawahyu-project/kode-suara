import React, { useEffect, useRef, useState } from 'react';
import {
  Radio,
  Volume2,
  ShieldAlert,
  RefreshCw,
  Repeat,
  ShieldCheck,
  Clock,
  Sparkles,
  CheckCircle2,
  Square,
} from 'lucide-react';
import SpectrumCanvas from '../components/SpectrumCanvas.jsx';
import SecurityModal from '../components/SecurityModal.jsx';
import {
  AcousticTransmitter,
  MODES,
  buildPacket,
  getModeConfig,
} from '../utils/acousticModem.js';
import { inspectTokenChecksum } from '../utils/tokenGenerator.js';

export default function BroadcastPage({
  token,
  secondsLeft,
  tokenDuration = 15,
  onRotateToken,
  mode,
  onModeChange,
  onTelemetryUpdate,
}) {
  const transmitterRef = useRef(null);
  const autoLoopTimerRef = useRef(null);
  const latestTokenRef = useRef(token);
  const latestModeRef = useRef(mode);

  const [isTransmitting, setIsTransmitting] = useState(false);
  const [autoLoop, setAutoLoop] = useState(false);
  const [activeFrame, setActiveFrame] = useState(null);
  const [txCount, setTxCount] = useState(0);
  const [audioError, setAudioError] = useState('');
  const [securityModalOpen, setSecurityModalOpen] = useState(false);

  latestTokenRef.current = token;
  latestModeRef.current = mode;

  // Initialize transmitter instance lazily (AudioContext is only created inside onClick)
  if (!transmitterRef.current) {
    transmitterRef.current = new AcousticTransmitter();
  }

  const modeCfg = getModeConfig(mode);
  const packetFrames = buildPacket(token, mode);
  const checksumInfo = inspectTokenChecksum(token);
  const progressPct = Math.max(0, Math.min(100, (secondsLeft / tokenDuration) * 100));

  const runSingleBroadcast = async (overrideMode = null) => {
    const tx = transmitterRef.current;
    if (!tx) return;

    const targetToken = latestTokenRef.current;
    const targetMode = overrideMode || latestModeRef.current;
    setAudioError('');

    try {
      setIsTransmitting(true);
      await tx.transmit(targetToken, targetMode, {
        onFrame: (frame) => {
          setActiveFrame(frame);
          onTelemetryUpdate?.({
            decoderState: 'TRANSMITTING',
            peakFreq: frame.frequency,
            peakDb: -12,
            noiseFloorDb: -90,
            snrDb: 78,
            checksumStatus: 'VALID',
            sampleRate: tx.getSampleRate(),
            fftSize: 2048,
            mode: targetMode,
            detectedSymbol: frame.symbol,
          });
        },
        onComplete: () => {
          setIsTransmitting(false);
          setActiveFrame(null);
          setTxCount((c) => c + 1);
          onTelemetryUpdate?.({
            decoderState: 'IDLE',
            peakFreq: 0,
            peakDb: -100,
            noiseFloorDb: -95,
            snrDb: 0,
            checksumStatus: 'VALID',
            sampleRate: tx.getSampleRate(),
            fftSize: 2048,
            mode: targetMode,
            detectedSymbol: null,
          });
        },
      });
    } catch (err) {
      setIsTransmitting(false);
      setActiveFrame(null);
      setAudioError(err?.message || 'Gagal memutar sinyal Web Audio API.');
    }
  };

  // User click handler: single packet broadcast (satisfies Browser Autoplay Policy)
  const handleManualBroadcast = async () => {
    await runSingleBroadcast();
  };

  // User click handler: Auto-Loop every 3 seconds
  const handleToggleAutoLoop = async () => {
    if (autoLoop) {
      clearInterval(autoLoopTimerRef.current);
      autoLoopTimerRef.current = null;
      transmitterRef.current?.stopCurrentPacket();
      setAutoLoop(false);
      setIsTransmitting(false);
      setActiveFrame(null);
      return;
    }

    setAutoLoop(true);
    // Resume AudioContext immediately inside user click event
    await runSingleBroadcast();
    clearInterval(autoLoopTimerRef.current);
    autoLoopTimerRef.current = setInterval(() => {
      if (!transmitterRef.current?.isTransmitting) {
        runSingleBroadcast();
      }
    }, 3000);
  };

  // Cleanup on unmount (tab switch) — zero memory leaks
  useEffect(() => {
    return () => {
      clearInterval(autoLoopTimerRef.current);
      autoLoopTimerRef.current = null;
      transmitterRef.current?.destroy();
      transmitterRef.current = null;
    };
  }, []);

  const payloadChars = token.slice(0, 3).split('');
  const checksumChar = token[3] || '-';
  const sumDecimal =
    parseInt(token[0] || '0', 16) +
    parseInt(token[1] || '0', 16) +
    parseInt(token[2] || '0', 16);

  return (
    <div className="space-y-6">
      {/* Top Page Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3 py-1 text-xs font-semibold text-cyan-300">
            <Radio className="h-3.5 w-3.5" />
            <span>Halaman Pemancar / Dosen</span>
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-100 sm:text-3xl">
            Pemancar Token Akustik 16-FSK
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Ubah rolling token ter-checksum menjadi sinyal frekuensi suara tanpa QR Code, tanpa Bluetooth, dan tanpa internet.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setSecurityModalOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-emerald-300 transition-all hover:border-emerald-400/60 hover:bg-emerald-500/15 sm:text-sm"
        >
          <ShieldCheck className="h-4 w-4 text-emerald-400" />
          <span>Info Keamanan &amp; Produksi</span>
        </button>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Token Card + Controls */}
        <div className="space-y-6 lg:col-span-7">
          {/* Rolling Token Card */}
          <div className="rounded-2xl border border-[#1F2937] bg-[#111827] p-6 shadow-xl">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Rolling Token Aktif
                </span>
                <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono-tech text-[10px] font-bold text-emerald-400">
                  3-HEX + 1-CHK
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono-tech text-xs text-slate-300">
                  <Clock className="h-3.5 w-3.5 text-cyan-400" />
                  Berganti dalam <strong className="text-cyan-300">{secondsLeft}s</strong>
                </span>
                <button
                  type="button"
                  onClick={onRotateToken}
                  title="Buat token acak baru sekarang"
                  className="inline-flex items-center gap-1 rounded-lg border border-[#1F2937] bg-[#090D16] px-2.5 py-1 text-xs font-medium text-slate-300 transition-colors hover:border-cyan-500/40 hover:text-cyan-300"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Acak</span>
                </button>
              </div>
            </div>

            {/* 4-Character Big Display */}
            <div className="mt-5 grid grid-cols-4 gap-3 sm:gap-4">
              {payloadChars.map((ch, idx) => {
                const isSendingThis = activeFrame && activeFrame.dataSlot === idx;
                return (
                  <div
                    key={`payload-${idx}`}
                    className={`relative flex flex-col items-center justify-center rounded-2xl border py-5 transition-all sm:py-7 ${
                      isSendingThis
                        ? 'scale-[1.03] border-cyan-400 bg-cyan-500/20 shadow-[0_0_24px_rgba(6,182,212,0.35)]'
                        : 'border-[#1F2937] bg-[#090D16]'
                    }`}
                  >
                    <span className="font-mono-tech text-[10px] font-semibold uppercase tracking-widest text-slate-500">
                      C{idx + 1}
                    </span>
                    <span className="mt-1 font-mono-tech text-4xl font-extrabold text-cyan-400 sm:text-6xl">
                      {ch}
                    </span>
                    <span className="mt-2 font-mono-tech text-[10px] text-slate-500">
                      {packetFrames[idx + 1]?.frequency} Hz
                    </span>
                  </div>
                );
              })}

              {/* 4th Character: Checksum */}
              <div
                className={`relative flex flex-col items-center justify-center rounded-2xl border py-5 transition-all sm:py-7 ${
                  activeFrame && activeFrame.dataSlot === 3
                    ? 'scale-[1.03] border-emerald-400 bg-emerald-500/20 shadow-[0_0_24px_rgba(16,185,129,0.35)]'
                    : 'border-emerald-500/35 bg-emerald-500/5'
                }`}
              >
                <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono-tech text-[10px] font-bold uppercase tracking-widest text-emerald-400">
                  CHK
                </span>
                <span className="mt-1 font-mono-tech text-4xl font-extrabold text-emerald-400 sm:text-6xl">
                  {checksumChar}
                </span>
                <span className="mt-2 font-mono-tech text-[10px] text-emerald-400/80">
                  {packetFrames[4]?.frequency} Hz
                </span>
              </div>
            </div>

            {/* Checksum Formula Proof + 15s Countdown Bar */}
            <div className="mt-5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-mono-tech text-slate-400">
                  Checksum:{' '}
                  <span className="text-slate-200">
                    ({payloadChars.join(' + ')}) % 16 = {sumDecimal} % 16 ={' '}
                  </span>
                  <strong className="text-emerald-400">{checksumInfo.expected}</strong>
                </span>
                <span className="inline-flex items-center gap-1 font-mono-tech text-[11px] text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Paket Valid
                </span>
              </div>

              <div className="h-2 w-full overflow-hidden rounded-full bg-[#090D16]">
                <div
                  className={`h-full rounded-full transition-all duration-1000 ease-linear ${
                    secondsLeft <= 3 ? 'bg-amber-500' : 'bg-cyan-500'
                  }`}
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* Transmission Controls */}
          <div className="rounded-2xl border border-[#1F2937] bg-[#111827] p-6">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-300">
              Kontrol Transmisi
            </h2>

            {/* Mode Switcher */}
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {Object.values(MODES).map((m) => {
                const selected = mode === m.id;
                const isUltra = m.id === 'ULTRASONIC';
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onModeChange(m.id)}
                    className={`rounded-xl border p-3.5 text-left transition-all ${
                      selected
                        ? isUltra
                          ? 'border-amber-500/60 bg-amber-500/10 shadow-[0_0_20px_rgba(245,158,11,0.12)]'
                          : 'border-cyan-500/60 bg-cyan-500/10 shadow-[0_0_20px_rgba(6,182,212,0.12)]'
                        : 'border-[#1F2937] bg-[#090D16] hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-sm font-bold ${
                          selected
                            ? isUltra
                              ? 'text-amber-300'
                              : 'text-cyan-300'
                            : 'text-slate-200'
                        }`}
                      >
                        {m.label}
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono-tech text-[10px] font-semibold ${
                          isUltra
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-cyan-500/20 text-cyan-300'
                        }`}
                      >
                        {m.rangeLabel}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                      {m.description}
                    </p>
                  </button>
                );
              })}
            </div>

            {mode === 'ULTRASONIC' && (
              <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                <span>
                  <strong>Mode Ultrasonic Aktif:</strong> Hampir tak terdengar telinga manusia &amp; otomatis memblokir celah panggilan telepon/VoIP. Pastikan volume speaker laptop ≥ 70%.
                </span>
              </div>
            )}

            {audioError && (
              <div className="mt-3 rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300">
                {audioError}
              </div>
            )}

            {/* Action Buttons */}
            <div className="mt-5 flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                onClick={handleManualBroadcast}
                disabled={isTransmitting && !autoLoop}
                className={`flex flex-1 items-center justify-center gap-2.5 rounded-xl px-5 py-3.5 text-sm font-bold transition-all focus:outline-none ${
                  mode === 'ULTRASONIC'
                    ? 'bg-amber-500 text-slate-950 shadow-[0_0_24px_rgba(245,158,11,0.28)] hover:bg-amber-400 disabled:opacity-70'
                    : 'bg-cyan-500 text-slate-950 shadow-[0_0_24px_rgba(6,182,212,0.28)] hover:bg-cyan-400 disabled:opacity-70'
                }`}
              >
                <Volume2 className={`h-5 w-5 ${isTransmitting ? 'animate-pulse-signal' : ''}`} />
                <span>{isTransmitting ? 'Memancarkan Paket (~1.4s)...' : 'Pancarkan Sinyal (1x Paket)'}</span>
              </button>

              <button
                type="button"
                onClick={handleToggleAutoLoop}
                className={`flex items-center justify-center gap-2 rounded-xl border px-4 py-3.5 text-sm font-semibold transition-all ${
                  autoLoop
                    ? 'border-red-500/50 bg-red-500/15 text-red-300 hover:bg-red-500/20'
                    : 'border-[#1F2937] bg-[#090D16] text-slate-200 hover:border-cyan-500/40 hover:text-cyan-300'
                }`}
              >
                {autoLoop ? (
                  <>
                    <Square className="h-4 w-4 fill-current" />
                    <span>Hentikan Auto-Loop</span>
                  </>
                ) : (
                  <>
                    <Repeat className="h-4 w-4 text-cyan-400" />
                    <span>Auto-Loop (Tiap 3 Detik)</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Right: Live Waveform + Packet Sequence Map */}
        <div className="space-y-6 lg:col-span-5">
          <div className="rounded-2xl border border-[#1F2937] bg-[#111827] p-5">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-100">Live Waveform Modulator</h2>
                <p className="text-xs text-slate-400">
                  Anti-click envelope 10ms • 200ms/nada + 35ms jeda
                </p>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono-tech text-[11px] font-semibold ${
                  isTransmitting
                    ? mode === 'ULTRASONIC'
                      ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                      : 'border-cyan-500/40 bg-cyan-500/15 text-cyan-300'
                    : 'border-slate-700 bg-slate-800/70 text-slate-400'
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    isTransmitting
                      ? mode === 'ULTRASONIC'
                        ? 'animate-ping bg-amber-400'
                        : 'animate-ping bg-cyan-400'
                      : 'bg-slate-500'
                  }`}
                />
                {isTransmitting ? 'ON AIR' : 'STANDBY'}
              </span>
            </div>

            <SpectrumCanvas
              variant="waveform"
              mode={mode}
              active={isTransmitting}
              transmitterRef={transmitterRef}
              activeFrame={activeFrame}
              height={210}
            />

            {/* 6-Frame Packet Pipeline */}
            <div className="mt-4">
              <div className="mb-2 flex items-center justify-between text-[11px] text-slate-400">
                <span className="font-mono-tech uppercase tracking-wider">Struktur Paket 16-FSK</span>
                <span className="font-mono-tech">Total Transmisi: {txCount}x</span>
              </div>
              <div className="grid grid-cols-6 gap-1.5">
                {packetFrames.map((frame) => {
                  const isCurrent = activeFrame && activeFrame.index === frame.index;
                  const label =
                    frame.symbol === 'PREAMBLE'
                      ? 'PRE'
                      : frame.symbol === 'END'
                        ? 'END'
                        : frame.symbol;
                  return (
                    <div
                      key={`frame-${frame.index}`}
                      className={`rounded-lg border px-1 py-2 text-center transition-all ${
                        isCurrent
                          ? frame.index === 4
                            ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300'
                            : mode === 'ULTRASONIC'
                              ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                              : 'border-cyan-400 bg-cyan-500/20 text-cyan-300'
                          : 'border-[#1F2937] bg-[#090D16] text-slate-400'
                      }`}
                    >
                      <div className="font-mono-tech text-xs font-bold">{label}</div>
                      <div className="mt-0.5 font-mono-tech text-[9px] opacity-80">
                        {frame.frequency}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Quick Demo Tip Card */}
          <div className="rounded-2xl border border-[#1F2937] bg-[#111827] p-5">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-cyan-400">
              <Sparkles className="h-4 w-4" />
              <span>Panduan Live Demo 2 Perangkat</span>
            </div>
            <ol className="mt-3 space-y-2 text-xs leading-relaxed text-slate-300">
              <li>
                <strong className="text-slate-100">1.</strong> Buka halaman{' '}
                <span className="font-mono-tech text-cyan-300">/receive</span> di HP mahasiswa (atau tab kedua) dan klik{' '}
                <strong>Mulai Dengarkan Sinyal</strong>.
              </li>
              <li>
                <strong className="text-slate-100">2.</strong> Pastikan mode frekuensi sama (
                <span className="font-mono-tech text-cyan-300">{modeCfg.label}</span>), lalu klik{' '}
                <strong>Pancarkan Sinyal</strong> atau aktifkan <strong>Auto-Loop</strong> di laptop ini.
              </li>
              <li>
                <strong className="text-slate-100">3.</strong> Token akan terdekode otomatis dalam{' '}
                <span className="font-mono-tech text-emerald-400">~1.4 detik</span> lengkap dengan verifikasi checksum &amp; Device Lock.
              </li>
            </ol>
          </div>
        </div>
      </div>

      <SecurityModal open={securityModalOpen} onClose={() => setSecurityModalOpen(false)} />
    </div>
  );
}
