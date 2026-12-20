"use client";

// PERBAIKAN A: harus diimpor PALING ATAS, sebelum library scanner dimuat,
// agar BarcodeDetector bawaan Chrome (yang rusak) tidak dipakai.
import "@/lib/disable-native-barcode";

import dynamic from "next/dynamic";
import {
  AlertTriangle,
  ArrowDownToLine,
  BadgeCheck,
  Camera,
  Check,
  CircleAlert,
  Clock3,
  CloudUpload,
  History,
  Keyboard,
  LoaderCircle,
  Maximize,
  Minimize,
  RefreshCw,
  ScanLine,
  SwitchCamera,
  UserRound,
  UsersRound,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useDevices } from "@yudiel/react-qr-scanner";
import type { IScannerHandle } from "@yudiel/react-qr-scanner";
import {
  buildScanAnnouncement,
  isExpectedSpeechSynthesisCancellation,
} from "@/lib/attendance/scan-announcement";

const QRScanner = dynamic(
  async () => {
    // PERBAIKAN B: pengaman tambahan, pastikan detector native tidak ada
    // tepat sebelum library diimpor.
    const browserWindow = window as unknown as { BarcodeDetector?: unknown };
    try {
      delete browserWindow.BarcodeDetector;
    } catch {
      // ignore
    }
    if (browserWindow.BarcodeDetector !== undefined) {
      browserWindow.BarcodeDetector = undefined;
    }

    const scannerModule = await import("@yudiel/react-qr-scanner");
    // File WASM disajikan dari /public/zxing_reader.wasm. Di production,
    // CSP wajib memuat 'wasm-unsafe-eval' pada script-src (lihat next.config.ts).
    scannerModule.prepareZXingModule({
      overrides: {
        locateFile: (path: string, prefix: string) =>
          path.endsWith(".wasm") ? "/zxing_reader.wasm" : `${prefix}${path}`,
      },
      fireImmediately: true,
    });
    return scannerModule.Scanner;
  },
  { ssr: false },
);

type ScanResponse = {
  success: boolean;
  result:
    | "ok"
    | "duplicate"
    | "invalid_signature"
    | "unknown_student"
    | "outside_hours"
    | "holiday"
    | "not_school_day"
    | "rate_limited"
    | "suspicious"
    | "error";
  message: string;
  idempotency_key?: string;
  idempotent?: boolean;
  data?: {
    student_name?: string;
    class_name?: string;
    time?: string;
    status?: string;
  };
};

type FeedbackTone = "success" | "warning" | "error" | "pending";

interface ScanFeedback {
  tone: FeedbackTone;
  title: string;
  message: string;
  studentName?: string;
  className?: string;
  time?: string;
  status?: string;
}

interface RecentScan extends ScanFeedback {
  id: number;
}

interface RosterStudent {
  id: string;
  name: string;
  class: string;
  qr_version: number;
}

interface OfflineQueueItem {
  idempotency_key: string;
  payload: string;
  device_label: string;
  client_timestamp: string;
  student_id: string | null;
  status: "pending" | "failed";
  error?: string;
}

interface ScanReviewItem {
  id: string;
  student_id: string | null;
  result: string;
  scanned_at: string;
  client_timestamp: string | null;
  device_label: string | null;
  is_suspicious: boolean;
}

const SCANNER_DB_NAME = "absensi-scanner";
const SCANNER_DB_VERSION = 1;
const ROSTER_STORE = "roster";
const QUEUE_STORE = "offline_queue";
const META_STORE = "meta";

function openScannerDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(SCANNER_DB_NAME, SCANNER_DB_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(ROSTER_STORE)) {
        database.createObjectStore(ROSTER_STORE, { keyPath: "id" });
      }
      if (!database.objectStoreNames.contains(QUEUE_STORE)) {
        database.createObjectStore(QUEUE_STORE, {
          keyPath: "idempotency_key",
        });
      }
      if (!database.objectStoreNames.contains(META_STORE)) {
        database.createObjectStore(META_STORE, { keyPath: "key" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () =>
      reject(new Error("Penyimpanan scanner sedang dipakai tab lain."));
  });
}

function transactionComplete(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () =>
      reject(transaction.error ?? new Error("Transaksi IndexedDB dibatalkan."));
  });
}

async function cacheRoster(roster: RosterStudent[]): Promise<void> {
  const database = await openScannerDatabase();
  const transaction = database.transaction(ROSTER_STORE, "readwrite");
  const store = transaction.objectStore(ROSTER_STORE);
  store.clear();
  roster.forEach((student) => store.put(student));
  await transactionComplete(transaction);
  database.close();
}

async function readCachedRoster(): Promise<RosterStudent[]> {
  const database = await openScannerDatabase();
  const transaction = database.transaction(ROSTER_STORE, "readonly");
  const request = transaction.objectStore(ROSTER_STORE).getAll();
  const result = await new Promise<RosterStudent[]>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result as RosterStudent[]);
    request.onerror = () => reject(request.error);
  });
  database.close();
  return result;
}

async function saveQueueItem(item: OfflineQueueItem): Promise<void> {
  const database = await openScannerDatabase();
  const transaction = database.transaction(QUEUE_STORE, "readwrite");
  transaction.objectStore(QUEUE_STORE).put(item);
  await transactionComplete(transaction);
  database.close();
}

async function removeQueueItem(idempotencyKey: string): Promise<void> {
  const database = await openScannerDatabase();
  const transaction = database.transaction(QUEUE_STORE, "readwrite");
  transaction.objectStore(QUEUE_STORE).delete(idempotencyKey);
  await transactionComplete(transaction);
  database.close();
}

async function readQueue(): Promise<OfflineQueueItem[]> {
  const database = await openScannerDatabase();
  const transaction = database.transaction(QUEUE_STORE, "readonly");
  const request = transaction.objectStore(QUEUE_STORE).getAll();
  const result = await new Promise<OfflineQueueItem[]>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result as OfflineQueueItem[]);
    request.onerror = () => reject(request.error);
  });
  database.close();
  return result.sort(
    (left, right) =>
      Date.parse(left.client_timestamp) - Date.parse(right.client_timestamp),
  );
}

async function saveClockOffset(offsetMs: number): Promise<void> {
  const database = await openScannerDatabase();
  const transaction = database.transaction(META_STORE, "readwrite");
  transaction.objectStore(META_STORE).put({
    key: "serverClockOffsetMs",
    value: offsetMs,
  });
  await transactionComplete(transaction);
  database.close();
}

async function readClockOffset(): Promise<number | null> {
  const database = await openScannerDatabase();
  const transaction = database.transaction(META_STORE, "readonly");
  const request = transaction
    .objectStore(META_STORE)
    .get("serverClockOffsetMs");
  const record = await new Promise<{ value?: number } | undefined>(
    (resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    },
  );
  database.close();
  return typeof record?.value === "number" ? record.value : null;
}

function parseStudentId(payload: string): string | null {
  const parts = payload.split(".");
  if (
    parts.length !== 4 ||
    parts[0] !== "v1" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      parts[1],
    )
  ) {
    return null;
  }

  return parts[1];
}

// PERBAIKAN C: kenali error dari WebAssembly / CSP (pembaca QR gagal dimuat).
function isWasmError(message: string): boolean {
  const text = message.toLowerCase();
  return (
    text.includes("webassembly") ||
    text.includes("wasm") ||
    text.includes("content security policy")
  );
}

// Kenali error dari detector QR (bukan error kamera).
function isBarcodeDetectorError(message: string): boolean {
  const text = message.toLowerCase();
  return (
    text.includes("barcode detection service unavailable") ||
    text.includes("barcodedetector") ||
    isWasmError(message)
  );
}

function getCameraErrorMessage(kind: string, message: string): string {
  if (isWasmError(message)) {
    return "Pembaca QR gagal dimuat di browser ini. Hapus data situs di pengaturan Chrome, muat ulang halaman, lalu coba lagi.";
  }
  if (isBarcodeDetectorError(message)) {
    return "Pembaca QR bawaan browser tidak tersedia. Muat ulang halaman lalu coba lagi.";
  }

  switch (kind) {
    case "permission-denied":
      return "Izin kamera ditolak. Izinkan kamera untuk situs ini di pengaturan Chrome, lalu pilih Coba lagi.";
    case "no-camera":
      return "Kamera tidak ditemukan. Sambungkan kamera atau gunakan Scanner USB.";
    case "in-use":
      return "Chrome tidak dapat membuka kamera. Periksa izin kamera di Chrome dan perangkat, pastikan kamera tidak dipakai aplikasi lain, lalu pilih Coba lagi.";
    case "overconstrained":
      return "Kamera pilihan tidak tersedia. Pilih kamera lain atau gunakan pilihan otomatis.";
    case "insecure-context":
      return "Kamera memerlukan localhost atau koneksi HTTPS.";
    case "unsupported":
      return "Browser ini tidak mendukung akses kamera. Gunakan Chrome terbaru atau Scanner USB.";
    default:
      return `Kamera gagal dimulai: ${message}`;
  }
}

function getCameraErrorKind(error: unknown): string {
  if (!(error instanceof DOMException)) return "unknown";

  switch (error.name) {
    case "NotAllowedError":
    case "SecurityError":
      return "permission-denied";
    case "NotFoundError":
      return "no-camera";
    case "NotReadableError":
    case "AbortError":
      return "in-use";
    case "OverconstrainedError":
      return "overconstrained";
    default:
      return "unknown";
  }
}

function playBeep(tone: FeedbackTone) {
  const AudioContextConstructor = window.AudioContext;
  if (!AudioContextConstructor) return;

  const context = new AudioContextConstructor();
  const frequencies =
    tone === "success"
      ? [880]
      : tone === "warning"
        ? [600, 600]
        : tone === "pending"
          ? [520, 740]
          : [220];

  const scheduleBeeps = () => {
    frequencies.forEach((frequency, index) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const startAt = context.currentTime + index * 0.18;

      oscillator.type = "sine";
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, startAt);
      gain.gain.exponentialRampToValueAtTime(0.16, startAt + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.13);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(startAt);
      oscillator.stop(startAt + 0.14);
    });

    window.setTimeout(() => void context.close(), 650);
  };

  if (context.state === "suspended") {
    void context
      .resume()
      .then(scheduleBeeps)
      .catch((error: unknown) => {
        console.error("Tidak dapat memutar bunyi hasil scan:", error);
        void context.close();
      });
  } else {
    scheduleBeeps();
  }
}

function getFeedback(response: ScanResponse): ScanFeedback {
  const status = response.data?.status;
  const tone: FeedbackTone =
    response.result === "ok" && status !== "Terlambat"
      ? "success"
      : response.result === "duplicate" || status === "Terlambat"
        ? "warning"
        : "error";

  return {
    tone,
    title:
      tone === "success"
        ? status === "Pulang"
          ? "Berhasil tercatat"
          : "Hadir tepat waktu"
        : tone === "warning"
          ? status === "Terlambat"
            ? "Tercatat terlambat"
            : "Scan duplikat"
          : response.result === "invalid_signature"
            ? "QR gagal diverifikasi"
            : response.result === "suspicious"
              ? "Waktu scan mencurigakan"
              : "Scan tidak berhasil",
    message: response.message,
    studentName: response.data?.student_name,
    className: response.data?.class_name,
    time: response.data?.time,
    status: response.data?.status,
  };
}

export function ScannerClient({ isAdmin }: { isAdmin: boolean }) {
  const [mode, setMode] = useState<"camera" | "usb">("camera");
  const [deviceLabel, setDeviceLabel] = useState("Gerbang Utama");
  const [cameraFacing, setCameraFacing] = useState<"environment" | "user">(
    "environment",
  );
  const [cameraDeviceId, setCameraDeviceId] = useState("");
  const [cameraRetryKey, setCameraRetryKey] = useState(0);
  const [cameraError, setCameraError] = useState("");
  const [cameraReady, setCameraReady] = useState(false);
  const [kioskError, setKioskError] = useState("");
  const [isOnline, setIsOnline] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [scannerDbReady, setScannerDbReady] = useState(false);
  const [clockOffsetMs, setClockOffsetMs] = useState<number | null>(null);
  const [offlineQueue, setOfflineQueue] = useState<OfflineQueueItem[]>([]);
  const [reviewItems, setReviewItems] = useState<ScanReviewItem[]>([]);
  const [storageError, setStorageError] = useState("");
  const [feedback, setFeedback] = useState<ScanFeedback | null>(null);
  const [recentScans, setRecentScans] = useState<RecentScan[]>([]);
  const cameraDevices = useDevices().filter(
    (device) => device.kind === "videoinput",
  );
  // "ideal" (bukan "exact") supaya tidak OverconstrainedError pada webcam USB.
  const cameraConstraints = useMemo<MediaTrackConstraints>(
    () => ({
      ...(cameraDeviceId
        ? { deviceId: { ideal: cameraDeviceId } }
        : { facingMode: { ideal: cameraFacing } }),
      width: { ideal: 640 },
      height: { ideal: 480 },
    }),
    [cameraDeviceId, cameraFacing],
  );
  const cameraScannerRef = useRef<IScannerHandle>(null);
  const cameraFallbackTriedRef = useRef(false);
  const wedgeInputRef = useRef<HTMLInputElement>(null);
  const kioskRef = useRef<HTMLDivElement>(null);
  const usbScanBufferRef = useRef("");
  const usbScanTimerRef = useRef<number | null>(null);
  const processingRef = useRef(false);
  const syncingRef = useRef(false);
  const historyIdRef = useRef(0);
  const announcementTimerRef = useRef<number | null>(null);

  const announceScanFeedback = useCallback((scanFeedback: ScanFeedback) => {
    if (!("speechSynthesis" in window)) return;

    if (announcementTimerRef.current !== null) {
      window.clearTimeout(announcementTimerRef.current);
      announcementTimerRef.current = null;
    }
    window.speechSynthesis.cancel();

    const announcement = buildScanAnnouncement(scanFeedback);
    if (!announcement) return;

    announcementTimerRef.current = window.setTimeout(() => {
      announcementTimerRef.current = null;
      const utterance = new SpeechSynthesisUtterance(announcement);
      utterance.lang = "id-ID";
      utterance.rate = 0.95;
      const indonesianVoice = window.speechSynthesis
        .getVoices()
        .find((voice) => voice.lang.toLowerCase().startsWith("id"));
      if (indonesianVoice) utterance.voice = indonesianVoice;
      utterance.onerror = (event) => {
        if (!isExpectedSpeechSynthesisCancellation(event.error)) {
          console.error("Pengumuman suara scan gagal:", event.error);
        }
      };
      window.speechSynthesis.speak(utterance);
    }, 180);
  }, []);

  const refreshQueue = useCallback(async () => {
    const items = await readQueue();
    setOfflineQueue(items);
  }, []);

  const addRecentScan = useCallback((scanFeedback: ScanFeedback) => {
    historyIdRef.current += 1;
    setRecentScans((scans) =>
      [{ ...scanFeedback, id: historyIdRef.current }, ...scans].slice(0, 10),
    );
  }, []);

  const syncQueue = useCallback(async () => {
    if (!navigator.onLine || syncingRef.current) return;
    syncingRef.current = true;
    setIsSyncing(true);

    try {
      let morePending = true;
      while (morePending) {
        const queued = (await readQueue()).filter(
          (item) => item.status === "pending",
        );
        if (queued.length === 0) break;

        const batch = queued.slice(0, 20);
        const response = await fetch("/api/scan/batch", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            scans: batch.map((item) => ({
              payload: item.payload,
              device_label: item.device_label,
              client_timestamp: item.client_timestamp,
              idempotency_key: item.idempotency_key,
            })),
          }),
        });
        const body = (await response.json()) as {
          message?: string;
          results?: ScanResponse[];
        };
        if (!response.ok || !body.results) {
          throw new Error(body.message || "Sinkronisasi scan gagal.");
        }

        let hasTransientFailure = false;
        let latestFeedback: ScanFeedback | null = null;
        for (const item of batch) {
          const result = body.results.find(
            (entry) => entry.idempotency_key === item.idempotency_key,
          );
          if (!result) {
            hasTransientFailure = true;
            continue;
          }

          latestFeedback = getFeedback(result);
          if (result.result === "error" || result.result === "rate_limited") {
            hasTransientFailure = true;
            await saveQueueItem({
              ...item,
              error: result.message,
            });
          } else if (
            result.result === "invalid_signature" ||
            result.result === "unknown_student" ||
            result.result === "suspicious"
          ) {
            await saveQueueItem({
              ...item,
              status: "failed",
              error: result.message,
            });
          } else {
            await removeQueueItem(item.idempotency_key);
          }

          addRecentScan(latestFeedback);
        }

        if (latestFeedback) {
          setFeedback(latestFeedback);
          playBeep(latestFeedback.tone);
          announceScanFeedback(latestFeedback);
        }
        await refreshQueue();
        morePending = !hasTransientFailure;
      }
    } catch (error) {
      console.error("Sinkronisasi scan offline gagal:", error);
      const failedFeedback: ScanFeedback = {
        tone: "error",
        title: "Sinkronisasi tertunda",
        message:
          error instanceof Error
            ? error.message
            : "Scan tetap tersimpan dan akan dicoba kembali.",
      };
      setFeedback(failedFeedback);
      announceScanFeedback(failedFeedback);
    } finally {
      syncingRef.current = false;
      setIsSyncing(false);
    }
  }, [addRecentScan, announceScanFeedback, refreshQueue]);

  const synchronizeServerTime = useCallback(async () => {
    const requestStartedAt = Date.now();
    const response = await fetch("/api/scan/batch", { cache: "no-store" });
    if (!response.ok) {
      throw new Error("Waktu server tidak dapat disinkronkan.");
    }
    const receivedAt = Date.now();
    const body = (await response.json()) as {
      server_time: string;
      active_students: RosterStudent[];
      review_items?: ScanReviewItem[];
    };
    const serverTime = Date.parse(body.server_time);
    if (!Number.isFinite(serverTime)) {
      throw new Error("Waktu server yang diterima tidak valid.");
    }

    if (!Array.isArray(body.active_students)) {
      throw new Error("Cache roster aktif tidak diterima dari server.");
    }
    await cacheRoster(body.active_students);

    const offsetMs = serverTime - (requestStartedAt + receivedAt) / 2;
    setClockOffsetMs(offsetMs);
    await saveClockOffset(offsetMs);
    if (isAdmin) setReviewItems(body.review_items ?? []);
  }, [isAdmin]);

  // activateCamera memakai "ideal", melepas stream dengan benar, dan memberi
  // jeda supaya webcam USB sempat dilepas sebelum dibuka ulang.
  const activateCamera = useCallback(async () => {
    setCameraError("");
    setCameraReady(false);
    cameraFallbackTriedRef.current = false;

    const activeStream = cameraScannerRef.current?.getStream();
    activeStream?.getTracks().forEach((track) => track.stop());

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        getCameraErrorMessage(
          "unsupported",
          "Browser tidak menyediakan akses kamera.",
        ),
      );
      return;
    }

    try {
      const permissionStream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: cameraDeviceId
          ? { deviceId: { ideal: cameraDeviceId } }
          : { facingMode: { ideal: cameraFacing } },
      });
      const deviceId = permissionStream.getVideoTracks()[0]?.getSettings()
        .deviceId;
      permissionStream.getTracks().forEach((track) => track.stop());

      // Beri waktu webcam USB melepas kamera sebelum dibuka ulang oleh scanner.
      await new Promise((resolve) => window.setTimeout(resolve, 500));

      if (deviceId) setCameraDeviceId(deviceId);
      setCameraRetryKey((key) => key + 1);
    } catch (error) {
      console.error("Izin kamera tidak dapat diaktifkan:", error);
      const kind = getCameraErrorKind(error);
      setCameraError(
        getCameraErrorMessage(
          kind,
          error instanceof Error ? error.message : "Kesalahan tidak diketahui.",
        ),
      );
    }
  }, [cameraDeviceId, cameraFacing]);

  useEffect(() => {
    const updateOnlineState = () => setIsOnline(navigator.onLine);
    updateOnlineState();
    window.addEventListener("online", updateOnlineState);
    window.addEventListener("offline", updateOnlineState);
    return () => {
      window.removeEventListener("online", updateOnlineState);
      window.removeEventListener("offline", updateOnlineState);
    };
  }, []);

  useEffect(() => {
    let active = true;
    const initializeOfflineStorage = async () => {
      try {
        const [, queue, offset] = await Promise.all([
          readCachedRoster(),
          readQueue(),
          readClockOffset(),
        ]);
        if (!active) return;
        setOfflineQueue(queue);
        if (offset !== null) setClockOffsetMs(offset);
        setScannerDbReady(true);
      } catch (error) {
        console.error("IndexedDB scanner tidak dapat dibuka:", error);
        if (active) {
          setStorageError(
            "Penyimpanan lokal tidak tersedia. Scan offline tidak dapat disimpan.",
          );
        }
      }
    };
    void initializeOfflineStorage();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    if (process.env.NODE_ENV === "development") {
      const removeDevelopmentWorker = async () => {
        const registrations = await navigator.serviceWorker.getRegistrations();
        await Promise.all(
          registrations
            .filter((registration) => {
              const scope = new URL(registration.scope);
              return (
                scope.origin === window.location.origin &&
                scope.pathname === "/scanner"
              );
            })
            .map((registration) => registration.unregister()),
        );

        const cacheNames = await caches.keys();
        await Promise.all(
          cacheNames
            .filter((name) => name.startsWith("scanner-shell-"))
            .map((name) => caches.delete(name)),
        );
      };

      void removeDevelopmentWorker().catch((error: unknown) => {
        console.error(
          "Service worker development tidak dapat dibersihkan:",
          error,
        );
      });
      return;
    }

    const registerScannerWorker = async () => {
      const registration = await navigator.serviceWorker.register("/sw.js", {
        scope: "/scanner",
      });
      const readyRegistration = await navigator.serviceWorker.ready;
      (readyRegistration.active ?? registration.active)?.postMessage({
        type: "CACHE_SCANNER_SHELL",
      });
    };
    void registerScannerWorker().catch((error: unknown) => {
      console.error("Service worker scanner gagal didaftarkan:", error);
      setKioskError("Mode aplikasi terpasang tidak tersedia di browser ini.");
    });
  }, []);

  useEffect(() => {
    if (isOnline) return;
    let active = true;
    const probeConnection = async () => {
      try {
        await fetch("/login", { cache: "no-store" });
        if (active) setIsOnline(true);
      } catch (error) {
        if (!(error instanceof TypeError)) {
          console.error("Pemeriksaan koneksi gagal:", error);
        }
      }
    };
    const interval = window.setInterval(() => void probeConnection(), 3000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [isOnline]);

  useEffect(() => {
    if (!isOnline || !scannerDbReady) return;
    let active = true;

    const refreshServerStatus = async () => {
      try {
        await synchronizeServerTime();
      } catch (error) {
        if (active) {
          console.error("Sinkronisasi waktu server gagal:", error);
          if (error instanceof TypeError) setIsOnline(false);
        }
      }
    };

    void refreshServerStatus();
    const interval = window.setInterval(
      () => void refreshServerStatus(),
      60_000,
    );
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [isOnline, scannerDbReady, synchronizeServerTime]);

  useEffect(() => {
    if (isOnline && scannerDbReady) {
      const timer = window.setTimeout(() => void syncQueue(), 0);
      return () => window.clearTimeout(timer);
    }
    return;
  }, [isOnline, scannerDbReady, syncQueue]);

  useEffect(() => {
    const updateFullscreenState = () =>
      setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", updateFullscreenState);
    return () =>
      document.removeEventListener("fullscreenchange", updateFullscreenState);
  }, []);

  useEffect(() => {
    let disposed = false;
    let wakeLockDenied = false;
    let wakeLock: WakeLockSentinel | null = null;
    const wakeLockManager = navigator.wakeLock;

    const requestWakeLock = async () => {
      if (
        !wakeLockManager ||
        wakeLockDenied ||
        document.visibilityState !== "visible"
      ) {
        return;
      }
      try {
        const requestedLock = await wakeLockManager.request("screen");
        if (disposed) {
          await requestedLock.release();
        } else {
          wakeLock = requestedLock;
        }
      } catch (error) {
        if (disposed) return;
        if (error instanceof DOMException && error.name === "NotAllowedError") {
          wakeLockDenied = true;
          return;
        }
        console.warn("Wake Lock tidak tersedia:", error);
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void requestWakeLock();
      } else if (wakeLock) {
        void wakeLock.release();
        wakeLock = null;
      }
    };

    void requestWakeLock();
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      disposed = true;
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      if (wakeLock) void wakeLock.release();
    };
  }, []);

  useEffect(() => {
    if (!feedback) return;
    const timeout = window.setTimeout(() => setFeedback(null), 3000);
    return () => window.clearTimeout(timeout);
  }, [feedback]);

  useEffect(() => {
    if (mode !== "camera") return;
    if (cameraError) return;

    const startedAt = Date.now();
    const interval = window.setInterval(() => {
      const video = cameraScannerRef.current?.getVideoElement();
      const stream = cameraScannerRef.current?.getStream();
      const hasLiveTrack = stream
        ?.getVideoTracks()
        .some((track) => track.readyState === "live");

      if (
        video &&
        video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA &&
        video.videoWidth > 0 &&
        hasLiveTrack
      ) {
        setCameraReady(true);
        cameraFallbackTriedRef.current = false;
        window.clearInterval(interval);
        return;
      }

      if (Date.now() - startedAt >= 10000) {
        setCameraError(
          "Kamera belum mengirim gambar ke browser. Pilih perangkat kamera lain, periksa izin kamera untuk situs ini, lalu coba lagi.",
        );
        window.clearInterval(interval);
      }
    }, 250);

    return () => window.clearInterval(interval);
  }, [cameraDeviceId, cameraError, cameraFacing, cameraRetryKey, mode]);

  useEffect(() => {
    if (mode === "usb" && !feedback) {
      wedgeInputRef.current?.focus();
    }
  }, [mode, feedback]);

  const toggleFullscreen = async () => {
    setKioskError("");
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await kioskRef.current?.requestFullscreen();
      }
    } catch (error) {
      console.error("Tidak dapat mengubah mode layar penuh:", error);
      setKioskError("Mode layar penuh tidak didukung oleh browser ini.");
    }
  };

  const processPayload = useCallback(
    async (rawPayload: string) => {
      const payload = rawPayload.trim();
      if (!payload || processingRef.current) return;

      processingRef.current = true;
      setProcessing(true);
      setCameraError("");
      let onlineRequestStarted = false;

      try {
        const currentDeviceLabel = deviceLabel.trim() || "Perangkat scanner";
        if (!navigator.onLine || !isOnline) {
          setIsOnline(false);
          if (!scannerDbReady) {
            throw new Error(
              "Penyimpanan lokal belum siap. Scan offline belum disimpan.",
            );
          }
          if (clockOffsetMs === null) {
            throw new Error(
              "Jam server belum tersinkron. Hubungkan scanner ke internet sebelum scan offline.",
            );
          }

          const cachedRoster = await readCachedRoster();
          if (cachedRoster.length === 0) {
            throw new Error(
              "Cache siswa aktif belum tersedia. Hubungkan scanner ke internet terlebih dahulu.",
            );
          }
          const studentId = parseStudentId(payload);
          const student = cachedRoster.find(
            (cachedStudent) => cachedStudent.id === studentId,
          );
          const clientTimestamp = new Date(
            Date.now() + clockOffsetMs,
          ).toISOString();
          const queuedItem: OfflineQueueItem = {
            idempotency_key: crypto.randomUUID(),
            payload,
            device_label: currentDeviceLabel,
            client_timestamp: clientTimestamp,
            student_id: studentId,
            status: "pending",
          };

          await saveQueueItem(queuedItem);
          await refreshQueue();
          const queuedFeedback: ScanFeedback = {
            tone: "pending",
            title: "Tersimpan, menunggu sinkronisasi",
            message:
              "Belum diverifikasi. Tanda tangan QR akan diperiksa server setelah koneksi pulih.",
            studentName: student?.name,
            className: student?.class,
            time: new Intl.DateTimeFormat("id-ID", {
              timeZone: "Asia/Jakarta",
              hour: "2-digit",
              minute: "2-digit",
            }).format(new Date(clientTimestamp)),
          };
          addRecentScan(queuedFeedback);
          setFeedback(queuedFeedback);
          playBeep(queuedFeedback.tone);
          announceScanFeedback(queuedFeedback);
          return;
        }

        onlineRequestStarted = true;
        const response = await fetch("/api/scan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            payload,
            device_label: currentDeviceLabel,
          }),
        });
        const result = (await response.json()) as ScanResponse;
        const nextFeedback = getFeedback(result);

        addRecentScan(nextFeedback);
        setFeedback(nextFeedback);
        playBeep(nextFeedback.tone);
        announceScanFeedback(nextFeedback);
      } catch (error) {
        if (onlineRequestStarted) setIsOnline(false);
        const message = onlineRequestStarted
          ? "Respons scan tidak diterima. Periksa catatan server sebelum mengulang; scan ini tidak dimasukkan antrean untuk mencegah duplikat."
          : error instanceof Error
            ? error.message
            : "Scan tidak dapat diproses.";
        console.error("Pemrosesan scan gagal:", error);
        const failedFeedback: ScanFeedback = {
          tone: "error",
          title: onlineRequestStarted
            ? "Hasil scan belum diketahui"
            : "Scan tidak tersimpan",
          message,
        };
        setFeedback(failedFeedback);
        announceScanFeedback(failedFeedback);
      } finally {
        processingRef.current = false;
        setProcessing(false);
      }
    },
    [
      addRecentScan,
      announceScanFeedback,
      clockOffsetMs,
      deviceLabel,
      isOnline,
      refreshQueue,
      scannerDbReady,
    ],
  );

  useEffect(() => {
    return () => {
      if (announcementTimerRef.current !== null) {
        window.clearTimeout(announcementTimerRef.current);
      }
      window.speechSynthesis?.cancel();
    };
  }, []);

  useEffect(() => {
    if (mode !== "usb") {
      usbScanBufferRef.current = "";
      if (usbScanTimerRef.current !== null) {
        window.clearTimeout(usbScanTimerRef.current);
        usbScanTimerRef.current = null;
      }
      return;
    }

    const handleScannerKey = (event: KeyboardEvent) => {
      if (
        processingRef.current ||
        event.ctrlKey ||
        event.altKey ||
        event.metaKey
      ) {
        return;
      }

      const target = event.target;
      if (
        target instanceof HTMLElement &&
        target !== wedgeInputRef.current &&
        (target.isContentEditable ||
          target instanceof HTMLInputElement ||
          target instanceof HTMLTextAreaElement ||
          target instanceof HTMLSelectElement)
      ) {
        return;
      }

      if (event.key === "Enter") {
        const payload = usbScanBufferRef.current;
        if (!payload) return;
        event.preventDefault();
        usbScanBufferRef.current = "";
        if (usbScanTimerRef.current !== null) {
          window.clearTimeout(usbScanTimerRef.current);
          usbScanTimerRef.current = null;
        }
        setFeedback(null);
        void processPayload(payload);
        return;
      }

      if (event.key.length !== 1 || usbScanBufferRef.current.length >= 512) {
        return;
      }

      usbScanBufferRef.current += event.key;
      if (usbScanTimerRef.current !== null) {
        window.clearTimeout(usbScanTimerRef.current);
      }
      usbScanTimerRef.current = window.setTimeout(() => {
        usbScanBufferRef.current = "";
        usbScanTimerRef.current = null;
      }, 1500);
    };

    window.addEventListener("keydown", handleScannerKey, true);
    return () => {
      window.removeEventListener("keydown", handleScannerKey, true);
      usbScanBufferRef.current = "";
      if (usbScanTimerRef.current !== null) {
        window.clearTimeout(usbScanTimerRef.current);
        usbScanTimerRef.current = null;
      }
    };
  }, [mode, processPayload]);

  const handleWedgeBlur = () => {
    window.setTimeout(() => {
      const activeElement = document.activeElement;
      const editingDeviceLabel =
        activeElement instanceof HTMLInputElement &&
        activeElement.name === "device_label";
      if (mode === "usb" && !feedback && !editingDeviceLabel) {
        wedgeInputRef.current?.focus();
      }
    }, 0);
  };

  const selectMode = (nextMode: "camera" | "usb") => {
    if (nextMode === "camera") setCameraReady(false);
    setMode(nextMode);
    setFeedback(null);
  };

  const toneClasses: Record<FeedbackTone, string> = {
    success: "bg-emerald-600 text-white",
    warning: "bg-amber-400 text-amber-950",
    error: "bg-rose-600 text-white",
    pending: "bg-blue-600 text-white",
  };
  const toneIcon =
    feedback?.tone === "success"
      ? Check
      : feedback?.tone === "warning"
        ? AlertTriangle
        : feedback?.tone === "pending"
          ? CloudUpload
          : X;
  const FeedbackIcon = toneIcon;

  return (
    <>
      <div
        className={`bg-background space-y-6 ${isFullscreen ? "min-h-screen overflow-auto p-4 sm:p-6" : ""}`}
        ref={kioskRef}
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-semibold tracking-wide text-blue-700">
              ABSENSI LANGSUNG
            </p>
            <h1 className="text-foreground mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
              Pemindai QR siswa
            </h1>
            <p className="text-muted-foreground mt-1 text-sm">
              Scan kartu untuk mencatat kehadiran secara otomatis.
            </p>
          </div>
          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:items-end">
            <label className="flex w-full flex-col gap-1.5 sm:w-64">
              <span className="text-muted-foreground text-xs font-semibold">
                LABEL PERANGKAT
              </span>
              <span className="border-border bg-card flex items-center gap-2 rounded-xl border px-3 focus-within:ring-2 focus-within:ring-blue-500">
                <ScanLine className="text-muted-foreground h-4 w-4 shrink-0" />
                <input
                  autoComplete="off"
                  className="h-11 min-w-0 flex-1 bg-transparent text-sm font-medium outline-none"
                  data-keep-focus="true"
                  name="device_label"
                  onBlur={() => {
                    if (mode === "usb" && !feedback) {
                      wedgeInputRef.current?.focus();
                    }
                  }}
                  onChange={(event) => setDeviceLabel(event.target.value)}
                  placeholder="Contoh: Gerbang Utama"
                  value={deviceLabel}
                />
              </span>
            </label>
            <button
              aria-pressed={isFullscreen}
              className="border-border bg-card text-foreground hover:bg-muted inline-flex h-11 items-center justify-center gap-2 rounded-xl border px-3 text-sm font-semibold"
              onClick={() => void toggleFullscreen()}
              type="button"
            >
              {isFullscreen ? (
                <Minimize className="h-4 w-4" />
              ) : (
                <Maximize className="h-4 w-4" />
              )}
              {isFullscreen ? "Keluar layar penuh" : "Layar penuh"}
            </button>
          </div>
        </div>

        <div className="border-border bg-card flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <span
              className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-bold ${
                isOnline
                  ? "bg-emerald-50 text-emerald-800"
                  : "bg-rose-50 text-rose-800"
              }`}
              role="status"
            >
              {isOnline ? (
                <Wifi className="h-4 w-4" />
              ) : (
                <WifiOff className="h-4 w-4" />
              )}
              {isOnline ? "Terhubung" : "Koneksi terputus"}
            </span>
            <span className="text-muted-foreground text-sm">
              {offlineQueue.filter((item) => item.status === "pending").length}{" "}
              scan menunggu sinkronisasi
            </span>
          </div>
          <button
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
            disabled={
              !isOnline ||
              isSyncing ||
              offlineQueue.every((item) => item.status !== "pending")
            }
            onClick={() => void syncQueue()}
            type="button"
          >
            <RefreshCw
              className={`h-4 w-4 ${isSyncing ? "animate-spin" : ""}`}
            />
            {isSyncing ? "Menyinkronkan..." : "Sinkronkan sekarang"}
          </button>
        </div>
        {!isOnline && (
          <p
            className="rounded-xl border border-blue-300 bg-blue-50 p-4 text-sm font-semibold text-blue-900"
            role="status"
          >
            Scan offline akan disimpan di perangkat dan belum diverifikasi.
            Sinkronisasi berlangsung otomatis setelah koneksi pulih.
          </p>
        )}
        {storageError && (
          <p
            className="rounded-xl border border-rose-300 bg-rose-50 p-4 text-sm font-semibold text-rose-800"
            role="alert"
          >
            {storageError}
          </p>
        )}
        {kioskError && (
          <p
            className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900"
            role="alert"
          >
            {kioskError}
          </p>
        )}

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(300px,0.8fr)]">
          <section className="border-border bg-card min-w-0 overflow-hidden rounded-2xl border shadow-sm">
            <div className="border-border flex flex-col gap-3 border-b p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-foreground font-semibold">
                  Area pemindaian
                </h2>
                <p className="text-muted-foreground mt-0.5 text-xs">
                  {mode === "camera"
                    ? "Posisikan QR di dalam bingkai kamera."
                    : "Arahkan scanner USB ke QR, lalu tekan Enter."}
                </p>
              </div>
              <div className="bg-muted inline-flex w-full rounded-xl p-1 sm:w-auto">
                <button
                  className={`flex h-10 flex-1 items-center justify-center gap-2 rounded-lg px-3 text-sm font-semibold transition sm:flex-none ${
                    mode === "camera"
                      ? "bg-card text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                  onClick={() => selectMode("camera")}
                  type="button"
                >
                  <Camera className="h-4 w-4" />
                  Kamera
                </button>
                <button
                  className={`flex h-10 flex-1 items-center justify-center gap-2 rounded-lg px-3 text-sm font-semibold transition sm:flex-none ${
                    mode === "usb"
                      ? "bg-card text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                  onClick={() => selectMode("usb")}
                  type="button"
                >
                  <Keyboard className="h-4 w-4" />
                  Scanner USB
                </button>
              </div>
            </div>

            {mode === "camera" ? (
              <div className="p-3 sm:p-5">
                <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-zinc-950 sm:aspect-video">
                  <QRScanner
                    key={cameraRetryKey}
                    ref={cameraScannerRef}
                    allowMultiple={false}
                    constraints={cameraConstraints}
                    startTimeoutMs={10000}
                    onError={(error) => {
                      // PERBAIKAN D: error dari detector QR / WASM bukan
                      // masalah kamera. Jangan jalankan fallback kamera (yang
                      // hanya me-restart stream); langsung tampilkan pesan jelas.
                      if (isBarcodeDetectorError(error.message)) {
                        console.error("Detector QR gagal:", error);
                        setCameraError(
                          getCameraErrorMessage(error.kind, error.message),
                        );
                        return;
                      }

                      setCameraReady(false);

                      const recoverable = [
                        "in-use",
                        "overconstrained",
                        "unknown",
                        "aborted",
                      ].includes(error.kind);

                      // Coba otomatis SEKALI dengan pengaturan yang lebih
                      // longgar sebelum menampilkan error ke pengguna.
                      if (recoverable && !cameraFallbackTriedRef.current) {
                        cameraFallbackTriedRef.current = true;
                        setCameraError("");
                        if (cameraDeviceId) {
                          // Kamera pilihan gagal: pakai mode otomatis (webcam depan).
                          setCameraDeviceId("");
                          setCameraFacing("user");
                        } else if (cameraDevices[0]?.deviceId) {
                          setCameraDeviceId(cameraDevices[0].deviceId);
                        }
                        setCameraRetryKey((key) => key + 1);
                        return;
                      }

                      setCameraError(
                        getCameraErrorMessage(error.kind, error.message),
                      );
                    }}
                    onScan={(codes) => {
                      const payload = codes[0]?.rawValue;
                      if (payload) void processPayload(payload);
                    }}
                    paused={processing || Boolean(feedback)}
                    scanDelay={700}
                    sound={false}
                    styles={{
                      container: {
                        width: "100%",
                        height: "100%",
                        borderRadius: "0.75rem",
                      },
                      video: {
                        width: "100%",
                        height: "100%",
                        objectFit: "cover",
                      },
                    }}
                  />
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <div className="h-44 w-44 rounded-2xl border-2 border-white/90 shadow-[0_0_0_999px_rgba(0,0,0,0.18)] sm:h-56 sm:w-56" />
                  </div>
                  <button
                    aria-label="Ganti kamera depan atau belakang"
                    className="absolute right-3 bottom-3 inline-flex h-10 items-center gap-2 rounded-lg bg-black/60 px-3 text-sm font-medium text-white backdrop-blur transition hover:bg-black/80"
                    onClick={() => {
                      setCameraError("");
                      setCameraReady(false);
                      cameraFallbackTriedRef.current = false;
                      setCameraDeviceId("");
                      setCameraFacing((facing) =>
                        facing === "environment" ? "user" : "environment",
                      );
                    }}
                    type="button"
                  >
                    <SwitchCamera className="h-4 w-4" />
                    {cameraFacing === "environment" ? "Belakang" : "Depan"}
                  </button>
                </div>
                {cameraDevices.length > 0 && (
                  <label className="text-foreground mt-3 block text-xs font-medium">
                    Pilih perangkat kamera
                    <select
                      className="border-input bg-background mt-1 w-full rounded-md border px-3 py-2 text-sm"
                      onChange={(event) => {
                        setCameraError("");
                        setCameraReady(false);
                        cameraFallbackTriedRef.current = false;
                        setCameraDeviceId(event.target.value);
                      }}
                      value={cameraDeviceId}
                    >
                      <option value="">
                        Otomatis (
                        {cameraFacing === "environment" ? "belakang" : "depan"}
                        )
                      </option>
                      {cameraDevices.map((device, index) => (
                        <option
                          key={device.deviceId || `camera-${index}`}
                          value={device.deviceId}
                        >
                          {device.label || `Kamera ${index + 1}`}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {cameraDevices.length === 0 && !cameraError && (
                  <p className="mt-3 text-xs text-amber-800">
                    Belum ada perangkat kamera terdeteksi oleh browser. Izinkan
                    akses kamera lalu pilih Coba lagi.
                  </p>
                )}
                {cameraError ? (
                  <div className="mt-3 flex items-start justify-between gap-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">
                    <p className="flex items-start gap-2">
                      <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
                      {cameraError}
                    </p>
                    <button
                      className="inline-flex shrink-0 items-center gap-1 font-semibold underline underline-offset-2"
                      onClick={() => void activateCamera()}
                      type="button"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Coba lagi
                    </button>
                  </div>
                ) : (
                  <p className="text-muted-foreground mt-3 flex items-center gap-2 text-xs">
                    {cameraReady ? (
                      <>
                        <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
                        Kamera siap memindai
                      </>
                    ) : (
                      <span className="flex flex-wrap items-center gap-2">
                        <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                        Menghubungkan kamera...
                        <button
                          className="font-semibold text-blue-700 underline underline-offset-2"
                          onClick={() => void activateCamera()}
                          type="button"
                        >
                          Izinkan / mulai kamera
                        </button>
                      </span>
                    )}
                  </p>
                )}
              </div>
            ) : (
              <div className="flex min-h-[300px] flex-col items-center justify-center p-6 text-center sm:min-h-[380px]">
                <div className="relative flex h-24 w-24 items-center justify-center rounded-3xl bg-blue-50 text-blue-700">
                  <Keyboard className="h-11 w-11" />
                  <span className="border-card absolute -right-1 -bottom-1 flex h-8 w-8 items-center justify-center rounded-full border-4 bg-emerald-500 text-white">
                    <Check className="h-4 w-4" />
                  </span>
                </div>
                <h3 className="text-foreground mt-5 text-lg font-bold">
                  Scanner USB aktif
                </h3>
                <p className="text-muted-foreground mt-1 max-w-sm text-sm leading-6">
                  Input scanner siap menerima kode. Tekan Enter untuk mencatat
                  atau menyimpan scan sesuai status koneksi.
                </p>
                <div className="mt-5 inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  Fokus input aktif
                </div>
                <input
                  aria-label="Input tersembunyi untuk scanner USB"
                  autoComplete="off"
                  className="fixed top-0 left-0 h-px w-px opacity-0"
                  onBlur={handleWedgeBlur}
                  ref={wedgeInputRef}
                  readOnly
                  tabIndex={-1}
                />
              </div>
            )}
          </section>

          <aside className="border-border bg-card min-w-0 overflow-hidden rounded-2xl border shadow-sm">
            <div className="border-border flex items-center justify-between border-b p-4">
              <div>
                <h2 className="text-foreground font-semibold">Scan terakhir</h2>
                <p className="text-muted-foreground mt-0.5 text-xs">
                  Maksimal 10 scan di sesi ini
                </p>
              </div>
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                <History className="h-5 w-5" />
              </span>
            </div>

            {recentScans.length === 0 ? (
              <div className="flex min-h-64 flex-col items-center justify-center px-6 py-10 text-center">
                <div className="bg-muted text-muted-foreground flex h-14 w-14 items-center justify-center rounded-2xl">
                  <ArrowDownToLine className="h-6 w-6" />
                </div>
                <p className="text-foreground mt-4 text-sm font-semibold">
                  Belum ada scan
                </p>
                <p className="text-muted-foreground mt-1 max-w-56 text-xs leading-5">
                  Hasil pemindaian akan tampil di sini setelah siswa melakukan
                  scan.
                </p>
              </div>
            ) : (
              <ol className="divide-border divide-y">
                {recentScans.map((scan) => {
                  const Icon =
                    scan.tone === "success"
                      ? BadgeCheck
                      : scan.tone === "warning"
                        ? AlertTriangle
                        : scan.tone === "pending"
                          ? CloudUpload
                          : X;
                  return (
                    <li className="flex gap-3 p-4" key={scan.id}>
                      <span
                        className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                          scan.tone === "success"
                            ? "bg-emerald-50 text-emerald-700"
                            : scan.tone === "warning"
                              ? "bg-amber-50 text-amber-700"
                              : scan.tone === "pending"
                                ? "bg-blue-50 text-blue-700"
                                : "bg-rose-50 text-rose-700"
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-foreground truncate text-sm font-semibold">
                            {scan.studentName || scan.title}
                          </p>
                          <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
                            {scan.time || "--:--"}
                          </span>
                        </div>
                        <p className="text-muted-foreground mt-0.5 truncate text-xs">
                          {scan.className && scan.className !== "-"
                            ? `Kelas ${scan.className} · `
                            : ""}
                          {scan.title}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}

            <div className="border-border bg-muted/30 border-t p-4">
              <p className="text-muted-foreground flex items-center gap-2 text-xs leading-5">
                <Clock3 className="h-4 w-4 shrink-0" />
                Waktu offline memakai selisih jam perangkat dan server terakhir.
              </p>
            </div>
          </aside>
        </div>

        {isAdmin &&
          (reviewItems.length > 0 ||
            offlineQueue.some((item) => item.status === "failed")) && (
            <section className="border-border bg-card overflow-hidden rounded-2xl border shadow-sm">
              <div className="border-border border-b p-4">
                <h2 className="text-foreground font-semibold">
                  Scan gagal verifikasi untuk ditinjau
                </h2>
                <p className="text-muted-foreground mt-1 text-xs">
                  Data ini berasal dari log server; payload QR mentah tidak
                  ditampilkan.
                </p>
              </div>
              {offlineQueue.some((item) => item.status === "failed") && (
                <ul className="divide-border divide-y">
                  {offlineQueue
                    .filter((item) => item.status === "failed")
                    .map((item) => (
                      <li
                        className="flex flex-col gap-1 p-4 text-sm sm:flex-row sm:items-center sm:justify-between"
                        key={item.idempotency_key}
                      >
                        <span className="font-semibold text-rose-800">
                          {item.error || "Scan offline gagal diverifikasi"}
                        </span>
                        <span className="text-muted-foreground">
                          {item.device_label} ·{" "}
                          {new Date(item.client_timestamp).toLocaleString(
                            "id-ID",
                            { timeZone: "Asia/Jakarta" },
                          )}{" "}
                          WIB
                        </span>
                      </li>
                    ))}
                </ul>
              )}
              <ul className="divide-border divide-y">
                {reviewItems.map((item) => (
                  <li
                    className="flex flex-col gap-1 p-4 text-sm sm:flex-row sm:items-center sm:justify-between"
                    key={item.id}
                  >
                    <span className="font-semibold text-rose-800">
                      {item.is_suspicious
                        ? "Waktu mencurigakan"
                        : "Tanda tangan tidak valid"}
                    </span>
                    <span className="text-muted-foreground">
                      {item.device_label || "Perangkat tidak dikenal"} ·{" "}
                      {new Date(
                        item.client_timestamp || item.scanned_at,
                      ).toLocaleString("id-ID", {
                        timeZone: "Asia/Jakarta",
                      })}{" "}
                      WIB
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="border-border bg-card flex items-center gap-3 rounded-xl border p-4">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <UserRound className="h-5 w-5" />
            </span>
            <div>
              <p className="text-foreground text-sm font-semibold">Check-in</p>
              <p className="text-muted-foreground text-xs">
                Hadir atau terlambat
              </p>
            </div>
          </div>
          <div className="border-border bg-card flex items-center gap-3 rounded-xl border p-4">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
              <UsersRound className="h-5 w-5" />
            </span>
            <div>
              <p className="text-foreground text-sm font-semibold">Check-out</p>
              <p className="text-muted-foreground text-xs">
                Setelah jam pulang dimulai
              </p>
            </div>
          </div>
          <div className="border-border bg-card flex items-center gap-3 rounded-xl border p-4">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
              <LoaderCircle className="h-5 w-5" />
            </span>
            <div>
              <p className="text-foreground text-sm font-semibold">
                Terverifikasi
              </p>
              <p className="text-muted-foreground text-xs">
                QR ditandatangani server
              </p>
            </div>
          </div>
          <p className="text-muted-foreground text-center text-xs">
            Pengumuman suara nama dan hasil scan diputar otomatis dalam Bahasa
            Indonesia.
          </p>
        </div>
      </div>

      {processing && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-zinc-950/60 p-6 backdrop-blur-sm">
          <div className="bg-card flex items-center gap-3 rounded-2xl px-5 py-4 shadow-xl">
            <LoaderCircle className="h-5 w-5 animate-spin text-blue-700" />
            <span className="text-foreground text-sm font-semibold">
              {isOnline
                ? "Memverifikasi QR di server..."
                : "Menyimpan scan ke antrean lokal..."}
            </span>
          </div>
        </div>
      )}

      {feedback && !processing && (
        <div
          aria-live="assertive"
          className={`fixed inset-0 z-[100] flex items-center justify-center p-6 text-center ${toneClasses[feedback.tone]}`}
          role="status"
        >
          <div className="w-full max-w-2xl">
            <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-full border border-white/30 bg-white/15 sm:h-32 sm:w-32">
              <FeedbackIcon className="h-12 w-12 sm:h-16 sm:w-16" />
            </div>
            <p className="mt-7 text-sm font-bold tracking-[0.2em] uppercase opacity-80">
              {feedback.tone === "success"
                ? "Absensi berhasil"
                : feedback.tone === "warning"
                  ? "Perlu diperhatikan"
                  : feedback.tone === "pending"
                    ? "Belum diverifikasi"
                    : "Tidak dapat mencatat"}
            </p>
            <h2 className="mt-2 text-3xl font-black tracking-tight sm:text-5xl">
              {feedback.title}
            </h2>
            {feedback.studentName && (
              <div className="mt-6">
                <p className="text-xl font-bold sm:text-3xl">
                  {feedback.studentName}
                </p>
                {feedback.className && feedback.className !== "-" && (
                  <p className="mt-1 text-lg opacity-85">
                    Kelas {feedback.className}
                  </p>
                )}
                {feedback.time && (
                  <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-black/10 px-4 py-2 text-base font-semibold tabular-nums">
                    <Clock3 className="h-5 w-5" />
                    {feedback.time} WIB
                  </p>
                )}
              </div>
            )}
            <p className="mx-auto mt-5 max-w-lg text-sm leading-6 opacity-90 sm:text-base">
              {feedback.message}
            </p>
            <p className="mt-10 text-xs font-medium opacity-70">
              Layar kembali ke pemindai dalam 3 detik
            </p>
          </div>
        </div>
      )}
    </>
  );
}