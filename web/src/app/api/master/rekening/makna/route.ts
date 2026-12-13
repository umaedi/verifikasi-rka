import { NextResponse, type NextRequest } from "next/server";
import { apiUser } from "@/lib/api";
import { audit } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { lengkapiRekening } from "@/lib/rekeningPilihan";
import { embedTeks, GalatSaran, jelaskanKueri, lewatBatas, saranAiAktif } from "@/lib/saranAi";

const BATAS = 12;
const BONUS = 0.05;

// Pencarian kode rekening belanja berdasarkan makna (D53): dipakai bila pencarian kata kunci tidak
// menemukan apa pun (mis. "zoom", "chat gpt"). Hibrida:
//   1. kemiripan makna: kueri dijelaskan LLM (mis. "zoom" -> aplikasi konferensi video berlangganan), dijadikan
//      embedding, dicocokkan dengan pgvector;
//   2. bonus kecil (BONUS) bila pengetahuan AI memuat semua kata pencarian (spasi/tanda baca diabaikan), mis.
//      nama produk. Bonus, bukan prioritas mutlak: kata umum ("rusak", "tiket") tidak boleh mengalahkan makna.
// Yang dikembalikan tetap uraian & keterangan resmi master_rekening (pengetahuan AI tidak ditampilkan).
export async function GET(req: NextRequest) {
  const auth = await apiUser();
  if (auth.error) return auth.error;
  if (!saranAiAktif()) return NextResponse.json({ message: "Pencarian AI tidak diaktifkan." }, { status: 404 });
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 200);
  if (q.length < 2) return NextResponse.json({ data: [] });
  if (lewatBatas(auth.user.id)) return NextResponse.json({ message: "Terlalu banyak permintaan AI. Tunggu sebentar." }, { status: 429 });

  let vektor: number[];
  try {
    vektor = await embedTeks(await jelaskanKueri(q));
  } catch (e) {
    if (e instanceof GalatSaran) return NextResponse.json({ message: e.message }, { status: 502 });
    throw e;
  }
  const literal = `[${vektor.join(",")}]`;
  // kata ≥3 huruf, huruf kecil tanpa spasi/tanda baca: "Chat GPT" -> ["chat", "gpt"] cocok dengan "ChatGPT"
  const kata = [...new Set(q.toLowerCase().split(/\s+/).map((k) => k.replace(/[^a-z0-9]/g, "")).filter((k) => k.length >= 3))].slice(0, 5);
  const rows = await prisma.$queryRaw<{ kode: string; uraian: string; keterangan: string; skor: number; cocok: boolean }[]>`
    SELECT m.kode, m.uraian, m.keterangan, 1 - (c.embedding <=> ${literal}::vector) AS skor,
      (cardinality(${kata}::text[]) > 0 AND NOT EXISTS (
        SELECT 1 FROM unnest(${kata}::text[]) k
        WHERE strpos(regexp_replace(lower(c.pengetahuan_ai), '[^a-z0-9]', '', 'g'), k) = 0)) AS cocok
    FROM rekening_cari c JOIN master_rekening m ON m.kode = c.kode
    WHERE m.status = 'aktif' AND m.level = 'sub_rincian_objek'
    ORDER BY (c.embedding <=> ${literal}::vector) - CASE WHEN cardinality(${kata}::text[]) > 0 AND NOT EXISTS (
        SELECT 1 FROM unnest(${kata}::text[]) k
        WHERE strpos(regexp_replace(lower(c.pengetahuan_ai), '[^a-z0-9]', '', 'g'), k) = 0) THEN ${BONUS}::float8 ELSE 0.0 END
    LIMIT ${BATAS}`;
  await audit(auth.user.id, "cari_rekening_ai", "master_rekening", "", { q, teratas: rows[0]?.kode ?? null });
  const data = await lengkapiRekening(rows.map(({ kode, uraian, keterangan }) => ({ kode, uraian, keterangan })));
  return NextResponse.json({ data, skor: Object.fromEntries(rows.map((r) => [r.kode, Number(r.skor.toFixed(3))])) });
}
