import Link from "next/link";
import { notFound } from "next/navigation";

export const metadata = {
  title: "Demo Lokal | Absensi Sekolah QR",
  description: "Pratinjau lokal dengan data siswa sintetis.",
  robots: { index: false, follow: false },
};

const summary = [
  { label: "Total siswa", value: "30", color: "text-slate-950" },
  { label: "Hadir", value: "24", color: "text-emerald-700" },
  { label: "Terlambat", value: "2", color: "text-amber-700" },
  { label: "Izin / sakit", value: "2", color: "text-blue-700" },
  { label: "Alpa", value: "1", color: "text-rose-700" },
  { label: "Belum tercatat", value: "1", color: "text-slate-600" },
];

const students = [
  { name: "Siswa Demo 01", className: "7A Demo", status: "Hadir", time: "06.42" },
  { name: "Siswa Demo 02", className: "7A Demo", status: "Terlambat", time: "07.18" },
  { name: "Siswa Demo 03", className: "7A Demo", status: "Izin", time: "—" },
  { name: "Siswa Demo 04", className: "7A Demo", status: "Hadir", time: "06.51" },
  { name: "Siswa Demo 05", className: "7A Demo", status: "Belum tercatat", time: "—" },
];

const statusStyles: Record<string, string> = {
  Hadir: "bg-emerald-50 text-emerald-800",
  Terlambat: "bg-amber-50 text-amber-800",
  Izin: "bg-blue-50 text-blue-800",
  "Belum tercatat": "bg-slate-100 text-slate-700",
};

export default function DemoPage() {
  if (process.env.NODE_ENV !== "development") notFound();

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-6 text-slate-950 sm:px-6 sm:py-10">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-col gap-4 rounded-2xl border border-sky-200 bg-sky-50 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div>
            <p className="text-xs font-bold tracking-wider text-sky-800">
              MODE DEMO LOKAL · DATA SINTETIS
            </p>
            <h1 className="mt-1 text-xl font-bold sm:text-2xl">
              Pratinjau Absensi Sekolah QR
            </h1>
            <p className="mt-1 text-sm text-sky-950">
              Halaman ini hanya contoh tampilan, tidak membaca atau mengubah data sekolah.
            </p>
          </div>
          <Link
            className="inline-flex h-10 shrink-0 items-center justify-center rounded-xl border border-sky-300 bg-white px-4 text-sm font-semibold text-sky-950 hover:bg-sky-100"
            href="/login"
          >
            Kembali ke login
          </Link>
        </div>

        <section aria-label="Ringkasan absensi demo" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {summary.map((item) => (
            <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" key={item.label}>
              <p className="text-xs font-medium text-slate-600 sm:text-sm">{item.label}</p>
              <p className={`mt-2 text-2xl font-bold tabular-nums ${item.color}`}>{item.value}</p>
            </article>
          ))}
        </section>

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col gap-1 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <div>
              <h2 className="font-semibold">Daftar kehadiran · Kelas 7A Demo</h2>
              <p className="mt-1 text-sm text-slate-600">Contoh data untuk pratinjau saja</p>
            </div>
            <span className="text-sm text-slate-600">5 dari 30 siswa ditampilkan</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                <tr>
                  <th className="px-4 py-3 sm:px-5">Nama</th>
                  <th className="px-4 py-3">Kelas</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 sm:px-5">Jam masuk</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {students.map((student) => (
                  <tr key={student.name}>
                    <td className="px-4 py-3 font-medium sm:px-5">{student.name}</td>
                    <td className="px-4 py-3 text-slate-600">{student.className}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${statusStyles[student.status]}`}>
                        {student.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 tabular-nums text-slate-600 sm:px-5">{student.time}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <p className="text-center text-xs leading-5 text-slate-500">
          Data pada halaman demo dibuat khusus untuk pratinjau. Tidak ada akun demo atau akses otomatis ke database.
        </p>
      </div>
    </main>
  );
}
