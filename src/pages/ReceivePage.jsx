import React, { useEffect, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Smartphone,
  CheckCircle2,
  ShieldAlert,
  AlertTriangle,
  User,
  Hash,
  Sparkles,
  Zap,
  Bug,
  RotateCcw,
} from 'lucide-react';
import SpectrumCanvas from '../components/SpectrumCanvas.jsx';
import {
  AcousticReceiver,
  DECODER_STATES,
  MODES,
  TIMING,
  getModeConfig,
} from '../utils/acousticModem.js';
import {
  generateCorruptToken,
  generateToken,
  inspectTokenChecksum,
  verifyChecksum,
} from '../utils/tokenGenerator.js';
import {
  getOrCreateDeviceId,
  getProfile,
  isTokenClaimedByDevice,
  markTokenClaimedByDevice,
  saveProfile,
} from '../utils/deviceLock.js';

export default function ReceivePage({
  mode,
  onModeChange,
  currentBroadcastToken,
  onAttendanceRecorded,
  onTelemetryUpdate,
}) {
  const receiverRef = useRef(null);
  const simTimersRef = useRef([]);

  const [deviceId] = useState(() => getOrCreateDeviceId());
  const [studentName, setStudentName] = useState(() => getProfile().studentName);
  const [nim, setNim] = useState(() => getProfile().nim);
  const [formError, setFormError] = useState('');

  const [isListening, setIsListening] = useState(false);
  const [micError, setMicError] = useState('');
  const [decoderState, setDecoderState] = useState(DECODER_STATES.IDLE);
  const [capturedSymbols, setCapturedSymbols] = useState([]);
  const [resultInfo, setResultInfo] = useState(null);
  const [corruptInfo, setCorruptInfo] = useState(null);
  const [isSimulating, setIsSimulating] = useState(false);

  const profileRef = useRef({ studentName, nim });
  profileRef.current = { studentName, nim };
  const modeRef = useRef(mode);
  modeRef.current = mode;

  // Save profile whenever changed
  useEffect(() => {
    saveProfile({ studentName, nim });
    if (studentName.trim() && nim.trim()) {
      setFormError('');
    }
  }, [studentName, nim]);

  // Sync mode changes into live receiver without restarting mic
  useEffect(() => {
    if (receiverRef.current && isListening) {
      receiverRef.current.setMode(mode);
    }
  }, [mode, isListening]);

  const clearSimTimers = () => {
    simTimersRef.current.forEach((id) => clearTimeout(id));
    simTimersRef.current = [];
  };

  // Shared validation + Device Lock pipeline (used by both real mic decoder & simulation buttons)
  const processDecodedToken = ({ token, snrDb = 30, peakFreq = 0, usedMode = modeRef.current }) => {
    const cleanToken = String(token || '').trim().toUpperCase();
    const check = inspectTokenChecksum(cleanToken);

    if (!verifyChecksum(cleanToken)) {
      setCorruptInfo({
        token: cleanToken,
        expected: check.expected,
        actual: check.actual,
      });
      setResultInfo(null);
      setDecoderState(DECODER_STATES.CHECKSUM_ERROR);
      onTelemetryUpdate?.({
        decoderState: DECODER_STATES.CHECKSUM_ERROR,
        peakFreq: peakFreq || getModeConfig(usedMode).BASE_FREQ,
        peakDb: -42,
        noiseFloorDb: -60,
        snrDb,
        checksumStatus: 'CORRUPT',
        sampleRate: receiverRef.current?.audioContext?.sampleRate || 48000,
        fftSize: TIMING.FFT_SIZE,
        mode: usedMode,
        detectedSymbol: cleanToken[3] || null,
      });
      return 'CHECKSUM_ERROR';
    }

    // Device Lock Check (1 Perangkat = 1 Absen per Token/Sesi)
    if (isTokenClaimedByDevice(cleanToken)) {
      setResultInfo({
        type: 'LOCKED',
        token: cleanToken,
        mode: usedMode,
        snrDb,
        message:
          'Perangkat ini sudah mencatat kehadiran untuk sesi/token ini (Anti-Titip Absen).',
      });
      setCorruptInfo(null);
      setDecoderState(DECODER_STATES.DEVICE_LOCKED);
      onTelemetryUpdate?.({
        decoderState: DECODER_STATES.DEVICE_LOCKED,
        peakFreq: peakFreq || getModeConfig(usedMode).BASE_FREQ,
        peakDb: -28,
        noiseFloorDb: -64,
        snrDb,
        checksumStatus: 'VALID',
        sampleRate: receiverRef.current?.audioContext?.sampleRate || 48000,
        fftSize: TIMING.FFT_SIZE,
        mode: usedMode,
        detectedSymbol: cleanToken[3] || null,
      });
      return 'DEVICE_LOCKED';
    }

    // Check identity fields
    const currentName = profileRef.current.studentName.trim();
    const currentNim = profileRef.current.nim.trim();
    const finalName = currentName || 'Mahasiswa Demo';
    const finalNim = currentNim || '24051204099';
    if (!currentName || !currentNim) {
      setStudentName(finalName);
      setNim(finalNim);
    }

    // Claim token for this device and record attendance log
    markTokenClaimedByDevice(cleanToken);
    const savedEntry = onAttendanceRecorded?.({
      studentName: finalName,
      nim: finalNim,
      deviceId,
      token: cleanToken,
      checksumValid: true,
      mode: usedMode,
      snrDb,
      status: 'Terverifikasi',
    });

    setCorruptInfo(null);
    setResultInfo({
      type: 'SUCCESS',
      token: cleanToken,
      mode: usedMode,
      snrDb,
      studentName: finalName,
      nim: finalNim,
      timestamp: savedEntry?.timestamp || new Date().toISOString(),
    });
    setDecoderState(DECODER_STATES.SUCCESS);
    onTelemetryUpdate?.({
      decoderState: DECODER_STATES.SUCCESS,
      peakFreq: peakFreq || getModeConfig(usedMode).BASE_FREQ,
      peakDb: -26,
      noiseFloorDb: -62,
      snrDb,
      checksumStatus: 'VALID',
      sampleRate: receiverRef.current?.audioContext?.sampleRate || 48000,
      fftSize: TIMING.FFT_SIZE,
      mode: usedMode,
      detectedSymbol: cleanToken[3] || null,
    });
    return 'SUCCESS';
  };

  // Start microphone strictly inside user click event
  const handleToggleListening = async () => {
    clearSimTimers();
    setIsSimulating(false);

    if (isListening) {
      await receiverRef.current?.stop();
      setIsListening(false);
      setDecoderState(DECODER_STATES.IDLE);
      setCapturedSymbols([]);
      onTelemetryUpdate?.({
        decoderState: DECODER_STATES.IDLE,
        peakFreq: 0,
        peakDb: -100,
        noiseFloorDb: -95,
        snrDb: 0,
        checksumStatus: 'WAITING',
        sampleRate: 48000,
        fftSize: TIMING.FFT_SIZE,
        mode,
        detectedSymbol: null,
      });
      return;
    }

    setMicError('');
    setResultInfo(null);
    setCorruptInfo(null);
    setCapturedSymbols([]);

    if (!receiverRef.current) {
      receiverRef.current = new AcousticReceiver({
        onStateChange: (nextState) => {
          setDecoderState(nextState);
          if (nextState === DECODER_STATES.LISTENING) {
            setCorruptInfo(null);
          }
        },
        onSymbolsChange: (syms) => {
          setCapturedSymbols(syms);
        },
        onValidToken: ({ token, snrDb, peakFreq, mode: usedMode }) =>
          processDecodedToken({ token, snrDb, peakFreq, usedMode }),
        onChecksumError: ({ token, snrDb, mode: usedMode }) => {
          const check = inspectTokenChecksum(token);
          setCorruptInfo({
            token,
            expected: check.expected,
            actual: check.actual,
          });
          setResultInfo(null);
          onTelemetryUpdate?.({
            decoderState: DECODER_STATES.CHECKSUM_ERROR,
            peakFreq: 0,
            peakDb: -45,
            noiseFloorDb: -62,
            snrDb,
            checksumStatus: 'CORRUPT',
            sampleRate: receiverRef.current?.audioContext?.sampleRate || 48000,
            fftSize: TIMING.FFT_SIZE,
            mode: usedMode,
            detectedSymbol: token[3] || null,
          });
        },
        onTelemetry: (t) => {
          onTelemetryUpdate?.({
            ...t,
            checksumStatus:
              t.decoderState === DECODER_STATES.SUCCESS ||
              t.decoderState === DECODER_STATES.DEVICE_LOCKED
                ? 'VALID'
                : t.decoderState === DECODER_STATES.CHECKSUM_ERROR
                  ? 'CORRUPT'
                  : 'WAITING',
          });
        },
      });
    }

    try {
      await receiverRef.current.start(mode);
      setIsListening(true);
    } catch (err) {
      setIsListening(false);
      setDecoderState(DECODER_STATES.IDLE);
      setMicError(
        err?.name === 'NotAllowedError'
          ? 'Izin mikrofon ditolak browser. Aktifkan izin mikrofon di address bar, atau gunakan tombol "Simulasikan Sinyal Valid" di bawah untuk demo darurat.'
          : err?.message ||
              'Mikrofon tidak terdeteksi di perangkat ini. Gunakan tombol "Simulasikan Sinyal Valid" di bawah untuk demo.'
      );
    }
  };

  const handleResumeScan = () => {
    clearSimTimers();
    setResultInfo(null);
    setCorruptInfo(null);
    setCapturedSymbols([]);
    if (isListening && receiverRef.current) {
      receiverRef.current.resetToListening();
    } else {
      setDecoderState(DECODER_STATES.IDLE);
    }
  };

  const handleFillDemoProfile = () => {
    setStudentName('Raka Pratama');
    setNim('24051204042');
    setFormError('');
  };

  // Fallback Simulation: Valid Token (runs through full 4-slot decode + checksum + Device Lock)
  const runSimulation = (simToken, isValidFlow) => {
    if (!studentName.trim() || !nim.trim()) {
      setFormError('Isi Nama Lengkap dan NIM terlebih dahulu (atau klik "Isi Cepat Demo").');
      return;
    }

    clearSimTimers();
    setFormError('');
    setResultInfo(null);
    setCorruptInfo(null);
    setCapturedSymbols([]);
    setIsSimulating(true);
    setDecoderState(DECODER_STATES.READING);

    const cfg = getModeConfig(mode);
    const chars = simToken.split('');

    chars.forEach((ch, idx) => {
      const tid = setTimeout(() => {
        setCapturedSymbols(chars.slice(0, idx + 1));
        const freq = cfg.BASE_FREQ + parseInt(ch, 16) * cfg.STEP_FREQ;
        onTelemetryUpdate?.({
          decoderState: DECODER_STATES.READING,
          peakFreq: freq,
          peakDb: isValidFlow ? -28 : -44,
          noiseFloorDb: -64,
          snrDb: isValidFlow ? 36 : 20,
          checksumStatus: 'WAITING',
          sampleRate: 48000,
          fftSize: TIMING.FFT_SIZE,
          mode,
          detectedSymbol: ch,
        });
      }, (idx + 1) * 190);
      simTimersRef.current.push(tid);
    });

    const finalizeTimer = setTimeout(() => {
      setIsSimulating(false);
      const outcome = processDecodedToken({
        token: simToken,
        snrDb: isValidFlow ? 32 : 18,
        peakFreq: cfg.BASE_FREQ + parseInt(chars[3], 16) * cfg.STEP_FREQ,
        usedMode: mode,
      });

      if (outcome === 'CHECKSUM_ERROR') {
        const resetTid = setTimeout(() => {
          setCorruptInfo(null);
          setCapturedSymbols([]);
          if (isListening && receiverRef.current) {
            receiverRef.current.resetToListening();
          } else {
            setDecoderState(DECODER_STATES.IDLE);
          }
        }, TIMING.CHECKSUM_ERROR_DISPLAY_MS);
        simTimersRef.current.push(resetTid);
      }
    }, chars.length * 190 + 180);

    simTimersRef.current.push(finalizeTimer);
  };

  const handleSimulateValid = () => {
    const tokenToUse =
      currentBroadcastToken && verifyChecksum(currentBroadcastToken)
        ? currentBroadcastToken
        : generateToken();
    runSimulation(tokenToUse, true);
  };

  const handleSimulateCorrupt = () => {
    const corruptToken = generateCorruptToken(currentBroadcastToken);
    runSimulation(corruptToken, false);
  };

  // Mandatory cleanup on unmount (stops mic tracks, RAF, and AudioContext)
  useEffect(() => {
    return () => {
      clearSimTimers();
      receiverRef.current?.stop();
      receiverRef.current = null;
    };
  }, []);

  const isSuccess = decoderState === DECODER_STATES.SUCCESS;
  const isLocked = decoderState === DECODER_STATES.DEVICE_LOCKED;
  const isChecksumError = decoderState === DECODER_STATES.CHECKSUM_ERROR;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3 py-1 text-xs font-semibold text-cyan-300">
            <Mic className="h-3.5 w-3.5" />
            <span>Halaman Penerima / Mahasiswa</span>
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-100 sm:text-3xl">
            Dekoder Sinyal Absensi Akustik
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Tangkap gelombang suara dari laptop dosen melalui mikrofon, verifikasi checksum secara real-time, dan kunci kehadiran per perangkat.
          </p>
        </div>

        {/* Active Device ID Badge */}
        <div className="flex items-center gap-2.5 rounded-xl border border-[#1F2937] bg-[#111827] px-4 py-2.5">
          <Smartphone className="h-4 w-4 text-cyan-400" />
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Device Binding ID
            </div>
            <div className="font-mono-tech text-xs font-bold text-slate-100">{deviceId}</div>
          </div>
        </div>
      </div>

      {/* Main Layout */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column: Identity Form + Mode & Mic Controls */}
        <div className="space-y-6 lg:col-span-5">
          {/* Student Identity Form */}
          <div className="rounded-2xl border border-[#1F2937] bg-[#111827] p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-300">
                Identitas Mahasiswa
              </h2>
              <button
                type="button"
                onClick={handleFillDemoProfile}
                className="inline-flex items-center gap-1 rounded-md border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 text-[11px] font-semibold text-cyan-300 transition-colors hover:bg-cyan-500/20"
              >
                <Sparkles className="h-3 w-3" />
                Isi Cepat Demo
              </button>
            </div>

            <div className="mt-4 space-y-3.5">
              <div>
                <label
                  htmlFor="student-name"
                  className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-400"
                >
                  <User className="h-3.5 w-3.5 text-slate-500" />
                  Nama Lengkap
                </label>
                <input
                  id="student-name"
                  type="text"
                  value={studentName}
                  onChange={(e) => setStudentName(e.target.value)}
                  placeholder="Contoh: Raka Pratama"
                  className="w-full rounded-xl border border-[#1F2937] bg-[#090D16] px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-600 transition-colors focus:border-cyan-500 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="student-nim"
                  className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-400"
                >
                  <Hash className="h-3.5 w-3.5 text-slate-500" />
                  NIM
                </label>
                <input
                  id="student-nim"
                  type="text"
                  value={nim}
                  onChange={(e) => setNim(e.target.value)}
                  placeholder="Contoh: 24051204042"
                  className="w-full rounded-xl border border-[#1F2937] bg-[#090D16] px-3.5 py-2.5 font-mono-tech text-sm text-slate-100 placeholder-slate-600 transition-colors focus:border-cyan-500 focus:outline-none"
                />
              </div>

              {formError && (
                <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-300">
                  {formError}
                </p>
              )}
            </div>
          </div>

          {/* Receiver Controls */}
          <div className="rounded-2xl border border-[#1F2937] bg-[#111827] p-5">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-300">
              Mode Frekuensi &amp; Mikrofon
            </h2>

            <div className="mt-3.5 grid grid-cols-2 gap-2.5">
              {Object.values(MODES).map((m) => {
                const selected = mode === m.id;
                const isUltra = m.id === 'ULTRASONIC';
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onModeChange(m.id)}
                    className={`rounded-xl border px-3 py-3 text-left transition-all ${
                      selected
                        ? isUltra
                          ? 'border-amber-500/60 bg-amber-500/10 text-amber-300'
                          : 'border-cyan-500/60 bg-cyan-500/10 text-cyan-300'
                        : 'border-[#1F2937] bg-[#090D16] text-slate-400 hover:border-slate-700 hover:text-slate-200'
                    }`}
                  >
                    <div className="text-xs font-bold">{m.id}</div>
                    <div className="mt-0.5 font-mono-tech text-[10px] opacity-80">
                      {m.rangeLabel}
                    </div>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleToggleListening}
              className={`mt-4 flex w-full items-center justify-center gap-2.5 rounded-xl px-5 py-4 text-sm font-bold transition-all ${
                isListening
                  ? 'border border-red-500/50 bg-red-500/15 text-red-300 hover:bg-red-500/20'
                  : 'bg-cyan-500 text-slate-950 shadow-[0_0_24px_rgba(6,182,212,0.28)] hover:bg-cyan-400'
              }`}
            >
              {isListening ? (
                <>
                  <MicOff className="h-5 w-5" />
                  <span>Hentikan Mikrofon</span>
                </>
              ) : (
                <>
                  <Mic className="h-5 w-5" />
                  <span>Mulai Dengarkan Sinyal</span>
                </>
              )}
            </button>

            {micError && (
              <div className="mt-3.5 flex items-start gap-2.5 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs leading-relaxed text-red-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                <span>{micError}</span>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Live FFT Spectrum + 4-Slot Token Indicator + Results */}
        <div className="space-y-6 lg:col-span-7">
          {/* Live FFT Spectrum Card */}
          <div className="rounded-2xl border border-[#1F2937] bg-[#111827] p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-100">
                  Live FFT Spectrum Analyzer
                </h2>
                <p className="text-xs text-slate-400">
                  Dynamic Noise Floor + batas deteksi SNR ≥ +15 dB (toleransi ±45 Hz)
                </p>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono-tech text-[11px] font-bold ${
                  decoderState === DECODER_STATES.READING
                    ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-300'
                    : decoderState === DECODER_STATES.LISTENING
                      ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                      : decoderState === DECODER_STATES.SUCCESS
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                        : decoderState === DECODER_STATES.CHECKSUM_ERROR ||
                            decoderState === DECODER_STATES.DEVICE_LOCKED
                          ? 'border-red-500/40 bg-red-500/15 text-red-300'
                          : 'border-slate-700 bg-slate-800 text-slate-400'
                }`}
              >
                {decoderState}
              </span>
            </div>

            <SpectrumCanvas
              variant="spectrum"
              mode={mode}
              active={isListening}
              receiverRef={receiverRef}
              height={220}
            />
          </div>

          {/* 4-Slot Token Indicator Card */}
          <div className="rounded-2xl border border-[#1F2937] bg-[#111827] p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-300">
                4-Slot Token Decoder
              </h2>
              <span className="font-mono-tech text-xs text-slate-400">
                {capturedSymbols.length}/4 simbol terbaca
              </span>
            </div>

            <div className="mt-4 grid grid-cols-4 gap-3">
              {[0, 1, 2, 3].map((slotIdx) => {
                const char = capturedSymbols[slotIdx];
                const isChkSlot = slotIdx === 3;
                const isNextSlot =
                  decoderState === DECODER_STATES.READING && capturedSymbols.length === slotIdx;

                let slotStyle = 'border-[#1F2937] bg-[#090D16] text-slate-600';
                if (isSuccess) {
                  slotStyle =
                    'border-emerald-500 bg-emerald-500/15 text-emerald-300 shadow-[0_0_20px_rgba(16,185,129,0.2)]';
                } else if (isLocked || isChecksumError) {
                  slotStyle =
                    'border-red-500 bg-red-500/15 text-red-300 shadow-[0_0_20px_rgba(239,68,68,0.2)]';
                } else if (char) {
                  slotStyle = isChkSlot
                    ? 'border-emerald-500/60 bg-emerald-500/10 text-emerald-400'
                    : 'border-cyan-500/60 bg-cyan-500/10 text-cyan-300';
                } else if (isNextSlot) {
                  slotStyle = 'border-cyan-400/70 bg-cyan-500/5 text-cyan-400 animate-pulse';
                }

                return (
                  <div
                    key={`slot-${slotIdx}`}
                    className={`flex flex-col items-center justify-center rounded-2xl border py-5 transition-all ${slotStyle}`}
                  >
                    <span className="font-mono-tech text-[10px] font-bold uppercase tracking-widest opacity-70">
                      {isChkSlot ? 'CHK' : `C${slotIdx + 1}`}
                    </span>
                    <span className="mt-1 font-mono-tech text-3xl font-extrabold sm:text-5xl">
                      {char || '_'}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Outcome Cards */}
            {isSuccess && resultInfo?.type === 'SUCCESS' && (
              <div className="mt-5 rounded-xl border border-emerald-500/45 bg-emerald-500/10 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-400" />
                    <div>
                      <h3 className="text-base font-bold text-emerald-300">
                        Absensi Berhasil Tercatat!
                      </h3>
                      <p className="mt-1 text-xs text-emerald-100/90">
                        <strong>{resultInfo.studentName}</strong> ({resultInfo.nim}) terverifikasi dengan token{' '}
                        <span className="font-mono-tech font-bold text-emerald-300">
                          {resultInfo.token}
                        </span>{' '}
                        • Mode <span className="font-mono-tech">{resultInfo.mode}</span> • SNR +{resultInfo.snrDb} dB.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleResumeScan}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/20 px-3 py-1.5 text-xs font-semibold text-emerald-200 transition-colors hover:bg-emerald-500/30"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Pindai Lagi
                  </button>
                </div>
              </div>
            )}

            {isLocked && resultInfo?.type === 'LOCKED' && (
              <div className="mt-5 rounded-xl border border-red-500/50 bg-red-500/10 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <ShieldAlert className="mt-0.5 h-6 w-6 shrink-0 text-red-400" />
                    <div>
                      <h3 className="text-sm font-bold text-red-300">
                        Device Lock Aktif — Token Diblokir ({resultInfo.token})
                      </h3>
                      <p className="mt-1 text-xs text-red-200">{resultInfo.message}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleResumeScan}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/40 bg-red-500/20 px-3 py-1.5 text-xs font-semibold text-red-200 transition-colors hover:bg-red-500/30"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Tunggu Token Baru
                  </button>
                </div>
              </div>
            )}

            {isChecksumError && (
              <div className="mt-5 flex items-start gap-3 rounded-xl border border-red-500/45 bg-red-500/10 p-4">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-400" />
                <div>
                  <h3 className="text-sm font-bold text-red-300">
                    Sinyal terganggu noise (Checksum gagal), memindai ulang...
                  </h3>
                  {corruptInfo && (
                    <p className="mt-1 font-mono-tech text-xs text-red-200/90">
                      Paket korup dibuang: {corruptInfo.token} (Ekspektasi CHK:{' '}
                      <strong>{corruptInfo.expected}</strong>, Terbaca:{' '}
                      <strong>{corruptInfo.actual}</strong>)
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Emergency Fallback Simulation Bar (Bottom Corner for Judges) */}
          <div
            className={`rounded-2xl border p-4 transition-all ${
              micError
                ? 'border-cyan-400 bg-cyan-500/10 shadow-[0_0_24px_rgba(6,182,212,0.2)]'
                : 'border-[#1F2937] bg-[#111827]/80'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-slate-200">
                  Mode Simulasi Darurat (Fallback Demo Juri)
                </div>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  Uji alur checksum &amp; Device Lock tanpa mikrofon. Target token aktif:{' '}
                  <span className="font-mono-tech font-semibold text-cyan-300">
                    {currentBroadcastToken}
                  </span>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isSimulating}
                  onClick={handleSimulateValid}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-all disabled:opacity-50 ${
                    micError
                      ? 'animate-pulse border-cyan-400 bg-cyan-500 text-slate-950 hover:bg-cyan-400'
                      : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                  }`}
                >
                  <Zap className="h-3.5 w-3.5" />
                  <span>Simulasikan Sinyal Valid</span>
                </button>

                <button
                  type="button"
                  disabled={isSimulating}
                  onClick={handleSimulateCorrupt}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-300 transition-colors hover:bg-red-500/20 disabled:opacity-50"
                >
                  <Bug className="h-3.5 w-3.5" />
                  <span>Simulasikan Noise / Checksum Error</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
