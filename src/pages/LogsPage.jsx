import React, { useMemo, useState } from 'react';
import {
  ClipboardList,
  Download,
  FileJson,
  RotateCcw,
  Users,
  Radio,
  ShieldCheck,
  CheckCircle2,
  Smartphone,
} from 'lucide-react';
import { exportLogsToCSV, exportLogsToJSON } from '../utils/exportLogs.js';

function formatTimestamp(iso) {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).format(d);
  } catch {
    return iso;
  }
}

export default function LogsPage({ logs = [], onResetDemo }) {
  const [resetFeedback, setResetFeedback] = useState(false);

  const metrics = useMemo(() => {
    const total = logs.length;
    const ultraCount = logs.filter((l) => l.mode === 'ULTRASONIC').length;
    const audibleCount = total - ultraCount;
    const dominantMode =
      total === 0 ? '—' : ultraCount >= audibleCount ? 'ULTRASONIC' : 'AUDIBLE';
    const dominantCount = dominantMode === 'ULTRASONIC' ? ultraCount : audibleCount;
    const validCount = logs.filter((l) => l.checksumValid !== false).length;
    const accuracyPct = total === 0 ? 100 : Math.round((validCount / total) * 100);

    return {
      total,
      ultraCount,
      audibleCount,
      dominantMode,
      dominantCount,
      accuracyPct,
    };
  }, [logs]);

  const handleReset = () => {
    onResetDemo?.();
    setResetFeedback(true);
    setTimeout(() => setResetFeedback(false), 2600);
  };

  return (
    <div className="space-y-6">
      {/* Header & Action Buttons */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
            <ClipboardList className="h-3.5 w-3.5" />
            <span>Dasbor Kehadiran</span>
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-100 sm:text-3xl">
            Log Absensi Terverifikasi
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Seluruh kehadiran yang lolos dekoding 16-FSK, validasi checksum Mod-16, dan Device Lock.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => exportLogsToCSV(logs)}
            className="inline-flex items-center gap-2 rounded-xl border border-[#1F2937] bg-[#111827] px-3.5 py-2.5 text-xs font-semibold text-slate-200 transition-colors hover:border-cyan-500/50 hover:text-cyan-300"
          >
            <Download className="h-4 w-4 text-cyan-400" />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            onClick={() => exportLogsToJSON(logs)}
            className="inline-flex items-center gap-2 rounded-xl border border-[#1F2937] bg-[#111827] px-3.5 py-2.5 text-xs font-semibold text-slate-200 transition-colors hover:border-cyan-500/50 hover:text-cyan-300"
          >
            <FileJson className="h-4 w-4 text-cyan-400" />
            <span>Export JSON</span>
          </button>

          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-2 rounded-xl border border-red-500/35 bg-red-500/10 px-3.5 py-2.5 text-xs font-semibold text-red-300 transition-colors hover:bg-red-500/20"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Reset Data Demo</span>
          </button>
        </div>
      </div>

      {resetFeedback && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>
            Data demo direset &amp; kunci <span className="font-mono-tech">kodesuara_used_tokens</span> dikosongkan. Siap diuji ulang di depan juri!
          </span>
        </div>
      )}

      {/* 3 Top Metric Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#1F2937] bg-[#111827] p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Total Kehadiran
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-cyan-500/10 text-cyan-400">
              <Users className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 font-mono-tech text-3xl font-extrabold text-slate-100">
            {metrics.total}
          </p>
          <p className="mt-1 text-xs text-slate-400">Mahasiswa terverifikasi sesi ini</p>
        </div>

        <div className="rounded-2xl border border-[#1F2937] bg-[#111827] p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Mode Sinyal Terbanyak
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/10 text-amber-400">
              <Radio className="h-4 w-4" />
            </div>
          </div>
          <p
            className={`mt-3 font-mono-tech text-2xl font-extrabold ${
              metrics.dominantMode === 'ULTRASONIC' ? 'text-amber-400' : 'text-cyan-400'
            }`}
          >
            {metrics.dominantMode}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Ultrasonic: {metrics.ultraCount} • Audible: {metrics.audibleCount}
          </p>
        </div>

        <div className="rounded-2xl border border-[#1F2937] bg-[#111827] p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Tingkat Akurasi Checksum
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-400">
              <ShieldCheck className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 font-mono-tech text-3xl font-extrabold text-emerald-400">
            {metrics.accuracyPct}% Valid
          </p>
          <p className="mt-1 text-xs text-slate-400">Paket korup otomatis ditolak dekoder</p>
        </div>
      </div>

      {/* Attendance Table */}
      <div className="overflow-hidden rounded-2xl border border-[#1F2937] bg-[#111827]">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#1F2937] bg-[#0C1322] text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                <th className="px-5 py-3.5">Waktu</th>
                <th className="px-5 py-3.5">Nama &amp; NIM</th>
                <th className="px-5 py-3.5">Device ID</th>
                <th className="px-5 py-3.5">Token (CHK)</th>
                <th className="px-5 py-3.5">Mode</th>
                <th className="px-5 py-3.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1F2937]">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-sm text-slate-500">
                    Belum ada data kehadiran tercatat.
                  </td>
                </tr>
              ) : (
                logs.map((row) => {
                  const tok = String(row.token || '----').toUpperCase();
                  const payload = tok.slice(0, 3);
                  const chk = tok.slice(3, 4);
                  const isUltra = row.mode === 'ULTRASONIC';

                  return (
                    <tr
                      key={row.id}
                      className="transition-colors hover:bg-slate-800/35"
                    >
                      <td className="whitespace-nowrap px-5 py-3.5 font-mono-tech text-xs text-slate-300">
                        {formatTimestamp(row.timestamp)}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="font-semibold text-slate-100">{row.studentName}</div>
                        <div className="font-mono-tech text-xs text-slate-400">{row.nim}</div>
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5">
                        <span className="inline-flex items-center gap-1.5 rounded-md border border-[#1F2937] bg-[#090D16] px-2 py-1 font-mono-tech text-xs text-slate-300">
                          <Smartphone className="h-3 w-3 text-slate-500" />
                          {row.deviceId}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5">
                        <span className="inline-flex items-center rounded-md border border-[#1F2937] bg-[#090D16] px-2.5 py-1 font-mono-tech text-xs font-bold tracking-wider">
                          <span className="text-cyan-400">{payload}</span>
                          <span className="ml-0.5 rounded bg-emerald-500/20 px-1 text-emerald-400">
                            {chk}
                          </span>
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5">
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded-md border px-2 py-0.5 font-mono-tech text-[11px] font-bold ${
                              isUltra
                                ? 'border-amber-500/35 bg-amber-500/10 text-amber-300'
                                : 'border-cyan-500/35 bg-cyan-500/10 text-cyan-300'
                            }`}
                          >
                            {row.mode}
                          </span>
                          {typeof row.snrDb === 'number' && row.snrDb > 0 && (
                            <span className="font-mono-tech text-[11px] text-slate-500">
                              +{row.snrDb} dB
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5">
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-300">
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                          {row.status || 'Terverifikasi'}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
