# Dokumentasi Struktur Proyek StudySpace

Dokumen ini berisi hasil penelusuran (scraping), analisis mendalam, struktur direktori, arsitektur data, serta rincian fungsi setiap berkas dalam proyek **StudySpace**.

---

## 1. Ikhtisar Proyek (Project Overview)

**StudySpace** adalah aplikasi web produktivitas berbasis **Vue 3** dan **Vite** yang dirancang sebagai pengatur waktu fokus (fokus/pomodoro timer) dengan suasana imersif. Fitur utama mencakup:
- **Circular Interactive Dial Timer**: Pengaturan durasi fokus dengan menyeret (*drag*) indikator cincin melingkar (1 putaran = 60 menit, mendukung hingga 12 jam).
- **Preset Tema & Latar Dinamis**: Pilihan tema latar (Teras Teduh, Kafe Malam, Hutan Gugur), dukungan berkas media kustom (GIF/Video), dan link eksternal.
- **Efek Cuaca Partikel Kanvas (Rain FX)**: Simulasi hujan interaktif (*canvas particle system*) dengan 3 tingkat intensitas (Gerimis, Sedang, Deras).
- **Internasionalisasi (i18n)**: Dukungan multi-bahasa (Bahasa Indonesia & English).
- **Persistensi Preferensi**: Penyimpanan pengaturan bahasa, tema, dan efek cuaca melalui cookies.

---

## 2. Struktur Direktori Lengkap (Directory Tree)

```text
StudySpace/
├── .vscode/                               # Konfigurasi workspace Visual Studio Code
│   ├── extensions.json                    # Rekomendasi ekstensi VS Code (Vue Volar, dll.)
│   └── settings.json                      # Pengaturan editor VS Code
├── public/                                # Aset statis publik (disajikan langsung oleh Vite)
│   ├── backgrounds/                       # Folder direktori latar media preset
│   │   └── cafe.gif                       # Berkas animasi latar tema Kafe Malam
│   └── favicon.ico                        # Ikon tab peramban (favicon)
├── src/                                   # Kode sumber utama aplikasi
│   ├── assets/                            # Berkas aset tampilan
│   │   └── styles/
│   │       └── timer.css                  # Gaya CSS lengkap aplikasi (glassmorphism, anim, dock)
│   ├── components/                        # Komponen antarmuka pengguna (Vue SFC)
│   │   ├── AtmosphereDock.vue             # Panel pengaturan dock (Bahasa, Preset Latar, Link/Upload, Hujan)
│   │   └── TimerCard.vue                  # Kartu pengatur waktu melingkar (SVG Dial, Timer, Kontrol)
│   ├── composables/                       # Logika reaktif terpisah (Vue Composables)
│   │   ├── useCircularDial.js             # Logika interaksi drag & kalkulasi sudut putaran SVG ring
│   │   ├── useRainCanvas.js               # Sistem partikel kanvas 2D untuk simulasi hujan & cipratan air
│   │   ├── useThemePrefs.js               # Manajemen tema, video/gambar latar, bahasa, & cookie
│   │   └── useTimer.js                    # Logika hitung mundur, status timer, & format waktu
│   ├── constants/                         # Nilai konstanta aplikasi
│   │   └── themes.js                      # Definisi preset tema, warna aksen, gradien, & konfigurasi hujan
│   ├── i18n/                              # Pengaturan multi-bahasa (vue-i18n)
│   │   ├── index.js                       # Inisialisasi instansi Vue I18n
│   │   └── locales.js                     # Kamus terjemahan (Bahasa Indonesia 'id' & English 'en')
│   ├── utils/                             # Fungsi utilitas pembantu
│   │   └── cookie                      # Salinan file animasi latar tema Kafe (root public)
│   ├── cafe.gif.gif.js                      # Utilitas penyimpanan & pembacaan cookie peramban
│   ├── App.vue                            # Komponen root aplikasi (orchestator latar, dock, & timer)
│   └── main.js                            # Titik masuk utama aplikasi (inisialisasi Vue & plugin)
├── .editorconfig                          # Standar format kode editor (indentasi, charset, newline)
├── .gitattributes                         # Konfigurasi penanganan atribut Git
├── .gitignore                             # Daftar berkas/folder yang diabaikan oleh Git
├── .oxlintrc.json                         # Konfigurasi linter Oxlint
├── .prettierrc.json                       # Konfigurasi pemformat kode Prettier
├── eslint.config.js                       # Konfigurasi flat config ESLint (Vue, JS, Prettier)
├── index.html                             # Berkas HTML template utama
├── jsconfig.json                          # Pemetaan alias modul JS (@ -> ./src)
├── package.json                           # Metadata proyek, pustaka dependensi, & skrip CLI
├── package-lock.json                      # Kunci versi dependensi npm
├── PROJECT_STRUCTURE.md                   # Dokumen struktur & arsitektur proyek (berkas ini)
├── README.md                              # Dokumentasi ringkas bawaan template Vite
└── vite.config.js                         # Konfigurasi bundler Vite (plugin Vue & Tailwind CSS)
```

---

## 3. Rincian & Fungsi Setiap Berkas (File Breakdown)

### 3.1. Berkas Root & Konfigurasi

| Berkas | Deskripsi & Fungsi |
| :--- | :--- |
| `package.json` | Mendefinisikan paket dependensi (Vue 3, vue-i18n, Tailwind CSS, raindrop-fx, oxlint, eslint) dan perintah skrip (`dev`, `build`, `lint`, `format`). |
| `vite.config.js` | Mengatur konfigurasi build Vite, integrasi `@vitejs/plugin-vue`, `@tailwindcss/vite`, serta konfigurasi alias `@` mengarah ke folder `/src`. |
| `index.html` | Entry point dokumen web tempat elemen mount `#app` berada. Memuat favicon dan script `/src/main.js`. |
| `eslint.config.js` | Mengatur aturan linting menggunakan flat config ESLint versi terbaru yang mendukung Vue 3 SFC dan format Prettier. |
| `.prettierrc.json` | Konfigurasi pemformatan kode otomatis untuk menjaga kerapian penulisan skrip dan template. |
| `jsconfig.json` | Membantu intellisense IDE dalam mengenali path alias `@/*` ke `./src/*`. |

---

### 3.2. Entry Point & Komponen Utama (`src/`)

#### `src/main.js`
- **Fungsi**: Membuka instansi aplikasi Vue via `createApp(App)`.
- Memasang plugin `i18n` untuk dukungan terjemahan multi-bahasa.
- Melakukan *mount* ke elemen `#app`.

#### `src/App.vue`
- **Fungsi**: Komponen induk yang menggabungkan seluruh modul aplikasi:
  1. **Latar Media**: Memeriksa apakah latar aktif berupa video (`<video>`) atau gambar animasi (`<img>`). Dilengkapi penanganan `@load` untuk memulihkan tampilan dan `@error` jika media gagal dimuat.
  2. **Gradien Latar Fallback**: Menampilkan gradien CSS dinamis sesuai tema aktif saat media sedang dimuat atau tidak tersedia.
  3. **Lapisan Atmosfer & Kanvas Hujan**: Mengatur elemen `<div class="ambient-atmosphere">` dan `<canvas>` untuk efek hujan.
  4. **Komponen Anak**: Menghubungkan data preferensi ke `<AtmosphereDock>` dan status pengatur waktu ke `<TimerCard>`.

---

### 3.3. Komponen Antarmuka (`src/components/`)

#### `src/components/AtmosphereDock.vue`
- **Fungsi**: Tombol pemicu (*dock toggle*) dan panel popover (*glassmorphism panel*) di pojok kiri atas untuk mengatur:
  - **Bahasa**: Pengalihan cepat antara Bahasa Indonesia dan English.
  - **Preset Latar**: Memilih tema preset (Teras Teduh, Kafe Malam, Hutan Gugur).
  - **Unggah Media Lokal**: Masukan file media lokal (gambar/GIF/video).
  - **Tautan Eksternal**: Masukan URL media eksternal (misal: link GIF dari web).
  - **Efek Hujan**: Tombol switch aktif/nonaktif dan pemilihan intensitas (Gerimis, Sedang, Deras).

#### `src/components/TimerCard.vue`
- **Fungsi**: Kartu visual pengatur waktu di tengah layar:
  - **Input Menit**: Input numerik untuk mengatur durasi (1–720 menit).
  - **Circular SVG Progress Ring**: Cincin SVG yang menampilkan sisa waktu dengan warna gradien tema (`#themeGlow`), efek drop shadow, serta tombol geser (*knob*).
  - **Pusat Waktu**: Menampilkan jam/menit/detik terformat (`formattedTime`), badge tambahan jam jika >60 menit, dan teks status timer.
  - **Tombol Aksi**: Tombol Mulai (*Start*), Jeda (*Pause*), dan Reset.

---

### 3.4. Logika Reaktif / Composables (`src/composables/`)

#### `src/composables/useTimer.js`
- Mengatur logika penghitungan waktu fokus:
  - Variabel reaktif: `timeLeft`, `totalSeconds`, `isRunning`, `hasStarted`, `isFilling`.
  - Animasi lingkaran: menghitung keliling (`circumference`), *dashoffset* SVG progress, dan posisi knob rotasi.
  - Format waktu cerdas: otomatis mengubah ke format `HH:MM:SS` bila durasi melebihi 1 jam atau `MM:SS` bila di bawah 1 jam.
  - Metode operasional: `startTimer()`, `pauseTimer()`, `resetTimer()`, `applyMinutes()`.

#### `src/composables/useCircularDial.js`
- Menangani interaksi seret (*drag & drop*) pada cincin SVG:
  - Menghitung sudut pointer relatif terhadap titik pusat lingkaran (`Math.atan2`).
  - Mendeteksi transisi melewati titik jam 12 (*wrap-around*) untuk mengakumulasikan durasi putaran penuh (hingga 12 putaran / 720 menit).
  - Mengikat event listener `pointermove` dan `pointerup` secara dinamis ke window dan membersihkannya saat unmounted.

#### `src/composables/useRainCanvas.js`
- Mengelola sistem partikel cuaca hujan 2D berbasis HTML5 Canvas:
  - Menyesuaikan ukuran kanvas secara responsif terhadap resolusi layar peramban.
  - Membuat partikel tetesan air hujan (`drops`) dengan kedalaman (*depth*), panjang, dan kecepatan acak.
  - Menghasilkan efek percikan dan riak gelombang air (`splashes` & ripple) saat tetesan menyentuh area bawah layar (*groundY*).
  - Memanfaatkan `requestAnimationFrame` untuk performa render 60 FPS yang mulus serta mematikan loop saat efek dinonaktifkan.

#### `src/composables/useThemePrefs.js`
- Mengelola pengaturan tema dan preferensi pengguna:
  - Inisialisasi preferensi dari cookie peramban saat pertama kali dibuka guna mencegah *flicker*.
  - Menentukan URL media aktif (video atau gambar) berdasarkan preset maupun input kustom (file Blob atau URL eksternal).
  - Menyimpan otomatis perubahan preferensi ke cookie menggunakan `watch`.

---

### 3.5. Konstanta, Internasionalisasi, & Utilitas

#### `src/constants/themes.js`
- Menyimpan konfigurasi preset tema:
  - `THEME_PRESETS`: Daftar tema (`breeze`, `cafe`, `autumn`) lengkap dengan path berkas `media`, gradien fallback CSS, dan kode warna aksen tombol/cincin.
  - `RAIN_INTENSITY_CONFIG`: Parameter partikel hujan untuk masing-masing level: `gerimis`, `sedang`, dan `deras` (jumlah tetesan, kecepatan, arah angin, dan opasitas).
  - `COOKIE_NAME`: Nama kunci penyimpanan cookie (`focus_timer_prefs_v3`).

#### `src/i18n/locales.js` & `src/i18n/index.js`
- Kamus teks terjemahan untuk antarmuka pengguna dalam dua bahasa:
  - Bahasa Indonesia (`id`)
  - English (`en`)
- Mencakup teks untuk dock pengaturan, label tema, status timer, dan tombol aksi.

#### `src/utils/cookie.js`
- Berisi fungsi pembantu:
  - `setCookie(name, value, days)`: Menyimpan data objek JSON terenkripsi ke cookie dengan parameter `SameSite=Lax`.
  - `getCookie(name)`: Mengambil dan mem-parsing data JSON dari cookie peramban.

#### `src/assets/styles/timer.css`
- Berisi tata letak dan desain visual aplikasi:
  - Gaya *glassmorphism* (panel kaca transparan dengan efek `backdrop-filter: blur`).
  - Posisi absolut untuk media latar, kanvas hujan, dock pojok atas, dan kartu tengah.
  - Animasi transisi popover, efek glow cincin waktu, dan tipografi antarmuka.

---

## 4. Alur Kerja Data (Architecture & Data Flow)

```text
               +----------------------------------+
               |        Cookie Browser             |
               |     (focus_timer_prefs_v3)       |
               +-----------------+----------------+
                                 | Inisialisasi & Simpan Perubahan
                                 v
                     +-----------------------+
                     |    useThemePrefs()    |
                     +---+---------------+---+
                         |               |
       Preset/Media/Lang |               | Efek Hujan & Intensitas
                         v               v
                +----------------+     +-------------------+
                |    App.vue     |---->|   useRainCanvas   |
                +---+--------+---+     |  (Partikel 2D)    |
                    |        |         +-------------------+
        State & Cmd |        | Props & Emit
                    v        v
    +-------------------+  +--------------------+
    |     TimerCard     |  |   AtmosphereDock   |
    +---------+---------+  +--------------------+
              |
              | Interaksi Sudut Putaran
              v
    +-------------------+
    |  useCircularDial  |
    +---------+---------+
              | Update Menit
              v
    +-------------------+
    |     useTimer      |
    +-------------------+
```

---

## 5. Ringkasan Perbaikan Aset Tema Kafe (`cafe.gif`)

Sebelumnya terjadi kendala di mana tema Kafe Malam tidak memunculkan gambar animasi GIF saat dipilih:
1. **Masalah**: File di folder `public/` bernama `cafe.gif.gif` (terjadi akibat duplikasi ekstensi di OS Windows) dan belum berada di dalam subdirektori `backgrounds/`, sedangkan konfigurasi tema mengarah ke `/backgrounds/cafe.gif`.
2. **Solusi**: Dibuat direktori `public/backgrounds/` dan disiapkan berkas `cafe.gif` baik di dalam `public/backgrounds/` maupun di root `public/`, serta ditambahkan penanganan `@load` pada tag `<img>` di `src/App.vue` agar tampilan langsung pulih ketika aset selesai dimuat.

---

## 6. Desain & Fitur Responsivitas Mobile

Aplikasi telah dioptimalkan secara mendalam untuk mendukung berbagai ukuran layar, khususnya perangkat seluler (*mobile devices*):
1. **Dynamic Viewport (`100dvh`) & Safe Area Insets**:
   - Menggunakan `100dvh` (Dynamic Viewport Height) untuk menghindari isu terpotongnya konten oleh bilah navigasi dan URL bar dinamis di iOS Safari dan Chrome Android.
   - Mengintegrasikan variabel `env(safe-area-inset-top)` dsb. sehingga komponen tidak terhalang oleh *notch*, *Dynamic Island*, maupun gesture indicator di bagian bawah layar.
2. **Pencegahan Auto-Zoom iOS**:
   - Input menit dan URL diatur dengan font minimum 16px pada tampilan mobile serta konfigurasi `viewport-fit=cover`, mencegah perilaku Safari yang otomatis memperbesar halaman saat mengetik.
   - Input durasi dilengkapi `inputmode="numeric"` dan `pattern="[0-9]*"` agar langsung membuka numeric keypad di ponsel.
3. **Penyempurnaan Interaksi Sentuh (Touch UX)**:
   - Penggunaan `setPointerCapture` dan penanganan `pointercancel` pada [useCircularDial.js](src/composables/useCircularDial.js) memastikan pergerakan jari saat memutar cincin waktu tidak terputus meskipun jari bergerak cepat atau sedikit keluar dari area SVG.
   - Ukuran tombol aksi dan kontrol disesuaikan dengan target sentuh standar minimal 44px.
4. **Dock Pengaturan & Backdrop Dismiss**:
   - Menampilkan *backdrop overlay* saat panel pengaturan terbuka di mobile, memungkinkan pengguna menutup panel dengan sekali ketuk di luar area pengaturan.
   - Panel pengaturan dibatasi tingginya dengan *vertical scroll* halus sehingga semua opsi tetap dapat diakses di layar pendek.
5. **Mode Landscape & Layar Kompak**:
   - Media query khusus untuk mode landscape ponsel (`max-height: 540px`) yang secara otomatis menyusutkan ukuran dial dan menyesuaikan margin agar tidak ada elemen yang terpotong.
   - Skalabilitas partikel hujan pada [useRainCanvas.js](src/composables/useRainCanvas.js) proporsional terhadap luas layar ponsel untuk menjaga performa stabil 60 FPS dan menghemat konsumsi baterai.

---

## 7. Panduan Menjalankan Aplikasi

```bash
# 1. Memasang dependensi
npm install

# 2. Menjalankan server pengembangan lokal (hot-reload)
npm run dev

# 3. Melakukan build produksi
npm run build

# 4. Meninjau hasil build lokal
npm run preview

# 5. Menjalankan pemeriksaan kode (linting)
npm run lint
```
