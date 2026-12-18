import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";
import { hashPayload } from "../../src/lib/attendance/scan";
import { signPayload } from "../../src/lib/qr/index";

const adminEmail = process.env.E2E_ADMIN_EMAIL ?? "";
const adminPassword = process.env.E2E_ADMIN_PASSWORD ?? "";
const homeroomEmail = process.env.E2E_WALI_EMAIL ?? "";
const homeroomPassword = process.env.E2E_WALI_PASSWORD ?? "";
const homeroomClassId = process.env.E2E_WALI_CLASS_ID ?? "";
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const fixtureStudentName = "Siswa QA Kiosk";

let supabase: SupabaseClient | null = null;
let fixtureStudentId = "";
let fixtureQrVersion = 1;
const parentAccessTokenIds: string[] = [];
let offlineFixtureStudents: Array<{
  id: string;
  name: string;
  qrVersion: number;
}> = [];
let fixtureImportNis = "";
let importedStudentNis = "";
let originalSettings:
  | {
      clock_in_start: string;
      late_after: string;
      clock_in_end: string;
      clock_out_start: string;
      school_days: number[];
    }
  | undefined;

test.describe.serial("Alur kesiapan produksi", () => {
  test.beforeAll(async () => {
    const requiredValues = {
      E2E_ADMIN_EMAIL: adminEmail,
      E2E_ADMIN_PASSWORD: adminPassword,
      E2E_WALI_EMAIL: homeroomEmail,
      E2E_WALI_PASSWORD: homeroomPassword,
      E2E_WALI_CLASS_ID: homeroomClassId,
      NEXT_PUBLIC_SUPABASE_URL: supabaseUrl,
      SUPABASE_SERVICE_ROLE_KEY: serviceRoleKey,
    };
    const missing = Object.entries(requiredValues)
      .filter(([, value]) => !value)
      .map(([name]) => name);
    if (missing.length > 0) {
      throw new Error(
        `Tes E2E memerlukan environment lokal: ${missing.join(", ")}.`,
      );
    }

    const baseHost = new URL("http://127.0.0.1:3100").hostname;
    const databaseHost = new URL(supabaseUrl).hostname;
    const localHosts = new Set(["127.0.0.1", "localhost", "::1"]);
    if (!localHosts.has(baseHost) || !localHosts.has(databaseHost)) {
      throw new Error(
        "Tes E2E hanya diizinkan terhadap aplikasi dan Supabase lokal; host remote ditolak.",
      );
    }

    supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: users, error: usersError } =
      await supabase.auth.admin.listUsers({ page: 1, perPage: 1000 });
    if (usersError) throw new Error("Gagal membaca akun tes lokal.");
    const adminUser = users.users.find(
      (user) => user.email?.toLowerCase() === adminEmail.toLowerCase(),
    );
    const homeroomUser = users.users.find(
      (user) => user.email?.toLowerCase() === homeroomEmail.toLowerCase(),
    );
    if (!adminUser || !homeroomUser) {
      throw new Error(
        "Akun admin dan wali kelas E2E harus sudah dibuat lokal.",
      );
    }

    const [{ data: adminProfile }, { data: homeroomProfile }] =
      await Promise.all([
        supabase
          .from("profiles")
          .select("role, active")
          .eq("id", adminUser.id)
          .maybeSingle(),
        supabase
          .from("profiles")
          .select("role, active")
          .eq("id", homeroomUser.id)
          .maybeSingle(),
      ]);
    if (
      adminProfile?.role !== "admin" ||
      adminProfile.active !== true ||
      homeroomProfile?.role !== "wali_kelas" ||
      homeroomProfile.active !== true
    ) {
      throw new Error("Role akun lokal E2E harus admin dan wali_kelas aktif.");
    }

    const { data: homeroomClass, error: classError } = await supabase
      .from("classes")
      .select("id, homeroom_teacher_id")
      .eq("id", homeroomClassId)
      .maybeSingle();
    if (classError || homeroomClass?.homeroom_teacher_id !== homeroomUser.id) {
      throw new Error(
        "Kelas fixture harus ditugaskan kepada akun wali kelas E2E.",
      );
    }

    const { data: settings, error: settingsError } = await supabase
      .from("attendance_settings")
      .select(
        "clock_in_start, late_after, clock_in_end, clock_out_start, school_days",
      )
      .eq("id", true)
      .maybeSingle();
    if (settingsError || !settings) {
      throw new Error("Seed E2E harus memiliki attendance_settings.");
    }
    originalSettings = settings;

    const { error: updateSettingsError } = await supabase
      .from("attendance_settings")
      .update({
        clock_in_start: "00:00",
        late_after: "23:59",
        clock_in_end: "23:59",
        clock_out_start: "23:59",
        school_days: [1, 2, 3, 4, 5, 6, 7],
      })
      .eq("id", true);
    if (updateSettingsError) {
      throw new Error("Gagal menyiapkan jam tes E2E lokal.");
    }

    fixtureImportNis = `E2E${Date.now().toString(36).toUpperCase()}`;
    importedStudentNis = fixtureImportNis;
    const { data: fixtureStudent, error: studentError } = await supabase
      .from("students")
      .insert({
        nis: `QAK${Date.now().toString(36).toUpperCase()}`,
        full_name: fixtureStudentName,
        gender: "L",
        class_id: homeroomClassId,
        parent_name: "Orang Tua QA",
        parent_phone: "6281234567890",
        wa_opt_in: false,
        active: true,
      })
      .select("id, qr_version")
      .single();
    if (studentError || !fixtureStudent) {
      throw new Error("Gagal membuat siswa fixture E2E lokal.");
    }
    fixtureStudentId = fixtureStudent.id;
    fixtureQrVersion = fixtureStudent.qr_version ?? 1;
    offlineFixtureStudents = [
      {
        id: fixtureStudentId,
        name: fixtureStudentName,
        qrVersion: fixtureQrVersion,
      },
    ];

    for (const index of [2, 3]) {
      const { data: offlineStudent, error: offlineStudentError } =
        await supabase
          .from("students")
          .insert({
            nis: `QAO${Date.now().toString(36).toUpperCase()}${index}`,
            full_name: `Siswa QA Offline ${index}`,
            gender: "P",
            class_id: homeroomClassId,
            parent_name: "Orang Tua QA",
            parent_phone: "6281234567890",
            wa_opt_in: false,
            active: true,
          })
          .select("id, qr_version")
          .single();
      if (offlineStudentError || !offlineStudent) {
        throw new Error("Gagal membuat fixture siswa offline E2E lokal.");
      }
      offlineFixtureStudents.push({
        id: offlineStudent.id,
        name: `Siswa QA Offline ${index}`,
        qrVersion: offlineStudent.qr_version ?? 1,
      });
    }
  });

  test.afterAll(async () => {
    if (!supabase) return;
    if (parentAccessTokenIds.length > 0) {
      const { error } = await supabase
        .from("parent_access_tokens")
        .delete()
        .in("id", parentAccessTokenIds);
      if (error) throw new Error("Gagal membersihkan token fixture E2E.");
    }
    for (const student of offlineFixtureStudents) {
      const { error } = await supabase
        .from("students")
        .delete()
        .eq("id", student.id);
      if (error) throw new Error("Gagal membersihkan siswa fixture E2E.");
    }
    if (importedStudentNis) {
      const { error } = await supabase
        .from("students")
        .delete()
        .eq("nis", importedStudentNis);
      if (error) throw new Error("Gagal membersihkan siswa impor E2E.");
    }
    if (originalSettings) {
      const { error } = await supabase
        .from("attendance_settings")
        .update(originalSettings)
        .eq("id", true);
      if (error) throw new Error("Gagal memulihkan pengaturan seed E2E.");
    }
  });

  test("login admin", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await loginAs(page, adminEmail, adminPassword);
    await expect(
      page.getByText("Administrator", { exact: true }),
    ).toBeVisible();
    const mobileWidth = await page.evaluate(
      () => document.documentElement.scrollWidth,
    );
    expect(mobileWidth).toBeLessThanOrEqual(375);
  });

  test("impor siswa dari CSV", async ({ page }) => {
    await loginAs(page, adminEmail, adminPassword);
    await page.goto("/siswa");
    await page.getByRole("button", { name: /impor csv/i }).click();
    const csv = [
      "nis,nisn,nama,jenis_kelamin,kelas,nama_ortu,no_wa_ortu",
      `${fixtureImportNis},,Siswa E2E Impor,L,${await getClassName()},Orang Tua QA,6281234567891`,
    ].join("\n");
    await page.getByLabel("Pilih Berkas CSV").setInputFiles({
      name: "siswa-e2e.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(csv),
    });
    await page.getByRole("button", { name: "Mulai Impor Data" }).click();
    await expect(page.getByText("Hasil Ringkasan Impor")).toBeVisible();
    const successCount = page
      .getByText("Berhasil", { exact: true })
      .locator("..");
    await expect(successCount).toContainText("1");
  });

  test("3 scan USB offline tersinkron idempotent dengan waktu scan", async ({
    page,
    context,
  }) => {
    await loginAs(page, adminEmail, adminPassword);
    await page.goto("/scanner");
    await waitForScannerCache(
      page,
      offlineFixtureStudents.map((student) => student.id),
    );
    await page.setViewportSize({ width: 375, height: 812 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(375);
    await page.setViewportSize({ width: 1440, height: 900 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(1440);
    await page.getByRole("button", { name: "Layar penuh" }).click();
    await expect(
      page.getByRole("button", { name: "Keluar layar penuh" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Keluar layar penuh" }).click();

    await page.getByRole("button", { name: "Scanner USB" }).click();
    const input = page.getByRole("textbox", {
      name: "Input tersembunyi untuk scanner USB",
    });
    await expect(input).toBeFocused();

    const timeResponse = await page.request.get("/api/scan/batch");
    expect(timeResponse.ok()).toBeTruthy();
    const { server_time: serverTimeValue } = (await timeResponse.json()) as {
      server_time: string;
    };
    const serverTime = new Date(serverTimeValue);
    const localDate = getJakartaDate(serverTime);
    const clientScanTime = new Date(serverTime.getTime() - 10 * 60_000);
    const lateAfter = new Date(serverTime.getTime() - 5 * 60_000);
    test.skip(
      getJakartaDate(clientScanTime) !== localDate,
      "Seeded scanner E2E dijalankan dekat pergantian hari WIB.",
    );
    const { error: updateLateAfterError } = await supabase!
      .from("attendance_settings")
      .update({ late_after: getJakartaTime(lateAfter) })
      .eq("id", true);
    if (updateLateAfterError) {
      throw new Error("Gagal menyiapkan batas keterlambatan E2E.");
    }

    await page.clock.install({ time: serverTime });
    await page.clock.setFixedTime(clientScanTime);

    const batchPayloads: Array<{ scans: Array<Record<string, string>> }> = [];
    page.on("request", (request) => {
      if (
        new URL(request.url()).pathname === "/api/scan/batch" &&
        request.method() === "POST"
      ) {
        batchPayloads.push(
          request.postDataJSON() as {
            scans: Array<Record<string, string>>;
          },
        );
      }
    });

    await context.setOffline(true);
    await expect(page.getByText("Koneksi terputus")).toBeVisible();

    for (const [index, student] of offlineFixtureStudents.entries()) {
      await input.focus();
      await page.keyboard.insertText(
        signPayload(student.id, student.qrVersion),
      );
      await page.keyboard.press("Enter");
      await expect(
        page.getByRole("heading", {
          name: "Tersimpan, menunggu sinkronisasi",
        }),
      ).toBeVisible();
      await expect(page.getByText(student.name)).toBeVisible();
      if (index < offlineFixtureStudents.length - 1) {
        await page.waitForTimeout(3100);
      }
    }
    await expect(page.getByText("3 scan menunggu sinkronisasi")).toBeVisible();

    await context.setOffline(false);
    await expect(page.getByText("0 scan menunggu sinkronisasi")).toBeVisible({
      timeout: 20_000,
    });

    const batchPayload = batchPayloads.at(-1);
    assert.ok(batchPayload);
    expect(batchPayload.scans).toHaveLength(3);
    const attendanceDate = getJakartaDate(clientScanTime);
    const studentIds = offlineFixtureStudents.map((student) => student.id);
    const { data: attendance, error: attendanceError } = await supabase!
      .from("attendance")
      .select("student_id, date, status, check_in_at")
      .in("student_id", studentIds)
      .eq("date", attendanceDate);
    if (attendanceError) throw new Error("Gagal memeriksa attendance E2E.");
    expect(attendance).toHaveLength(3);
    expect(attendance?.every((row) => row.status === "hadir")).toBe(true);

    const replay = await page.evaluate(async (payload) => {
      const response = await fetch("/api/scan/batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      return (await response.json()) as {
        results: Array<{ idempotent?: boolean }>;
      };
    }, batchPayload);
    expect(replay.results).toHaveLength(3);
    expect(replay.results.every((result) => result.idempotent)).toBe(true);

    const { data: attendanceAfterReplay, error: replayQueryError } =
      await supabase!
        .from("attendance")
        .select("student_id")
        .in("student_id", studentIds)
        .eq("date", attendanceDate);
    if (replayQueryError) {
      throw new Error("Gagal memeriksa attendance setelah replay.");
    }
    expect(attendanceAfterReplay).toHaveLength(3);
  });

  test("tanda tangan salah saat offline gagal verifikasi tanpa absensi", async ({
    page,
    context,
  }) => {
    await loginAs(page, adminEmail, adminPassword);
    await page.goto("/scanner");
    await waitForScannerCache(
      page,
      offlineFixtureStudents.map((s) => s.id),
    );
    await page.getByRole("button", { name: "Scanner USB" }).click();
    const input = page.getByRole("textbox", {
      name: "Input tersembunyi untuk scanner USB",
    });
    const student = offlineFixtureStudents[2];
    const timeResponse = await page.request.get("/api/scan/batch");
    const { server_time: serverTime } = (await timeResponse.json()) as {
      server_time: string;
    };
    const attendanceDate = getJakartaDate(new Date(serverTime));
    const { count: beforeCount, error: beforeError } = await supabase!
      .from("attendance")
      .select("id", { count: "exact", head: true })
      .eq("student_id", student.id)
      .eq("date", attendanceDate);
    if (beforeError) throw new Error("Gagal membaca attendance sebelum test.");

    const validPayload = signPayload(student.id, student.qrVersion);
    const invalidPayload = `${validPayload.slice(0, -1)}${
      validPayload.endsWith("x") ? "y" : "x"
    }`;
    const invalidBatchPayloads: Array<{
      scans: Array<Record<string, string>>;
    }> = [];
    page.on("request", (request) => {
      if (
        new URL(request.url()).pathname === "/api/scan/batch" &&
        request.method() === "POST"
      ) {
        invalidBatchPayloads.push(
          request.postDataJSON() as {
            scans: Array<Record<string, string>>;
          },
        );
      }
    });

    await context.setOffline(true);
    await expect(page.getByText("Koneksi terputus")).toBeVisible();
    await input.focus();
    await page.keyboard.insertText(invalidPayload);
    await page.keyboard.press("Enter");
    await expect(
      page.getByRole("heading", {
        name: "Tersimpan, menunggu sinkronisasi",
      }),
    ).toBeVisible();
    await expect(page.getByText(student.name)).toBeVisible();

    await context.setOffline(false);
    await expect(
      page.getByText(/Tanda tangan digital.*tidak valid/),
    ).toBeVisible({ timeout: 20_000 });
    const invalidBatchPayload = invalidBatchPayloads.at(-1);
    assert.ok(invalidBatchPayload);
    expect(invalidBatchPayload.scans).toHaveLength(1);

    const { data: invalidLog, error: invalidLogError } = await supabase!
      .from("scan_logs")
      .select("result")
      .eq("raw_payload_hash", hashPayload(invalidPayload))
      .single();
    if (invalidLogError) throw new Error("Log QR invalid tidak ditemukan.");
    expect(invalidLog.result).toBe("invalid_signature");

    const { count: afterCount, error: afterError } = await supabase!
      .from("attendance")
      .select("id", { count: "exact", head: true })
      .eq("student_id", student.id)
      .eq("date", attendanceDate);
    if (afterError) throw new Error("Gagal membaca attendance setelah test.");
    expect(afterCount).toBe(beforeCount);
  });

  test("portal orang tua hanya membuka satu siswa dan menyamarkan semua token gagal", async ({
    page,
    browser,
  }) => {
    assert.ok(supabase);
    const student = offlineFixtureStudents[0];
    const otherStudent = offlineFixtureStudents[1];
    assert.ok(student);
    assert.ok(otherStudent);

    const { data: studentDetails, error: detailsError } = await supabase
      .from("students")
      .select("nis, parent_phone")
      .eq("id", student.id)
      .single();
    if (detailsError) throw new Error("Gagal membaca fixture portal orang tua.");

    const token = randomBytes(32).toString("base64url");
    const tokenHash = createHash("sha256").update(token).digest("hex");
    const expiresAt = new Date(Date.now() + 24 * 60 * 60_000).toISOString();
    const { data: tokenRow, error: tokenError } = await supabase
      .from("parent_access_tokens")
      .insert({
        student_id: student.id,
        token_hash: tokenHash,
        expires_at: expiresAt,
      })
      .select("*")
      .single();
    if (tokenError || !tokenRow) {
      throw new Error("Gagal membuat fixture token portal orang tua.");
    }
    parentAccessTokenIds.push(tokenRow.id);
    expect(tokenRow.token_hash).toBe(tokenHash);
    expect("token" in tokenRow).toBe(false);
    expect(JSON.stringify(tokenRow)).not.toContain(token);

    const anonymousPage = await browser.newPage();
    const anonymousResponse = await anonymousPage.goto(
      `http://127.0.0.1:3100/p/${token}`,
    );
    expect(anonymousResponse?.status()).toBe(200);
    await expect(
      anonymousPage.getByRole("heading", { name: student.name }),
    ).toBeVisible();
    await anonymousPage.close();

    await page.setViewportSize({ width: 375, height: 812 });
    const validResponse = await page.goto(`/p/${token}`);
    expect(validResponse?.status()).toBe(200);
    await expect(page.getByRole("heading", { name: student.name })).toBeVisible();
    await expect(
      page.getByText(otherStudent.name, { exact: true }),
    ).toHaveCount(0);
    const pageText = await page.locator("body").innerText();
    expect(pageText).not.toContain(studentDetails.nis);
    if (studentDetails.parent_phone) {
      expect(pageText).not.toContain(studentDetails.parent_phone);
    }
    const mobileWidth = await page.evaluate(
      () => document.documentElement.scrollWidth,
    );
    expect(mobileWidth).toBeLessThanOrEqual(375);
    const headers = validResponse?.headers() ?? {};
    expect(headers["x-robots-tag"]).toContain("noindex");
    expect(headers["referrer-policy"]).toBe("no-referrer");
    const robotsMetadata = await page
      .locator('meta[name="robots"]')
      .evaluateAll((elements) =>
        elements.map((element) => element.getAttribute("content") ?? ""),
      );
    expect(robotsMetadata.some((content) => content.includes("noindex"))).toBe(
      true,
    );

    await page.setViewportSize({ width: 1440, height: 900 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(1440);

    const invalidToken = randomBytes(32).toString("base64url");
    const invalidResponse = await page.goto(`/p/${invalidToken}`);
    expect(invalidResponse?.status()).toBe(404);
    await expect(
      page.getByRole("heading", {
        name: "Tautan tidak valid atau sudah kedaluwarsa",
      }),
    ).toBeVisible();
    const invalidText = await page.locator("body").innerText();

    const { error: revokeError } = await supabase
      .from("parent_access_tokens")
      .update({ revoked_at: new Date().toISOString() })
      .eq("id", tokenRow.id);
    if (revokeError) throw new Error("Gagal mencabut fixture token portal.");
    const revokedResponse = await page.goto(`/p/${token}`);
    expect(revokedResponse?.status()).toBe(invalidResponse?.status());
    expect(await page.locator("body").innerText()).toBe(invalidText);

    const expiredToken = randomBytes(32).toString("base64url");
    const expiredHash = createHash("sha256").update(expiredToken).digest("hex");
    const { data: expiredRow, error: expiredError } = await supabase
      .from("parent_access_tokens")
      .insert({
        student_id: student.id,
        token_hash: expiredHash,
        created_at: "2019-01-01T00:00:00.000Z",
        expires_at: "2020-01-01T00:00:00.000Z",
      })
      .select("id")
      .single();
    if (expiredError || !expiredRow) {
      throw new Error("Gagal membuat fixture token kedaluwarsa.");
    }
    parentAccessTokenIds.push(expiredRow.id);
    const expiredResponse = await page.goto(`/p/${expiredToken}`);
    expect(expiredResponse?.status()).toBe(invalidResponse?.status());
    expect(await page.locator("body").innerText()).toBe(invalidText);
  });

  test("wali kelas menyimpan absensi manual", async ({ page }) => {
    await loginAs(page, homeroomEmail, homeroomPassword);
    const today = new Intl.DateTimeFormat("sv-SE", {
      timeZone: "Asia/Jakarta",
    }).format(new Date());
    await page.goto(
      `/absensi-manual?class_id=${homeroomClassId}&date=${today}`,
    );
    await page.getByLabel(`Status ${fixtureStudentName}`).selectOption("hadir");
    await page.getByRole("button", { name: "Simpan absensi" }).click();
    await expect(page.getByRole("status")).toContainText(
      "Absensi 1 siswa berhasil disimpan.",
    );
  });

  test("ekspor laporan Excel", async ({ page }) => {
    await loginAs(page, adminEmail, adminPassword);
    const today = new Intl.DateTimeFormat("sv-SE", {
      timeZone: "Asia/Jakarta",
    }).format(new Date());
    await page.goto(
      `/laporan?type=classes&date_from=${today}&date_to=${today}`,
    );
    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("link", { name: "Ekspor Excel" }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/\.xlsx$/);
    const filePath = await download.path();
    assert.ok(filePath);
    const contents = await readFile(filePath);
    assert.equal(contents.toString("ascii", 0, 2), "PK");
  });
});

async function loginAs(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Alamat Email").fill(email);
  await page.getByLabel("Kata Sandi").fill(password);
  await page.getByRole("button", { name: "Masuk ke Sistem" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
}

async function getClassName(): Promise<string> {
  if (!supabase) throw new Error("Database fixture belum disiapkan.");
  const { data, error } = await supabase
    .from("classes")
    .select("name")
    .eq("id", homeroomClassId)
    .single();
  if (error || !data) throw new Error("Kelas fixture tidak ditemukan.");
  return data.name;
}

function getJakartaDate(date: Date): string {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Jakarta",
  }).format(date);
}

function getJakartaTime(date: Date): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

async function waitForScannerCache(page: Page, studentIds: string[]) {
  await page.waitForFunction(
    async (expectedStudentIds: string[]) => {
      const databases = await indexedDB.databases();
      if (!databases.some((database) => database.name === "absensi-scanner")) {
        return false;
      }
      const request = indexedDB.open("absensi-scanner", 1);
      const database = await new Promise<IDBDatabase>((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const rosterTransaction = database.transaction("roster", "readonly");
      const rosterRequest = rosterTransaction.objectStore("roster").getAll();
      const roster = await new Promise<Array<{ id: string }>>(
        (resolve, reject) => {
          rosterRequest.onsuccess = () => resolve(rosterRequest.result);
          rosterRequest.onerror = () => reject(rosterRequest.error);
        },
      );
      const metaTransaction = database.transaction("meta", "readonly");
      const offsetRequest = metaTransaction
        .objectStore("meta")
        .get("serverClockOffsetMs");
      const offset = await new Promise<{ value?: number } | undefined>(
        (resolve, reject) => {
          offsetRequest.onsuccess = () => resolve(offsetRequest.result);
          offsetRequest.onerror = () => reject(offsetRequest.error);
        },
      );
      database.close();
      return (
        expectedStudentIds.every((id) =>
          roster.some((student) => student.id === id),
        ) && typeof offset?.value === "number"
      );
    },
    studentIds,
    { timeout: 20_000 },
  );
}
