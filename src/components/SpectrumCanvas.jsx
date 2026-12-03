import React, { useEffect, useRef } from 'react';
import { getModeConfig, TIMING } from '../utils/acousticModem.js';

/**
 * High-DPI 60 FPS Audio Visualizer rendered purely in Canvas via refs
 * to avoid 60 FPS React re-renders.
 *
 * - variant="waveform": live time-domain oscilloscope for BroadcastPage
 * - variant="spectrum": live FFT frequency spectrum + Dynamic Noise Floor for ReceivePage
 */
export default function SpectrumCanvas({
  variant = 'spectrum',
  mode = 'AUDIBLE',
  active = false,
  transmitterRef = null,
  receiverRef = null,
  activeFrame = null,
  height = 200,
}) {
  const canvasRef = useRef(null);
  const propsRef = useRef({ variant, mode, active, activeFrame });

  propsRef.current = { variant, mode, active, activeFrame };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    let rafId = null;
    let timeDataBuffer = null;

    const resizeCanvas = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = parent.getBoundingClientRect();
      const targetW = Math.max(280, Math.floor(rect.width));
      const targetH = height;

      if (canvas.width !== Math.floor(targetW * dpr) || canvas.height !== Math.floor(targetH * dpr)) {
        canvas.width = Math.floor(targetW * dpr);
        canvas.height = Math.floor(targetH * dpr);
        canvas.style.width = `${targetW}px`;
        canvas.style.height = `${targetH}px`;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resizeCanvas();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resizeCanvas) : null;
    if (ro && canvas.parentElement) {
      ro.observe(canvas.parentElement);
    }

    const drawGrid = (w, h) => {
      ctx.fillStyle = '#090D16';
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = 'rgba(31, 41, 55, 0.7)';
      ctx.lineWidth = 1;

      const hLines = 4;
      for (let i = 1; i < hLines; i += 1) {
        const y = Math.round((h / hLines) * i) + 0.5;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      const vLines = 8;
      for (let i = 1; i < vLines; i += 1) {
        const x = Math.round((w / vLines) * i) + 0.5;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
    };

    const renderWaveform = (w, h, currentMode, isActive, frameInfo) => {
      drawGrid(w, h);
      const isUltrasonic = currentMode === 'ULTRASONIC';
      const accent = isUltrasonic ? '#F59E0B' : '#06B6D4';
      const glow = isUltrasonic ? 'rgba(245, 158, 11, 0.35)' : 'rgba(6, 182, 212, 0.35)';
      const midY = h / 2;

      const analyser = transmitterRef?.current?.getAnalyser?.();

      if (analyser && isActive) {
        if (!timeDataBuffer || timeDataBuffer.length !== analyser.fftSize) {
          timeDataBuffer = new Float32Array(analyser.fftSize);
        }
        analyser.getFloatTimeDomainData(timeDataBuffer);

        // Draw subtle filled envelope + sharp sine line
        ctx.save();
        ctx.shadowColor = glow;
        ctx.shadowBlur = 12;
        ctx.strokeStyle = accent;
        ctx.lineWidth = 2.2;
        ctx.beginPath();

        // Zoom in slightly on high frequencies so individual wave cycles are visibly crisp
        const samplesToShow = isUltrasonic ? 128 : 320;
        const step = w / (samplesToShow - 1);
        for (let i = 0; i < samplesToShow; i += 1) {
          const sample = timeDataBuffer[i] || 0;
          const x = i * step;
          const y = midY - sample * (h * 0.42);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.restore();
      } else {
        // Idle standby carrier baseline
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(0, midY);
        ctx.lineTo(w, midY);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = '#64748B';
        ctx.font = '500 11px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText('STANDBY — KLIK "PANCARKAN SINYAL"', w / 2, midY - 12, Math.max(120, w - 24));
      }

      // Corner telemetry overlay
      ctx.textAlign = 'left';
      ctx.font = '600 11px "JetBrains Mono", monospace';
      ctx.fillStyle = isActive ? accent : '#64748B';
      const label = isActive && frameInfo
        ? `TX ACTIVE • ${frameInfo.symbol} (${frameInfo.frequency} Hz)`
        : `MODULATOR ${currentMode} • ${getModeConfig(currentMode).rangeLabel}`;
      ctx.fillText(label, 12, 20);
    };

    const renderSpectrum = (w, h, currentMode, isActive) => {
      drawGrid(w, h);
      const cfg = getModeConfig(currentMode);
      const isUltrasonic = currentMode === 'ULTRASONIC';
      const accent = isUltrasonic ? '#F59E0B' : '#06B6D4';

      const padTop = 26;
      const padBottom = 26;
      const plotH = h - padTop - padBottom;

      const snapshot = receiverRef?.current?.liveSnapshot;
      const freqData = snapshot?.freqData;

      const dbMin = -100;
      const dbMax = -10;
      const dbToY = (db) => {
        const clamped = Math.max(dbMin, Math.min(dbMax, db));
        const ratio = (clamped - dbMin) / (dbMax - dbMin);
        return padTop + plotH * (1 - ratio);
      };

      if (isActive && freqData && snapshot.sampleRate) {
        const binHz = snapshot.sampleRate / snapshot.fftSize;
        const minBin = Math.max(1, Math.floor(cfg.BAND_MIN / binHz));
        const maxBin = Math.min(freqData.length - 1, Math.ceil(cfg.BAND_MAX / binHz));
        const totalBins = Math.max(1, maxBin - minBin + 1);

        // Downsample to crisp bars (~72 bars)
        const barCount = Math.min(totalBins, Math.max(48, Math.floor(w / 7)));
        const binsPerBar = totalBins / barCount;
        const barWidth = w / barCount;

        for (let b = 0; b < barCount; b += 1) {
          const startIdx = Math.floor(minBin + b * binsPerBar);
          const endIdx = Math.max(startIdx, Math.floor(minBin + (b + 1) * binsPerBar) - 1);
          let localMax = -110;
          for (let k = startIdx; k <= endIdx; k += 1) {
            if (freqData[k] > localMax) localMax = freqData[k];
          }

          const barFreq = ((startIdx + endIdx) / 2) * binHz;
          const isPeakBar =
            snapshot.isSignalValid && Math.abs(barFreq - snapshot.peakFreq) <= TIMING.FREQ_TOLERANCE_HZ;

          const y = dbToY(localMax);
          const barH = Math.max(2, padTop + plotH - y);
          const x = b * barWidth;

          if (isPeakBar) {
            ctx.fillStyle = '#10B981';
          } else if (localMax >= snapshot.noiseFloorDb + TIMING.SNR_THRESHOLD_DB) {
            ctx.fillStyle = accent;
          } else {
            ctx.fillStyle = isUltrasonic ? 'rgba(245, 158, 11, 0.35)' : 'rgba(6, 182, 212, 0.35)';
          }

          ctx.fillRect(x + 1, y, Math.max(2, barWidth - 2), barH);
        }

        // Dynamic Noise Floor line
        const floorY = dbToY(snapshot.noiseFloorDb);
        ctx.save();
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.75)';
        ctx.lineWidth = 1.2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(0, floorY);
        ctx.lineTo(w, floorY);
        ctx.stroke();

        // +15 dB Threshold line
        const threshDb = Math.max(TIMING.MIN_PEAK_DB, snapshot.noiseFloorDb + TIMING.SNR_THRESHOLD_DB);
        const threshY = dbToY(threshDb);
        ctx.strokeStyle = 'rgba(16, 185, 129, 0.75)';
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(0, threshY);
        ctx.lineTo(w, threshY);
        ctx.stroke();
        ctx.restore();

        // Labels for Noise Floor & +15 dB Threshold
        ctx.font = '500 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'right';
        ctx.fillStyle = '#94A3B8';
        ctx.fillText(`NOISE FLOOR ${Math.round(snapshot.noiseFloorDb)} dB`, w - 10, Math.min(h - padBottom - 4, floorY - 4));
        ctx.fillStyle = '#10B981';
        ctx.fillText(`THRESHOLD (+15dB) ${Math.round(threshDb)} dB`, w - 10, Math.max(padTop + 10, threshY - 4));

        // Peak indicator marker
        if (snapshot.isSignalValid && snapshot.peakFreq >= cfg.BAND_MIN && snapshot.peakFreq <= cfg.BAND_MAX) {
          const px = ((snapshot.peakFreq - cfg.BAND_MIN) / (cfg.BAND_MAX - cfg.BAND_MIN)) * w;
          const py = dbToY(snapshot.peakDb);

          ctx.fillStyle = '#10B981';
          ctx.beginPath();
          ctx.arc(px, py, 4.5, 0, Math.PI * 2);
          ctx.fill();

          const tag = snapshot.detectedSymbol
            ? `${Math.round(snapshot.peakFreq)} Hz [${snapshot.detectedSymbol}]`
            : `${Math.round(snapshot.peakFreq)} Hz`;
          ctx.font = '700 11px "JetBrains Mono", monospace';
          ctx.textAlign = px > w - 130 ? 'right' : 'left';
          ctx.fillText(tag, px > w - 130 ? px - 8 : px + 8, Math.max(padTop + 12, py - 8));
        }
      } else {
        ctx.fillStyle = '#64748B';
        ctx.font = '500 11px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText('MIKROFON NONAKTIF — KLIK "MULAI DENGARKAN SINYAL"', w / 2, h / 2, Math.max(120, w - 24));
      }

      // Top-left header label
      ctx.textAlign = 'left';
      ctx.font = '600 11px "JetBrains Mono", monospace';
      ctx.fillStyle = isActive ? accent : '#64748B';
      ctx.fillText(`FFT SPECTRUM • ${cfg.BAND_MIN}–${cfg.BAND_MAX} Hz (${currentMode})`, 12, 17);

      // Bottom frequency axis ticks
      ctx.fillStyle = '#64748B';
      ctx.font = '500 10px "JetBrains Mono", monospace';
      const ticks = 5;
      for (let i = 0; i <= ticks; i += 1) {
        const frac = i / ticks;
        const hz = Math.round(cfg.BAND_MIN + frac * (cfg.BAND_MAX - cfg.BAND_MIN));
        const tx = frac * w;
        ctx.textAlign = i === 0 ? 'left' : i === ticks ? 'right' : 'center';
        ctx.fillText(`${(hz / 1000).toFixed(2)}k`, i === 0 ? 8 : i === ticks ? w - 8 : tx, h - 8);
      }
    };

    const draw = () => {
      const { variant: v, mode: m, active: a, activeFrame: af } = propsRef.current;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.width / dpr;
      const h = canvas.height / dpr;

      if (v === 'waveform') {
        renderWaveform(w, h, m, a, af);
      } else {
        renderSpectrum(w, h, m, a);
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      if (ro) ro.disconnect();
    };
  }, [height, transmitterRef, receiverRef]);

  return (
    <div className="relative w-full overflow-hidden rounded-xl border border-[#1F2937] bg-[#090D16]">
      <canvas ref={canvasRef} className="block w-full" />
    </div>
  );
}
