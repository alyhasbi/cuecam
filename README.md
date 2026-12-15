# CueCam

Perintah dari sutradara ke switcherman. Sutradara memilih **kamera**, **transisi** (CUT, MIX, WIPE, dan lainnya), dan menulis **pesan** (misal "FOCUS KE ABC"), lalu menekan KIRIM. Layar switcherman di HP atau tablet langsung menampilkan ketiganya dalam huruf besar, dengan kedip, bunyi, dan tombol OK yang terlihat di panel sutradara.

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
