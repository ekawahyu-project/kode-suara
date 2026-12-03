import React from 'react';

function getStateTone(state) {
  switch (state) {
    case 'SUCCESS':
      return 'bg-[#E3F1E9] text-[#176843] border-[#176843]/40';
    case 'READING':
    case 'VALIDATING':
    case 'TRANSMITTING':
      return 'bg-[#FAE7E2] text-[#A33015] border-[#A33015]/40';
    case 'LISTENING':
      return 'bg-[#F6E9D2] text-[#854D0E] border-[#854D0E]/40';
    case 'CHECKSUM_ERROR':
    case 'DEVICE_LOCKED':
      return 'bg-[#F9E4E2] text-[#B42318] border-[#B42318]/40';
    default:
      return 'bg-[#F6F3EC] text-[#1C2128] border-[#70685B]/45';
  }
}

function getChecksumColor(status) {
  if (status === 'VALID') return 'text-[#176843]';
  if (status === 'CORRUPT') return 'text-[#B42318]';
  return 'text-[#4A515B]';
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
      aria-label="Telemetri Signal Inspector"
      className="border-b border-[#70685B]/25 bg-[#DFD9CC]"
    >
      <div className="mx-auto max-w-6xl px-4 py-3.5 sm:px-6">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-[#1C2128]">
            Telemetri Signal Inspector (pembaruan tiap 150 ms)
          </span>
          <span className="font-mono-tech text-[#4A515B]">
            Pita aktif:{' '}
            <strong className={mode === 'ULTRASONIC' ? 'text-[#854D0E]' : 'text-[#A33015]'}>
              {mode}
            </strong>
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          <div className="rounded-[14px] border border-[#70685B]/25 bg-[#F6F3EC] px-3.5 py-2.5 shadow-[inset_0_2px_2px_rgba(255,255,255,0.85),0_2px_6px_rgba(52,44,32,0.08)]">
            <div className="text-xs font-medium text-[#4A515B]">Status Dekoder</div>
            <div className="mt-1.5 flex items-center justify-between gap-2">
              <span
                className={`inline-flex rounded-[8px] border px-2 py-0.5 font-mono-tech text-xs font-bold ${getStateTone(
                  decoderState
                )}`}
              >
                {decoderState}
              </span>
              {detectedSymbol && (
                <span className="font-mono-tech text-xs font-semibold text-[#1C2128]">
                  Simbol {detectedSymbol}
                </span>
              )}
            </div>
          </div>

          <div className="rounded-[14px] border border-[#70685B]/25 bg-[#F6F3EC] px-3.5 py-2.5 shadow-[inset_0_2px_2px_rgba(255,255,255,0.85),0_2px_6px_rgba(52,44,32,0.08)]">
            <div className="text-xs font-medium text-[#4A515B]">Frekuensi Puncak</div>
            <p className="mt-1.5 font-mono-tech text-sm font-bold text-[#1C2128]">
              {peakFreq > 0 ? `${peakFreq} Hz` : '0 Hz (diam)'}
            </p>
          </div>

          <div className="rounded-[14px] border border-[#70685B]/25 bg-[#F6F3EC] px-3.5 py-2.5 shadow-[inset_0_2px_2px_rgba(255,255,255,0.85),0_2px_6px_rgba(52,44,32,0.08)]">
            <div className="text-xs font-medium text-[#4A515B]">Sinyal vs Noise Floor</div>
            <p className="mt-1.5 font-mono-tech text-xs font-semibold text-[#1C2128]">
              {peakDb} dB{' '}
              <span className="text-[#4A515B]">
                (Floor {noiseFloorDb} dB,{' '}
                <strong className={snrDb >= 15 ? 'text-[#176843]' : 'text-[#1C2128]'}>
                  SNR {snrPrefix} dB
                </strong>
                )
              </span>
            </p>
          </div>

          <div className="rounded-[14px] border border-[#70685B]/25 bg-[#F6F3EC] px-3.5 py-2.5 shadow-[inset_0_2px_2px_rgba(255,255,255,0.85),0_2px_6px_rgba(52,44,32,0.08)]">
            <div className="text-xs font-medium text-[#4A515B]">Status Checksum</div>
            <p className={`mt-1.5 font-mono-tech text-sm font-bold ${getChecksumColor(checksumStatus)}`}>
              {checksumStatus}
            </p>
          </div>

          <div className="rounded-[14px] border border-[#70685B]/25 bg-[#F6F3EC] px-3.5 py-2.5 shadow-[inset_0_2px_2px_rgba(255,255,255,0.85),0_2px_6px_rgba(52,44,32,0.08)]">
            <div className="text-xs font-medium text-[#4A515B]">Mesin Audio</div>
            <p className="mt-1.5 font-mono-tech text-xs font-semibold text-[#1C2128]">
              {sampleRate} Hz, FFT {fftSize}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
