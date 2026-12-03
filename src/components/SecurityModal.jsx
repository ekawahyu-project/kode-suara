import React, { useEffect, useRef } from 'react';
import { CloseIcon, ShieldIcon } from './Icons.jsx';

const MITIGATIONS = [
  {
    number: '01',
    tag: 'Anti-VoIP dan Voice Note',
    title: 'Mode Ultrasonic (17 sampai 18,8 kHz) dan rotasi token 15 detik',
    problem:
      'Voice note WhatsApp gagal karena token kedaluwarsa tiap 15 detik, tetapi panggilan telepon atau Discord real-time masih bisa meloloskan nada Audible (2 sampai 4,25 kHz).',
    solution:
      'Mode Ultrasonic memblokir jalur telepon dan VoIP karena codec suara memotong frekuensi di atas 8 sampai 16 kHz. Mode Audible tetap tersedia sebagai cadangan untuk mikrofon ponsel kelas dasar.',
  },
  {
    number: '02',
    tag: 'Anti-Noise Ruangan',
    title: 'Checksum 1 karakter (Mod-16) dan Dynamic Noise Floor (+15 dB)',
    problem:
      'Gema atau kebisingan ruang kuliah besar dapat mengubah 1 simbol FSK yang tertangkap (misalnya A723 terbaca A724) sehingga menghasilkan token rusak.',
    solution:
      'Tiga karakter awal dipilih acak dan karakter keempat dihitung dari (C1 + C2 + C3) % 16. Dekoder juga hanya menerima puncak frekuensi minimal +15 dB di atas kebisingan ruangan dan langsung membuang paket korup.',
  },
  {
    number: '03',
    tag: 'Anti-Titip HP',
    title: 'Device Lock (1 perangkat, 1 absen) dan biometrik WebAuthn di produksi',
    problem:
      'Gelombang suara membuktikan perangkat berada di ruangan, namun seseorang masih bisa mengganti NIM di ponsel yang sama atau menitipkan ponsel fisik.',
    solution:
      'Versi demo mencatat Device ID dan token terpakai di localStorage agar satu perangkat tidak bisa mengirim dua NIM pada token yang sama. Pada sistem produksi, lapisan ini digabung dengan device binding server serta konfirmasi sidik jari atau FaceID melalui WebAuthn API.',
  },
  {
    number: '04',
    tag: 'Arsitektur Produksi',
    title: 'Demo client-side di browser dibanding verifikasi server TOTP/HMAC',
    problem:
      'Karena purwarupa berjalan penuh di browser, pengguna teknis dapat membuka DevTools untuk memeriksa kode sisi klien.',
    solution:
      'Versi demo sengaja dijalankan 100% di sisi klien agar mudah diuji dua perangkat tanpa server. Pada sistem produksi, server membuat token berbasis TOTP/HMAC dan memverifikasi hasil dekode mahasiswa di backend.',
  },
];

export default function SecurityModal({ open, onClose }) {
  const closeButtonRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;

    const previouslyFocused = document.activeElement;
    closeButtonRef.current?.focus();

    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (previouslyFocused && typeof previouslyFocused.focus === 'function') {
        previouslyFocused.focus();
      }
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="security-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C2128]/55 p-4"
      onClick={onClose}
    >
      <div
        className="clay-surface max-h-[88vh] w-full max-w-3xl overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-[#70685B]/25 bg-[#F6F3EC] px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[#E3F1E9] text-[#176843]">
              <ShieldIcon className="h-5 w-5" />
            </span>
            <div>
              <h2 id="security-modal-title" className="font-display text-lg font-bold text-[#1C2128]">
                Keamanan dan Arsitektur Produksi
              </h2>
              <p className="text-xs text-[#4A515B]">
                Empat celah yang diantisipasi pada protokol akustik KODE-SUARA
              </p>
            </div>
          </div>

          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Tutup jendela keamanan"
            className="clay-key flex min-h-[44px] min-w-[44px] items-center justify-center"
          >
            <CloseIcon className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-6">
          {MITIGATIONS.map((item) => (
            <article key={item.number} className="clay-well p-4 sm:p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="font-display text-base font-bold text-[#1C2128]">
                  <span className="mr-2 font-mono-tech text-sm text-[#A33015]">{item.number}</span>
                  {item.title}
                </h3>
                <span className="rounded-[8px] bg-[#F6F3EC] px-2.5 py-1 text-xs font-semibold text-[#4A515B]">
                  {item.tag}
                </span>
              </div>
              <p className="mt-2.5 text-sm leading-relaxed text-[#4A515B]">
                <strong className="text-[#1C2128]">Masalah: </strong>
                {item.problem}
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-[#1C2128]">
                <strong className="text-[#176843]">Penanganan: </strong>
                {item.solution}
              </p>
            </article>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#70685B]/25 bg-[#EAE6DC] px-6 py-4">
          <span className="font-mono-tech text-xs text-[#4A515B]">
            16-FSK, Checksum Mod-16, Dynamic Noise Floor +15 dB
          </span>
          <button
            type="button"
            onClick={onClose}
            className="clay-key-accent min-h-[44px] px-5 py-2 text-sm font-semibold"
          >
            Tutup Ringkasan
          </button>
        </div>
      </div>
    </div>
  );
}
