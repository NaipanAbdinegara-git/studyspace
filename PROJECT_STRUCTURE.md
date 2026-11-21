# Konteks Proyek StudySpace

> Dokumen ini merangkum implementasi yang benar-benar ada di repositori. Gunakan kode sebagai sumber kebenaran bila dokumentasi dan implementasi berbeda. Perbarui dokumen ini saat mengubah fitur, struktur, dependensi, atau perilaku yang dijelaskan di sini.

## Ringkasan

StudySpace adalah aplikasi web satu halaman untuk sesi fokus. UI dibangun dengan Vue 3 Composition API dan Single File Components, dibundel dengan Vite. Pengguna dapat mengatur hitung mundur 0–720 menit, memilih suasana WebM, mengunggah atau menautkan media latar, menyalakan efek hujan, memilih bahasa Indonesia/Inggris, dan memutar musik latar.

**Stack:** JavaScript ES modules, Vue 3, Vite 8, vue-i18n 11, Tailwind CSS 4 melalui plugin Vite, serta server Node.js dengan `better-sqlite3` untuk riwayat sesi fokus. Gaya visual utama ditulis dalam CSS biasa di `src/assets/styles/timer.css`. Tidak ada router; status timer berada di memori browser dan riwayat sesi disimpan di SQLite lokal.

## Menjalankan

Persyaratan Node.js menurut `package.json`: `^22.18.0 || >=24.12.0`.

```sh
npm install
npm run dev       # Vite dan API SQLite lokal
npm run build     # hasil produksi ke dist/
npm run preview   # sajikan hasil build secara lokal
npm run lint      # menjalankan lint:oxlint dan lint:eslint
npm run format    # format src/ dengan Prettier
```

Catatan: kedua perintah lint yang dipanggil `npm run lint` memakai opsi `--fix`; jalankan dengan ekspektasi bahwa file dapat diubah. Tidak ada skrip test yang didefinisikan pada `package.json` saat ini. Jangan menganggap `npm run lint` sebagai pemeriksaan read-only.

## Peta berkas

```text
StudySpace/
├── public/
│   ├── backgrounds/{autumn,breeze,cafe}.webm  # preset video teroptimasi (sumber GIF tetap ada)
│   ├── favicon.ico
│   ├── music.mp3                               # sumber audio utama
│   └── music.wav                               # fallback source audio
├── src/
│   ├── assets/styles/timer.css                 # seluruh layout dan tampilan utama
│   ├── components/
│   │   ├── AtmosphereDock.vue                  # bahasa, tema, media kustom, hujan
│   │   ├── MusicPlayer.vue                     # kontrol audio loop
│   │   ├── SummaryOverlay.vue                   # popup selesai dan ringkasan fokus
│   │   └── TimerCard.vue                       # kontrol durasi, dial, status, aksi
│   ├── composables/
│   │   ├── useCircularDial.js                  # pointer interaction dial SVG
│   │   ├── useRainCanvas.js                    # animasi partikel canvas
│   │   ├── useThemePrefs.js                    # preferensi suasana dan cookie
│   │   └── useTimer.js                         # state dan hitung mundur
│   ├── constants/themes.js                     # preset, konfigurasi hujan, nama cookie
│   ├── i18n/{index.js,locales.js}               # konfigurasi vue-i18n dan kamus id/en
│   ├── utils/cookie.js                         # baca/tulis cookie JSON
│   ├── App.vue                                 # komposisi layar dan pengawatan state
│   └── main.js                                 # bootstrap Vue
├── index.html                                  # shell HTML, metadata viewport, mount #app
├── vite.config.js                              # plugin Vue/Tailwind dan alias @
├── package.json                               # dependensi dan skrip npm
└── README.md                                   # orientasi singkat proyek
```

`node_modules/` dan `dist/` adalah direktori hasil/instalasi, bukan kode sumber yang perlu diedit. `.gitignore` mengabaikan keduanya. `.vscode/` berisi preferensi editor.

## Arsitektur dan alur state

`src/main.js` membuat aplikasi dengan `createApp(App)`, memasang instance i18n, lalu me-mount ke `#app`. `App.vue` menjadi kompositor utama: membuat instance `useTimer()` dan `useThemePrefs()`, mengaktifkan `useRainCanvas()`, lalu menghubungkan props, `v-model`, dan event ke komponen UI. `SummaryOverlay.vue` mengelola tampilan dan integrasi API-nya sendiri; `App.vue` hanya mengirim sesi yang baru selesai.

```text
main.js ──> App.vue
             ├── useTimer ───────────────> TimerCard
             │                              └── useCircularDial (pointer pada SVG)
             ├── useThemePrefs ──────────> AtmosphereDock
             │          └── cookie.js       └── i18n locale
             ├── useRainCanvas ──────────> canvas hujan
             ├── MusicPlayer ────────────> public/music.*
             └── SummaryOverlay ─────────> /api/summary ──> data/studyspace.sqlite
             └── latar video/gambar ─────> public/backgrounds/* atau URL/file
```

Komponen anak mengirim event ke `App.vue`; logika state berada terutama di composable. `TimerCard` tidak memiliki timer sendiri. `AtmosphereDock` tidak menyimpan preferensi sendiri selain status buka/tutup panel dan input URL sementara.

## Perilaku modul

### `src/App.vue`

- Membuat timer dengan durasi awal 25 menit dan menginisialisasi preferensi tema.
- Menentukan fallback gradient melalui tema aktif.
- Merender video untuk URL yang terdeteksi sebagai video; selain itu merender `<img>` dengan transisi crossfade. Jika gambar gagal, elemen disembunyikan dan error dicatat di console.
- Memasang lapisan atmosfer dan canvas hujan. `v-show` menyembunyikan canvas saat hujan mati.
- Menjalankan sweep cahaya 850 ms saat `selectedThemeId` berubah dan membersihkan timeout saat unmount.
- Mengirim semua state timer ke `TimerCard`, dan semua pengaturan suasana ke `AtmosphereDock`.

### `src/composables/useTimer.js` dan `TimerCard.vue`

State timer terdiri dari `inputMinutes`, `totalSeconds`, `timeLeft`, `isRunning`, `hasStarted`, `isFilling`, dan `isFinished`. Interval berjalan tiap 1000 ms; ketika mencapai nol, timer berhenti dan status selesai ditampilkan. Interval dan timeout animasi dibersihkan ketika composable dilepas.

Durasi dapat diubah lewat input angka, stepper ±5 menit, preset 15/25/45/60, atau dial. Dial hanya dapat dipakai saat timer tidak berjalan. Knob dial mengikuti sudut pointer secara kontinu, sementara nilai durasi dibulatkan per menit. Preset yang terpilih tetap disorot selama timer berjalan; preset lain dinonaktifkan namun tetap terlihat. Rentang composable adalah 0–720 menit; drag dial sendiri membatasi 1–720. Tombol Start nonaktif pada waktu nol. Reset mengatur durasi menjadi nol, bukan mengembalikan 25 menit. Mengubah input memicu `setTime()`, yang menerapkan input dan menghentikan sesi.

Lingkaran memakai SVG berpusat di `(124,124)`, radius 98. Saat mode pengaturan, cincin merepresentasikan siklus menit dalam 60 menit; badge menunjukkan jumlah jam tambahan. Setelah sesi dimulai, cincin merepresentasikan sisa waktu relatif terhadap total durasi. Waktu ditampilkan `MM:SS` atau `HH:MM:SS` bila ada jam.

### `src/composables/useCircularDial.js`

Mengubah posisi pointer menjadi sudut terhadap pusat SVG dengan `atan2`, mengakumulasi perubahan sudut agar melewati pukul 12 dapat menambah satu putaran 60 menit, lalu mengirim menit ke callback. Posisi knob memakai progres sudut pecahan agar geraknya tidak tersendat pada interval menit; nilai durasi tetap dibulatkan. Total dibatasi 1–720. Event `pointermove`, `pointerup`, dan `pointercancel` dipasang pada `window`; pointer capture dicoba pada target dan listener/timeout dibersihkan saat selesai/unmount. Efek glow rewind bertahan sejenak setelah gerak ring selesai, lalu memudar.

### `src/composables/useThemePrefs.js`

Saat dibuat, composable membaca cookie `focus_timer_prefs_v3`; preferensi bahasa juga diinisialisasi oleh `src/i18n/index.js` sebelum mount. Tema default `breeze`, hujan default mati, intensitas default `sedang`. URL preset diselesaikan terhadap `import.meta.env.BASE_URL`; URL `http(s)`, `blob:` dan `data:` dipakai langsung. Akhiran `.mp4`, `.webm`, atau `.ogg` diperlakukan sebagai video.

Unggah file membuat object URL dan mengklasifikasikan file video berdasarkan MIME `video/*`; URL object lama dicabut saat diganti dan URL terakhir dicabut saat unmount. URL yang dimasukkan pengguna diklasifikasikan sebagai video hanya dari ekstensi tersebut (query string diperbolehkan). Cookie berlaku 30 hari dan menyimpan locale, tema, URL/type custom, status hujan, dan intensitas. Object URL `blob:` tidak bisa dipulihkan lintas sesi, sehingga watcher sengaja menyimpan tema `breeze` dan mengosongkan media blob pada cookie. Artinya file unggahan bersifat sementara dan perlu dipilih ulang setelah reload.

### Tema dan hujan

`src/constants/themes.js` mendefinisikan tema `breeze`, `cafe`, dan `autumn`: path WebM publik, fallback gradient, dan tiga warna aksen. WebM preset dikodekan VP9 pada 20 FPS dan resolusi maksimum 1280×720; GIF sumber tetap disimpan di `public/backgrounds/`. Konfigurasi hujan `gerimis`, `sedang`, `deras` menentukan jumlah dasar tetesan, kecepatan, angin, dan opacity.

`useRainCanvas.js` menggambar tetesan, percikan, dan riak dengan Canvas 2D dan `requestAnimationFrame`. Jumlah tetesan disesuaikan berdasarkan luas layar (faktor 0.45–1.2 terhadap 1280×720). Resize mengubah dimensi canvas dan menyinkronkan jumlah tetes. Saat dimatikan/unmount, frame dibatalkan, array partikel dibuang, dan canvas dibersihkan. Efek hanya visual; tidak menggunakan dependensi `raindrop-fx` pada kode yang ditemukan.

### Komponen UI lainnya

- `AtmosphereDock.vue`: panel pengaturan dengan pilihan id/en, preset, input file (`image/*`, MP4, WebM), URL media, toggle hujan, dan tiga intensitas. Komponen memancarkan event; penulisan preferensi dilakukan parent/composable. Tidak ada validasi URL jaringan atau pesan error media yang terlihat di panel.
- `MusicPlayer.vue`: elemen audio loop dengan volume awal 0.65 dan pemilih musik. Hover 1,2 detik pada pointer non-touch atau tekan-tahan 650 ms pada touch membuka panel. Dua slot bawaan menunjuk `/music.mp3` dan `/music.wav`; kedua file yang ada sekarang memiliki hash identik, sehingga slot kedua masih berisi lagu yang sama sampai aset WAV diganti dengan rekaman berbeda. Tombol ketiga, berukuran sama, membuka kontrol impor file audio atau URL. File lokal memakai object URL dan tidak persisten; URL/berkas yang dipilih hanya hidup selama komponen aktif. Pilihan memulai lagu langsung, URL object dibersihkan saat diganti/unmount, dan kegagalan playback ditangani lewat event audio.
- `TimerCard.vue`: presentasi timer, kontrol durasi dan tombol Start/Pause/Reset. Terjemahan melalui `useI18n`; beberapa aria-label stepper saat ini ditulis langsung dalam bahasa Indonesia.

### Internacionalisasi dan cookie

`src/i18n/locales.js` memuat kamus UI Bahasa Indonesia (`id`) dan English (`en`). `src/i18n/index.js` menggunakan Composition API (`legacy: false`) serta fallback ke `id`. `src/utils/cookie.js` menyimpan JSON yang di-URI-encode dalam cookie path `/`, `SameSite=Lax`, expiry default 30 hari; data tidak dienkripsi. Cookie tidak diberi atribut `Secure` secara eksplisit.

### Styling dan aset

`timer.css` memuat layout full-screen, safe-area CSS variables, backdrop blur, animasi, kontrol timer/music, dan breakpoint desktop, mobile (≤640px), layar sangat sempit (≤360px), serta landscape pendek (≤540px). `index.html` memakai `viewport-fit=cover`, mematikan zoom pengguna pada viewport, dan menetapkan judul `StudySpace - Focus Timer`. Preset WebM dan audio berada di `public/` sehingga diakses dari URL root sesuai konfigurasi base Vite. Hujan canvas tidak dikurangi atau diubah oleh optimisasi media.

## Konfigurasi dan dependensi penting

- `vite.config.js`: plugin Vue dan Tailwind; alias `@` menunjuk `src`. Konfigurasi tidak mendefinisikan `base` khusus.
- `server/index.js`: server Node.js menyediakan API untuk mencatat sesi timer yang selesai dan membaca ringkasan per bulan. Data disimpan di `data/studyspace.sqlite` melalui `better-sqlite3`.
- `SummaryOverlay.vue`: tombol Summary, popup akhir sesi, skor, kalender bulanan, dan integrasi API untuk menyimpan sesi selesai serta memuat ringkasan.
- `package.json`: `npm run dev` menjalankan Vite dan server API lokal bersamaan; `npm start` menyajikan build produksi dan API.
- `eslint.config.js`, `.oxlintrc.json`, `.prettierrc.json`: konfigurasi kualitas kode. `jsconfig.json` mendukung alias editor.
- `package-lock.json`: kunci versi npm; sesuaikan bersama `package.json` ketika dependensi berubah.

## Panduan perubahan untuk AI/kontributor

1. Baca berkas implementasi terkait sebelum mengubah perilaku; dokumen ini adalah peta, bukan pengganti source.
2. Pertahankan pola Vue Composition API dan aliran event/props yang ada. Letakkan logika bersama pada composable dan konfigurasi statis pada `constants/`.
3. Saat menambah teks UI, tambahkan terjemahan untuk `id` dan `en` di `src/i18n/locales.js`.
4. Saat menambah preset, sinkronkan `THEME_PRESETS`, aset `public/backgrounds/`, label locale, dan perilaku tampilan.
5. Preferensi persisten harus memperhitungkan kompatibilitas cookie dan sifat object URL yang hanya berlaku pada sesi browser saat ini.
6. Perbarui README/dokumen ini jika nama file, skrip, dependensi, alur state, fitur, atau batasan berubah. Hindari mencatat perilaku sebagai fakta jika belum ditemukan di kode.
7. Tidak ada test script yang terkonfigurasi. Jangan menambah klaim hasil test ke dokumentasi tanpa benar-benar menjalankannya.

