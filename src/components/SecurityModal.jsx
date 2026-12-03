import React, { useEffect } from 'react';
import { X, ShieldCheck, PhoneOff, Waves, Fingerprint, Server } from 'lucide-react';

const MITIGATIONS = [
  {
    icon: PhoneOff,
    color: 'text-amber-400 border-amber-500/30 bg-amber-500/10',
    badge: 'Anti-VoIP & Anti-Voice Note',
    title: '1. Mode Ultrasonic (17–19 kHz) + Rolling Token 15 Detik',
    problem:
      'Voice note WhatsApp gagal karena token berganti tiap 15 detik, namun panggilan telepon/Discord real-time masih meloloskan suara 2–4 kHz.',
    solution:
      'Mode Ultrasonic (17–18.8 kHz) menjadi standar utama anti-titip karena codec telepon dan VoIP memotong frekuensi di atas 8–16 kHz. Mode Audible (2–4.25 kHz) disediakan sebagai fallback perangkat dengan mikrofon terbatas.',
  },
  {
    icon: Waves,
    color: 'text-emerald-400 border-emerald-500/30 bg-emerald-500/10',
    badge: 'Anti-Noise & Anti-Gema',
    title: '2. Checksum 1-Karakter (Mod-16) + Dynamic Noise Floor (+15 dB)',
    problem:
      'Kebisingan atau gema ruang kelas besar bisa merusak 1 simbol FSK (misal A723 terbaca A724) dan menghasilkan absen tidak valid.',
    solution:
      'Token 4-karakter menggunakan 3 karakter acak + 1 karakter checksum deterministik (C1+C2+C3) % 16. Dekoder juga hanya menerima puncak frekuensi minimal +15 dB di atas noise floor ruangan dan langsung membuang paket korup.',
  },
  {
    icon: Fingerprint,
    color: 'text-cyan-400 border-cyan-500/30 bg-cyan-500/10',
    badge: 'Anti-Titip HP & Multi-Akun',
    title: '3. Device Lock (1 Perangkat = 1 Absen) + WebAuthn Biometrik',
    problem:
      'Gelombang suara membuktikan perangkat berada di ruangan, namun mahasiswa bisa mencoba ganti NIM/tab Incognito atau menitipkan HP fisik.',
    solution:
      'Demo mengikat setiap perangkat dengan Device ID (localStorage) sehingga 1 HP tidak bisa mengklaim token yang sama dua kali. Di produksi, dikombinasikan dengan Device Binding server + konfirmasi biometrik WebAuthn (Sidik Jari / FaceID) tepat setelah sinyal tertangkap.',
  },
  {
    icon: Server,
    color: 'text-red-400 border-red-500/30 bg-red-500/10',
    badge: 'Arsitektur Produksi',
    title: '4. Client-Side MVP Demo vs Verifikasi Server TOTP / HMAC',
    problem:
      'Pada MVP lomba yang berjalan 100% di browser, pengguna teknis dapat membuka DevTools / Inspect Element untuk melihat logika sisi klien.',
    solution:
      'Versi demo ini sengaja berjalan 100% client-side agar instan diuji 2 perangkat tanpa biaya server. Pada implementasi produksi, token dibangkitkan oleh backend menggunakan TOTP/HMAC (mirip Google Authenticator) dan divalidasi di server—bukan di browser.',
  },
];

export default function SecurityModal({ open, onClose }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="security-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-[#1F2937] bg-[#111827] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#1F2937] bg-[#111827]/95 px-6 py-4 backdrop-blur">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 id="security-modal-title" className="text-base font-bold text-slate-100 sm:text-lg">
                Info Keamanan &amp; Arsitektur Produksi
              </h2>
              <p className="text-xs text-slate-400">
                4 Lapis Mitigasi Celah Absensi Akustik KODE-SUARA
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal"
            className="rounded-lg border border-[#1F2937] bg-[#090D16] p-2 text-slate-400 transition-colors hover:border-slate-600 hover:text-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-4 p-6">
          {MITIGATIONS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="rounded-xl border border-[#1F2937] bg-[#090D16] p-4"
              >
                <div className="flex items-start gap-3.5">
                  <div
                    className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${item.color}`}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-bold text-slate-100">{item.title}</h3>
                      <span className="rounded-full border border-slate-700 bg-slate-800/80 px-2 py-0.5 font-mono-tech text-[10px] text-slate-300">
                        {item.badge}
                      </span>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-slate-400">
                      <strong className="text-slate-300">Celah:</strong> {item.problem}
                    </p>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                      <strong className="text-emerald-400">Mitigasi:</strong> {item.solution}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-[#1F2937] bg-[#0D1320] px-6 py-3.5">
          <span className="font-mono-tech text-[11px] text-slate-400">
            Protokol: 16-FSK • Mod-16 Checksum • Dynamic Noise Floor +15 dB
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-cyan-500 px-4 py-1.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
