import React from 'react';
import { Radio, Mic, ClipboardList, Activity, AudioWaveform } from 'lucide-react';

const NAV_ITEMS = [
  { id: 'broadcast', path: '/broadcast', label: 'Pemancar', sublabel: 'Dosen', icon: Radio },
  { id: 'receive', path: '/receive', label: 'Penerima', sublabel: 'Mahasiswa', icon: Mic },
  { id: 'logs', path: '/logs', label: 'Kehadiran', sublabel: 'Log', icon: ClipboardList },
];

export default function Navbar({
  activeTab,
  onTabChange,
  inspectorOpen,
  onToggleInspector,
  logsCount = 0,
}) {
  return (
    <header className="sticky top-0 z-40 border-b border-[#1F2937] bg-[#090D16]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        {/* Brand */}
        <button
          type="button"
          onClick={() => onTabChange('broadcast')}
          className="group flex items-center gap-2.5 text-left focus:outline-none"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-cyan-500/30 bg-cyan-500/10 text-cyan-400 shadow-[0_0_20px_rgba(6,182,212,0.18)] transition-colors group-hover:border-cyan-400/50">
            <AudioWaveform className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono-tech text-sm font-bold tracking-wider text-slate-100 sm:text-base">
                KODE-SUARA
              </span>
              <span className="hidden rounded border border-cyan-500/30 bg-cyan-500/10 px-1.5 py-0.5 font-mono-tech text-[10px] font-semibold uppercase tracking-widest text-cyan-400 sm:inline-block">
                16-FSK
              </span>
            </div>
            <p className="hidden text-[11px] text-slate-400 sm:block">
              Acoustic Anti-Titip Attendance Modem
            </p>
          </div>
        </button>

        {/* Center Navigation Tabs */}
        <nav
          aria-label="Navigasi Utama"
          className="order-3 flex w-full items-center justify-between gap-1 rounded-xl border border-[#1F2937] bg-[#111827] p-1 sm:order-2 sm:w-auto sm:justify-start"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={`flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-all sm:flex-initial sm:px-4 sm:text-sm ${
                  isActive
                    ? 'bg-cyan-500/15 text-cyan-300 shadow-[inset_0_0_0_1px_rgba(6,182,212,0.35)]'
                    : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-200'
                }`}
              >
                <Icon className={`h-4 w-4 ${isActive ? 'text-cyan-400' : 'text-slate-500'}`} />
                <span>{item.label}</span>
                {item.id === 'logs' && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 font-mono-tech text-[10px] font-bold ${
                      isActive
                        ? 'bg-cyan-500/25 text-cyan-200'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {logsCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Signal Inspector Toggle Switch */}
        <div className="order-2 flex items-center sm:order-3">
          <button
            type="button"
            role="switch"
            aria-checked={inspectorOpen}
            onClick={onToggleInspector}
            className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 text-xs font-medium transition-all ${
              inspectorOpen
                ? 'border-cyan-500/40 bg-cyan-500/10 text-cyan-300 shadow-[0_0_16px_rgba(6,182,212,0.15)]'
                : 'border-[#1F2937] bg-[#111827] text-slate-400 hover:border-slate-700 hover:text-slate-200'
            }`}
          >
            <Activity className={`h-4 w-4 ${inspectorOpen ? 'text-cyan-400' : 'text-slate-500'}`} />
            <span className="hidden md:inline">Signal Inspector</span>
            <span className="md:hidden">Inspector</span>
            <span
              className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors ${
                inspectorOpen ? 'bg-cyan-500' : 'bg-slate-700'
              }`}
            >
              <span
                className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${
                  inspectorOpen ? 'translate-x-3.5' : 'translate-x-0.5'
                }`}
              />
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
