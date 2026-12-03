import React from 'react';
import { Activity, Radio, ShieldCheck, Cpu, Waves } from 'lucide-react';

function getStateBadgeStyle(state) {
  switch (state) {
    case 'SUCCESS':
      return 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300';
    case 'READING':
    case 'VALIDATING':
    case 'TRANSMITTING':
      return 'border-cyan-500/40 bg-cyan-500/15 text-cyan-300';
    case 'LISTENING':
      return 'border-amber-500/40 bg-amber-500/15 text-amber-300';
    case 'CHECKSUM_ERROR':
    case 'DEVICE_LOCKED':
      return 'border-red-500/40 bg-red-500/15 text-red-300';
    default:
      return 'border-slate-700 bg-slate-800/80 text-slate-300';
  }
}

function getChecksumBadgeStyle(status) {
  switch (status) {
    case 'VALID':
      return 'text-emerald-400';
    case 'CORRUPT':
      return 'text-red-400';
    default:
      return 'text-slate-400';
  }
}

export default function InspectorPanel({ telemetry }) {
  const {
    decoderState = 'IDLE',
    peakFreq = 0,
    peakDb = -100,
    noiseFloorDb = -95,
    snrDb = 0,
    checksumStatus = 'WAITING',
    sampleRate = 48000,
    fftSize = 4096,
    mode = 'AUDIBLE',
    detectedSymbol = null,
  } = telemetry || {};

  const snrPrefix = snrDb >= 0 ? `+${snrDb}` : `${snrDb}`;

  return (
    <section
      aria-label="Signal Inspector Telemetry"
      className="border-b border-cyan-500/20 bg-[#0C1322]"
    >
      <div className="mx-auto max-w-6xl px-4 py-3 sm:px-6">
        <div className="mb-2.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-2 w-2 rounded-full bg-cyan-400 shadow-[0_0_8px_#06B6D4]" />
            <span className="font-mono-tech text-[11px] font-bold uppercase tracking-widest text-cyan-400">
              Signal Inspector — Live Telemetry (Throttled 150ms)
            </span>
          </div>
          <span className="font-mono-tech text-[11px] text-slate-400">
            BAND: <strong className={mode === 'ULTRASONIC' ? 'text-amber-400' : 'text-cyan-400'}>{mode}</strong>
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          {/* 1. Decoder State */}
          <div className="rounded-lg border border-[#1F2937] bg-[#111827] px-3 py-2.5">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
              <Activity className="h-3.5 w-3.5 text-cyan-400" />
              <span>Decoder State</span>
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-2">
              <span
                className={`inline-flex rounded border px-2 py-0.5 font-mono-tech text-xs font-bold ${getStateBadgeStyle(
                  decoderState
                )}`}
              >
                {decoderState}
              </span>
              {detectedSymbol && (
                <span className="font-mono-tech text-[11px] text-slate-400">
                  SYM: <strong className="text-slate-100">{detectedSymbol}</strong>
                </span>
              )}
            </div>
          </div>

          {/* 2. Peak Frequency */}
          <div className="rounded-lg border border-[#1F2937] bg-[#111827] px-3 py-2.5">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
              <Waves className="h-3.5 w-3.5 text-cyan-400" />
              <span>Peak Frequency</span>
            </div>
            <p className="mt-1.5 font-mono-tech text-sm font-bold text-slate-100">
              {peakFreq > 0 ? `${peakFreq} Hz` : '— Hz'}
            </p>
          </div>

          {/* 3. Signal vs Noise Floor */}
          <div className="rounded-lg border border-[#1F2937] bg-[#111827] px-3 py-2.5">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
              <Radio className="h-3.5 w-3.5 text-amber-400" />
              <span>Signal vs Noise Floor</span>
            </div>
            <p className="mt-1.5 font-mono-tech text-xs font-semibold text-slate-100">
              <span>{peakDb} dB</span>{' '}
              <span className="text-slate-400">
                (Floor: {noiseFloorDb} dB,{' '}
                <span className={snrDb >= 15 ? 'text-emerald-400' : 'text-slate-300'}>
                  SNR: {snrPrefix} dB
                </span>
                )
              </span>
            </p>
          </div>

          {/* 4. Checksum Status */}
          <div className="rounded-lg border border-[#1F2937] bg-[#111827] px-3 py-2.5">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
              <span>Checksum Status</span>
            </div>
            <p className={`mt-1.5 font-mono-tech text-sm font-bold ${getChecksumBadgeStyle(checksumStatus)}`}>
              {checksumStatus}
            </p>
          </div>

          {/* 5. Audio Engine */}
          <div className="rounded-lg border border-[#1F2937] bg-[#111827] px-3 py-2.5">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
              <Cpu className="h-3.5 w-3.5 text-slate-400" />
              <span>Audio Engine</span>
            </div>
            <p className="mt-1.5 font-mono-tech text-xs font-semibold text-slate-200">
              {sampleRate} Hz <span className="text-slate-500">|</span> FFT {fftSize}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
