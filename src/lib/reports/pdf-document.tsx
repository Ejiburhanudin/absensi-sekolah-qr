import {
  Document,
  Page,
  StyleSheet,
  Text,
  View,
} from "@react-pdf/renderer";

const styles = StyleSheet.create({
  page: {
    padding: 28,
    color: "#18181b",
    fontFamily: "Helvetica",
    fontSize: 8,
  },
  heading: {
    borderBottomWidth: 1.5,
    borderBottomColor: "#1d4ed8",
    marginBottom: 12,
    paddingBottom: 8,
    textAlign: "center",
  },
  schoolName: { fontSize: 14, fontWeight: 700 },
  reportTitle: { fontSize: 11, fontWeight: 700, marginTop: 4 },
  period: { color: "#52525b", fontSize: 8, marginTop: 3 },
  table: { width: "100%" },
  row: {
    alignItems: "stretch",
    borderBottomWidth: 0.5,
    borderBottomColor: "#d4d4d8",
    flexDirection: "row",
    minHeight: 18,
  },
  headerRow: {
    backgroundColor: "#1d4ed8",
    borderBottomWidth: 0,
    color: "#ffffff",
    fontWeight: 700,
  },
  cell: {
    borderRightWidth: 0.35,
    borderRightColor: "#e4e4e7",
    justifyContent: "center",
    overflow: "hidden",
    paddingHorizontal: 2,
    paddingVertical: 3,
    textAlign: "center",
  },
  totalRow: {
    backgroundColor: "#eff6ff",
    borderBottomWidth: 1,
    borderBottomColor: "#1d4ed8",
    fontWeight: 700,
  },
  empty: { color: "#71717a", padding: 16, textAlign: "center" },
  signatures: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 28,
    paddingHorizontal: 24,
  },
  signature: { alignItems: "center", minWidth: 180, textAlign: "center" },
  signatureTitle: { marginBottom: 45 },
  signatureName: { borderTopWidth: 0.7, borderTopColor: "#18181b", minWidth: 150, paddingTop: 3 },
  pageNumber: {
    bottom: 12,
    color: "#71717a",
    fontSize: 7,
    position: "absolute",
    right: 28,
  },
});

export function ReportPdfDocument({
  schoolName,
  title,
  period,
  headers,
  rows,
  totals,
  orientation,
  homeroomName,
  principalName,
  widths,
}: {
  schoolName: string;
  title: string;
  period: string;
  headers: string[];
  rows: string[][];
  totals: string[] | null;
  orientation: "portrait" | "landscape";
  homeroomName: string;
  principalName: string;
  widths: number[];
}) {
  const tableFontSize = headers.length > 20 ? 4.5 : headers.length > 9 ? 6 : 8;

  return (
    <Document title={title} author={schoolName} subject={period}>
      <Page size="A4" orientation={orientation} style={styles.page} wrap>
        <View fixed style={styles.heading}>
          <Text style={styles.schoolName}>{schoolName}</Text>
          <Text style={styles.reportTitle}>{title}</Text>
          <Text style={styles.period}>{period}</Text>
        </View>
        <View style={styles.table}>
          <PdfRow
            cells={headers}
            widths={widths}
            fontSize={tableFontSize}
            header
          />
          {rows.length === 0 ? (
            <Text style={styles.empty}>Tidak ada data untuk filter ini.</Text>
          ) : (
            rows.map((row, index) => (
              <PdfRow
                cells={row}
                widths={widths}
                fontSize={tableFontSize}
                key={`${row[0] ?? "row"}-${index}`}
              />
            ))
          )}
          {totals && (
            <PdfRow
              cells={totals}
              widths={widths}
              fontSize={tableFontSize}
              total
            />
          )}
        </View>
        <View style={styles.signatures} wrap={false}>
          <View style={styles.signature}>
            <Text style={styles.signatureTitle}>Wali Kelas</Text>
            <Text style={styles.signatureName}>{homeroomName || " "}</Text>
          </View>
          <View style={styles.signature}>
            <Text style={styles.signatureTitle}>Kepala Sekolah</Text>
            <Text style={styles.signatureName}>{principalName || " "}</Text>
          </View>
        </View>
        <Text
          fixed
          style={styles.pageNumber}
          render={({ pageNumber, totalPages }) =>
            `Halaman ${pageNumber} / ${totalPages}`
          }
        />
      </Page>
    </Document>
  );
}

function PdfRow({
  cells,
  widths,
  fontSize,
  header = false,
  total = false,
}: {
  cells: string[];
  widths: number[];
  fontSize: number;
  header?: boolean;
  total?: boolean;
}) {
  const rowStyle = header
    ? [styles.row, styles.headerRow]
    : total
      ? [styles.row, styles.totalRow]
      : styles.row;
  return (
    <View fixed={header} style={rowStyle} wrap={false}>
      {cells.map((cell, index) => (
        <Text
          key={index}
          style={[
            styles.cell,
            {
              fontSize,
              width: `${widths[index] ?? 100 / cells.length}%`,
            },
          ]}
        >
          {cell}
        </Text>
      ))}
    </View>
  );
}
