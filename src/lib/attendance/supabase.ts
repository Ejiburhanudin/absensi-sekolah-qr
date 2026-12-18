import "server-only";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import type { OfflineScanLogInput, ScanLogInput, ScanRepository } from "./scan";

type ExistingScanLogRow = Database["public"]["Tables"]["scan_logs"]["Row"];
type ExistingScanLogInsert =
  Database["public"]["Tables"]["scan_logs"]["Insert"];

type OfflineScanLogRow = ExistingScanLogRow & {
  is_offline: boolean;
  client_timestamp: string | null;
  idempotency_key: string | null;
  is_suspicious: boolean;
};

type OfflineScanLogInsert = ExistingScanLogInsert & {
  is_offline?: boolean;
  client_timestamp?: string | null;
  idempotency_key?: string | null;
  is_suspicious?: boolean;
};

type OfflineScanLogTable = {
  Row: OfflineScanLogRow;
  Insert: OfflineScanLogInsert;
  Update: Partial<OfflineScanLogInsert>;
  Relationships: [];
};

type OfflineScanDatabase = Omit<Database, "public"> & {
  public: Omit<Database["public"], "Tables"> & {
    Tables: Omit<Database["public"]["Tables"], "scan_logs"> & {
      scan_logs: OfflineScanLogTable;
    };
  };
};

export interface ScanReviewItem {
  id: string;
  student_id: string | null;
  result: ExistingScanLogRow["result"];
  scanned_at: string;
  client_timestamp: string | null;
  device_label: string | null;
  is_suspicious: boolean;
}

function createOfflineScanClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY wajib dikonfigurasi untuk scan offline.",
    );
  }

  return createSupabaseClient<OfflineScanDatabase>(
    supabaseUrl,
    serviceRoleKey,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    },
  );
}

export type OfflineScanRepository = ScanRepository & {
  findOfflineScanByIdempotencyKey: NonNullable<
    ScanRepository["findOfflineScanByIdempotencyKey"]
  >;
  writeOfflineScanLog: NonNullable<ScanRepository["writeOfflineScanLog"]>;
  listReviewItems: () => Promise<ScanReviewItem[]>;
};

export function createOfflineScanRepository(): OfflineScanRepository {
  const supabase = createOfflineScanClient();

  return {
    async findStudent(studentId) {
      const { data, error } = await supabase
        .from("students")
        .select(
          "id, full_name, parent_name, class_id, wa_opt_in, qr_version, active",
        )
        .eq("id", studentId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    async findSettings() {
      const { data, error } = await supabase
        .from("attendance_settings")
        .select(
          "clock_in_start, late_after, clock_in_end, clock_out_start, school_days, notify_on_check_in, notify_on_check_out, template_check_in, template_late, template_check_out",
        )
        .eq("id", true)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    async isHoliday(date) {
      const { data, error } = await supabase
        .from("holidays")
        .select("date")
        .eq("date", date)
        .maybeSingle();
      if (error) throw error;
      return !!data;
    },
    async findAttendance(studentId, date) {
      const { data, error } = await supabase
        .from("attendance")
        .select("id, check_in_at, check_out_at")
        .eq("student_id", studentId)
        .eq("date", date)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    async findClassName(classId) {
      const { data, error } = await supabase
        .from("classes")
        .select("name")
        .eq("id", classId)
        .maybeSingle();
      if (error) throw error;
      return data?.name ?? null;
    },
    async insertCheckIn({ studentId, date, timestamp, status }) {
      const { error } = await supabase.from("attendance").insert({
        student_id: studentId,
        date,
        check_in_at: timestamp,
        status,
        source: "qr",
      });
      if (error) throw error;
    },
    async updateCheckOut(attendanceId, timestamp) {
      const { error } = await supabase
        .from("attendance")
        .update({ check_out_at: timestamp })
        .eq("id", attendanceId);
      if (error) throw error;
    },
    async insertCheckOut({ studentId, date, timestamp }) {
      const { error } = await supabase.from("attendance").insert({
        student_id: studentId,
        date,
        check_out_at: timestamp,
        status: "hadir",
        source: "qr",
      });
      if (error) throw error;
    },
    async writeScanLog(input: ScanLogInput) {
      const { error } = await supabase.from("scan_logs").insert(input);
      if (error) throw error;
    },
    async writeOfflineScanLog(input: OfflineScanLogInput) {
      const { error } = await supabase.from("scan_logs").insert(input);
      if (error) throw error;
    },
    async findOfflineScanByIdempotencyKey(idempotencyKey) {
      const { data, error } = await supabase
        .from("scan_logs")
        .select("result, student_id, is_suspicious")
        .eq("idempotency_key", idempotencyKey)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    async listReviewItems() {
      const { data, error } = await supabase
        .from("scan_logs")
        .select(
          "id, student_id, result, scanned_at, client_timestamp, device_label, is_suspicious",
        )
        .or("is_suspicious.eq.true,result.eq.invalid_signature")
        .order("scanned_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return data;
    },
    async enqueueNotification({ studentId, type, message }) {
      const { error } = await supabase.from("notification_queue").insert({
        student_id: studentId,
        type,
        message,
        status: "pending",
      });
      if (error) throw error;
    },
  };
}
