# CueCam

Aplikasi cue untuk sutradara dan cameraman. Sutradara memilih tipe shot, kamera, dan deskripsi (misal "SHOT PAK ABC"). Cameraman melihat perintahnya layar penuh di HP, lengkap dengan kedip, bunyi, dan tally ON AIR.

## Akses
* **PIN control**: panel sutradara, kirim cue, tally, pengaturan kamera.
* **PIN view**: hanya tampilan cameraman.

Login tersimpan 30 hari per perangkat.

## Environment variable (Vercel)
| Nama | Fungsi |
| --- | --- |
| `CONTROL_PIN` | PIN akses control |
| `VIEW_PIN` | PIN akses view |
| `AUTH_SECRET` | Kunci untuk menandatangani cookie login |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | Otomatis terisi saat Upstash Redis disambungkan dari Vercel Marketplace |

Tanpa Redis aplikasi tetap jalan dalam mode sementara (memori server), tapi cue bisa hilang. Sambungkan Upstash Redis lewat tab Storage di project Vercel, lalu redeploy.

## Jalankan lokal
```
npm run dev
```
Buka http://localhost:3000. PIN lokal default: `control123` dan `view123`.
