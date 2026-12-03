import { HEX_ALPHABET, verifyChecksum } from './tokenGenerator.js';

export const MODES = {
  AUDIBLE: {
    id: 'AUDIBLE',
    label: 'Mode Audible',
    rangeLabel: '2.0 – 4.25 kHz',
    description: '100% stabil di ruangan berisik & semua mikrofon perangkat',
    PREAMBLE_FREQ: 1700,
    END_FREQ: 1850,
    BASE_FREQ: 2000,
    STEP_FREQ: 150,
    BAND_MIN: 1500,
    BAND_MAX: 4500,
    GAIN: 0.35,
  },
  ULTRASONIC: {
    id: 'ULTRASONIC',
    label: 'Mode Ultrasonic',
    rangeLabel: '17.0 – 18.8 kHz',
    description: 'Standar anti-titip: diblokir oleh codec telepon, VoIP & WhatsApp',
    PREAMBLE_FREQ: 16700,
    END_FREQ: 16850,
    BASE_FREQ: 17000,
    STEP_FREQ: 120,
    BAND_MIN: 16450,
    BAND_MAX: 19100,
    GAIN: 0.45,
  },
};

export const TIMING = {
  TONE_DURATION_MS: 200,
  GAP_DURATION_MS: 35,
  RAMP_DURATION_MS: 10,
  FFT_SIZE: 4096,
  SMOOTHING: 0.15,
  SNR_THRESHOLD_DB: 15,
  MIN_PEAK_DB: -60,
  FREQ_TOLERANCE_HZ: 45,
  PREAMBLE_HOLD_MS: 60,
  SYMBOL_HOLD_MS: 35,
  SYMBOL_DEBOUNCE_MS: 180,
  SAME_SYMBOL_DEBOUNCE_MS: 205,
  READING_TIMEOUT_MS: 2600,
  CHECKSUM_ERROR_DISPLAY_MS: 1200,
  TELEMETRY_INTERVAL_MS: 150,
};

export const DECODER_STATES = {
  IDLE: 'IDLE',
  LISTENING: 'LISTENING',
  READING: 'READING',
  VALIDATING: 'VALIDATING',
  SUCCESS: 'SUCCESS',
  CHECKSUM_ERROR: 'CHECKSUM_ERROR',
  DEVICE_LOCKED: 'DEVICE_LOCKED',
};

export function getModeConfig(modeId) {
  return MODES[modeId] || MODES.AUDIBLE;
}

export function symbolToFrequency(symbol, modeId = 'AUDIBLE') {
  const cfg = getModeConfig(modeId);
  if (symbol === 'PREAMBLE') return cfg.PREAMBLE_FREQ;
  if (symbol === 'END') return cfg.END_FREQ;
  const idx = HEX_ALPHABET.indexOf(String(symbol).toUpperCase());
  if (idx === -1) return null;
  return cfg.BASE_FREQ + idx * cfg.STEP_FREQ;
}

export function frequencyToSymbol(freq, modeId = 'AUDIBLE') {
  const cfg = getModeConfig(modeId);
  const tol = TIMING.FREQ_TOLERANCE_HZ;

  if (Math.abs(freq - cfg.PREAMBLE_FREQ) <= tol) {
    return { type: 'PREAMBLE', symbol: 'PREAMBLE', targetFreq: cfg.PREAMBLE_FREQ };
  }
  if (Math.abs(freq - cfg.END_FREQ) <= tol) {
    return { type: 'END', symbol: 'END', targetFreq: cfg.END_FREQ };
  }

  const rawIdx = Math.round((freq - cfg.BASE_FREQ) / cfg.STEP_FREQ);
  if (rawIdx >= 0 && rawIdx < 16) {
    const targetFreq = cfg.BASE_FREQ + rawIdx * cfg.STEP_FREQ;
    if (Math.abs(freq - targetFreq) <= tol) {
      return {
        type: 'DATA',
        symbol: HEX_ALPHABET[rawIdx],
        targetFreq,
      };
    }
  }
  return null;
}

/**
 * Build the 6-frame packet: [PREAMBLE, C1, C2, C3, CHECKSUM, END]
 */
export function buildPacket(token, modeId = 'AUDIBLE') {
  const clean = String(token || '').trim().toUpperCase();
  const symbols = ['PREAMBLE', clean[0], clean[1], clean[2], clean[3], 'END'];
  return symbols.map((sym, index) => ({
    index,
    symbol: sym,
    frequency: symbolToFrequency(sym, modeId),
    isData: index >= 1 && index <= 4,
    dataSlot: index >= 1 && index <= 4 ? index - 1 : -1,
  }));
}

/**
 * 16-FSK Acoustic Transmitter (Encoder)
 * AudioContext is created/resumed strictly from user interaction (click handler).
 */
export class AcousticTransmitter {
  constructor() {
    this.audioContext = null;
    this.analyser = null;
    this.masterGain = null;
    this.activeOscillators = [];
    this.activeTimers = [];
    this.isTransmitting = false;
  }

  ensureContext() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) {
      throw new Error('Browser tidak mendukung Web Audio API.');
    }
    if (!this.audioContext || this.audioContext.state === 'closed') {
      this.audioContext = new AudioCtx();
      this.masterGain = this.audioContext.createGain();
      this.masterGain.gain.value = 1.0;

      this.analyser = this.audioContext.createAnalyser();
      this.analyser.fftSize = 2048;
      this.analyser.smoothingTimeConstant = 0.2;

      this.masterGain.connect(this.analyser);
      this.analyser.connect(this.audioContext.destination);
    }
    return this.audioContext;
  }

  async resumeContext() {
    const ctx = this.ensureContext();
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    return ctx;
  }

  getAnalyser() {
    return this.analyser;
  }

  getSampleRate() {
    return this.audioContext ? this.audioContext.sampleRate : 48000;
  }

  clearTimers() {
    this.activeTimers.forEach((id) => clearTimeout(id));
    this.activeTimers = [];
  }

  stopCurrentPacket() {
    this.clearTimers();
    this.activeOscillators.forEach(({ osc, gain }) => {
      try {
        osc.stop();
        osc.disconnect();
      } catch {
        // Already stopped
      }
      try {
        gain.disconnect();
      } catch {
        // Ignore
      }
    });
    this.activeOscillators = [];
    this.isTransmitting = false;
  }

  /**
   * Transmit a 4-character token packet once.
   * Calls onFrame(frameInfo) as each symbol starts, and resolves when finished.
   */
  async transmit(token, modeId = 'AUDIBLE', { onFrame, onComplete } = {}) {
    const ctx = await this.resumeContext();
    this.stopCurrentPacket();

    const cfg = getModeConfig(modeId);
    const packet = buildPacket(token, modeId);

    const toneSec = TIMING.TONE_DURATION_MS / 1000;
    const gapSec = TIMING.GAP_DURATION_MS / 1000;
    const rampSec = TIMING.RAMP_DURATION_MS / 1000;
    const strideSec = toneSec + gapSec;
    const startBase = ctx.currentTime + 0.03;

    this.isTransmitting = true;

    packet.forEach((frame, idx) => {
      const startTime = startBase + idx * strideSec;
      const endTime = startTime + toneSec;

      const osc = ctx.createOscillator();
      const envGain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(frame.frequency, startTime);

      // Anti-Click Envelope: 10ms linear attack & release
      envGain.gain.setValueAtTime(0.0001, startTime);
      envGain.gain.linearRampToValueAtTime(cfg.GAIN, startTime + rampSec);
      envGain.gain.setValueAtTime(cfg.GAIN, Math.max(startTime + rampSec, endTime - rampSec));
      envGain.gain.linearRampToValueAtTime(0.0001, endTime);

      osc.connect(envGain);
      envGain.connect(this.masterGain);

      osc.start(startTime);
      osc.stop(endTime + 0.015);

      this.activeOscillators.push({ osc, gain: envGain });

      const delayMs = Math.max(0, (startTime - ctx.currentTime) * 1000);
      const timerId = setTimeout(() => {
        if (this.isTransmitting && typeof onFrame === 'function') {
          onFrame(frame);
        }
      }, delayMs);
      this.activeTimers.push(timerId);
    });

    const totalMs = (packet.length * strideSec + 0.06) * 1000;

    return new Promise((resolve) => {
      const doneTimer = setTimeout(() => {
        this.isTransmitting = false;
        this.activeOscillators = [];
        if (typeof onComplete === 'function') {
          onComplete();
        }
        resolve(true);
      }, totalMs);
      this.activeTimers.push(doneTimer);
    });
  }

  async destroy() {
    this.stopCurrentPacket();
    if (this.audioContext && this.audioContext.state !== 'closed') {
      try {
        await this.audioContext.close();
      } catch {
        // Ignore close errors
      }
    }
    this.audioContext = null;
    this.analyser = null;
    this.masterGain = null;
  }
}

/**
 * 16-FSK Acoustic Receiver (Decoder)
 * Runs entirely in requestAnimationFrame with zero React re-renders per frame.
 */
export class AcousticReceiver {
  constructor(callbacks = {}) {
    this.callbacks = callbacks;
    this.audioContext = null;
    this.analyser = null;
    this.mediaStream = null;
    this.sourceNode = null;
    this.rafId = null;
    this.errorResetTimer = null;

    this.modeId = 'AUDIBLE';
    this.state = DECODER_STATES.IDLE;
    this.freqData = null;

    // Internal decoder tracking (non-React refs)
    this.preambleStartMs = 0;
    this.preambleLastSeenMs = 0;

    this.candidateSymbol = null;
    this.candidateStartMs = 0;
    this.capturedSymbols = [];
    this.lastAcceptedSymbol = null;
    this.lastAcceptedTimeMs = 0;
    this.hadGapSinceLastSymbol = true;
    this.readingStartedAtMs = 0;
    this.peakSnrSamples = [];

    this.lastTelemetryMs = 0;

    // Shared snapshot for 60 FPS canvas visualizer (read via ref)
    this.liveSnapshot = {
      freqData: null,
      sampleRate: 48000,
      fftSize: TIMING.FFT_SIZE,
      modeId: 'AUDIBLE',
      peakFreq: 0,
      peakDb: -100,
      noiseFloorDb: -95,
      snrDb: 0,
      isSignalValid: false,
      detectedSymbol: null,
      state: DECODER_STATES.IDLE,
    };
  }

  setMode(modeId) {
    this.modeId = modeId;
    this.liveSnapshot.modeId = modeId;
    if (this.state === DECODER_STATES.READING) {
      this.resetToListening();
    }
  }

  emitState(nextState, extra = {}) {
    this.state = nextState;
    this.liveSnapshot.state = nextState;
    if (typeof this.callbacks.onStateChange === 'function') {
      this.callbacks.onStateChange(nextState, extra);
    }
  }

  resetToListening() {
    this.preambleStartMs = 0;
    this.preambleLastSeenMs = 0;
    this.candidateSymbol = null;
    this.candidateStartMs = 0;
    this.capturedSymbols = [];
    this.lastAcceptedSymbol = null;
    this.lastAcceptedTimeMs = 0;
    this.hadGapSinceLastSymbol = true;
    this.readingStartedAtMs = 0;
    this.peakSnrSamples = [];
    if (typeof this.callbacks.onSymbolsChange === 'function') {
      this.callbacks.onSymbolsChange([]);
    }
    this.emitState(DECODER_STATES.LISTENING);
  }

  async start(modeId = 'AUDIBLE') {
    await this.stop();
    this.modeId = modeId;
    this.liveSnapshot.modeId = modeId;

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('Browser ini tidak mendukung akses mikrofon (getUserMedia).');
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) {
      throw new Error('Browser ini tidak mendukung Web Audio API.');
    }

    // Request raw audio (disable voice DSP that filters out high/ultrasonic frequencies)
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
      video: false,
    });

    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }

    const source = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = TIMING.FFT_SIZE;
    analyser.smoothingTimeConstant = TIMING.SMOOTHING;

    source.connect(analyser);

    this.mediaStream = stream;
    this.audioContext = ctx;
    this.sourceNode = source;
    this.analyser = analyser;
    this.freqData = new Float32Array(analyser.frequencyBinCount);

    this.liveSnapshot.freqData = this.freqData;
    this.liveSnapshot.sampleRate = ctx.sampleRate;
    this.liveSnapshot.fftSize = analyser.fftSize;

    this.resetToListening();
    this.loop();
  }

  loop = () => {
    if (!this.analyser || !this.audioContext || this.state === DECODER_STATES.IDLE) {
      return;
    }

    const now = performance.now();
    this.analyser.getFloatFrequencyData(this.freqData);

    const cfg = getModeConfig(this.modeId);
    const sampleRate = this.audioContext.sampleRate;
    const fftSize = this.analyser.fftSize;
    const binHz = sampleRate / fftSize;

    const minBin = Math.max(1, Math.floor(cfg.BAND_MIN / binHz));
    const maxBin = Math.min(this.freqData.length - 2, Math.ceil(cfg.BAND_MAX / binHz));

    // Find peak bin & calculate Dynamic Noise Floor across the active band
    let peakBin = minBin;
    let peakDb = -Infinity;
    let sumDb = 0;
    let countBins = 0;

    for (let i = minBin; i <= maxBin; i += 1) {
      const val = this.freqData[i];
      if (!Number.isFinite(val)) continue;
      if (val > peakDb) {
        peakDb = val;
        peakBin = i;
      }
    }

    // Average amplitude in band excluding immediate ±2 bins around peak
    for (let i = minBin; i <= maxBin; i += 1) {
      if (Math.abs(i - peakBin) <= 2) continue;
      const val = this.freqData[i];
      if (!Number.isFinite(val)) continue;
      sumDb += val;
      countBins += 1;
    }

    const noiseFloorDb = countBins > 0 ? sumDb / countBins : -95;
    const safePeakDb = Number.isFinite(peakDb) ? peakDb : -100;
    const snrDb = safePeakDb - noiseFloorDb;

    // Core FFT bin-to-frequency conversion with subtle parabolic peak refinement
    let refinedBin = peakBin;
    if (peakBin > minBin && peakBin < maxBin) {
      const alpha = this.freqData[peakBin - 1];
      const beta = this.freqData[peakBin];
      const gamma = this.freqData[peakBin + 1];
      const denom = alpha - 2 * beta + gamma;
      if (Number.isFinite(denom) && Math.abs(denom) > 1e-6) {
        const delta = 0.5 * ((alpha - gamma) / denom);
        if (Math.abs(delta) <= 0.5) {
          refinedBin = peakBin + delta;
        }
      }
    }
    const peakFreq = refinedBin * (sampleRate / fftSize);

    const isSignalValid =
      snrDb >= TIMING.SNR_THRESHOLD_DB && safePeakDb >= TIMING.MIN_PEAK_DB;

    const match = isSignalValid ? frequencyToSymbol(peakFreq, this.modeId) : null;

    // Update live snapshot (zero React re-renders)
    this.liveSnapshot.peakFreq = peakFreq;
    this.liveSnapshot.peakDb = safePeakDb;
    this.liveSnapshot.noiseFloorDb = noiseFloorDb;
    this.liveSnapshot.snrDb = snrDb;
    this.liveSnapshot.isSignalValid = isSignalValid;
    this.liveSnapshot.detectedSymbol = match ? match.symbol : null;

    // Run Decoder State Machine
    this.stepStateMachine(now, match, snrDb, peakFreq);

    // Throttled telemetry emission (~150ms) for InspectorPanel
    if (now - this.lastTelemetryMs >= TIMING.TELEMETRY_INTERVAL_MS) {
      this.lastTelemetryMs = now;
      if (typeof this.callbacks.onTelemetry === 'function') {
        this.callbacks.onTelemetry({
          decoderState: this.state,
          peakFreq: Math.round(peakFreq),
          peakDb: Math.round(safePeakDb),
          noiseFloorDb: Math.round(noiseFloorDb),
          snrDb: Math.round(snrDb),
          isSignalValid,
          detectedSymbol: match ? match.symbol : null,
          sampleRate,
          fftSize,
          mode: this.modeId,
        });
      }
    }

    this.rafId = requestAnimationFrame(this.loop);
  };

  stepStateMachine(now, match, snrDb, peakFreq) {
    if (
      this.state === DECODER_STATES.SUCCESS ||
      this.state === DECODER_STATES.DEVICE_LOCKED ||
      this.state === DECODER_STATES.CHECKSUM_ERROR ||
      this.state === DECODER_STATES.VALIDATING
    ) {
      return;
    }

    if (this.state === DECODER_STATES.LISTENING) {
      if (match && match.type === 'PREAMBLE') {
        if (this.preambleStartMs === 0) {
          this.preambleStartMs = now;
        }
        this.preambleLastSeenMs = now;

        if (now - this.preambleStartMs >= TIMING.PREAMBLE_HOLD_MS) {
          this.capturedSymbols = [];
          this.candidateSymbol = null;
          this.candidateStartMs = 0;
          this.lastAcceptedSymbol = null;
          this.lastAcceptedTimeMs = 0;
          this.hadGapSinceLastSymbol = true;
          this.readingStartedAtMs = now;
          this.peakSnrSamples = [snrDb];
          if (typeof this.callbacks.onSymbolsChange === 'function') {
            this.callbacks.onSymbolsChange([]);
          }
          this.emitState(DECODER_STATES.READING);
        }
      } else if (this.preambleStartMs > 0 && now - this.preambleLastSeenMs > 45) {
        this.preambleStartMs = 0;
      }
      return;
    }

    if (this.state === DECODER_STATES.READING) {
      // Timeout if transmission cut off mid-packet
      const refTime = this.lastAcceptedTimeMs || this.readingStartedAtMs;
      if (now - refTime > TIMING.READING_TIMEOUT_MS) {
        this.resetToListening();
        return;
      }

      // If silence or non-data tone occurs, note the gap (helps distinguish repeated symbols like AA)
      if (!match || match.type !== 'DATA') {
        if (this.candidateSymbol !== null) {
          this.candidateSymbol = null;
          this.candidateStartMs = 0;
        }
        this.hadGapSinceLastSymbol = true;
        return;
      }

      const sym = match.symbol;
      if (this.candidateSymbol !== sym) {
        this.candidateSymbol = sym;
        this.candidateStartMs = now;
        return;
      }

      // Ensure tone is held briefly (rejects transient spikes/clicks)
      if (now - this.candidateStartMs < TIMING.SYMBOL_HOLD_MS) {
        return;
      }

      const elapsedSinceLast = now - this.lastAcceptedTimeMs;
      const isSameAsLast = sym === this.lastAcceptedSymbol;
      const requiredDebounce = isSameAsLast
        ? this.hadGapSinceLastSymbol
          ? TIMING.SYMBOL_DEBOUNCE_MS
          : TIMING.SAME_SYMBOL_DEBOUNCE_MS
        : TIMING.SYMBOL_DEBOUNCE_MS;

      if (this.capturedSymbols.length === 0 || elapsedSinceLast >= requiredDebounce) {
        this.capturedSymbols = [...this.capturedSymbols, sym];
        this.lastAcceptedSymbol = sym;
        this.lastAcceptedTimeMs = now;
        this.hadGapSinceLastSymbol = false;
        this.peakSnrSamples.push(snrDb);

        if (typeof this.callbacks.onSymbolsChange === 'function') {
          this.callbacks.onSymbolsChange([...this.capturedSymbols]);
        }

        if (this.capturedSymbols.length === 4) {
          const decodedToken = this.capturedSymbols.join('');
          const avgSnr =
            this.peakSnrSamples.reduce((acc, v) => acc + v, 0) /
            Math.max(1, this.peakSnrSamples.length);
          this.handleCompletePacket(decodedToken, avgSnr, peakFreq);
        }
      }
    }
  }

  handleCompletePacket(token, avgSnr, peakFreq) {
    this.emitState(DECODER_STATES.VALIDATING, { token });
    const checksumValid = verifyChecksum(token);

    if (!checksumValid) {
      this.emitState(DECODER_STATES.CHECKSUM_ERROR, {
        token,
        snrDb: Math.round(avgSnr),
        peakFreq: Math.round(peakFreq),
      });
      if (typeof this.callbacks.onChecksumError === 'function') {
        this.callbacks.onChecksumError({
          token,
          snrDb: Math.round(avgSnr),
          mode: this.modeId,
        });
      }
      clearTimeout(this.errorResetTimer);
      this.errorResetTimer = setTimeout(() => {
        if (this.state === DECODER_STATES.CHECKSUM_ERROR) {
          this.resetToListening();
        }
      }, TIMING.CHECKSUM_ERROR_DISPLAY_MS);
      return;
    }

    if (typeof this.callbacks.onValidToken === 'function') {
      const outcome = this.callbacks.onValidToken({
        token,
        checksumValid: true,
        snrDb: Math.round(avgSnr),
        peakFreq: Math.round(peakFreq),
        mode: this.modeId,
      });

      if (outcome === 'DEVICE_LOCKED') {
        this.emitState(DECODER_STATES.DEVICE_LOCKED, { token });
      } else {
        this.emitState(DECODER_STATES.SUCCESS, { token });
      }
    } else {
      this.emitState(DECODER_STATES.SUCCESS, { token });
    }
  }

  async stop() {
    clearTimeout(this.errorResetTimer);
    this.errorResetTimer = null;

    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    if (this.sourceNode) {
      try {
        this.sourceNode.disconnect();
      } catch {
        // Ignore
      }
      this.sourceNode = null;
    }

    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Ignore
        }
      });
      this.mediaStream = null;
    }

    if (this.audioContext && this.audioContext.state !== 'closed') {
      try {
        await this.audioContext.close();
      } catch {
        // Ignore
      }
    }

    this.audioContext = null;
    this.analyser = null;
    this.freqData = null;
    this.liveSnapshot.freqData = null;
    this.liveSnapshot.isSignalValid = false;
    this.liveSnapshot.detectedSymbol = null;
    this.emitState(DECODER_STATES.IDLE);
  }
}
