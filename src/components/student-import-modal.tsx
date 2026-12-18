"use client";

import { useState } from "react";
import Papa from "papaparse";
import { importStudentsAction, type CsvImportResult } from "@/app/actions/master";

interface StudentImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

interface ParsedCsvRow {
  nis: string;
  nisn: string;
  nama: string;
  jenis_kelamin: string;
  kelas: string;
  nama_ortu: string;
  no_wa_ortu: string;
}

export function StudentImportModal({
  isOpen,
  onClose,
  onSuccess,
}: StudentImportModalProps) {
  const [, setFile] = useState<File | null>(null);
  const [previewRows, setPreviewRows] = useState<ParsedCsvRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<CsvImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const downloadTemplate = () => {
    const csvContent =
      "nis,nisn,nama,jenis_kelamin,kelas,nama_ortu,no_wa_ortu\n" +
      "7A101,0012345001,Budi Santoso,L,7A,Joko Santoso,081234567891\n" +
      "7A102,0012345002,Siti Aminah,P,7A,Ahmad Dahlan,081234567892\n" +
      "8A101,0012345003,Rian Ardiansyah,L,8A,Bambang,6281234567893\n";

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", "template_impor_siswa.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (!selectedFile) return;

    setFile(selectedFile);
    setPreviewRows([]);
    setError(null);
    setResult(null);

    Papa.parse<ParsedCsvRow>(selectedFile, {
      header: true,
      skipEmptyLines: true,
      transformHeader: (h) => h.trim().toLowerCase(),
      complete: (results) => {
        if (results.errors.length > 0) {
          setError("Gagal membaca file CSV: " + results.errors[0]?.message);
          return;
        }
        setPreviewRows(results.data);
      },
      error: (err) => {
        setError("Error parsing CSV: " + err.message);
      },
    });
  };

  const handleImport = async () => {
    if (previewRows.length === 0) {
      setError("Tidak ada data untuk diimpor");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await importStudentsAction(previewRows);
      if (!res.success) {
        setError(res.error || "Gagal mengimpor data");
      } else if (res.data) {
        setResult(res.data);
        if (res.data.successCount > 0) {
          onSuccess();
        }
      }
    } catch (importError) {
      console.error("Impor CSV siswa gagal:", importError);
      setError(
        importError instanceof Error
          ? `Impor gagal: ${importError.message}`
          : "Impor gagal karena kesalahan yang tidak diketahui.",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col rounded-xl border border-border bg-card p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-border pb-4">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-foreground">
              Impor Data Siswa via CSV
            </h2>
            <p className="text-xs text-muted-foreground">
              Unggah file CSV berisi data siswa untuk ditambahkan secara massal.
              Kelas baru akan dibuat otomatis pada tahun ajaran aktif.
            </p>
          </div>
          <button
            onClick={downloadTemplate}
            className="inline-flex items-center gap-1.5 rounded-lg border border-input bg-background px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted"
          >
            📥 Unduh Template CSV
          </button>
        </div>

        <div className="flex-1 overflow-y-auto py-4 space-y-4">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
              {error}
            </div>
          )}

          {/* Laporan Hasil Impor */}
          {result && (
            <div className="space-y-3 rounded-xl border border-border bg-muted/30 p-4">
              <h3 className="font-semibold text-foreground">Hasil Ringkasan Impor:</h3>
              <div className="grid grid-cols-3 gap-3 text-center text-sm">
                <div className="rounded-lg bg-card p-2 border border-border">
                  <span className="text-xs text-muted-foreground">Total Baris</span>
                  <p className="text-lg font-bold text-foreground">{result.total}</p>
                </div>
                <div className="rounded-lg bg-emerald-50 p-2 border border-emerald-200 dark:bg-emerald-950/30 dark:border-emerald-900">
                  <span className="text-xs text-emerald-700 dark:text-emerald-400">Berhasil</span>
                  <p className="text-lg font-bold text-emerald-600 dark:text-emerald-300">
                    {result.successCount}
                  </p>
                </div>
                <div className="rounded-lg bg-red-50 p-2 border border-red-200 dark:bg-red-950/30 dark:border-red-900">
                  <span className="text-xs text-red-700 dark:text-red-400">Gagal / Ditolak</span>
                  <p className="text-lg font-bold text-red-600 dark:text-red-300">
                    {result.errorCount}
                  </p>
                </div>
              </div>
              {result.createdClassCount > 0 && (
                <p className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs text-blue-800 dark:border-blue-900 dark:bg-blue-950/30 dark:text-blue-200">
                  {result.createdClassCount} kelas baru otomatis dibuat untuk
                  tahun ajaran {result.academicYearName}.
                </p>
              )}

              {result.errors.length > 0 && (
                <div className="mt-3">
                  <p className="text-xs font-semibold text-red-600 dark:text-red-400">
                    Daftar Baris Error & Alasan:
                  </p>
                  <ul className="mt-1 max-h-40 space-y-1 overflow-y-auto text-xs text-muted-foreground">
                    {result.errors.map((err, idx) => (
                      <li key={idx} className="rounded bg-red-50/50 p-1.5 dark:bg-red-950/20">
                        <span className="font-semibold text-foreground">
                          Baris {err.row} {err.nis ? `[NIS: ${err.nis}]` : ""}:
                        </span>{" "}
                        <span className="text-red-600 dark:text-red-300">{err.reason}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* Input Upload */}
          <div>
            <label className="block text-sm font-medium text-foreground">
              Pilih Berkas CSV
            </label>
            <input
              type="file"
              accept=".csv"
              onChange={handleFileChange}
              className="mt-1.5 w-full cursor-pointer rounded-lg border border-input bg-background p-2 text-sm text-foreground file:mr-4 file:rounded-md file:border-0 file:bg-foreground file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-background hover:file:opacity-90"
            />
          </div>

          {/* Pratinjau Baris */}
          {previewRows.length > 0 && !result && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-foreground">
                  Pratinjau Data ({previewRows.length} baris terbaca):
                </span>
                <span className="text-xs text-muted-foreground">
                  Hanya baris valid yang akan disimpan ke database.
                </span>
              </div>
              <div className="max-h-60 overflow-x-auto rounded-lg border border-border">
                <table className="w-full text-left text-xs">
                  <thead className="bg-muted text-muted-foreground uppercase">
                    <tr>
                      <th className="p-2">#</th>
                      <th className="p-2">NIS</th>
                      <th className="p-2">Nama</th>
                      <th className="p-2">JK</th>
                      <th className="p-2">Kelas</th>
                      <th className="p-2">No. WA Ortu</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {previewRows.slice(0, 10).map((r, i) => (
                      <tr key={i} className="hover:bg-muted/40">
                        <td className="p-2 text-muted-foreground">{i + 1}</td>
                        <td className="p-2 font-mono font-medium">{r.nis}</td>
                        <td className="p-2">{r.nama}</td>
                        <td className="p-2">{r.jenis_kelamin}</td>
                        <td className="p-2">{r.kelas}</td>
                        <td className="p-2">{r.no_wa_ortu}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {previewRows.length > 10 && (
                <p className="text-xs text-muted-foreground text-center">
                  ... dan {previewRows.length - 10} baris lainnya
                </p>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-border pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-input bg-background px-4 py-2 text-sm font-medium text-foreground hover:bg-muted"
          >
            {result ? "Selesai" : "Batal"}
          </button>
          {!result && (
            <button
              type="button"
              onClick={handleImport}
              disabled={loading || previewRows.length === 0}
              className="rounded-lg bg-foreground px-4 py-2 text-sm font-medium text-background hover:opacity-90 disabled:opacity-50"
            >
              {loading ? "Memproses Impor..." : "Mulai Impor Data"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
