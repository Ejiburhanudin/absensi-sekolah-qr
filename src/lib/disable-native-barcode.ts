// Simpan sebagai: src/lib/disable-native-barcode.ts
//
// Chrome desktop sering punya window.BarcodeDetector, tetapi layanan deteksinya
// tidak tersedia ("Barcode detection service unavailable"). Hapus objek itu
// supaya library memakai fallback ZXing WASM.
if (typeof window !== "undefined") {
  const target = window as unknown as { BarcodeDetector?: unknown };
  try {
    delete target.BarcodeDetector;
  } catch {
    // ignore
  }
  if (target.BarcodeDetector !== undefined) {
    try {
      target.BarcodeDetector = undefined;
    } catch {
      // ignore
    }
  }
}

export {};