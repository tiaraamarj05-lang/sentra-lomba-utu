# Sentra Lomba & Kolaborasi Mahasiswa UTU

Aplikasi web full-stack untuk direktori perlombaan mahasiswa, pelacak tenggat waktu otomatis, **Team Matchmaking Lintas Program Studi**, **Ruang Diskusi Tim & Chat Mahasiswa**, serta panel verifikasi & ekspor SIMKATMAWA Biro Akademik dan Kemahasiswaan **Universitas Teuku Umar (UTU)**.

## Mode 100% Offline & Akses Multi-Device (HP, Tablet/iPad, Laptop, PC)

- Seluruh pustaka frontend (`React 18`, `ReactDOM 18`, `Babel Standalone`, `Tailwind CSS`, dan `Lucide Icons`) telah dibundel secara lokal di `frontend/vendor/` sehingga aplikasi berjalan **100% offline** tanpa internet.
- Server HTTP Python mendengarkan di `0.0.0.0:8000` sehingga HP Android/iPhone, iPad, Tablet, maupun Laptop lain dalam satu jaringan Wi-Fi / Hotspot yang sama dapat langsung mengakses aplikasi.

### Cara Menjalankan
1. Jalankan server dari terminal atau klik dua kali `start.bat`:
   ```powershell
   python backend/server.py
   ```
2. Terminal akan otomatis menampilkan alamat akses lokal (`http://127.0.0.1:8000`) dan alamat IP Wi-Fi/LAN (`http://<IPv4-Laptop>:8000`) untuk dibuka di HP/Tablet/Laptop lain.

## Akun Demo Cepat (1-Klik Login di Antarmuka)
- **Mahasiswa Aktif UTU (Default Demo):** `farhan.ti@utu.ac.id` / sandi `utu2026` (NIM `2205903040` — Teknologi Informasi)
- **Mahasiswa Prodi Lain:** `putri.manajemen@utu.ac.id`, `rahmat.agribisnis@utu.ac.id`, `aisyah.kelautan@utu.ac.id`, `arif.industri@utu.ac.id`, `riska.ilkom@mhs.utu.ac.id`, `naufal.fkm@mhs.utu.ac.id` (sandi `utu2026`)
- **Admin Biro Akademik & Kemahasiswaan UTU:** `kemahasiswaan@utu.ac.id` / sandi `utu2026`

## Fitur Utama
1. **Dashboard Utama & Statistik Real-time**
2. **Direktori Agregator Lomba + Filter Cerdas + Ajukan Info Lomba**
3. **Deadline Tracker (Merah < 3 hari, Kuning 3–7 hari, Hijau > 7 hari) & Bookmark**
4. **Profil Portofolio Keahlian, Validasi NIM 10 Digit UTU & Lencana Terverifikasi Kampus**
5. **Team Matchmaking Lintas Program Studi + Direct Invite (Undang Kandidat)**
6. **Ruang Diskusi Tim & Pesan Pribadi (DM) Real-Time (Auto-polling 3 detik, Responsif Mobile & Desktop)**
7. **Pelaporan Capaian Prestasi & Sertifikat + Panel Admin Biro & Export CSV SIMKATMAWA**
