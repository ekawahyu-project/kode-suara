Product Requirements Document (PRD) — KODE-SUARA (Engineering-Grade)

1. Visi & Ringkasan Produk

KODE-SUARA adalah sistem absensi anti-titip dan transfer token berbasis web (zero-install) yang memanfaatkan gelombang suara (Data-over-Sound) melalui Web Audio API. Laptop pemancar (Dosen) mengubah rolling token 4 karakter (3 karakter kode acak + 1 karakter checksum) menjadi sinyal frekuensi akustik yang hanya dapat ditangkap oleh mikrofon browser perangkat (Mahasiswa) di dalam ruangan fisik yang sama—tanpa QR Code, tanpa Bluetooth, kebal terhadap GPS spoofing, dan tahan terhadap pengiriman ulang lewat voice note maupun panggilan telepon (Mode Ultrasonic).

Target Kualitas: Siap live demo 2 perangkat (Laptop ke HP/Laptop lain) di depan juri Web Development, 100% client-side, nol error konsol, desain modern-minimalis, serta dilengkapi Signal Inspector dan checksum validation secara real-time.

2. Tech Stack & Dependensi (KAKU / WAJIB)

Core: React 18+ dengan Vite (JavaScript .jsx).

Routing: Tab/State-based Navigation di App.jsx (atau react-router-dom) untuk transisi instan tanpa reload.

Styling: Tailwind CSS.

Icons: lucide-react.

Audio Engine: Native Browser Web Audio API (AudioContext, OscillatorNode, GainNode, AnalyserNode) + navigator.mediaDevices.getUserMedia.

Persistence: localStorage dengan key:

kodesuara_logs_v1: Riwayat kehadiran.

kodesuara_device_id: UUID unik perangkat (Device Binding sisi klien).

kodesuara_used_tokens: Daftar token yang sudah diklaim perangkat ini.

kodesuara_profile: Nama & NIM mahasiswa terakhir.

Larangan: Tidak ada backend, tidak ada database eksternal, tidak ada library DSP pihak ketiga yang berat. Seluruh logika enkoding, dekoding, dan checksum ditulis bersih di src/utils/acousticModem.js dan src/utils/tokenGenerator.js.

3. Sistem Desain (Minimalist Audio-Tech)

Estetika: Clean, presisi, terinspirasi dari audio analyzer modern dan dasbor keamanan.

Palet Warna (Dark Mode Default — Tajam di Proyektor Lomba):

Background Halaman: #090D16

Surface / Card: #111827 dengan border 1px solid #1F2937

Primary Signal / Transmisi: #06B6D4 (Cyan 500)

Verified / Checksum Valid: #10B981 (Emerald 500)

Warning / Mode Ultrasonic: #F59E0B (Amber 500)

Error / Checksum Corrupt / Blocked: #EF4444 (Red 500)

Tipografi: Inter / Plus Jakarta Sans untuk antarmuka, dan JetBrains Mono / monospace untuk token, frekuensi (Hz), amplitudo (dB), dan log dekoder.

4. Spesifikasi Protokol Akustik 16-FSK + Checksum (src/utils/acousticModem.js)

Sistem mengirim 4 karakter Heksadesimal (0-9, A-F) dengan struktur [C1, C2, C3, CHECKSUM].

A. Rumus Checksum Anti-Noise (src/utils/tokenGenerator.js)

Tiga karakter pertama (C1, C2, C3) dipilih secara acak dari himpunan heksadesimal 0123456789ABCDEF.

Karakter ke-4 (CHECKSUM) dihitung secara deterministik:
checksumVal = (parseInt(C1, 16) + parseInt(C2, 16) + parseInt(C3, 16)) % 16
CHECKSUM = checksumVal.toString(16).toUpperCase()

Contoh: Jika 3 karakter pertama adalah A, 7, 2 (10 + 7 + 2 = 19; 19 % 16 = 3), maka token validnya adalah A723.

Validasi Penerima: Jika sinyal terganggu noise ruangan sehingga terbaca A724, fungsi verifyChecksum("A724") mengembalikan false. Dekoder langsung membuang paket korup tersebut, menampilkan status CHECKSUM_ERROR di Inspector, dan otomatis kembali mendengarkan tanpa mencatat absen palsu.

B. Dua Mode Frekuensi (Switchable)

Mode AUDIBLE (Default Demo — 100% Stabil di Ruangan Berisik):

PREAMBLE_FREQ (Start Frame): 1700 Hz

END_FREQ (End Frame): 1850 Hz

BASE_FREQ (Simbol '0'): 2000 Hz

STEP_FREQ: 150 Hz per simbol ('0' = 2000 Hz, '1' = 2150 Hz, ..., 'F' = 4250 Hz).

Mode ULTRASONIC (Standar Keamanan — Kebal Telepon/VoIP/WhatsApp):

PREAMBLE_FREQ: 16700 Hz

END_FREQ: 16850 Hz

BASE_FREQ (Simbol '0'): 17000 Hz

STEP_FREQ: 120 Hz per simbol ('0' = 17000 Hz hingga 'F' = 18800 Hz).

C. Spesifikasi Pemancar (Encoder / Transmitter)

Urutan Paket: [PREAMBLE] -> [C1] -> [C2] -> [C3] -> [CHECKSUM] -> [END].

Durasi Nada: 200ms per simbol, diselingi jeda hening 35ms antar simbol (total ~1.4 detik per paket) agar karakter kembar berurutan (misal A lalu A) tetap terpisah jelas oleh dekoder.

Anti-Click Envelope: Gunakan gainNode.gain.linearRampToValueAtTime() selama 10ms pada attack dan release tiap nada untuk menghilangkan bunyi klik/pop di speaker.

D. Spesifikasi Penerima (Decoder / Receiver)

Gunakan AnalyserNode dengan fftSize = 4096 dan smoothingTimeConstant = 0.15.

Konversi bin FFT ke frekuensi: freq = binIndex * (audioContext.sampleRate / analyser.fftSize).

Dynamic Noise Floor: Hitung rata-rata amplitudo (dB) di rentang pita mode aktif. Puncak frekuensi (peak) hanya dianggap sinyal valid jika kekuatannya minimal +15 dB di atas noise floor (dan minimal -60 dB).

Toleransi Frekuensi: ±45 Hz dari frekuensi target simbol.

State Machine Decoder:

IDLE: Mikrofon mati.

LISTENING: Menunggu PREAMBLE_FREQ terdeteksi stabil minimal 60ms.

READING: Menangkap 4 simbol heksadesimal berurutan dengan debounce jeda minimal 180ms antar simbol.

VALIDATING: Menjalankan verifyChecksum(decodedToken).

SUCCESS: Checksum valid & lolos Device Lock -> kunci kehadiran.

CHECKSUM_ERROR: Checksum gagal -> tampilkan peringatan singkat "Sinyal terganggu noise (Checksum gagal), memindai ulang..." selama 1200ms, lalu otomatis kembali ke LISTENING.

5. Mekanisme Keamanan & Mitigasi Celah (WAJIB ADA)

Device Lock (1 Perangkat = 1 Absen per Token/Sesi):

Saat aplikasi pertama kali dibuka, buat UUID acak di localStorage (kodesuara_device_id, misal DEV-9F2A1C).

Setiap kali token berhasil diklaim di halaman /receive, simpan token tersebut ke kodesuara_used_tokens.

Jika mahasiswa mencoba mengganti Nama/NIM lalu memindai token yang sama di perangkat yang sama, sistem memblokirnya dengan pesan merah: "Perangkat ini sudah mencatat kehadiran untuk sesi/token ini (Anti-Titip Absen)."

Rolling Token 15 Detik:

Token di halaman /broadcast otomatis berubah setiap 15 detik dengan countdown bar.

Panel "Arsitektur Produksi" (Transparansi untuk Juri):

Sediakan tombol/modal kecil "Info Keamanan & Produksi" di halaman /broadcast yang merangkum 4 mitigasi sistem:

Ultrasonic (17–19 kHz) memblokir celah panggilan telepon/VoIP & voice note WhatsApp.

Checksum 1-Karakter membuang paket rusak akibat gema/kebisingan kelas.

Device Lock mencegah multi-absen dari 1 HP (di versi produksi dikombinasikan dengan WebAuthn Biometric Sidik Jari/FaceID).

Client-Side Demo vs Produksi: Versi demo berjalan 100% di browser; di produksi, token dihasilkan dan divalidasi di server menggunakan TOTP/HMAC agar kebal terhadap Inspect Element.

6. Spesifikasi Lengkap 3 Halaman + Signal Inspector

A. Halaman Pemancar / Dosen (/broadcast) — Halaman Utama

Kartu Token Utama: Menampilkan token 4 karakter besar (contoh: A 7 2 warna Cyan + karakter ke-4 3 diberi badge kecil CHK warna Emerald agar juri langsung melihat cara kerja checksum), lengkap dengan countdown progress bar 15 detik.

Kontrol Transmisi:

Switch mode: Mode Audible (2–4.2 kHz) vs Mode Ultrasonic (17–19 kHz).

Tombol utama "Pancarkan Sinyal" (1x paket) dan toggle "Auto-Loop (Tiap 3 Detik)".

Live Waveform Canvas (SpectrumCanvas.jsx): Menampilkan gelombang suara aktif saat pemancar bekerja.

Tombol Info Keamanan: Membuka ringkasan mitigasi celah keamanan untuk presentasi juri.

B. Halaman Penerima / Mahasiswa (/receive)

Form Identitas Ringkas: Input Nama Lengkap dan NIM (tersimpan di localStorage) + badge kecil menampilkan Device ID aktif.

Kontrol Penerima: Switch mode (AUDIBLE / ULTRASONIC) + tombol besar "Mulai Dengarkan Sinyal".

Live FFT Spectrum Visualizer (SpectrumCanvas.jsx): Grafik batang spektrum frekuensi real-time dengan garis batas Dynamic Noise Floor dan sorotan pada frekuensi puncak (peak).

4-Slot Token Indicator: 4 kotak besar [ _ ] [ _ ] [ _ ] [ CHK ] yang terisi satu per satu saat nada terbaca.

Jika valid: Menyala hijau + kartu sukses "Absensi Berhasil Tercatat!" + otomatis masuk ke kodesuara_logs_v1.

Jika token sama dipindai ulang di perangkat yang sama: Menyala merah dengan pesan Device Lock.

Mode Simulasi Darurat (Fallback Demo):

Di pojok bawah, sediakan 2 tombol kecil khusus cadangan demo jika mikrofon bermasalah:

"Simulasikan Sinyal Valid" (memasukkan token valid ber-checksum benar dan melewati seluruh alur validasi & Device Lock).

"Simulasikan Noise / Checksum Error" (memasukkan token korup agar juri bisa melihat dekoder menolak paket rusak).

C. Dasbor Kehadiran (/logs)

3 Kartu Metrik Atas: Total Kehadiran, Mode Sinyal Terbanyak, dan Tingkat Akurasi Checksum (100% Valid).

Tabel Kehadiran: Kolom Waktu, Nama & NIM, Device ID (disingkat), Token (dengan highlight checksum), Mode (AUDIBLE / ULTRASONIC), dan Status (Terverifikasi).

Aksi: Tombol Export CSV, Export JSON, dan Reset Data Demo (juga mereset kodesuara_used_tokens agar mudah diuji ulang di depan juri).

D. Signal Inspector Mode (InspectorPanel.jsx) — Fitur Juri

Diaktifkan lewat toggle switch "Signal Inspector" di Navbar.jsx.

Menampilkan telemetri real-time (di-throttle tiap ~150ms agar tidak memberatkan React):

Decoder State: IDLE / LISTENING / READING / SUCCESS / CHECKSUM_ERROR.

Peak Frequency: Angka dalam Hz (misal 2300 Hz).

Signal vs Noise Floor: misal -32 dB (Floor: -68 dB, SNR: +36 dB).

Checksum Status: VALID / CORRUPT / WAITING.

Audio Engine: Sample Rate (Hz) & FFT Size (4096).

7. Skema Data (localStorage)

Entri Log Kehadiran (kodesuara_logs_v1)

Isi awal (seed data) dengan 2 data contoh agar tabel tidak kosong saat pertama dibuka:

{
  "id": "log-1732760001",
  "timestamp": "2026-11-28T10:30:12Z",
  "studentName": "Budi Santoso",
  "nim": "24051204001",
  "deviceId": "DEV-9F2A1C",
  "token": "A723",
  "checksumValid": true,
  "mode": "ULTRASONIC",
  "snrDb": 28,
  "status": "Terverifikasi"
}


8. Struktur Folder yang Diharapkan

src/
├── components/
│   ├── Navbar.jsx             # Navigasi 3 halaman + Toggle Signal Inspector
│   ├── SpectrumCanvas.jsx     # Visualisasi FFT (Receive) & Waveform (Broadcast)
│   ├── InspectorPanel.jsx     # Panel telemetri Hz, dB, Noise Floor, Checksum, State
│   └── SecurityModal.jsx      # Modal ringkas mitigasi celah & arsitektur produksi
├── utils/
│   ├── tokenGenerator.js      # Generator 3-char hex + 1-char checksum & validator
│   ├── acousticModem.js       # Encoder (OscillatorNode) & Decoder (AnalyserNode) 16-FSK
│   ├── deviceLock.js          # Generator Device ID & validasi 1-perangkat-1-absen
│   └── exportLogs.js          # Helper unduh CSV & JSON
├── pages/
│   ├── BroadcastPage.jsx      # Halaman Pemancar (Dosen)
│   ├── ReceivePage.jsx        # Halaman Penerima (Mahasiswa) + Simulasi Valid/Corrupt
│   └── LogsPage.jsx           # Dasbor Kehadiran & Export
├── App.jsx
└── main.jsx


9. Batasan & Larangan untuk AI Agent (Guardrails)

Browser Autoplay Policy: Wajib membuat atau memanggil audioContext.resume() di dalam event handler klik pengguna (onClick), BUKAN di dalam useEffect saat mount.

Wajib Cleanup: Saat pindah halaman atau mematikan mikrofon/pemancar, wajib memanggil stream.getTracks().forEach(t => t.stop()), cancelAnimationFrame(), dan audioContext.close() agar tidak terjadi memory leak.

Anti Re-render 60 FPS: Gunakan useRef untuk buffer FFT, loop canvas, dan state internal dekoder. Perbarui React state hanya saat simbol terdeteksi, status berubah, atau telemetri Inspector di-throttle (~150ms).

Error Handling Mikrofon: Jika izin mikrofon ditolak atau perangkat tidak memiliki mikrofon, tampilkan pesan ramah dan sorot tombol Simulasikan Sinyal Valid.

10. Rencana Eksekusi Bertahap untuk Antigravity

Fase 1 (Core Engine): Setup Vite + React + Tailwind + lucide-react. Bangun tokenGenerator.js (dengan checksum), deviceLock.js, exportLogs.js, dan acousticModem.js (Encoder & Decoder 16-FSK 2 mode).

Fase 2 (Visualizer & Inspector): Bangun SpectrumCanvas.jsx, InspectorPanel.jsx, SecurityModal.jsx, dan Navbar.jsx.

Fase 3 (Halaman & Integrasi): Bangun BroadcastPage.jsx, ReceivePage.jsx (lengkap dengan Device Lock dan tombol simulasi valid/corrupt), serta LogsPage.jsx. Uji transmisi dari 1 perangkat ke perangkat lain (atau tab ke tab).