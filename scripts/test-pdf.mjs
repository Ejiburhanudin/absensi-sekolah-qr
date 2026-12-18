import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import QRCode from "qrcode";
import React from "react";
import {
  renderToBuffer,
  Document,
  Page,
  View,
  Text,
  Image,
  StyleSheet,
} from "@react-pdf/renderer";

function signPayload(studentId, qrVersion = 1) {
  const secret = "dev_secret_key_for_testing_qr_attendance_2026_school_absensi";
  const dataToSign = `v1.${studentId}.${qrVersion}`;
  const hmac = crypto.createHmac("sha256", secret).update(dataToSign).digest("base64url");
  return `${dataToSign}.${hmac}`;
}

const styles = StyleSheet.create({
  page: { padding: 24, backgroundColor: "#ffffff" },
  grid: { display: "flex", flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" },
  cardContainer: {
    width: "48%",
    height: 153, // Ukuran proporsional CR80 (85.6 x 54 mm)
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#94a3b8",
    borderStyle: "dashed", // Garis potong
    borderRadius: 8,
    overflow: "hidden",
    display: "flex",
    flexDirection: "column",
    backgroundColor: "#ffffff",
  },
  header: {
    backgroundColor: "#0f172a",
    color: "#ffffff",
    paddingVertical: 5,
    paddingHorizontal: 8,
    display: "flex",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  schoolName: { fontSize: 8.5, fontWeight: "bold", textTransform: "uppercase" },
  cardTitle: { fontSize: 6.5, color: "#94a3b8" },
  body: { flex: 1, padding: 8, display: "flex", flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  studentInfo: { flex: 1, paddingRight: 6 },
  fieldGroup: { marginBottom: 4 },
  label: { fontSize: 6, color: "#64748b", textTransform: "uppercase" },
  valueName: { fontSize: 9, fontWeight: "bold", color: "#0f172a", marginBottom: 2 },
  valueText: { fontSize: 8, fontWeight: "bold", color: "#1e293b" },
  qrContainer: { width: 72, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" },
  qrImage: { width: 64, height: 64 },
  qrCaption: { fontSize: 5.5, color: "#64748b", marginTop: 2, textAlign: "center" },
  footer: {
    backgroundColor: "#f8fafc",
    borderTopWidth: 0.5,
    borderTopColor: "#e2e8f0",
    paddingVertical: 3,
    paddingHorizontal: 8,
    display: "flex",
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  footerText: { fontSize: 5.5, color: "#64748b" },
  cutLineMarker: { fontSize: 5, color: "#94a3b8" },
});

async function generateSampleClassPdf() {
  console.log("=== Membuat Berkas PDF Kartu Identitas Siswa CR80 (1 Kelas = 10 Siswa) ===");

  const dummyClass = [
    { id: "7a-01", nis: "7A001", fullName: "Andi Pratama", className: "7A", qrVersion: 1 },
    { id: "7a-02", nis: "7A002", fullName: "Siti Nurhaliza", className: "7A", qrVersion: 1 },
    { id: "7a-03", nis: "7A003", fullName: "Rizki Ramadhan", className: "7A", qrVersion: 1 },
    { id: "7a-04", nis: "7A004", fullName: "Dewi Lestari", className: "7A", qrVersion: 1 },
    { id: "7a-05", nis: "7A005", fullName: "Fajar Setiawan", className: "7A", qrVersion: 1 },
    { id: "7a-06", nis: "7A006", fullName: "Putri Amelia", className: "7A", qrVersion: 1 },
    { id: "7a-07", nis: "7A007", fullName: "Muhammad Fauzi", className: "7A", qrVersion: 1 },
    { id: "7a-08", nis: "7A008", fullName: "Ayu Wulandari", className: "7A", qrVersion: 1 },
    { id: "7a-09", nis: "7A009", fullName: "Dimas Saputra", className: "7A", qrVersion: 1 },
    { id: "7a-10", nis: "7A010", fullName: "Nabila Zahra", className: "7A", qrVersion: 1 },
  ];

  const schoolName = "SMP NEGERI 1 INDONESIA";

  const cards = await Promise.all(
    dummyClass.map(async (s) => {
      const payload = signPayload(s.id, s.qrVersion);
      const qrDataUrl = await QRCode.toDataURL(payload, {
        margin: 1,
        width: 256,
        errorCorrectionLevel: "M",
      });
      return { ...s, qrDataUrl };
    }),
  );

  const cardsPerPage = 8;
  const pages = [];
  for (let i = 0; i < cards.length; i += cardsPerPage) {
    pages.push(cards.slice(i, i + cardsPerPage));
  }

  const doc = React.createElement(
    Document,
    { title: "Kartu Siswa Kelas 7A" },
    pages.map((pageCards, pIdx) =>
      React.createElement(
        Page,
        { key: pIdx, size: "A4", style: styles.page },
        React.createElement(
          View,
          { style: styles.grid },
          pageCards.map((c) =>
            React.createElement(
              View,
              { key: c.id, style: styles.cardContainer },
              // Header
              React.createElement(
                View,
                { style: styles.header },
                React.createElement(Text, { style: styles.schoolName }, schoolName),
                React.createElement(Text, { style: styles.cardTitle }, "KARTU SISWA"),
              ),
              // Body
              React.createElement(
                View,
                { style: styles.body },
                React.createElement(
                  View,
                  { style: styles.studentInfo },
                  React.createElement(
                    View,
                    { style: styles.fieldGroup },
                    React.createElement(Text, { style: styles.label }, "Nama Siswa"),
                    React.createElement(Text, { style: styles.valueName }, c.fullName),
                  ),
                  React.createElement(
                    View,
                    { style: styles.fieldGroup },
                    React.createElement(Text, { style: styles.label }, "Nomor Induk Siswa (NIS)"),
                    React.createElement(Text, { style: styles.valueText }, c.nis),
                  ),
                  React.createElement(
                    View,
                    { style: styles.fieldGroup },
                    React.createElement(Text, { style: styles.label }, "Kelas"),
                    React.createElement(Text, { style: styles.valueText }, c.className),
                  ),
                ),
                // QR Code
                React.createElement(
                  View,
                  { style: styles.qrContainer },
                  React.createElement(Image, { style: styles.qrImage, src: c.qrDataUrl }),
                  React.createElement(Text, { style: styles.qrCaption }, `Scan QR (v${c.qrVersion})`),
                ),
              ),
              // Footer
              React.createElement(
                View,
                { style: styles.footer },
                React.createElement(Text, { style: styles.footerText }, "Kartu identitas resmi absensi"),
                React.createElement(Text, { style: styles.cutLineMarker }, "✂ Garis Potong"),
              ),
            ),
          ),
        ),
      ),
    ),
  );

  const pdfBuffer = await renderToBuffer(doc);
  const outDir = path.resolve("./absensi-sekolah-qr/public");
  if (!fs.existsSync(outDir)) {
    fs.mkdirSync(outDir, { recursive: true });
  }
  const outFile = path.join(outDir, "kartu_identitas_kelas_7A.pdf");
  fs.writeFileSync(outFile, pdfBuffer);

  console.log(`✅ File PDF Berhasil Dibuat: ${outFile}`);
  console.log(`Ukuran Dokumen: ${(pdfBuffer.length / 1024).toFixed(2)} KB`);
  console.log(`Jumlah Siswa: ${cards.length} siswa`);
  console.log("Struktur: Ukuran kartu CR80 (85.6 x 54 mm), 2 kolom, garis potong putus-putus, header nama sekolah terkonfigurasi, dan QR bertanda tangan digital.");
}

generateSampleClassPdf().catch(console.error);
