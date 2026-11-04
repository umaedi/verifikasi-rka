import { revalidatePath } from "next/cache";
import { Badge, Card, Empty, PageHeader } from "@/components/ui";
import { audit, requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { waktu } from "@/lib/format";

export const metadata = { title: "Pengguna" };

const PERAN = { admin: "Admin", verifikator: "Verifikator", none: "Belum ada akses" } as const;

async function ubahPeran(formData: FormData) {
  "use server";
  const admin = await requireUser(["admin"]);
  const id = String(formData.get("id"));
  const role = String(formData.get("role"));
  if (!(role in PERAN)) throw new Error(`Peran tidak dikenal: ${role}`);
  if (id === admin.id && role !== "admin") throw new Error("Admin tidak dapat menurunkan perannya sendiri.");
  await prisma.user.update({ where: { id }, data: { role: role as keyof typeof PERAN } });
  await audit(admin.id, "set_role", "user", id, { role });
  revalidatePath("/admin/pengguna");
}

export default async function PenggunaPage() {
  const me = await requireUser(["admin"]);
  const users = await prisma.user.findMany({ orderBy: [{ role: "asc" }, { nama: "asc" }] });
  return (
    <>
      <PageHeader
        title="Pengguna"
        subtitle="Pengguna masuk dengan akun SIAPTUBA. Akun baru berstatus 'Belum ada akses' sampai admin memberinya peran."
      />
      <Card bodyClass="overflow-x-auto">
        {users.length === 0 ? (
          <Empty>Belum ada pengguna.</Empty>
        ) : (
          <table className="tbl">
            <thead><tr><th>Nama</th><th>OPD</th><th>Peran</th><th>Login terakhir</th><th /></tr></thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td><span className="font-semibold text-heading">{u.nama}</span><p className="text-xs text-muted">{u.email ?? u.siaptubaId}</p></td>
                  <td>{u.opdNama ?? "-"}</td>
                  <td><Badge tone={u.role === "admin" ? "primary" : u.role === "verifikator" ? "success" : "secondary"}>{PERAN[u.role]}</Badge></td>
                  <td className="text-xs">{waktu(u.lastLoginAt)}</td>
                  <td>
                    {u.id !== me.id && (
                      <form action={ubahPeran} className="flex gap-2">
                        <input type="hidden" name="id" value={u.id} />
                        <select name="role" defaultValue={u.role} className="input !w-auto py-1">
                          {Object.entries(PERAN).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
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
