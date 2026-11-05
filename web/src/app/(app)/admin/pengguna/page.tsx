import { revalidatePath } from "next/cache";
import type { Role } from "@/generated/prisma/enums";
import { Badge, Card, Empty, PageHeader } from "@/components/ui";
import { audit, requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { waktu } from "@/lib/format";
import { PERAN_LABEL } from "@/lib/peran";

export const metadata = { title: "Pengguna" };

const TONE: Record<Role, "primary" | "success" | "info" | "warning" | "secondary"> = {
  admin: "primary", operator_skpd: "info", verifikator_bapperida: "warning", verifikator_bpkad: "success", none: "secondary",
};

async function ubahPeran(formData: FormData) {
  "use server";
  const admin = await requireUser(["admin"]);
  const id = String(formData.get("id"));
  const role = String(formData.get("role")) as Role;
  if (!(role in PERAN_LABEL)) throw new Error(`Peran tidak dikenal: ${role}`);
  if (id === admin.id && role !== "admin") throw new Error("Admin tidak dapat menurunkan perannya sendiri.");
  const skpdRaw = formData.get("skpdId");
  const skpdId = skpdRaw ? Number(skpdRaw) : null;
  if (role === "operator_skpd" && !skpdId) {
    throw new Error("Operator SKPD wajib dikaitkan dengan SKPD. Pilih SKPD lalu simpan lagi.");
  }
  await prisma.user.update({ where: { id }, data: { role, skpdId } });
  await audit(admin.id, "set_role", "user", id, { role, skpdId });
  revalidatePath("/admin/pengguna");
}

export default async function PenggunaPage() {
  const me = await requireUser(["admin"]);
  const [users, skpdList] = await Promise.all([
    prisma.user.findMany({ orderBy: [{ role: "asc" }, { nama: "asc" }], include: { skpd: { select: { nama: true } } } }),
    prisma.skpd.findMany({ orderBy: [{ urutan: "asc" }, { nama: "asc" }], select: { id: true, nama: true } }),
  ]);
  return (
    <>
      <PageHeader
        title="Pengguna"
        subtitle="Pengguna masuk dengan akun SIAPTUBA. Akun baru berstatus 'Belum ada akses' sampai admin memberinya peran. Operator SKPD hanya melihat PRA-RKA SKPD-nya sendiri."
      />
      <Card bodyClass="overflow-x-auto">
        {users.length === 0 ? (
          <Empty>Belum ada pengguna.</Empty>
        ) : (
          <table className="tbl">
            <thead><tr><th>Nama</th><th>SKPD</th><th>Peran</th><th>Login terakhir</th><th /></tr></thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td><span className="font-semibold text-heading">{u.nama}</span><p className="text-xs text-muted">{u.email ?? u.siaptubaId}</p></td>
                  <td>{u.skpd?.nama ?? <span className="text-muted">{u.opdNama ?? "-"}</span>}</td>
                  <td><Badge tone={TONE[u.role]}>{PERAN_LABEL[u.role]}</Badge></td>
                  <td className="text-xs">{waktu(u.lastLoginAt)}</td>
                  <td>
                    {u.id !== me.id && (
                      <form action={ubahPeran} className="flex flex-wrap gap-2">
                        <input type="hidden" name="id" value={u.id} />
                        <select name="role" defaultValue={u.role} className="input !w-auto py-1">
                          {Object.entries(PERAN_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                        </select>
                        <select name="skpdId" defaultValue={u.skpdId ?? ""} className="input !w-56 py-1">
                          <option value="">— SKPD (untuk operator) —</option>
                          {skpdList.map((s) => <option key={s.id} value={s.id}>{s.nama}</option>)}
                        </select>
                        <button className="btn btn-outline btn-sm">Simpan</button>
                      </form>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </>
  );
}
