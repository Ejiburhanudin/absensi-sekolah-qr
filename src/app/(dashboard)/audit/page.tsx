import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { AuditAction, AuditTableName, Json } from "@/types/database";

export const dynamic = "force-dynamic";
export const metadata = { title: "Jejak Audit | Absensi Sekolah QR" };

const pageSize = 25;
const filterSchema = z.object({
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  actor: z.union([z.literal("all"), z.literal("system"), z.uuid()]).optional(),
  table: z
    .union([
      z.literal("all"),
      z.literal("students"),
      z.literal("attendance"),
      z.literal("attendance_settings"),
      z.literal("classes"),
      z.literal("profiles"),
      z.literal("parent_access_tokens"),
    ])
    .optional(),
  action: z
    .union([
      z.literal("all"),
      z.literal("insert"),
      z.literal("update"),
      z.literal("delete"),
    ])
    .optional(),
  page: z.coerce.number().int().min(1).optional(),
});

const tableLabels: Record<AuditTableName, string> = {
  students: "Siswa",
  attendance: "Absensi",
  attendance_settings: "Pengaturan",
  classes: "Kelas",
  profiles: "Profil",
  parent_access_tokens: "Tautan orang tua",
};

const actionLabels: Record<AuditAction, string> = {
  insert: "Tambah",
  update: "Ubah",
  delete: "Hapus",
};

type AuditEntry = {
  id: string;
  occurred_at: string;
  actor_id: string | null;
  actor_role: string | null;
  action: AuditAction;
  table_name: AuditTableName;
  record_id: string;
  old_data: Json | null;
  new_data: Json | null;
  request_source: string;
};

type ActorOption = {
  id: string;
  full_name: string;
  role: string;
};

function isJsonObject(value: Json | null): value is { [key: string]: Json | undefined } {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function jsonLabel(value: Json | undefined): string {
  if (value === undefined) return "—";
  if (value === null) return "null";
  if (typeof value === "object") return JSON.stringify(value);
  if (typeof value === "boolean") return value ? "Ya" : "Tidak";
  return String(value);
}

function getChangedKeys(entry: AuditEntry): string[] {
  const oldData = isJsonObject(entry.old_data) ? entry.old_data : {};
  const newData = isJsonObject(entry.new_data) ? entry.new_data : {};
  return [...new Set([...Object.keys(oldData), ...Object.keys(newData)])]
    .filter(
      (key) => JSON.stringify(oldData[key]) !== JSON.stringify(newData[key]),
    )
    .sort();
}

function pageHref(
  current: Record<string, string>,
  page: number,
): string {
  const params = new URLSearchParams(current);
  params.set("page", String(page));
  return `/audit?${params.toString()}`;
}

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireRole(["admin"]);
  const rawParams = await searchParams;
  const query = Object.fromEntries(
    Object.entries(rawParams).map(([key, value]) => [
      key,
      Array.isArray(value) ? value[0] : value,
    ]),
  );
  const parsed = filterSchema.safeParse(query);
  const filters = parsed.success
    ? parsed.data
    : { actor: "all" as const, table: "all" as const, action: "all" as const, page: 1 };
  const page = filters.page ?? 1;
  const supabase = await createClient();

  const [
    { data: actorRows, error: actorError },
    auditQuery,
  ] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, full_name, role")
      .order("full_name"),
    (async () => {
      let request = supabase
        .from("audit_logs")
        .select(
          "id, occurred_at, actor_id, actor_role, action, table_name, record_id, old_data, new_data, request_source",
          { count: "exact" },
        )
        .order("occurred_at", { ascending: false });

      if (filters.from) {
        request = request.gte(
          "occurred_at",
          new Date(`${filters.from}T00:00:00.000Z`).toISOString(),
        );
      }
      if (filters.to) {
        const toExclusive = new Date(`${filters.to}T00:00:00.000Z`);
        toExclusive.setUTCDate(toExclusive.getUTCDate() + 1);
        request = request.lt("occurred_at", toExclusive.toISOString());
      }
      if (filters.actor === "system") request = request.is("actor_id", null);
      else if (filters.actor && filters.actor !== "all") {
        request = request.eq("actor_id", filters.actor);
      }
      if (filters.table && filters.table !== "all") {
        request = request.eq("table_name", filters.table);
      }
      if (filters.action && filters.action !== "all") {
        request = request.eq("action", filters.action);
      }

      return request.range((page - 1) * pageSize, page * pageSize - 1);
    })(),
  ]);
  if (actorError) {
    throw new Error(`Gagal membaca daftar pelaku audit: ${actorError.message}`);
  }
  if (auditQuery.error) {
    throw new Error(`Gagal membaca jejak audit: ${auditQuery.error.message}`);
  }

  const actors = (actorRows ?? []) as ActorOption[];
  const actorNames = new Map(actors.map((actor) => [actor.id, actor.full_name]));
  const entries = (auditQuery.data ?? []) as AuditEntry[];
  const totalCount = auditQuery.count ?? 0;
  const pageCount = Math.max(1, Math.ceil(totalCount / pageSize));
  const preservedFilters: Record<string, string> = {};
  if (filters.from) preservedFilters.from = filters.from;
  if (filters.to) preservedFilters.to = filters.to;
  if (filters.actor) preservedFilters.actor = filters.actor;
  if (filters.table) preservedFilters.table = filters.table;
  if (filters.action) preservedFilters.action = filters.action;

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <header>
        <p className="text-sm font-semibold tracking-wide text-blue-700">
          ADMINISTRASI
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          Jejak audit
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Riwayat perubahan data penting. Data audit tidak dapat diubah atau dihapus.
        </p>
      </header>

      <form className="grid gap-3 rounded-2xl border border-border bg-card p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-6" method="get">
        <label className="space-y-1">
          <span className="text-xs font-semibold text-muted-foreground">DARI TANGGAL</span>
          <input className="h-10 w-full rounded-lg border border-input bg-background px-2 text-sm" defaultValue={filters.from} name="from" type="date" />
        </label>
        <label className="space-y-1">
          <span className="text-xs font-semibold text-muted-foreground">SAMPAI TANGGAL</span>
          <input className="h-10 w-full rounded-lg border border-input bg-background px-2 text-sm" defaultValue={filters.to} name="to" type="date" />
        </label>
        <label className="space-y-1">
          <span className="text-xs font-semibold text-muted-foreground">PELAKU</span>
          <select className="h-10 w-full rounded-lg border border-input bg-background px-2 text-sm" defaultValue={filters.actor ?? "all"} name="actor">
            <option value="all">Semua pelaku</option>
            <option value="system">Sistem / otomatis</option>
            {actors.map((actor) => (
              <option key={actor.id} value={actor.id}>
                {actor.full_name} ({actor.role})
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1">
          <span className="text-xs font-semibold text-muted-foreground">TABEL</span>
          <select className="h-10 w-full rounded-lg border border-input bg-background px-2 text-sm" defaultValue={filters.table ?? "all"} name="table">
            <option value="all">Semua tabel</option>
            {Object.entries(tableLabels).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
        <label className="space-y-1">
          <span className="text-xs font-semibold text-muted-foreground">JENIS AKSI</span>
          <select className="h-10 w-full rounded-lg border border-input bg-background px-2 text-sm" defaultValue={filters.action ?? "all"} name="action">
            <option value="all">Semua aksi</option>
            {Object.entries(actionLabels).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
        <div className="flex items-end">
          <button className="h-10 w-full rounded-lg bg-foreground px-4 text-sm font-semibold text-background" type="submit">
            Terapkan filter
          </button>
        </div>
      </form>

      <p className="text-sm text-muted-foreground">
        {totalCount.toLocaleString("id-ID")} perubahan · halaman {page} dari {pageCount}
      </p>

      {entries.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center text-sm text-muted-foreground">
          Tidak ada perubahan pada filter ini.
        </div>
      ) : (
        <section className="space-y-3">
          {entries.map((entry) => {
            const changedKeys = getChangedKeys(entry);
            return (
              <article className="rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5" key={entry.id}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-semibold text-foreground">
                        {tableLabels[entry.table_name]} · {actionLabels[entry.action]}
                      </h2>
                      <span className="rounded-full bg-muted px-2 py-1 text-xs text-muted-foreground">
                        {entry.actor_role ?? "sistem"}
                      </span>
                    </div>
                    <p className="mt-1 break-all font-mono text-xs text-muted-foreground">
                      ID: {entry.record_id}
                    </p>
                  </div>
                  <time className="text-xs text-muted-foreground">
                    {new Date(entry.occurred_at).toLocaleString("id-ID", {
                      timeZone: "Asia/Jakarta",
                      dateStyle: "medium",
                      timeStyle: "short",
                    })} WIB
                  </time>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  Pelaku: {entry.actor_id ? actorNames.get(entry.actor_id) ?? entry.actor_id : "Sistem"} · Sumber: {entry.request_source}
                </p>
                <details className="mt-3 rounded-xl border border-border">
                  <summary className="cursor-pointer px-3 py-2 text-sm font-semibold text-foreground">
                    Lihat perubahan ({changedKeys.length} kolom)
                  </summary>
                  {changedKeys.length === 0 ? (
                    <p className="border-t border-border px-3 py-3 text-xs text-muted-foreground">
                      Tidak ada nilai lama atau baru.
                    </p>
                  ) : (
                    <div className="overflow-x-auto border-t border-border">
                      <table className="w-full min-w-[480px] text-left text-xs">
                        <thead className="bg-muted/40 text-muted-foreground">
                          <tr>
                            <th className="px-3 py-2">Kolom</th>
                            <th className="px-3 py-2">Sebelum</th>
                            <th className="px-3 py-2">Sesudah</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {changedKeys.map((key) => (
                            <tr key={key}>
                              <th className="break-all px-3 py-2 font-medium text-foreground">{key}</th>
                              <td className="break-all px-3 py-2 text-muted-foreground">
                                {jsonLabel(isJsonObject(entry.old_data) ? entry.old_data[key] : undefined)}
                              </td>
                              <td className="break-all px-3 py-2 text-muted-foreground">
                                {jsonLabel(isJsonObject(entry.new_data) ? entry.new_data[key] : undefined)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </details>
              </article>
            );
          })}
        </section>
      )}

      <nav aria-label="Paginasi jejak audit" className="flex items-center justify-between gap-3">
        <a
          aria-disabled={page <= 1}
          className={`rounded-lg border border-border px-4 py-2 text-sm font-medium ${page <= 1 ? "pointer-events-none opacity-50" : "hover:bg-muted"}`}
          href={pageHref(preservedFilters, Math.max(1, page - 1))}
        >
          Sebelumnya
        </a>
        <a
          aria-disabled={page >= pageCount}
          className={`rounded-lg border border-border px-4 py-2 text-sm font-medium ${page >= pageCount ? "pointer-events-none opacity-50" : "hover:bg-muted"}`}
          href={pageHref(preservedFilters, Math.min(pageCount, page + 1))}
        >
          Berikutnya
        </a>
      </nav>
    </div>
  );
}
