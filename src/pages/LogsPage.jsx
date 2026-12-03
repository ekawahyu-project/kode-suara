import React, { useMemo, useState } from 'react';
import {
  DownloadIcon,
  RefreshIcon,
  CheckCircleIcon,
  DeviceIcon,
  MicIcon,
} from '../components/Icons.jsx';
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

export default function LogsPage({
  logs = [],
  onResetDemo,
  onClearAll,
  onNavigateReceive,
}) {
  const [statusNotice, setStatusNotice] = useState('');

  const metrics = useMemo(() => {
    const total = logs.length;
    const demoCount = logs.filter((l) => l.isDemoSeed).length;
    const realCount = total - demoCount;
    const ultraCount = logs.filter((l) => l.mode === 'ULTRASONIC').length;
    const audibleCount = total - ultraCount;
    const dominantMode =
      total === 0 ? 'Belum ada' : ultraCount >= audibleCount ? 'ULTRASONIC' : 'AUDIBLE';
    const validCount = logs.filter((l) => l.checksumValid !== false).length;
    const accuracyPct = total === 0 ? null : Math.round((validCount / total) * 100);

    return {
      total,
      demoCount,
      realCount,
      ultraCount,
      audibleCount,
      dominantMode,
      accuracyPct,
    };
  }, [logs]);

  const showNotice = (msg) => {
    setStatusNotice(msg);
    setTimeout(() => setStatusNotice(''), 3200);
  };

  const handleReset = () => {
    onResetDemo?.();
    showNotice('Data demo dimuat ulang dan kodesuara_used_tokens dikosongkan.');
  };

  const handleClear = () => {
    onClearAll?.();
    showNotice('Seluruh catatan log dan kunci token perangkat telah dikosongkan.');
  };

  return (
    <div className="space-y-6">
      {/* Header & Action Bar */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-xl">
          <h1 className="page-title font-extrabold text-[#1C2128]">
            Log Kehadiran Sesi
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-[#4A515B] sm:text-base">
            Catatan kehadiran yang lolos dekode 16-FSK, validasi checksum Mod-16, dan pemeriksaan Device Lock.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={logs.length === 0}
            onClick={() => exportLogsToCSV(logs)}
            className="clay-key inline-flex min-h-[44px] items-center gap-2 px-3.5 py-2 text-xs font-bold disabled:opacity-50"
          >
            <DownloadIcon className="h-4 w-4 text-[#A33015]" />
            <span>Unduh CSV</span>
          </button>

          <button
            type="button"
            disabled={logs.length === 0}
            onClick={() => exportLogsToJSON(logs)}
            className="clay-key inline-flex min-h-[44px] items-center gap-2 px-3.5 py-2 text-xs font-bold disabled:opacity-50"
          >
            <DownloadIcon className="h-4 w-4 text-[#1C2128]" />
            <span>Unduh JSON</span>
          </button>

          <button
            type="button"
            onClick={handleReset}
            className="clay-key inline-flex min-h-[44px] items-center gap-2 px-3.5 py-2 text-xs font-bold text-[#1C2128]"
          >
            <RefreshIcon className="h-4 w-4 text-[#4A515B]" />
            <span>Reset Demo</span>
          </button>

          {logs.length > 0 && (
            <button
              type="button"
              onClick={handleClear}
              className="clay-key min-h-[44px] border-[#B42318] px-3.5 py-2 text-xs font-bold text-[#B42318]"
            >
              Kosongkan
            </button>
          )}
        </div>
      </div>

      {statusNotice && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-[14px] border border-[#176843]/40 bg-[#E3F1E9] px-4 py-3 text-xs font-semibold text-[#176843]"
        >
          <CheckCircleIcon className="h-4 w-4 shrink-0" />
          <span>{statusNotice}</span>
        </div>
      )}

      {/* Unified Recessed Summary Strip (avoids 3-equal-card dashboard template) */}
      <section aria-label="Ringkasan sesi" className="clay-well p-4 sm:p-5">
        <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3 sm:divide-x sm:divide-[#70685B]/25">
          <div className="sm:pr-4">
            <dt className="text-xs font-semibold text-[#4A515B]">Total Tercatat</dt>
            <dd className="mt-1 flex items-baseline gap-2">
              <span className="font-mono-tech text-2xl font-bold text-[#1C2128]">
                {metrics.total}
              </span>
              <span className="text-xs text-[#4A515B]">
                ({metrics.realCount} sesi ini, {metrics.demoCount} contoh demo)
              </span>
            </dd>
          </div>

          <div className="sm:px-4">
            <dt className="text-xs font-semibold text-[#4A515B]">Mode Terbanyak</dt>
            <dd className="mt-1 flex items-baseline gap-2">
              <span
                className={`font-mono-tech text-xl font-bold ${
                  metrics.dominantMode === 'ULTRASONIC' ? 'text-[#854D0E]' : 'text-[#A33015]'
                }`}
              >
                {metrics.dominantMode}
              </span>
              <span className="text-xs text-[#4A515B]">
                ({metrics.ultraCount} Ultra, {metrics.audibleCount} Audible)
              </span>
            </dd>
          </div>

          <div className="sm:pl-4">
            <dt className="text-xs font-semibold text-[#4A515B]">Akurasi Checksum</dt>
            <dd className="mt-1 flex items-baseline gap-2">
              <span className="font-mono-tech text-2xl font-bold text-[#176843]">
                {metrics.accuracyPct === null ? 'Belum diuji' : `${metrics.accuracyPct}%`}
              </span>
              {metrics.accuracyPct !== null && (
                <span className="text-xs text-[#4A515B]">paket korup ditolak otomatis</span>
              )}
            </dd>
          </div>
        </dl>
      </section>

      {/* Ledger Container */}
      <section aria-label="Daftar kehadiran" className="clay-surface overflow-hidden">
        {logs.length === 0 ? (
          /* Honest, actionable Empty State (R-27) */
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <h2 className="font-display text-lg font-bold text-[#1C2128]">
              Belum ada kehadiran tercatat
            </h2>
            <p className="mt-1.5 max-w-md text-sm text-[#4A515B]">
              Pindai sinyal suara dari halaman Penerima untuk mencatat kehadiran baru, atau muat 2 data contoh demo untuk pengujian cepat.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={onNavigateReceive}
                className="clay-key-accent inline-flex min-h-[44px] items-center gap-2 px-4 py-2.5 text-sm font-bold"
              >
                <MicIcon className="h-4 w-4" />
                <span>Buka Halaman Penerima</span>
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="clay-key min-h-[44px] px-4 py-2.5 text-sm font-bold"
              >
                Muat 2 Contoh Demo
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Mobile Card Stack (< md) prevents horizontal scroll overflow */}
            <div className="divide-y divide-[#70685B]/20 p-4 md:hidden">
              {logs.map((row) => {
                const tok = String(row.token || '----').toUpperCase();
                const payload = tok.slice(0, 3);
                const chk = tok.slice(3, 4);
                const isUltra = row.mode === 'ULTRASONIC';

                return (
                  <article key={`m-${row.id}`} className="space-y-2.5 py-4 first:pt-1 last:pb-1">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-display text-base font-bold text-[#1C2128]">
                          {row.studentName}
                        </div>
                        <div className="font-mono-tech text-xs text-[#4A515B]">{row.nim}</div>
                      </div>
                      <span
                        className={`rounded-[8px] px-2.5 py-1 text-xs font-bold ${
                          row.isDemoSeed
                            ? 'bg-[#DFD9CC] text-[#4A515B]'
                            : 'bg-[#E3F1E9] text-[#176843]'
                        }`}
                      >
                        {row.status || 'Terverifikasi'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="rounded-[8px] bg-[#DFD9CC] px-2 py-1 font-mono-tech font-bold text-[#1C2128]">
                        {payload}
                        <span className="ml-0.5 rounded bg-[#176843] px-1 text-white">{chk}</span>
                      </span>
                      <span
                        className={`rounded-[8px] px-2 py-1 font-mono-tech font-bold ${
                          isUltra
                            ? 'bg-[#F6E9D2] text-[#854D0E]'
                            : 'bg-[#FAE7E2] text-[#A33015]'
                        }`}
                      >
                        {row.mode}
                        {typeof row.snrDb === 'number' && row.snrDb > 0 ? ` +${row.snrDb}dB` : ''}
                      </span>
                      <span className="font-mono-tech text-[#4A515B]">{row.deviceId}</span>
                    </div>

                    <div className="font-mono-tech text-xs text-[#4A515B]">
                      {formatTimestamp(row.timestamp)}
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Desktop & Tablet Table (>= md) */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#70685B]/25 bg-[#EAE6DC] text-xs font-bold text-[#4A515B]">
                    <th className="px-5 py-3.5">Waktu</th>
                    <th className="px-5 py-3.5">Mahasiswa</th>
                    <th className="px-5 py-3.5">Device ID</th>
                    <th className="px-5 py-3.5">Token (CHK)</th>
                    <th className="px-5 py-3.5">Mode dan SNR</th>
                    <th className="px-5 py-3.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#70685B]/20">
                  {logs.map((row) => {
                    const tok = String(row.token || '----').toUpperCase();
                    const payload = tok.slice(0, 3);
                    const chk = tok.slice(3, 4);
                    const isUltra = row.mode === 'ULTRASONIC';

                    return (
                      <tr key={row.id} className="transition-colors hover:bg-[#EAE6DC]/45">
                        <td className="whitespace-nowrap px-5 py-3.5 font-mono-tech text-xs text-[#4A515B]">
                          {formatTimestamp(row.timestamp)}
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="font-semibold text-[#1C2128]">{row.studentName}</div>
                          <div className="font-mono-tech text-xs text-[#4A515B]">{row.nim}</div>
                        </td>
                        <td className="whitespace-nowrap px-5 py-3.5">
                          <span className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#EAE6DC] px-2.5 py-1 font-mono-tech text-xs font-semibold text-[#1C2128]">
                            <DeviceIcon className="h-3.5 w-3.5 text-[#4A515B]" />
                            {row.deviceId}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-5 py-3.5">
                          <span className="inline-flex items-center rounded-[8px] bg-[#DFD9CC] px-2.5 py-1 font-mono-tech text-xs font-bold tracking-wider text-[#1C2128]">
                            <span>{payload}</span>
                            <span className="ml-1 rounded-[5px] bg-[#176843] px-1.5 text-white">
                              {chk}
                            </span>
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-5 py-3.5">
                          <div className="flex items-center gap-2">
                            <span
                              className={`rounded-[8px] px-2 py-0.5 font-mono-tech text-xs font-bold ${
                                isUltra
                                  ? 'bg-[#F6E9D2] text-[#854D0E]'
                                  : 'bg-[#FAE7E2] text-[#A33015]'
                              }`}
                            >
                              {row.mode}
                            </span>
                            {typeof row.snrDb === 'number' && row.snrDb > 0 && (
                              <span className="font-mono-tech text-xs text-[#4A515B]">
                                +{row.snrDb} dB
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-5 py-3.5">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-[8px] px-2.5 py-1 text-xs font-bold ${
                              row.isDemoSeed
                                ? 'bg-[#DFD9CC] text-[#4A515B]'
                                : 'bg-[#E3F1E9] text-[#176843]'
                            }`}
                          >
                            {!row.isDemoSeed && (
                              <CheckCircleIcon className="h-3.5 w-3.5 text-[#176843]" />
                            )}
                            {row.status || 'Terverifikasi'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
