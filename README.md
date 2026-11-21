# StudySpace

StudySpace adalah aplikasi fokus berbasis web: atur timer hingga 12 jam, pilih suasana WebM, nyalakan hujan, dan putar musik latar. Antarmuka menggunakan Vue 3 dan Vite, dengan bahasa Indonesia dan English.

## Fitur

- Timer fokus dengan preset 15, 25, 45, 60 menit, input durasi, stepper, dan dial melingkar. Batas maksimum 720 menit.
- Preset latar WebM teroptimasi untuk Teras Teduh, Kafe Malam, dan Hutan Gugur, ditambah unggah gambar/GIF/video atau URL media. Hujan canvas tetap menjadi efek terpisah.
- Efek hujan canvas dengan pilihan gerimis, sedang, dan deras.
- Musik loop dengan kontrol putar/jeda. Hover sekitar 1,2 detik atau tekan-tahan di ponsel untuk membuka pemilih dua slot musik bawaan, plus impor file atau URL.
- Preferensi bahasa, tema, dan hujan disimpan di cookie browser selama 30 hari. Ringkasan sesi disimpan di `localStorage` browser, sehingga datanya terpisah untuk setiap browser/perangkat. File yang diunggah memakai object URL sementara dan perlu dipilih ulang setelah reload.
- Layout responsif untuk desktop dan perangkat mobile.

## Menjalankan secara lokal

Node.js yang disyaratkan: `^22.18.0 || >=24.12.0`.

```sh
npm install
npm run dev
```

Mode pengembangan menjalankan Vite dan server Node lokal bersamaan. Server membaca riwayat SQLite lama hanya untuk migrasi satu kali ke `localStorage` di browser yang sama. Untuk penggunaan setelah build, jalankan `npm run build` lalu `npm start`; server lokal menyajikan aplikasi di port 3000 (atau nilai `PORT`).

Perintah lain:

```sh
npm run build
npm run preview
npm run lint
npm run format
```

Perhatian: `npm run lint` menjalankan Oxlint dan ESLint dengan opsi `--fix`, sehingga dapat mengubah berkas. Belum ada skrip test pada `package.json`.

## Struktur penting

- `src/App.vue`: menghubungkan timer, preferensi tema, hujan, pemutar musik, dan komponen UI.
- `src/components/`: kartu timer, dock pengaturan, pemutar musik, dan ringkasan sesi.
- `src/composables/`: logika timer, dial pointer, preferensi/cookie, dan animasi hujan.
- `server/index.js`: server aplikasi dan endpoint lokal read-only untuk migrasi ringkasan SQLite lama.
- `src/constants/themes.js`: preset tema dan tingkat intensitas hujan.
- `src/i18n/`: kamus Bahasa Indonesia dan English.
- `src/assets/styles/timer.css`: styling utama.
- `public/backgrounds/` dan `public/music.*`: aset latar dan audio.

Lihat [PROJECT_STRUCTURE.md](PROJECT_STRUCTURE.md) untuk peta arsitektur, perilaku modul, batasan penyimpanan, dan panduan kontribusi yang lebih lengkap.

