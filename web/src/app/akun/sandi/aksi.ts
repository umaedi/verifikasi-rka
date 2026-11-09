"use server";

import { redirect } from "next/navigation";
import { audit, getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { cekSandiBaru, cocokSandi, hashSandi } from "@/lib/sandi";
import { createSession } from "@/lib/session";

export type HasilSandi = { galat?: string } | null;

export async function gantiSandi(_: HasilSandi, form: FormData): Promise<HasilSandi> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!user.passwordHash) return { galat: "Akun ini tidak memakai kata sandi (akun pengembangan/SSO)." };
  const lama = String(form.get("lama") ?? "");
  const baru = String(form.get("baru") ?? "");
  const ulang = String(form.get("ulang") ?? "");
  if (!(await cocokSandi(lama, user.passwordHash))) return { galat: "Kata sandi saat ini salah." };
  const salah = cekSandiBaru(baru, user.nip);
  if (salah) return { galat: salah };
  if (baru !== ulang) return { galat: "Ulangi kata sandi baru dengan sama persis." };
  if (baru === lama) return { galat: "Kata sandi baru harus berbeda dari kata sandi saat ini." };

  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await hashSandi(baru), wajibGantiSandi: false, sandiDiubahAt: new Date() },
  });
  await audit(user.id, "ganti_sandi", "user", user.id);
  // sesi lain (perangkat lain) gugur karena sandi_diubah_at; sesi ini diperbarui
  await createSession(user.id);
  redirect("/?sandi=diganti");
}
