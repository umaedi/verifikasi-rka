#!/usr/bin/env node
// Otomasi penyusunan PRA-RKA lewat browser, seperti operator bidang mengisinya sendiri:
// login NIP + sandi → Susun PRA-RKA → pilih sub kegiatan → Buat PRA-RKA → isi indikator & rincian
// → Simpan → Pra-cek → Ajukan ke Kepala Bidang. Berhenti (tanpa mengajukan) bila pra-cek
// menemukan Error.
//
//   cd tools/otomasi && npm install                     # sekali
//   PRA_RKA_SANDI='…' node susun_pra_rka.mjs --nip 198012012008011013
//
// Opsi:
//   --url <alamat>      default https://maduaro.tulangbawangkab.go.id
//   --nip <NIP>         akun operator SKPD (wajib); sandi dari PRA_RKA_SANDI atau ditanyakan
//   --skenario <n>      pakai skenario ke-n saja (1..3); default: yang pertama belum dipakai SKPD
//   --lambat <ms>       jeda antar-aksi agar mudah diikuti (default 250)
//   --headless          tanpa jendela browser
//   --tahan             biarkan browser terbuka di akhir (tekan Enter untuk menutup)
// CHROME_BIN menimpa lokasi Chrome.
import { parseArgs } from "node:util";
import { createInterface } from "node:readline/promises";
import { chromium } from "playwright-core";

// Kode sub kegiatan penunjang X.XX.01.2.02.xxxx dikonkretkan aplikasi ke bidang urusan SKPD,
// jadi pemilihan memakai akhiran kode. Isian dirancang lolos pra-cek tanpa Error.
const SKENARIO = [
  {
    cari: "Penyediaan Gaji dan Tunjangan ASN", akhiranKode: ".01.2.02.0001",
    sumberDana: "Dana Alokasi Umum", lokasi: "Kab. Tulang Bawang", sasaran: "ASN Dinas",
    capaian: ["Persentase Pemenuhan Layanan Penunjang", "100 Persen"], keluaran: "30",
    hasil: ["Persentase realisasi anggaran", "90 Persen"],
    rincian: [
      { rekening: "5.1.01.01.001.00001", uraian: "Belanja Gaji Pokok PNS", koefisien: [["1", "Tahun"]], harga: "2079922233" },
      { rekening: "5.1.01.01.002.00001", uraian: "Belanja Tunjangan Keluarga PNS", koefisien: [["1", "Tahun"]], harga: "176843459" },
    ],
  },
  {
    cari: "Penyediaan Administrasi Pelaksanaan Tugas ASN", akhiranKode: ".01.2.02.0002",
    sumberDana: "Dana Alokasi Umum", lokasi: "Kab. Tulang Bawang", sasaran: "ASN Dinas",
    capaian: ["Persentase Pemenuhan Layanan Penunjang", "100 Persen"], keluaran: "12",
    hasil: ["Persentase dokumen administrasi tersedia", "100 Persen"],
    rincian: [
      { rekening: "5.1.02.01.001.00024", uraian: "Alat Tulis Kantor", koefisien: [["12", "Paket"]], harga: "1500000" },
      { rekening: "5.1.02.01.001.00025", uraian: "Kertas HVS A4 80 gram", koefisien: [["40", "Rim"]], harga: "65000" },
    ],
  },
  {
    cari: "Koordinasi dan Penyusunan Laporan Keuangan Akhir Tahun SKPD", akhiranKode: ".01.2.02.0005",
    sumberDana: "Dana Alokasi Umum", lokasi: "Kab. Tulang Bawang", sasaran: "Pengelola keuangan SKPD",
    capaian: ["Persentase Pemenuhan Layanan Penunjang", "100 Persen"], keluaran: "2",
    hasil: ["Laporan keuangan tersusun tepat waktu", "100 Persen"],
    rincian: [
      { rekening: "5.1.02.01.001.00024", uraian: "Alat Tulis Kantor penyusunan laporan", koefisien: [["2", "Paket"]], harga: "2500000" },
      { rekening: "5.1.02.01.001.00025", uraian: "Kertas dan cover laporan", koefisien: [["10", "Rim"]], harga: "65000" },
    ],
  },
];

const { values: opsi } = parseArgs({
  options: {
    url: { type: "string", default: "https://maduaro.tulangbawangkab.go.id" },
    nip: { type: "string" },
    skenario: { type: "string" },
    lambat: { type: "string", default: "250" },
    headless: { type: "boolean", default: false },
    tahan: { type: "boolean", default: false },
  },
});
const BASE = opsi.url.replace(/\/$/, "");
if (!opsi.nip) gagal("Isi --nip akun operator SKPD.");
const daftar = opsi.skenario ? [SKENARIO[Number(opsi.skenario) - 1]].filter(Boolean) : SKENARIO;
if (!daftar.length) gagal(`--skenario harus 1..${SKENARIO.length}.`);

function gagal(pesan) {
  console.error(`✗ ${pesan}`);
  process.exit(1);
}
const langkah = (t) => console.log(`→ ${t}`);

async function tanya(teks) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const j = await rl.question(teks);
  rl.close();
  return j;
}

/** Combobox aplikasi (components/Combobox.tsx): klik tombol pemicu, ketik, pilih opsi yang cocok. */
async function pilihCombobox(page, pemicu, ketik, cocok) {
  await pemicu.click();
  const input = page.locator('input[role="combobox"]');
  await input.fill(ketik);
  const opsiCocok = page.locator('[role="listbox"] li[role="option"] button').filter({ hasText: cocok }).first();
  await opsiCocok.waitFor({ timeout: 15000 });
  await opsiCocok.click();
}

/** Tunggu hasil pra-cek di layar: "bersih" (tombol Ajukan aktif), "error", atau "tertahan". */
async function tungguPracek(page, batas) {
  const akhir = Date.now() + batas;
  while (Date.now() < akhir) {
    const keadaan = await page.evaluate(() => {
      if (/Error harus diperbaiki/.test(document.body.innerText)) return "error";
      const b = [...document.querySelectorAll("button")].find((x) => /Ajukan ke /.test(x.textContent ?? ""));
      return b && !b.disabled ? "bersih" : null;
    });
    if (keadaan) return keadaan;
    await page.waitForTimeout(1000);
  }
  return "tertahan";
}

async function main() {
  const sandi = process.env.PRA_RKA_SANDI || (await tanya(`Kata sandi NIP ${opsi.nip}: `));
  const browser = await chromium.launch({
    headless: opsi.headless,
    slowMo: Number(opsi.lambat),
    ...(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : { channel: "chrome" }),
  });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.setDefaultTimeout(20000);
  try {
    langkah(`Masuk ke ${BASE} sebagai NIP ${opsi.nip}`);
    await page.goto(`${BASE}/login`);
    await page.locator("#nip").fill(opsi.nip);
    await page.locator("#sandi").fill(sandi);
    await page.getByRole("button", { name: "Masuk" }).click();
    await page.waitForURL((u) => !u.pathname.startsWith("/login") && !u.pathname.startsWith("/auth"));
    if (page.url().includes("/akun/sandi")) gagal("Akun wajib mengganti kata sandi sementara dulu (login manual sekali).");
    if (page.url().includes("/akses")) gagal("Akun belum diberi peran oleh admin.");

    let id = null;
    let sk = null;
    for (const s of daftar) {
      langkah(`Susun PRA-RKA: pilih sub kegiatan "${s.cari}"`);
      await page.goto(`${BASE}/pra-rka/baru`);
      const pemicu = page.getByRole("button", { name: /Pilih sub kegiatan sesuai bidang urusan SKPD/ });
      if (!(await pemicu.count())) {
        gagal((await page.locator("main").innerText()).split("\n").find((l) => /belum|Hubungi/.test(l)) ?? "Halaman Susun PRA-RKA tidak tersedia untuk akun ini (bukan operator SKPD?).");
      }
      await pilihCombobox(page, pemicu, s.cari, s.akhiranKode);
      langkah("Klik Buat PRA-RKA");
      await page.getByRole("button", { name: "Buat PRA-RKA" }).click();
      const hasil = await Promise.race([
        page.waitForURL(/\/pra-rka\/[0-9a-f-]{36}$/).then(() => "dibuat"),
        page.locator(".bg-danger-soft").waitFor().then(() => "galat"),
      ]);
      if (hasil === "dibuat") { id = page.url().split("/").pop(); sk = s; break; }
      const pesan = await page.locator(".bg-danger-soft").innerText();
      if (!/sudah ada/.test(pesan)) gagal(pesan);
      console.log(`  (dilewati: ${pesan.trim()})`);
    }
    if (!id) gagal("Semua skenario sub kegiatan sudah dipakai SKPD ini. Tambahkan skenario baru di SKENARIO.");
    console.log(`  PRA-RKA dibuat: ${BASE}/pra-rka/${id}`);

    langkah("Isi identitas sub kegiatan");
    await pilihCombobox(page, page.locator('[data-kolom="sumberDana"] button').first(), sk.sumberDana, sk.sumberDana);
    await page.locator('[data-kolom="lokasi"] input').fill(sk.lokasi);
    await page.locator('[data-kolom="waktu"] select').nth(0).selectOption("1");
    await page.locator('[data-kolom="waktu"] select').nth(1).selectOption("12");
    await page.locator('[data-kolom="kelompokSasaran"] input').fill(sk.sasaran);

    langkah("Isi indikator kinerja");
    await page.locator('[data-kolom="capaianTolokUkur"] input').fill(sk.capaian[0]);
    await page.locator('[data-kolom="capaianTarget"] input').fill(sk.capaian[1]);
    await page.locator('[data-kolom="keluaranTarget"] input').fill(sk.keluaran);
    await page.locator('[data-kolom="hasilTolokUkur"] input').fill(sk.hasil[0]);
    await page.locator('[data-kolom="hasilTarget"] input').fill(sk.hasil[1]);

    for (const r of sk.rincian) {
      langkah(`Tambah rincian ${r.rekening} — ${r.uraian}`);
      await pilihCombobox(page, page.locator('[data-kolom="tambahRekening"] button').first(), r.rekening, r.rekening);
      // rekening baru ditambahkan di akhir tabel; baris kosongnya adalah baris uraian terakhir
      const baris = page.locator("tr").filter({ has: page.locator('input[placeholder="Uraian item (input manual)"]') }).last();
      await baris.locator('input[placeholder="Uraian item (input manual)"]').fill(r.uraian);
      for (let i = 0; i < r.koefisien.length; i++) {
        if (i > 0) await baris.getByRole("button", { name: /\+ faktor/ }).click();
        const [vol, sat] = r.koefisien[i];
        await baris.locator('input[inputmode="decimal"]').nth(i).fill(vol);
        await baris.locator('input[placeholder="satuan"]').nth(i).fill(sat);
      }
      await baris.locator("td").nth(2).locator("input").fill(r.harga);
    }

    langkah("Simpan");
    await page.getByRole("button", { name: "Simpan" }).click();
    await page.getByText("Tersimpan.").waitFor();
    // Simpan memicu router.refresh() dan halaman dibuat ulang (key = updatedAt). Pra-cek yang diklik
    // sebelum refresh selesai bisa tertimpa status lama "BELUM" sehingga hasilnya tidak dipantau lagi.
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1500);

    langkah("Jalankan pra-cek (diproses worker)");
    await page.getByRole("button", { name: "Pra-cek" }).click();
    const ajukan = page.getByRole("button", { name: /Ajukan ke / });
    let hasilPracek = await tungguPracek(page, 60000);
    if (hasilPracek === "tertahan") {
      console.log("  (status pra-cek tidak diperbarui di layar; memuat ulang halaman)");
      await page.reload();
      hasilPracek = await tungguPracek(page, 60000);
    }
    if (hasilPracek === "tertahan") gagal(`Pra-cek belum selesai dalam 2 menit; pastikan worker berjalan.\n${BASE}/pra-rka/${id}`);
    if (hasilPracek === "error") {
      const panel = await page.locator("section, .card").filter({ hasText: "Pra-cek otomatis" }).first().innerText();
      gagal(`Pra-cek menemukan Error; PRA-RKA tidak diajukan.\n${panel}\n${BASE}/pra-rka/${id}`);
    }
    console.log(`  ${(await page.getByText(/Tidak ada Error/).first().innerText().catch(() => "pra-cek bersih")).trim()}`);

    const tujuan = (await ajukan.innerText()).trim();
    langkah(`Klik ${tujuan}`);
    await ajukan.click();
    await page.getByText(/Menunggu Kepala (Bidang|SKPD)/).first().waitFor();
    console.log(`✓ Selesai: PRA-RKA diajukan dan menunggu persetujuan.\n  ${BASE}/pra-rka/${id}`);

    if (opsi.tahan && !opsi.headless) await tanya("Tekan Enter untuk menutup browser…");
  } catch (e) {
    console.error(`✗ Gagal di halaman ${page.url()}: ${e.message.split("\n")[0]}`);
    process.exitCode = 1;
    if (opsi.tahan && !opsi.headless) await tanya("Tekan Enter untuk menutup browser…");
  } finally {
    await browser.close();
  }
}

main();
