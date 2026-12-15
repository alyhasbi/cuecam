# CueCam Switcher

Aplikasi shot calling dari sutradara ke switcherman. Sutradara memilih transisi (CUT, MIX, WIPE), source (CAM 1, VT, GRAFIS, dan lainnya), dan deskripsi (misal "SHOT PAK ABC"), lalu mengirim **STANDBY** (siapkan di preview) atau **TAKE** (langsung ke program). Switcherman melihat perintahnya layar penuh di HP atau tablet, lengkap dengan status PGM dan PVW, kedip warna, bunyi, dan tombol **OK, SIAP** yang terlihat di panel sutradara.

## Akses
* **PIN control**: panel sutradara, kirim perintah, pengaturan source dan transisi.
* **PIN view**: hanya layar switcherman, plus tombol konfirmasi.

Login tersimpan 30 hari per perangkat.

## Environment variable (Vercel)
| Nama | Fungsi |
| --- | --- |
| `CONTROL_PIN` | PIN akses control |
| `VIEW_PIN` | PIN akses view |
| `AUTH_SECRET` | Kunci untuk menandatangani cookie login |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | Otomatis terisi saat Upstash Redis disambungkan dari Vercel Marketplace |

Tanpa database aplikasi tetap jalan: semua endpoint ada di satu function sehingga berbagi memori, dan browser sutradara menyimpan cadangan state lalu mengirimkannya ulang kalau server restart. Untuk lebih andal, sambungkan Upstash Redis lewat tab Storage di project Vercel, lalu redeploy.

## Jalankan lokal
```
npm run dev
```
Buka http://localhost:3000. PIN lokal default: `control123` dan `view123`.
