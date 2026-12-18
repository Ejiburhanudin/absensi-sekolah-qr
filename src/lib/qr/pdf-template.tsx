/* eslint-disable jsx-a11y/alt-text */
import React from "react";
import {
  Document,
  Page,
  Text,
  View,
  Image,
  StyleSheet,
} from "@react-pdf/renderer";

export interface StudentCardData {
  id: string;
  nis: string;
  fullName: string;
  className: string;
  qrDataUrl: string;
  qrVersion: number;
  photoDataUrl?: string;
}

interface StudentCardsDocumentProps {
  cards: StudentCardData[];
  schoolName: string;
}

// CR80: 85.6 mm x 54 mm (242.6 pt x 153.1 pt)
const styles = StyleSheet.create({
  page: {
    padding: 24,
    backgroundColor: "#ffffff",
  },
  grid: {
    display: "flex",
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
  },
  cardContainer: {
    width: 242.6,
    height: 153.1,
    marginBottom: 13,
    borderWidth: 1,
    borderColor: "#9b8cb3",
    borderStyle: "dashed",
    borderRadius: 10,
    overflow: "hidden",
    display: "flex",
    flexDirection: "column",
    backgroundColor: "#ffffff",
    position: "relative",
  },
  header: {
    height: 41,
    backgroundColor: "#38206f",
    color: "#ffffff",
    paddingVertical: 7,
    paddingHorizontal: 10,
    display: "flex",
    flexDirection: "column",
    justifyContent: "center",
  },
  schoolName: {
    fontSize: 8,
    fontWeight: "bold",
    textTransform: "uppercase",
    letterSpacing: 0.7,
  },
  cardTitle: {
    fontSize: 5.5,
    color: "#e9d5ff",
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  topAccent: {
    position: "absolute",
    top: 40,
    left: 0,
    width: "100%",
    height: 3,
    backgroundColor: "#d63384",
  },
  body: {
    flex: 1,
    paddingTop: 12,
    paddingBottom: 7,
    paddingHorizontal: 9,
    display: "flex",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-start",
  },
  photoFrame: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: "#4b2b8a",
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#ede9fe",
  },
  photoImage: {
    width: 44,
    height: 44,
    borderRadius: 22,
    objectFit: "cover",
  },
  photoInitials: {
    fontSize: 15,
    fontWeight: "bold",
    color: "#4b2b8a",
  },
  studentInfo: {
    flex: 1,
    marginLeft: 8,
    paddingRight: 4,
    display: "flex",
    flexDirection: "column",
    justifyContent: "center",
  },
  fieldGroup: {
    marginBottom: 4,
  },
  label: {
    fontSize: 5,
    color: "#6b5c82",
    textTransform: "uppercase",
  },
  valueName: {
    fontSize: 9,
    fontWeight: "bold",
    color: "#20143b",
    marginBottom: 2,
  },
  valueText: {
    fontSize: 8,
    fontWeight: "bold",
    color: "#35264d",
  },
  qrContainer: {
    width: 69,
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    padding: 3,
    borderRadius: 6,
    borderWidth: 0.6,
    borderColor: "#e7dff0",
    backgroundColor: "#ffffff",
  },
  qrImage: {
    width: 61,
    height: 61,
  },
  qrCaption: {
    fontSize: 4.5,
    color: "#6b5c82",
    marginTop: 2,
    textAlign: "center",
  },
  footer: {
    height: 17,
    backgroundColor: "#38206f",
    borderTopWidth: 2,
    borderTopColor: "#d63384",
    paddingVertical: 3,
    paddingHorizontal: 9,
    display: "flex",
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  footerText: {
    fontSize: 5,
    color: "#f5f3ff",
  },
  cutLineMarker: {
    fontSize: 4.5,
    color: "#f0abfc",
  },
});

export function StudentCardsDocument({
  cards,
  schoolName,
}: StudentCardsDocumentProps) {
  // Empat baris kali dua kolom menjaga ukuran kartu mendekati CR80.
  const cardsPerPage = 8;
  const pages: StudentCardData[][] = [];

  for (let i = 0; i < cards.length; i += cardsPerPage) {
    pages.push(cards.slice(i, i + cardsPerPage));
  }

  return (
    <Document title="Kartu Identitas Siswa - Absensi QR">
      {pages.map((pageCards, pageIdx) => (
        <Page key={pageIdx} size="A4" style={styles.page}>
          <View style={styles.grid}>
            {pageCards.map((card) => (
              <View key={card.id} style={styles.cardContainer}>
                <View style={styles.header}>
                  <Text style={styles.schoolName}>{schoolName}</Text>
                  <Text style={styles.cardTitle}>KARTU ABSEN SISWA</Text>
                </View>
                <View style={styles.topAccent} />

                <View style={styles.body}>
                  <View style={styles.photoFrame}>
                    {card.photoDataUrl ? (
                      <Image style={styles.photoImage} src={card.photoDataUrl} />
                    ) : (
                      <Text style={styles.photoInitials}>
                        {card.fullName
                          .split(/\s+/)
                          .slice(0, 2)
                          .map((part) => part[0] ?? "")
                          .join("")
                          .toUpperCase()}
                      </Text>
                    )}
                  </View>

                  <View style={styles.studentInfo}>
                    <View style={styles.fieldGroup}>
                      <Text style={styles.label}>Nama Siswa</Text>
                      <Text style={styles.valueName}>{card.fullName}</Text>
                    </View>

                    <View style={styles.fieldGroup}>
                      <Text style={styles.label}>Nomor Induk Siswa (NIS)</Text>
                      <Text style={styles.valueText}>{card.nis}</Text>
                    </View>

                    <View style={styles.fieldGroup}>
                      <Text style={styles.label}>Kelas</Text>
                      <Text style={styles.valueText}>{card.className}</Text>
                    </View>
                  </View>

                  <View style={styles.qrContainer}>
                    <Image style={styles.qrImage} src={card.qrDataUrl} />
                    <Text style={styles.qrCaption}>
                      SCAN ABSENSI · V{card.qrVersion}
                    </Text>
                  </View>
                </View>

                <View style={styles.footer}>
                  <Text style={styles.footerText}>
                    {card.nis} · {card.className}
                  </Text>
                  <Text style={styles.cutLineMarker}>✂ Garis Potong</Text>
                </View>
              </View>
            ))}
          </View>
        </Page>
      ))}
    </Document>
  );
}
