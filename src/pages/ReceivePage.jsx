import React, { useEffect, useRef, useState } from 'react';
import SpectrumCanvas from '../components/SpectrumCanvas.jsx';
import {
  MicIcon,
  StopIcon,
  DeviceIcon,
  CheckCircleIcon,
  AlertIcon,
  RefreshIcon,
} from '../components/Icons.jsx';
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

  useEffect(() => {
    saveProfile({ studentName, nim });
    if (studentName.trim() && nim.trim()) {
      setFormError('');
    }
  }, [studentName, nim]);

  useEffect(() => {
    if (receiverRef.current && isListening) {
      receiverRef.current.setMode(mode);
    }
  }, [mode, isListening]);

  const clearSimTimers = () => {
    simTimersRef.current.forEach((id) => clearTimeout(id));
    simTimersRef.current = [];
  };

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

    const currentName = profileRef.current.studentName.trim();
    const currentNim = profileRef.current.nim.trim();
    const finalName = currentName || 'Peserta Uji Demo';
    const finalNim = currentNim || '24051204099';
    if (!currentName || !currentNim) {
      setStudentName(finalName);
      setNim(finalNim);
    }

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

  // Opens microphone stream inside user click handler for autoplay and permission compliance.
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
          ? 'Izin mikrofon ditolak browser. Aktifkan izin mikrofon di pengaturan browser, atau gunakan tombol Simulasikan Token Valid di panel uji bawah.'
          : err?.message ||
              'Mikrofon tidak ditemukan pada perangkat ini. Gunakan tombol Simulasikan Token Valid di panel uji bawah.'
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
    setStudentName('Peserta Demo 01');
    setNim('24051204042');
    setFormError('');
  };

  const runSimulation = (simToken, isValidFlow) => {
    if (!studentName.trim() || !nim.trim()) {
      setFormError('Isi Nama Lengkap dan NIM terlebih dahulu, atau tekan Isi Contoh Cepat.');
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
      }, (idx + 1) * 180);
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
    }, chars.length * 180 + 180);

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

  // Releases microphone tracks, animation loop, and AudioContext on page leave.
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
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h1 className="page-title font-extrabold text-[#1C2128]">
            Penerima Sinyal Mahasiswa
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-[#4A515B] sm:text-base">
            Tangkap gelombang suara dari pemancar dosen melalui mikrofon, verifikasi checksum, lalu kunci kehadiran pada perangkat ini.
          </p>
        </div>

        <div className="clay-well flex items-center gap-2.5 px-4 py-2.5">
          <DeviceIcon className="h-4 w-4 text-[#A33015]" />
          <div>
            <div className="text-[11px] font-medium text-[#4A515B]">Device Binding ID</div>
            <div className="font-mono-tech text-xs font-bold text-[#1C2128]">{deviceId}</div>
          </div>
        </div>
      </div>

      {/* Section 1: Compact Identity Strip */}
      <section aria-label="Identitas mahasiswa" className="clay-surface p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-base font-bold text-[#1C2128]">
            Identitas Mahasiswa
          </h2>
          <button
            type="button"
            onClick={handleFillDemoProfile}
            className="clay-key min-h-[44px] px-3.5 py-2 text-xs font-semibold text-[#1C2128]"
          >
            Isi Contoh Cepat
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label
              htmlFor="student-name"
              className="mb-1.5 block text-sm font-semibold text-[#1C2128]"
            >
              Nama Lengkap
            </label>
            <input
              id="student-name"
              type="text"
              value={studentName}
              onChange={(e) => setStudentName(e.target.value)}
              placeholder="Masukkan nama lengkap"
              autoComplete="name"
              className="clay-input min-h-[48px] w-full px-3.5 py-2.5 text-sm"
            />
          </div>

          <div>
            <label
              htmlFor="student-nim"
              className="mb-1.5 block text-sm font-semibold text-[#1C2128]"
            >
              NIM
            </label>
            <input
              id="student-nim"
              type="text"
              value={nim}
              onChange={(e) => setNim(e.target.value)}
              placeholder="Masukkan nomor induk mahasiswa"
              className="clay-input min-h-[48px] w-full px-3.5 py-2.5 font-mono-tech text-sm"
            />
          </div>
        </div>

        {formError && (
          <p
            role="alert"
            className="mt-3.5 flex items-center gap-2 rounded-[12px] border border-[#854D0E]/40 bg-[#F6E9D2] px-3.5 py-2.5 text-xs font-medium text-[#854D0E]"
          >
            <AlertIcon className="h-4 w-4 shrink-0" />
            <span>{formError}</span>
          </p>
        )}
      </section>

      {/* Section 2: Main Receiver Console */}
      <section aria-label="Konsol dekoder sinyal" className="clay-surface space-y-5 p-5 sm:p-6">
        {/* Control Bar */}
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="clay-well grid grid-cols-2 gap-1.5 p-1.5 md:w-auto">
            {Object.values(MODES).map((m) => {
              const selected = mode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onModeChange(m.id)}
                  className={`min-h-[44px] rounded-[12px] px-3.5 py-2 text-left transition-all ${
                    selected
                      ? 'bg-[#F6F3EC] text-[#1C2128] shadow-[inset_0_2px_2px_rgba(255,255,255,0.95),0_2px_6px_rgba(52,44,32,0.14)] ring-2 ring-[#1C2128]'
                      : 'text-[#4A515B] hover:text-[#1C2128]'
                  }`}
                >
                  <div className="text-xs font-bold">{m.id}</div>
                  <div className="font-mono-tech text-[11px] text-[#4A515B]">{m.rangeLabel}</div>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleToggleListening}
            className={`${
              isListening ? 'clay-key-danger' : 'clay-key-accent'
            } flex min-h-[52px] items-center justify-center gap-2.5 px-6 py-3 text-sm font-bold`}
          >
            {isListening ? (
              <>
                <StopIcon className="h-4 w-4" />
                <span>Hentikan Mikrofon</span>
              </>
            ) : (
              <>
                <MicIcon className="h-5 w-5" />
                <span>Dengarkan Mikrofon</span>
              </>
            )}
          </button>
        </div>

        {micError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-[14px] border border-[#B42318]/40 bg-[#F9E4E2] p-3.5 text-xs leading-relaxed text-[#B42318]"
          >
            <AlertIcon className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{micError}</span>
          </div>
        )}

        {/* Live FFT Spectrum Monitor */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#1C2128]">
              Grafik Spektrum FFT (Dynamic Noise Floor + batas SNR +15 dB)
            </span>
            <span className="rounded-[8px] border border-[#70685B]/35 bg-[#DFD9CC] px-2.5 py-1 font-mono-tech text-xs font-bold text-[#1C2128]">
              {decoderState}
            </span>
          </div>

          <SpectrumCanvas
            variant="spectrum"
            mode={mode}
            active={isListening}
            receiverRef={receiverRef}
            height={215}
          />
        </div>

        {/* 4-Slot Token Indicator */}
        <div className="space-y-3" aria-live="polite">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[#1C2128]">Slot Dekode Token</span>
            <span className="font-mono-tech text-[#4A515B]">
              {capturedSymbols.length} dari 4 simbol terbaca
            </span>
          </div>

          <div className="grid grid-cols-4 gap-2.5 sm:gap-4">
            {[0, 1, 2, 3].map((slotIdx) => {
              const char = capturedSymbols[slotIdx];
              const isChkSlot = slotIdx === 3;
              const isCurrentSlot =
                decoderState === DECODER_STATES.READING && capturedSymbols.length === slotIdx;

              let slotClasses = 'clay-well border-2 border-transparent text-[#4A515B]';
              if (isSuccess) {
                slotClasses = 'border-2 border-[#176843] bg-[#E3F1E9] text-[#176843]';
              } else if (isLocked || isChecksumError) {
                slotClasses = 'border-2 border-[#B42318] bg-[#F9E4E2] text-[#B42318]';
              } else if (char) {
                slotClasses = isChkSlot
                  ? 'border-2 border-[#176843] bg-[#E3F1E9] text-[#176843]'
                  : 'border-2 border-[#A33015] bg-[#FAE7E2] text-[#A33015]';
              } else if (isCurrentSlot) {
                slotClasses = 'border-2 border-[#1C2128] bg-[#F6F3EC] text-[#1C2128]';
              }

              return (
                <div
                  key={`slot-${slotIdx}`}
                  className={`flex flex-col items-center justify-center rounded-[16px] py-4 transition-colors sm:py-6 ${slotClasses}`}
                >
                  <span className="font-mono-tech text-[11px] font-bold">
                    {isChkSlot ? 'CHK' : `C${slotIdx + 1}`}
                  </span>
                  <span className="mt-1 font-mono-tech text-3xl font-bold sm:text-5xl">
                    {char || '_'}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Active Listening State Note (R-27) */}
          {decoderState === DECODER_STATES.LISTENING && (
            <div className="clay-well px-4 py-3 text-xs font-medium text-[#1C2128]">
              Mikrofon aktif. Menunggu nada pembuka (preamble) dari pemancar dosen...
            </div>
          )}

          {/* Success State */}
          {isSuccess && resultInfo?.type === 'SUCCESS' && (
            <div className="rounded-[16px] border-2 border-[#176843] bg-[#E3F1E9] p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <CheckCircleIcon className="mt-0.5 h-6 w-6 shrink-0 text-[#176843]" />
                  <div>
                    <h3 className="font-display text-base font-bold text-[#176843]">
                      Absensi Berhasil Tercatat
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-[#1C2128]">
                      <strong>{resultInfo.studentName}</strong> ({resultInfo.nim}) terverifikasi dengan token{' '}
                      <strong className="font-mono-tech">{resultInfo.token}</strong> pada mode{' '}
                      <span className="font-mono-tech">{resultInfo.mode}</span> (SNR +{resultInfo.snrDb} dB).
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleResumeScan}
                  className="clay-key inline-flex min-h-[44px] items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#176843]"
                >
                  <RefreshIcon className="h-4 w-4" />
                  <span>Pindai Lagi</span>
                </button>
              </div>
            </div>
          )}

          {/* Device Lock Blocked State */}
          {isLocked && resultInfo?.type === 'LOCKED' && (
            <div
              role="alert"
              className="rounded-[16px] border-2 border-[#B42318] bg-[#F9E4E2] p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <AlertIcon className="mt-0.5 h-6 w-6 shrink-0 text-[#B42318]" />
                  <div>
                    <h3 className="font-display text-base font-bold text-[#B42318]">
                      Device Lock Aktif (Token {resultInfo.token})
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-[#1C2128]">
                      {resultInfo.message}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleResumeScan}
                  className="clay-key inline-flex min-h-[44px] items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#B42318]"
                >
                  <RefreshIcon className="h-4 w-4" />
                  <span>Tunggu Token Baru</span>
                </button>
              </div>
            </div>
          )}

          {/* Checksum Error State */}
          {isChecksumError && (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-[16px] border-2 border-[#B42318] bg-[#F9E4E2] p-4"
            >
              <AlertIcon className="mt-0.5 h-5 w-5 shrink-0 text-[#B42318]" />
              <div>
                <h3 className="font-display text-sm font-bold text-[#B42318]">
                  Sinyal terganggu noise (Checksum gagal), memindai ulang...
                </h3>
                {corruptInfo && (
                  <p className="mt-1 font-mono-tech text-xs text-[#1C2128]">
                    Paket korup dibuang: {corruptInfo.token} (seharusnya CHK{' '}
                    <strong>{corruptInfo.expected}</strong>, terbaca{' '}
                    <strong>{corruptInfo.actual}</strong>)
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Section 3: Recessed Fallback Simulation Tray */}
      <section
        aria-label="Panel simulasi cadangan"
        className={`rounded-[20px] p-4 sm:p-5 ${
          micError
            ? 'border-2 border-[#A33015] bg-[#FAE7E2]'
            : 'clay-well'
        }`}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-sm font-bold text-[#1C2128]">
              Simulasi Cadangan (Uji Tanpa Mikrofon)
            </h2>
            <p className="mt-0.5 text-xs text-[#4A515B]">
              Menjalankan alur validasi checksum dan Device Lock terhadap token aktif:{' '}
              <strong className="font-mono-tech text-[#1C2128]">{currentBroadcastToken}</strong>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={isSimulating}
              onClick={handleSimulateValid}
              className={`${
                micError ? 'clay-key-accent' : 'clay-key'
              } min-h-[44px] px-4 py-2 text-xs font-bold disabled:opacity-55`}
            >
              Simulasikan Token Valid
            </button>

            <button
              type="button"
              disabled={isSimulating}
              onClick={handleSimulateCorrupt}
              className="clay-key min-h-[44px] border-[#B42318] px-4 py-2 text-xs font-bold text-[#B42318] disabled:opacity-55"
            >
              Simulasikan Paket Rusak
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
