import React from 'react';
import {
  WaveMark,
  BroadcastIcon,
  MicIcon,
  LedgerIcon,
  InspectorIcon,
} from './Icons.jsx';

const NAV_ITEMS = [
  { id: 'broadcast', path: '/broadcast', label: 'Pemancar', roleHint: 'Dosen', icon: BroadcastIcon },
  { id: 'receive', path: '/receive', label: 'Penerima', roleHint: 'Mahasiswa', icon: MicIcon },
  { id: 'logs', path: '/logs', label: 'Kehadiran', roleHint: 'Log', icon: LedgerIcon },
];

export default function Navbar({
  activeTab,
  onTabChange,
  inspectorOpen,
  onToggleInspector,
  logsCount = 0,
}) {
  return (
    <>
      <a href="#main-content" className="skip-link">
        Lompat ke konten utama
      </a>

      <header className="sticky top-0 z-40 border-b border-[#70685B]/25 bg-[#EAE6DC]">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          {/* Brand mark */}
          <a
            href="/broadcast"
            onClick={(e) => {
              e.preventDefault();
              onTabChange('broadcast');
            }}
            className="flex min-h-[44px] items-center gap-3 rounded-xl pr-2"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[#A33015] text-white shadow-[inset_0_2px_2px_rgba(255,190,170,0.42),inset_0_-3px_5px_rgba(68,16,5,0.45),0_4px_10px_-2px_rgba(110,30,12,0.35)]">
              <WaveMark className="h-5 w-5" />
            </span>
            <span className="flex flex-col">
              <span className="font-display text-base font-extrabold tracking-tight text-[#1C2128] sm:text-lg">
                KODE-SUARA
              </span>
              <span className="hidden text-xs font-medium text-[#4A515B] md:block">
                Modem absensi akustik 16-FSK
              </span>
            </span>
          </a>

          {/* Desktop & tablet navigation tray */}
          <nav
            aria-label="Navigasi utama"
            className="clay-well hidden items-center gap-1.5 p-1.5 sm:flex"
          >
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <a
                  key={item.id}
                  href={item.path}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={(e) => {
                    e.preventDefault();
                    onTabChange(item.id);
                  }}
                  className={`flex min-h-[44px] items-center gap-2 rounded-[12px] px-4 py-2 text-sm font-semibold transition-all ${
                    isActive
                      ? 'bg-[#F6F3EC] text-[#1C2128] shadow-[inset_0_2px_2px_rgba(255,255,255,0.95),inset_0_-2px_4px_rgba(145,134,116,0.3),0_3px_8px_-2px_rgba(52,44,32,0.18)] ring-1 ring-[#70685B]/45'
                      : 'text-[#4A515B] hover:bg-[#EAE6DC]/70 hover:text-[#1C2128]'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 ${isActive ? 'text-[#A33015]' : 'text-[#4A515B]'}`}
                  />
                  <span>{item.label}</span>
                  {item.id === 'logs' && (
                    <span
                      className={`rounded-[8px] px-2 py-0.5 font-mono-tech text-xs font-bold ${
                        isActive
                          ? 'bg-[#A33015] text-white'
                          : 'bg-[#F6F3EC] text-[#1C2128]'
                      }`}
                    >
                      {logsCount}
                    </span>
                  )}
                </a>
              );
            })}
          </nav>

          {/* Signal Inspector tactile switch */}
          <button
            type="button"
            role="switch"
            aria-checked={inspectorOpen}
            onClick={onToggleInspector}
            className={`clay-key flex min-h-[44px] items-center gap-2.5 px-3.5 py-2 text-xs font-semibold sm:text-sm ${
              inspectorOpen ? 'clay-key-pressed border-[#1C2128]' : ''
            }`}
          >
            <InspectorIcon
              className={`h-4 w-4 ${inspectorOpen ? 'text-[#A33015]' : 'text-[#4A515B]'}`}
            />
            <span className="hidden md:inline">Signal Inspector</span>
            <span className="md:hidden">Inspector</span>
            <span
              className={`rounded-[7px] px-1.5 py-0.5 font-mono-tech text-[11px] font-bold ${
                inspectorOpen
                  ? 'bg-[#176843] text-white'
                  : 'bg-[#DFD9CC] text-[#4A515B]'
              }`}
            >
              {inspectorOpen ? 'ON' : 'OFF'}
            </span>
          </button>
        </div>
      </header>

      {/* Mobile bottom navigation bar so thumb navigation stays clear of the top bar */}
      <nav
        aria-label="Navigasi seluler"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-[#70685B]/30 bg-[#F6F3EC] px-3 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] shadow-[0_-6px_18px_rgba(52,44,32,0.12)] sm:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-3 gap-2">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <a
                key={`mobile-${item.id}`}
                href={item.path}
                aria-current={isActive ? 'page' : undefined}
                onClick={(e) => {
                  e.preventDefault();
                  onTabChange(item.id);
                }}
                className={`flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-[14px] px-2 py-1.5 text-xs font-semibold transition-all ${
                  isActive
                    ? 'bg-[#DFD9CC] text-[#1C2128] shadow-[inset_0_2px_5px_rgba(52,44,32,0.18)] ring-1 ring-[#70685B]'
                    : 'text-[#4A515B] active:bg-[#EAE6DC]'
                }`}
              >
                <span className="relative flex items-center gap-1">
                  <Icon
                    className={`h-4 w-4 ${isActive ? 'text-[#A33015]' : 'text-[#4A515B]'}`}
                  />
                  {item.id === 'logs' && (
                    <span className="rounded-[6px] bg-[#A33015] px-1.5 py-0.2 font-mono-tech text-[10px] font-bold text-white">
                      {logsCount}
                    </span>
                  )}
                </span>
                <span>{item.label}</span>
              </a>
            );
          })}
        </div>
      </nav>
    </>
  );
}
