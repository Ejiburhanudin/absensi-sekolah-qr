export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type AppRole = "admin" | "guru" | "wali_kelas" | "siswa";
export type AttendanceStatus =
  "hadir" | "terlambat" | "izin" | "sakit" | "alpa";
export type AttendanceSource = "qr" | "manual";
export type AttendanceCorrectionStatus = "pending" | "approved" | "rejected";
export type SchoolAnnouncementKind = "announcement" | "task";
export type ScanResult =
  | "ok"
  | "duplicate"
  | "invalid_signature"
  | "unknown_student"
  | "outside_hours";
export type NotificationType =
  | "check_in"
  | "check_out"
  | "absent"
  | "parent_portal";
export type NotificationStatus = "pending" | "sent" | "failed";
export type AuditAction = "insert" | "update" | "delete";
export type AuditTableName =
  | "students"
  | "attendance"
  | "attendance_settings"
  | "classes"
  | "profiles"
  | "parent_access_tokens";

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          role: AppRole;
          full_name: string;
          phone: string | null;
          active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          role?: AppRole;
          full_name: string;
          phone?: string | null;
          active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          role?: AppRole;
          full_name?: string;
          phone?: string | null;
          active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      academic_years: {
        Row: {
          id: string;
          name: string;
          start_date: string;
          end_date: string;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          start_date: string;
          end_date: string;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          start_date?: string;
          end_date?: string;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      classes: {
        Row: {
          id: string;
          name: string;
          grade: number;
          academic_year_id: string;
          homeroom_teacher_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          grade: number;
          academic_year_id: string;
          homeroom_teacher_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          grade?: number;
          academic_year_id?: string;
          homeroom_teacher_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      class_schedules: {
        Row: {
          id: string;
          class_id: string;
          day_of_week: number;
          lesson_number: number;
          start_time: string;
          end_time: string;
          subject_name: string;
          teacher_name: string | null;
          room: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          class_id: string;
          day_of_week: number;
          lesson_number: number;
          start_time: string;
          end_time: string;
          subject_name: string;
          teacher_name?: string | null;
          room?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          class_id?: string;
          day_of_week?: number;
          lesson_number?: number;
          start_time?: string;
          end_time?: string;
          subject_name?: string;
          teacher_name?: string | null;
          room?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      school_announcements: {
        Row: {
          id: string;
          title: string;
          body: string;
          kind: SchoolAnnouncementKind;
          target_class_id: string | null;
          due_date: string | null;
          published: boolean;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          title: string;
          body: string;
          kind: SchoolAnnouncementKind;
          target_class_id?: string | null;
          due_date?: string | null;
          published?: boolean;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          title?: string;
          body?: string;
          kind?: SchoolAnnouncementKind;
          target_class_id?: string | null;
          due_date?: string | null;
          published?: boolean;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      students: {
        Row: {
          id: string;
          nis: string;
          nisn: string | null;
          full_name: string;
          gender: "L" | "P";
          class_id: string;
          parent_name: string | null;
          parent_phone: string | null;
          wa_opt_in: boolean;
          qr_version: number;
          active: boolean;
          auth_user_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          nis: string;
          nisn?: string | null;
          full_name: string;
          gender: "L" | "P";
          class_id: string;
          parent_name?: string | null;
          parent_phone?: string | null;
          wa_opt_in?: boolean;
          qr_version?: number;
          active?: boolean;
          auth_user_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          nis?: string;
          nisn?: string | null;
          full_name?: string;
          gender?: "L" | "P";
          class_id?: string;
          parent_name?: string | null;
          parent_phone?: string | null;
          wa_opt_in?: boolean;
          qr_version?: number;
          active?: boolean;
          auth_user_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      attendance_settings: {
        Row: {
          id: boolean;
          clock_in_start: string;
          late_after: string;
          clock_in_end: string;
          clock_out_start: string;
          school_days: number[];
          school_name: string;
          principal_name: string;
          notify_on_check_in: boolean;
          notify_on_check_out: boolean;
          notify_on_absent: boolean;
          template_check_in: string;
          template_late: string;
          template_check_out: string;
          template_absent: string;
          template_parent_portal: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: boolean;
          clock_in_start?: string;
          late_after?: string;
          clock_in_end?: string;
          clock_out_start?: string;
          school_days?: number[];
          school_name?: string;
          principal_name?: string;
          notify_on_check_in?: boolean;
          notify_on_check_out?: boolean;
          notify_on_absent?: boolean;
          template_check_in?: string;
          template_late?: string;
          template_check_out?: string;
          template_absent?: string;
          template_parent_portal?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: boolean;
          clock_in_start?: string;
          late_after?: string;
          clock_in_end?: string;
          clock_out_start?: string;
          school_days?: number[];
          school_name?: string;
          principal_name?: string;
          notify_on_check_in?: boolean;
          notify_on_check_out?: boolean;
          notify_on_absent?: boolean;
          template_check_in?: string;
          template_late?: string;
          template_check_out?: string;
          template_absent?: string;
          template_parent_portal?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      public_login_content: {
        Row: {
          id: boolean;
          system_info: string;
          cookie_policy: string;
          updated_at: string;
        };
        Insert: {
          id?: boolean;
          system_info: string;
          cookie_policy: string;
          updated_at?: string;
        };
        Update: {
          id?: boolean;
          system_info?: string;
          cookie_policy?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      attendance: {
        Row: {
          id: string;
          student_id: string;
          date: string;
          check_in_at: string | null;
          check_out_at: string | null;
          status: AttendanceStatus;
          source: AttendanceSource;
          recorded_by: string | null;
          note: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          student_id: string;
          date: string;
          check_in_at?: string | null;
          check_out_at?: string | null;
          status: AttendanceStatus;
          source?: AttendanceSource;
          recorded_by?: string | null;
          note?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          student_id?: string;
          date?: string;
          check_in_at?: string | null;
          check_out_at?: string | null;
          status?: AttendanceStatus;
          source?: AttendanceSource;
          recorded_by?: string | null;
          note?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      attendance_correction_requests: {
        Row: {
          id: string;
          attendance_id: string;
          attendance_date: string;
          original_status: AttendanceStatus;
          requested_status: AttendanceStatus;
          reason: string;
          status: AttendanceCorrectionStatus;
          admin_response: string | null;
          reviewed_by: string | null;
          reviewed_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          attendance_id: string;
          attendance_date: string;
          original_status: AttendanceStatus;
          requested_status: AttendanceStatus;
          reason: string;
          status?: AttendanceCorrectionStatus;
          admin_response?: string | null;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          attendance_id?: string;
          attendance_date?: string;
          original_status?: AttendanceStatus;
          requested_status?: AttendanceStatus;
          reason?: string;
          status?: AttendanceCorrectionStatus;
          admin_response?: string | null;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      attendance_correction_request_reads: {
        Row: {
          user_id: string;
          request_id: string;
          read_at: string;
        };
        Insert: {
          user_id: string;
          request_id: string;
          read_at?: string;
        };
        Update: {
          user_id?: string;
          request_id?: string;
          read_at?: string;
        };
        Relationships: [];
      };
      student_notifications: {
        Row: {
          id: string;
          student_id: string;
          correction_request_id: string;
          attendance_date: string;
          title: string;
          body: string;
          read_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          student_id: string;
          correction_request_id: string;
          attendance_date: string;
          title: string;
          body: string;
          read_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          student_id?: string;
          correction_request_id?: string;
          attendance_date?: string;
          title?: string;
          body?: string;
          read_at?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      student_announcement_reads: {
        Row: {
          student_id: string;
          announcement_id: string;
          read_at: string;
        };
        Insert: {
          student_id: string;
          announcement_id: string;
          read_at?: string;
        };
        Update: {
          student_id?: string;
          announcement_id?: string;
          read_at?: string;
        };
        Relationships: [];
      };
      scan_logs: {
        Row: {
          id: string;
          student_id: string | null;
          raw_payload_hash: string;
          result: ScanResult;
          scanned_at: string;
          device_label: string | null;
          is_offline: boolean;
          client_timestamp: string | null;
          idempotency_key: string | null;
          is_suspicious: boolean;
        };
        Insert: {
          id?: string;
          student_id?: string | null;
          raw_payload_hash: string;
          result: ScanResult;
          scanned_at?: string;
          device_label?: string | null;
          is_offline?: boolean;
          client_timestamp?: string | null;
          idempotency_key?: string | null;
          is_suspicious?: boolean;
        };
        Update: {
          id?: string;
          student_id?: string | null;
          raw_payload_hash?: string;
          result?: ScanResult;
          scanned_at?: string;
          device_label?: string | null;
          is_offline?: boolean;
          client_timestamp?: string | null;
          idempotency_key?: string | null;
          is_suspicious?: boolean;
        };
        Relationships: [];
      };
      notification_queue: {
        Row: {
          id: string;
          student_id: string;
          type: NotificationType;
          message: string;
          status: NotificationStatus;
          attempts: number;
          last_error: string | null;
          created_at: string;
          sent_at: string | null;
        };
        Insert: {
          id?: string;
          student_id: string;
          type: NotificationType;
          message: string;
          status?: NotificationStatus;
          attempts?: number;
          last_error?: string | null;
          created_at?: string;
          sent_at?: string | null;
        };
        Update: {
          id?: string;
          student_id?: string;
          type?: NotificationType;
          message?: string;
          status?: NotificationStatus;
          attempts?: number;
          last_error?: string | null;
          created_at?: string;
          sent_at?: string | null;
        };
        Relationships: [];
      };
      parent_access_tokens: {
        Row: {
          id: string;
          student_id: string;
          token_hash: string;
          created_at: string;
          expires_at: string;
          revoked_at: string | null;
          last_used_at: string | null;
        };
        Insert: {
          id?: string;
          student_id: string;
          token_hash: string;
          created_at?: string;
          expires_at: string;
          revoked_at?: string | null;
          last_used_at?: string | null;
        };
        Update: {
          id?: string;
          student_id?: string;
          token_hash?: string;
          created_at?: string;
          expires_at?: string;
          revoked_at?: string | null;
          last_used_at?: string | null;
        };
        Relationships: [];
      };
      audit_logs: {
        Row: {
          id: string;
          occurred_at: string;
          actor_id: string | null;
          actor_role: AppRole | null;
          action: AuditAction;
          table_name: AuditTableName;
          record_id: string;
          old_data: Json | null;
          new_data: Json | null;
          request_source: string;
        };
        Insert: {
          id?: string;
          occurred_at?: string;
          actor_id?: string | null;
          actor_role?: AppRole | null;
          action: AuditAction;
          table_name: AuditTableName;
          record_id: string;
          old_data?: Json | null;
          new_data?: Json | null;
          request_source: string;
        };
        Update: {
          id?: string;
          occurred_at?: string;
          actor_id?: string | null;
          actor_role?: AppRole | null;
          action?: AuditAction;
          table_name?: AuditTableName;
          record_id?: string;
          old_data?: Json | null;
          new_data?: Json | null;
          request_source?: string;
        };
        Relationships: [];
      };
      holidays: {
        Row: {
          date: string;
          name: string;
          created_at: string;
        };
        Insert: {
          date: string;
          name: string;
          created_at?: string;
        };
        Update: {
          date?: string;
          name?: string;
          created_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      assert_attendance_report_period: {
        Args: { p_end_date: string; p_start_date: string };
        Returns: undefined;
      };
      assert_attendance_report_scope: {
        Args: { p_class_id: string | null };
        Returns: undefined;
      };
      get_user_role: {
        Args: Record<PropertyKey, never>;
        Returns: AppRole;
      };
      get_student_guardian_contact: {
        Args: Record<PropertyKey, never>;
        Returns: { parent_name: string | null; parent_phone: string | null }[];
      };
      update_student_guardian_contact: {
        Args: { p_parent_name: string | null; p_parent_phone: string };
        Returns: undefined;
      };
      mark_student_notification_read: {
        Args: { p_notification_id: string };
        Returns: undefined;
      };
      get_admin_attendance_summary: {
        Args: { p_date: string };
        Returns: {
          total_students: number;
          hadir: number;
          terlambat: number;
          izin: number;
          sakit: number;
          alpa: number;
          belum_scan: number;
        }[];
      };
      get_admin_class_attendance: {
        Args: { p_date: string };
        Returns: {
          class_id: string;
          class_name: string;
          total_students: number;
          hadir: number;
          terlambat: number;
          izin: number;
          sakit: number;
          alpa: number;
          attendance_percentage: number;
        }[];
      };
      get_admin_attendance_trend: {
        Args: { p_end_date: string };
        Returns: { attendance_date: string; attendance_percentage: number | null }[];
      };
      get_admin_late_students: {
        Args: { p_end_date: string; p_start_date: string };
        Returns: {
          student_id: string;
          student_name: string;
          class_name: string;
          late_count: number;
        }[];
      };
      get_attendance_audit_history: {
        Args: { p_attendance_ids: string[] };
        Returns: {
          attendance_id: string;
          actor_id: string | null;
          actor_name: string;
          actor_role: AppRole | null;
          action: AuditAction;
          old_status: AttendanceStatus | null;
          new_status: AttendanceStatus | null;
          occurred_at: string;
        }[];
      };
      is_homeroom_of: {
        Args: {
          p_class_id: string;
        };
        Returns: boolean;
      };
      get_student_portal_profile: {
        Args: Record<PropertyKey, never>;
        Returns: {
          student_id: string;
          nis: string;
          full_name: string;
          class_id: string;
          class_name: string;
        }[];
      };
      review_attendance_correction_request: {
        Args: {
          p_request_id: string;
          p_decision: "approved" | "rejected";
          p_admin_response?: string | null;
        };
        Returns: string;
      };
      report_daily_rows: {
        Args: {
          p_class_id: string;
          p_date: string;
          p_status: AttendanceStatus | null;
        };
        Returns: {
          student_id: string;
          nis: string;
          student_name: string;
          class_id: string;
          class_name: string;
          homeroom_teacher_name: string;
          attendance_status: AttendanceStatus | null;
          check_in_at: string | null;
          check_out_at: string | null;
          note: string | null;
          total_hadir: number;
          total_terlambat: number;
          total_izin: number;
          total_sakit: number;
          total_alpa: number;
          total_belum_scan: number;
        }[];
      };
      report_monthly_students: {
        Args: {
          p_class_id: string;
          p_month: number;
          p_status: AttendanceStatus | null;
          p_year: number;
        };
        Returns: {
          class_id: string;
          class_name: string;
          homeroom_teacher_name: string;
          student_id: string;
          nis: string;
          student_name: string;
          attendance_by_day: Json;
          hadir_count: number;
          terlambat_count: number;
          izin_count: number;
          sakit_count: number;
          alpa_count: number;
          school_day_count: number;
          attendance_percentage: number;
          total_hadir: number;
          total_terlambat: number;
          total_izin: number;
          total_sakit: number;
          total_alpa: number;
        }[];
      };
      report_class_summary: {
        Args: {
          p_class_id: string | null;
          p_end_date: string;
          p_start_date: string;
          p_status: AttendanceStatus | null;
        };
        Returns: {
          class_id: string;
          class_name: string;
          homeroom_teacher_name: string;
          total_students: number;
          hadir_count: number;
          terlambat_count: number;
          izin_count: number;
          sakit_count: number;
          alpa_count: number;
          school_day_count: number;
          attendance_percentage: number;
          total_hadir: number;
          total_terlambat: number;
          total_izin: number;
          total_sakit: number;
          total_alpa: number;
        }[];
      };
    };
    Enums: {
      app_role: AppRole;
      attendance_status: AttendanceStatus;
      attendance_source: AttendanceSource;
      scan_result: ScanResult;
      notification_type: NotificationType;
      notification_status: NotificationStatus;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

export type Tables<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Row"];
export type Enums<T extends keyof Database["public"]["Enums"]> =
  Database["public"]["Enums"][T];

export type Profile = Tables<"profiles">;
export type AcademicYear = Tables<"academic_years">;
export type Class = Tables<"classes">;
export type Student = Tables<"students">;
export type ClassSchedule = Tables<"class_schedules">;
export type SchoolAnnouncement = Tables<"school_announcements">;
export type StudentNotification = Tables<"student_notifications">;
export type AttendanceSettings = Tables<"attendance_settings">;
export type Attendance = Tables<"attendance">;
export type ScanLog = Tables<"scan_logs">;
export type NotificationQueue = Tables<"notification_queue">;
export type Holiday = Tables<"holidays">;
