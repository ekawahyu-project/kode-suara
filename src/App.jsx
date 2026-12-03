import React, { useCallback, useEffect, useState } from 'react';
import Navbar from './components/Navbar.jsx';
import InspectorPanel from './components/InspectorPanel.jsx';
import BroadcastPage from './pages/BroadcastPage.jsx';
import ReceivePage from './pages/ReceivePage.jsx';
import LogsPage from './pages/LogsPage.jsx';
import { generateToken } from './utils/tokenGenerator.js';
import {
  addAttendanceLog,
  clearAllLogs,
  getAttendanceLogs,
  getOrCreateDeviceId,
  resetDemoData,
} from './utils/deviceLock.js';
import { TIMING } from './utils/acousticModem.js';

const TOKEN_INTERVAL_SEC = 15;

function tabFromPath(pathname) {
  const clean = String(pathname || '').toLowerCase();
  if (clean.startsWith('/receive')) return 'receive';
  if (clean.startsWith('/logs')) return 'logs';
  return 'broadcast';
}

function pathFromTab(tab) {
  if (tab === 'receive') return '/receive';
  if (tab === 'logs') return '/logs';
  return '/broadcast';
}

export default function App() {
  const [activeTab, setActiveTab] = useState(() => tabFromPath(window.location.pathname));
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [mode, setMode] = useState('AUDIBLE');
  const [token, setToken] = useState(() => generateToken());
  const [secondsLeft, setSecondsLeft] = useState(TOKEN_INTERVAL_SEC);
  const [logs, setLogs] = useState(() => getAttendanceLogs());
  const [deviceId] = useState(() => getOrCreateDeviceId());

  const [telemetry, setTelemetry] = useState({
    decoderState: 'IDLE',
    peakFreq: 0,
    peakDb: -100,
    noiseFloorDb: -95,
    snrDb: 0,
    checksumStatus: 'WAITING',
    sampleRate: 48000,
    fftSize: TIMING.FFT_SIZE,
    mode: 'AUDIBLE',
    detectedSymbol: null,
  });

  const handleTabChange = useCallback((nextTab) => {
    setActiveTab(nextTab);
    const nextPath = pathFromTab(nextTab);
    if (window.location.pathname !== nextPath) {
      window.history.pushState({ tab: nextTab }, '', nextPath);
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setActiveTab(tabFromPath(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setToken(generateToken());
          return TOKEN_INTERVAL_SEC;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const handleRotateToken = useCallback(() => {
    setToken(generateToken());
    setSecondsLeft(TOKEN_INTERVAL_SEC);
  }, []);

  const handleAttendanceRecorded = useCallback((record) => {
    const { entry, logs: updated } = addAttendanceLog(record);
    setLogs(updated);
    return entry;
  }, []);

  const handleResetDemo = useCallback(() => {
    const seeded = resetDemoData();
    setLogs(seeded);
  }, []);

  const handleClearAll = useCallback(() => {
    const empty = clearAllLogs();
    setLogs(empty);
  }, []);

  const handleTelemetryUpdate = useCallback((nextTelemetry) => {
    setTelemetry((prev) => ({ ...prev, ...nextTelemetry }));
  }, []);

  return (
    <div className="flex min-h-screen flex-col bg-[#EAE6DC] text-[#1C2128]">
      <Navbar
        activeTab={activeTab}
        onTabChange={handleTabChange}
        inspectorOpen={inspectorOpen}
        onToggleInspector={() => setInspectorOpen((v) => !v)}
        logsCount={logs.length}
      />

      {inspectorOpen && <InspectorPanel telemetry={telemetry} />}

      {/* Bottom padding reserves space for the fixed mobile bottom navigation bar (R-03). */}
      <main
        id="main-content"
        className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-28 sm:px-6 sm:py-8"
      >
        {activeTab === 'broadcast' && (
          <BroadcastPage
            token={token}
            secondsLeft={secondsLeft}
            tokenDuration={TOKEN_INTERVAL_SEC}
            onRotateToken={handleRotateToken}
            mode={mode}
            onModeChange={setMode}
            onTelemetryUpdate={handleTelemetryUpdate}
          />
        )}

        {activeTab === 'receive' && (
          <ReceivePage
            mode={mode}
            onModeChange={setMode}
            currentBroadcastToken={token}
            onAttendanceRecorded={handleAttendanceRecorded}
            onTelemetryUpdate={handleTelemetryUpdate}
          />
        )}

        {activeTab === 'logs' && (
          <LogsPage
            logs={logs}
            onResetDemo={handleResetDemo}
            onClearAll={handleClearAll}
            onNavigateReceive={() => handleTabChange('receive')}
          />
        )}
      </main>

      <footer className="hidden border-t border-[#70685B]/25 bg-[#EAE6DC] py-4 sm:block">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-6 text-xs text-[#4A515B]">
          <span>KODE-SUARA: Modem absensi akustik 16-FSK berbasis Web Audio API</span>
          <span className="font-mono-tech">
            Perangkat: <strong className="text-[#1C2128]">{deviceId}</strong>
          </span>
        </div>
      </footer>
    </div>
  );
}
