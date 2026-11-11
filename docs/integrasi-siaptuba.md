# Integrasi dengan SIAPTUBA

MADUARO TUBA (repo `verifikasi-rka`, sebelumnya bernama Verifikasi RKA) berjalan sebagai aplikasi terpisah. SIAPTUBA hanya:

1. menampilkan kartu modul yang membuka aplikasi ini (modul eksternal), dan
2. menjadi penyedia login (SSO OAuth2 Passport).

Tidak ada kode SIAPTUBA yang perlu diubah; semua langkah dilakukan lewat panel admin SIAPTUBA.

## 1. Daftarkan OAuth client (SSO)

Di SIAPTUBA buka **/admin/oauth-client**, buat client baru:

| Isian        | Nilai                                                                                                   |
| ------------ | ------------------------------------------------------------------------------------------------------- |
| Nama         | MADUARO TUBA                                                                                            |
| Redirect URI | `{APP_URL}/auth/siaptuba/callback`, mis. `https://maduaro.tulangbawangkab.go.id/auth/siaptuba/callback` |
| Jenis        | Confidential (punya client secret)                                                                      |

Salin Client ID dan Client Secret ke `.env` aplikasi ini:

```env
APP_URL=https://maduaro.tulangbawangkab.go.id
SIAPTUBA_BASE_URL=https://siaptuba.tulangbawangkab.go.id
SIAPTUBA_CLIENT_ID=...
SIAPTUBA_CLIENT_SECRET=...
ADMIN_SIAPTUBA_IDS=<id user SIAPTUBA admin BPKAD>
```

Alur login: tombol "Masuk dengan akun SIAPTUBA" → `/oauth/authorize` SIAPTUBA → callback menukar kode di
`/oauth/token` → profil diambil dari `/api/sso/user` (id, nama, email, foto, OPD).

SIAPTUBA tidak mengirim peran, sehingga peran dikelola di aplikasi ini (PRD D6):

- ID di `ADMIN_SIAPTUBA_IDS` otomatis menjadi **admin** setiap login.
- Pengguna lain masuk sebagai "belum ada akses" sampai admin memberinya peran **verifikator** di menu _Pengguna_.

## 2. Tambahkan kartu modul eksternal

Di SIAPTUBA buka **/admin/module**, tambahkan sub-modul di bawah modul induk **BPKAD**:

| Kolom             | Nilai                                                                                                |
| ----------------- | ---------------------------------------------------------------------------------------------------- |
| name              | MADUARO TUBA                                                                                         |
| slug              | `verifikasi-rka`                                                                                     |
| description       | Manajemen Data keuangan dan Rencana Organisasi Tulang Bawang: penyusunan, verifikasi & reviu PRA-RKA |
| icon              | `bx bx-check-shield`                                                                                 |
| is_external       | ya                                                                                                   |
| url               | `{APP_URL}`                                                                                          |
| target            | `_blank`                                                                                             |
| required_role     | peran SIAPTUBA yang boleh melihat kartu, mis. `admin,bpkad_operator_akuntansi`                       |
| status, is_active | `active`, ya                                                                                         |

Kartu hanya mengatur siapa yang _melihat_ tautan; hak akses sebenarnya tetap diperiksa aplikasi ini setelah SSO.
