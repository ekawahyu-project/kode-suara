import React, { useEffect, useRef, useState } from 'react';
import SpectrumCanvas from '../components/SpectrumCanvas.jsx';
import SecurityModal from '../components/SecurityModal.jsx';
import {
  BroadcastIcon,
  RefreshIcon,
  RepeatIcon,
  ShieldIcon,
  StopIcon,
  AlertIcon,
} from '../components/Icons.jsx';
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
      setAudioError(err?.message || 'Gagal memulai Web Audio API di browser ini.');
    }
  };

  // Resumes AudioContext directly inside the user click handler to satisfy browser autoplay rules.
  const handleManualBroadcast = async () => {
    await runSingleBroadcast();
  };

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
    await runSingleBroadcast();
    clearInterval(autoLoopTimerRef.current);
    autoLoopTimerRef.current = setInterval(() => {
      if (!transmitterRef.current?.isTransmitting) {
        runSingleBroadcast();
      }
    }, 3000);
  };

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
      {/* Header without decorative eyebrow pill */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h1 className="page-title font-extrabold text-[#1C2128]">
            Pemancar Token Akustik
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-[#4A515B] sm:text-base">
            Ubah rolling token 4 karakter menjadi nada frekuensi 16-FSK dari speaker laptop untuk ditangkap mikrofon mahasiswa di ruangan yang sama.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setSecurityModalOpen(true)}
          className="clay-key inline-flex min-h-[44px] items-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#1C2128]"
        >
          <ShieldIcon className="h-4 w-4 text-[#176843]" />
          <span>Info Keamanan dan Produksi</span>
        </button>
      </div>

      {/* Asymmetric Hardware Console Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Primary Transmitter Deck */}
        <section
          aria-label="Konsol pemancar token"
          className="clay-surface space-y-6 p-5 sm:p-7 lg:col-span-7"
        >
          {/* Token Rotation Header */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold text-[#1C2128]">
                Token Aktif (3 Hex + 1 Checksum)
              </h2>
              <p className="mt-0.5 text-xs text-[#4A515B]">
                Berganti otomatis dalam{' '}
                <strong className="font-mono-tech text-[#1C2128]">{secondsLeft} detik</strong>
              </p>
            </div>

            <button
              type="button"
              onClick={onRotateToken}
              className="clay-key inline-flex min-h-[44px] items-center gap-2 px-3.5 py-2 text-xs font-semibold sm:text-sm"
            >
              <RefreshIcon className="h-4 w-4 text-[#4A515B]" />
              <span>Ganti Token</span>
            </button>
          </div>

          {/* 4-Character Tactile Chambers (Single Focal Point) */}
          <div className="grid grid-cols-4 gap-2.5 sm:gap-4">
            {payloadChars.map((ch, idx) => {
              const isSendingThis = activeFrame && activeFrame.dataSlot === idx;
              return (
                <div
                  key={`payload-${idx}`}
                  className={`flex flex-col items-center justify-center rounded-[16px] border-2 px-2 py-4 transition-all sm:py-6 ${
                    isSendingThis
                      ? 'border-[#A33015] bg-[#FAE7E2] shadow-[0_6px_14px_-4px_rgba(163,48,21,0.3)]'
                      : 'clay-well border-transparent'
                  }`}
                >
                  <span className="font-mono-tech text-[11px] font-semibold text-[#4A515B]">
                    C{idx + 1}
                  </span>
                  <span
                    className={`mt-1 font-mono-tech text-3xl font-bold sm:text-5xl ${
                      isSendingThis ? 'text-[#A33015]' : 'text-[#1C2128]'
                    }`}
                  >
                    {ch}
                  </span>
                  <span className="mt-1.5 font-mono-tech text-[11px] text-[#4A515B]">
                    {packetFrames[idx + 1]?.frequency} Hz
                  </span>
                </div>
              );
            })}

            {/* 4th Chamber: Checksum */}
            <div
              className={`flex flex-col items-center justify-center rounded-[16px] border-2 px-2 py-4 transition-all sm:py-6 ${
                activeFrame && activeFrame.dataSlot === 3
                  ? 'border-[#176843] bg-[#176843] text-white shadow-[0_6px_14px_-4px_rgba(23,104,67,0.35)]'
                  : 'border-[#176843]/45 bg-[#E3F1E9] shadow-[inset_0_3px_6px_rgba(23,104,67,0.14)]'
              }`}
            >
              <span
                className={`rounded-[6px] px-1.5 py-0.5 font-mono-tech text-[10px] font-bold ${
                  activeFrame && activeFrame.dataSlot === 3
                    ? 'bg-white/20 text-white'
                    : 'bg-[#176843] text-white'
                }`}
              >
                CHK
              </span>
              <span
                className={`mt-1 font-mono-tech text-3xl font-bold sm:text-5xl ${
                  activeFrame && activeFrame.dataSlot === 3 ? 'text-white' : 'text-[#176843]'
                }`}
              >
                {checksumChar}
              </span>
              <span
                className={`mt-1.5 font-mono-tech text-[11px] ${
                  activeFrame && activeFrame.dataSlot === 3 ? 'text-white/90' : 'text-[#176843]'
                }`}
              >
                {packetFrames[4]?.frequency} Hz
              </span>
            </div>
          </div>

          {/* Checksum Formula & 15s Progress Well */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-mono-tech text-[#4A515B]">
                Rumus checksum:{' '}
                <strong className="text-[#1C2128]">
                  ({payloadChars.join(' + ')}) % 16 = {sumDecimal} % 16 = {checksumInfo.expected}
                </strong>
              </span>
              <span className="font-semibold text-[#176843]">Checksum valid</span>
            </div>

            <div
              role="progressbar"
              aria-label="Sisa waktu token aktif"
              aria-valuemin={0}
              aria-valuemax={tokenDuration}
              aria-valuenow={secondsLeft}
              className="clay-well h-3 w-full overflow-hidden rounded-[10px] p-0.5"
            >
              <div
                className={`h-full rounded-[8px] transition-all duration-1000 ease-linear ${
                  secondsLeft <= 3 ? 'bg-[#854D0E]' : 'bg-[#A33015]'
                }`}
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          {/* Band Selector Rocker */}
          <div className="space-y-2.5">
            <div className="text-sm font-semibold text-[#1C2128]">Pilih pita frekuensi</div>
            <div className="clay-well grid grid-cols-1 gap-2 p-1.5 sm:grid-cols-2">
              {Object.values(MODES).map((m) => {
                const selected = mode === m.id;
                const isUltra = m.id === 'ULTRASONIC';
                return (
                  <button
                    key={m.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => onModeChange(m.id)}
                    className={`min-h-[56px] rounded-[12px] px-3.5 py-2.5 text-left transition-all ${
                      selected
                        ? 'bg-[#F6F3EC] text-[#1C2128] shadow-[inset_0_2px_2px_rgba(255,255,255,0.95),0_3px_8px_rgba(52,44,32,0.16)] ring-2 ring-[#1C2128]'
                        : 'text-[#4A515B] hover:bg-[#EAE6DC]/70 hover:text-[#1C2128]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold">{m.label}</span>
                      <span
                        className={`rounded-[7px] px-2 py-0.5 font-mono-tech text-[11px] font-bold ${
                          isUltra
                            ? 'bg-[#F6E9D2] text-[#854D0E]'
                            : 'bg-[#FAE7E2] text-[#A33015]'
                        }`}
                      >
                        {m.rangeLabel}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-snug text-[#4A515B]">
                      {isUltra
                        ? 'Standar anti-titip, terblokir oleh codec telepon dan VoIP.'
                        : 'Cadangan stabil di kelas berisik dan semua mikrofon ponsel.'}
                    </p>
                  </button>
                );
              })}
            </div>

            {mode === 'ULTRASONIC' && (
              <div className="flex items-start gap-2.5 rounded-[14px] border border-[#854D0E]/35 bg-[#F6E9D2] px-3.5 py-2.5 text-xs leading-relaxed text-[#854D0E]">
                <AlertIcon className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  Mode Ultrasonic hampir tidak terdengar telinga manusia dan memblokir panggilan telepon/VoIP. Naikkan volume speaker laptop minimal 70%.
                </span>
              </div>
            )}

            {audioError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-[14px] border border-[#B42318]/40 bg-[#F9E4E2] px-3.5 py-2.5 text-xs text-[#B42318]"
              >
                <AlertIcon className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{audioError}</span>
              </div>
            )}
          </div>

          {/* Tactile Broadcast Push-Buttons */}
          <div className="flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              onClick={handleManualBroadcast}
              disabled={isTransmitting && !autoLoop}
              className={`${
                mode === 'ULTRASONIC' ? 'clay-key-ochre' : 'clay-key-accent'
              } flex min-h-[52px] flex-1 items-center justify-center gap-2.5 px-5 py-3 text-sm font-bold disabled:opacity-65`}
            >
              <BroadcastIcon className="h-5 w-5" />
              <span>
                {isTransmitting ? 'Sedang memancarkan (1,4 dtk)...' : 'Pancarkan 1 Paket'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleToggleAutoLoop}
              className={`${
                autoLoop ? 'clay-key-danger' : 'clay-key'
              } flex min-h-[52px] items-center justify-center gap-2 px-4 py-3 text-sm font-bold`}
            >
              {autoLoop ? (
                <>
                  <StopIcon className="h-4 w-4" />
                  <span>Hentikan Auto-Loop</span>
                </>
              ) : (
                <>
                  <RepeatIcon className="h-4 w-4 text-[#A33015]" />
                  <span>Putar Otomatis (3 dtk)</span>
                </>
              )}
            </button>
          </div>
        </section>

        {/* Right Acoustic Monitor Column */}
        <section
          aria-label="Monitor sinyal pemancar"
          className="clay-surface flex flex-col justify-between space-y-5 p-5 sm:p-6 lg:col-span-5"
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-bold text-[#1C2128]">
                  Monitor Gelombang
                </h2>
                <p className="text-xs text-[#4A515B]">
                  200 ms per simbol, jeda 35 ms, ramp 10 ms
                </p>
              </div>
              <span
                className={`rounded-[8px] border px-2.5 py-1 font-mono-tech text-xs font-bold ${
                  isTransmitting
                    ? 'border-[#A33015]/40 bg-[#FAE7E2] text-[#A33015]'
                    : 'border-[#70685B]/35 bg-[#DFD9CC] text-[#1C2128]'
                }`}
              >
                {isTransmitting ? 'MEMANCAR' : 'SIAGA'}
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

            {/* 6-Frame Packet Sequence */}
            <div>
              <div className="mb-2 flex items-center justify-between text-xs text-[#4A515B]">
                <span className="font-semibold text-[#1C2128]">Urutan frame 16-FSK</span>
                <span className="font-mono-tech">Terkirim: {txCount}x</span>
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
                      className={`rounded-[10px] border px-1 py-2 text-center transition-colors ${
                        isCurrent
                          ? frame.index === 4
                            ? 'border-[#176843] bg-[#176843] text-white'
                            : 'border-[#A33015] bg-[#A33015] text-white'
                          : 'border-[#70685B]/25 bg-[#EAE6DC] text-[#1C2128]'
                      }`}
                    >
                      <div className="font-mono-tech text-xs font-bold">{label}</div>
                      <div
                        className={`mt-0.5 font-mono-tech text-[10px] ${
                          isCurrent ? 'text-white/90' : 'text-[#4A515B]'
                        }`}
                      >
                        {frame.frequency}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Quiet Operating Note */}
          <div className="clay-well px-4 py-3 text-xs leading-relaxed text-[#4A515B]">
            <strong className="text-[#1C2128]">Catatan uji 2 perangkat: </strong>
            Buka tab Penerima di ponsel dengan mode yang sama ({modeCfg.label}), aktifkan mikrofon, lalu tekan Pancarkan 1 Paket di laptop ini.
          </div>
        </section>
      </div>

      <SecurityModal open={securityModalOpen} onClose={() => setSecurityModalOpen(false)} />
    </div>
  );
}
