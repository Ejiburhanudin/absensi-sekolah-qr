# Class Diagram Sistem Absensi Sekolah QR

Diagram ini melengkapi [ERD](./ERD.md). Proyek menggunakan Next.js dan
TypeScript yang sebagian besar berbasis fungsi, bukan OOP. Karena itu,
`<<service>>`, `<<route handler>>`, `<<page group>>`, dan `<<repository>>`
menandai batas modul atau kontrak fungsi yang benar-benar ada; mereka bukan
klaim bahwa setiap modul diimplementasikan sebagai `class` JavaScript.

## 1. Model domain

```mermaid
classDiagram
    direction LR

    class AuthUser {
        <<Supabase Auth>>
        +UUID id
    }

    class Profile {
        +UUID id
        +AppRole role
        +string full_name
        +string phone
        +boolean active
    }

    class AcademicYear {
        +UUID id
        +string name
        +date start_date
        +date end_date
        +boolean is_active
    }

    class SchoolClass {
        +UUID id
        +string name
        +int grade
        +UUID academic_year_id
        +UUID homeroom_teacher_id
    }

    class Student {
        +UUID id
        +string nis
        +string nisn
        +string full_name
        +string gender
        +UUID class_id
        +UUID auth_user_id
        +string parent_name
        +string parent_phone
        +boolean wa_opt_in
        +boolean active
        +int qr_version
    }

    class AttendanceSettings {
        +boolean id
        +time clock_in_start
        +time late_after
        +time clock_in_end
        +time clock_out_start
        +int[] school_days
        +boolean notify_on_check_in
        +boolean notify_on_check_out
        +boolean notify_on_absent
        +string school_name
        +string principal_name
        +string template_check_in
        +string template_late
        +string template_check_out
        +string template_absent
        +string template_parent_portal
    }

    class Attendance {
        +UUID id
        +UUID student_id
        +date date
        +datetime check_in_at
        +datetime check_out_at
        +AttendanceStatus status
        +AttendanceSource source
        +UUID recorded_by
        +string note
    }

    class AttendanceCorrectionRequest {
        +UUID id
        +UUID attendance_id
        +date attendance_date
        +AttendanceStatus original_status
        +AttendanceStatus requested_status
        +string reason
        +CorrectionStatus status
        +string admin_response
        +UUID reviewed_by
        +datetime reviewed_at
    }

    class ClassSchedule {
        +UUID id
        +UUID class_id
        +int day_of_week
        +int lesson_number
        +time start_time
        +time end_time
        +string subject_name
        +string teacher_name
        +string room
    }

    class SchoolAnnouncement {
        +UUID id
        +string title
        +string body
        +AnnouncementKind kind
        +UUID target_class_id
        +date due_date
        +boolean published
        +UUID created_by
    }

    class StudentNotification {
        +UUID id
        +UUID student_id
        +UUID correction_request_id
        +date attendance_date
        +string title
        +string body
        +datetime read_at
    }

    class ScanLog {
        +UUID id
        +UUID student_id
        +string raw_payload_hash
        +ScanResult result
        +datetime scanned_at
        +string device_label
        +boolean is_offline
        +datetime client_timestamp
        +UUID idempotency_key
        +boolean is_suspicious
    }

    class NotificationQueueItem {
        +UUID id
        +UUID student_id
        +NotificationType type
        +string message
        +NotificationStatus status
        +int attempts
        +string last_error
        +datetime created_at
        +datetime sent_at
    }

    class ParentAccessToken {
        +UUID id
        +UUID student_id
        +string token_hash
        +datetime created_at
        +datetime expires_at
        +datetime revoked_at
        +datetime last_used_at
    }

    class Holiday {
        +date date
        +string name
    }

    class AuditLog {
        +UUID id
        +datetime occurred_at
        +UUID actor_id
        +AppRole actor_role
        +string action
        +string table_name
        +string record_id
        +JSON old_data
        +JSON new_data
        +string request_source
    }

    class StudentCardPhoto {
        <<private Supabase Storage object>>
        +string bucket = student-card-photos
        +string object_path = student_id/card-photo.jpg
        +string content_type = image/jpeg
    }

    class AppRole {
        <<enumeration>>
        admin
        guru
        wali_kelas
        siswa
    }

    class AttendanceStatus {
        <<enumeration>>
        hadir
        terlambat
        izin
        sakit
        alpa
    }

    class AttendanceSource {
        <<enumeration>>
        qr
        manual
    }

    class ScanResult {
        <<enumeration>>
        ok
        duplicate
        invalid_signature
        unknown_student
        outside_hours
    }

    class NotificationType {
        <<enumeration>>
        check_in
        check_out
        absent
        parent_portal
    }

    class NotificationStatus {
        <<enumeration>>
        pending
        sent
        failed
    }

    class CorrectionStatus {
        <<enumeration>>
        pending
        approved
        rejected
    }

    class AnnouncementKind {
        <<enumeration>>
        announcement
        task
    }

    AuthUser "1" --> "0..1" Profile : identity staf
    AuthUser "1" --> "0..1" Student : akun siswa
    AcademicYear "1" --> "0..*" SchoolClass : menaungi
    Profile "0..1" --> "0..*" SchoolClass : wali kelas
    SchoolClass "1" --> "0..*" Student : beranggotakan
    Student "1" --> "0..*" Attendance : memiliki
    Profile "0..1" --> "0..*" Attendance : mencatat
    Attendance "1" --> "0..*" AttendanceCorrectionRequest : dimintakan koreksi
    Profile "0..1" --> "0..*" AttendanceCorrectionRequest : meninjau
    SchoolClass "1" --> "0..*" ClassSchedule : mempunyai jadwal
    SchoolClass "0..1" --> "0..*" SchoolAnnouncement : target kelas
    Profile "0..1" --> "0..*" SchoolAnnouncement : membuat
    Student "1" --> "0..*" StudentNotification : menerima
    AttendanceCorrectionRequest "1" --> "0..1" StudentNotification : memicu keputusan
    Student "0..1" --> "0..*" ScanLog : terkait scan
    Student "1" --> "0..*" NotificationQueueItem : menerima pesan
    Student "1" --> "0..*" ParentAccessToken : mempunyai tautan wali
    Student "1" --> "0..1" StudentCardPhoto : foto kartu

    Profile ..> AppRole : memakai
    AuditLog ..> AppRole : actor_role
    Attendance ..> AttendanceStatus : status
    Attendance ..> AttendanceSource : source
    AttendanceCorrectionRequest ..> AttendanceStatus : status yang diminta
    AttendanceCorrectionRequest ..> CorrectionStatus : status permintaan
    ScanLog ..> ScanResult : result
    NotificationQueueItem ..> NotificationType : type
    NotificationQueueItem ..> NotificationStatus : status
    SchoolAnnouncement ..> AnnouncementKind : kind
```

## 2. Modul aplikasi, service, dan endpoint

```mermaid
classDiagram
    direction LR

    class AdminPages {
        <<page group>>
        dashboard()
        manageStudents()
        manageClassesAndTeachers()
        configureSchool()
        manageSchedulesAndAnnouncements()
        reviewAttendanceCorrections()
        viewReportsAndAudit()
        printStudentCards()
        manageNotificationQueue()
        createParentPortalLinks()
    }

    class TeacherPages {
        <<page group>>
        scanQR()
        enterManualAttendance()
        viewAssignedClassReports()
        manageAssignedClassAnnouncementsAndTasks()
    }

    class StudentPages {
        <<page group>>
        viewDashboardAndSchedule()
        viewOwnQRAndCard()
        viewAttendanceSummary()
        requestAttendanceCorrection()
        viewAnnouncementsAndNotifications()
        updateGuardianContact()
    }

    class ParentPortalPage {
        <<page>>
        viewAttendanceByPrivateToken()
    }

    class ScanRouteHandler {
        <<POST /api/scan>>
        +validatePayload()
        +authorizeStaff()
        +applyClassScope()
        +processScan()
    }

    class OfflineScanBatchRouteHandler {
        <<GET/POST /api/scan/batch>>
        +loadRosterAndStatus()
        +validateBatch()
        +processIdempotently()
        +listAdminReviewItems()
    }

    class QRRouteHandler {
        <<GET /api/qr/studentId>>
        +authorizeQRAccess()
        +renderSignedQR()
    }

    class CardPhotoRouteHandler {
        <<GET/POST/DELETE>>
        +authorizeOwnerOrClassStaff()
        +readPhoto()
        +savePhoto()
        +deletePhoto()
    }

    class CardPdfRouteHandler {
        <<GET/POST /api/cards/pdf>>
        +authorizeCardPrinting()
        +loadSavedPhotos()
        +renderCR80PDF()
    }

    class NotificationCronRouteHandler {
        <<GET /api/cron/process-notifications>>
        +verifyCronSecret()
        +processPendingQueue()
    }

    class AbsenceCronRouteHandler {
        <<GET /api/cron/process-absences>>
        +verifyCronSecret()
        +createAbsentAttendance()
        +enqueueAbsentMessages()
    }

    class CronAuthorizationService {
        <<security service>>
        +isCronAuthorized(request)
    }

    class ReportExportRouteHandler {
        <<GET report export>>
        +authorizeReportScope()
        +validateFilters()
        +exportPdfOrExcel()
    }

    class AuthService {
        <<service>>
        +getCurrentUserWithProfile()
        +requireRole()
    }

    class QRSignatureService {
        <<server service>>
        +signPayload(studentId, qrVersion)
        +verifyPayload(payload, currentVersion)
    }

    class ScanService {
        <<business service>>
        +processScan(input, dependencies)
        +determineScanAction()
        +hashPayload()
        +isSuspiciousOfflineTimestamp()
    }

    class ScanRepository {
        <<interface>>
        +findStudent()
        +findSettings()
        +isHoliday()
        +findAttendance()
        +insertCheckIn()
        +updateCheckOut()
        +writeScanLog()
        +enqueueNotification()
    }

    class SupabaseScanRepository {
        <<repository implementation>>
        +querySupabase()
    }

    class OfflineScanRepository {
        <<repository implementation>>
        +findOfflineScanByIdempotencyKey()
        +writeOfflineScanLog()
        +listReviewItems()
    }

    class ManualAttendanceService {
        <<business service>>
        +saveManualAttendanceBatch()
        +validateCorrectionNote()
    }

    class ManualAttendanceRepository {
        <<interface>>
        +upsert(records)
    }

    class AbsenceJob {
        <<business service>>
        +processAbsentAttendance()
        +skipWeekendHolidayAndNonSchoolDay()
    }

    class AbsenceRepository {
        <<interface>>
        +findSettings()
        +listActiveStudents()
        +listAttendanceStudentIds()
        +insertAbsentAttendance()
        +enqueueAbsentNotifications()
    }

    class NotificationQueueProcessor {
        <<business service>>
        +processPendingNotifications()
        +normalizeIndonesianPhone()
        +retryUpToThreeTimes()
        +updateSentOrFailed()
    }

    class NotificationQueueRepository {
        <<interface>>
        +listPending(limit)
        +findRecipient(studentId)
        +updateQueueItem()
    }

    class NotificationSender {
        <<interface>>
        +sendMessage(phone, text)
    }

    class WhatsAppAdapter {
        <<interface>>
        +sendMessage(phone, text)
    }

    class MockWhatsAppAdapter {
        +sendMessage(phone, text)
    }

    class HttpWhatsAppAdapter {
        +sendMessage(phone, text)
        +sendMetaTemplate()
    }

    class NotificationTemplateService {
        <<service>>
        +renderNotificationTemplate()
        +getTemplateKey()
    }

    class ParentPortalService {
        <<server service>>
        +createParentAccessLink()
        +calculateExpiryFromAcademicYear()
        +revokeExistingTokens()
    }

    class ParentPortalCore {
        <<domain service>>
        +createParentAccessToken()
        +hashParentAccessToken()
        +isParentAccessTokenActive()
        +attendancePercentage()
        +getSemesterRange()
    }

    class ReportQueryService {
        <<service>>
        +iterateDailyReportRows()
        +iterateMonthlyReportRows()
        +iterateClassSummaryRows()
        +loadReportRows()
    }

    class CardPhotoService {
        <<server service>>
        +getStudentCardPhotoPath()
        +resizeStudentPhoto()
        +storePrivateJPEG()
    }

    class RateLimitService {
        <<security service>>
        +checkRateLimitByKey()
        +getClientAddress()
    }

    class SupabaseServerClient {
        <<infrastructure>>
        +createClient()
    }

    class SupabaseAdminClient {
        <<server-only infrastructure>>
        +createAdminClient()
    }

    AdminPages ..> AuthService : role-gated
    TeacherPages ..> AuthService : role-gated
    StudentPages ..> AuthService : role-gated
    ParentPortalPage ..> ParentPortalCore : validate token and summarize

    ScanRouteHandler ..> AuthService
    ScanRouteHandler ..> RateLimitService
    ScanRouteHandler ..> QRSignatureService
    ScanRouteHandler ..> ScanService
    ScanRouteHandler ..> ScanRepository
    OfflineScanBatchRouteHandler ..> ScanService
    OfflineScanBatchRouteHandler ..> OfflineScanRepository
    OfflineScanBatchRouteHandler ..> QRSignatureService
    QRRouteHandler ..> AuthService
    QRRouteHandler ..> QRSignatureService
    CardPhotoRouteHandler ..> AuthService
    CardPhotoRouteHandler ..> CardPhotoService
    CardPdfRouteHandler ..> AuthService
    CardPdfRouteHandler ..> CardPhotoService

    ScanService ..> ScanRepository : attendance and scan log
    ScanService ..> NotificationTemplateService
    ManualAttendanceService ..> ManualAttendanceRepository
    AbsenceCronRouteHandler ..> CronAuthorizationService : CRON_SECRET
    AbsenceCronRouteHandler ..> AbsenceJob
    AbsenceCronRouteHandler ..> AbsenceRepository
    AbsenceJob ..> NotificationTemplateService
    NotificationCronRouteHandler ..> CronAuthorizationService : CRON_SECRET
    NotificationCronRouteHandler ..> NotificationQueueProcessor
    NotificationCronRouteHandler ..> ParentPortalService : prepare portal link messages
    NotificationQueueProcessor ..> NotificationQueueRepository
    NotificationQueueProcessor ..> NotificationSender
    NotificationQueueProcessor ..> NotificationTemplateService
    NotificationSender <|.. WhatsAppAdapter
    WhatsAppAdapter <|.. MockWhatsAppAdapter
    WhatsAppAdapter <|.. HttpWhatsAppAdapter
    ParentPortalService ..> ParentPortalCore
    ReportExportRouteHandler ..> AuthService
    ReportExportRouteHandler ..> ReportQueryService

    ScanRouteHandler ..> SupabaseAdminClient
    OfflineScanBatchRouteHandler ..> SupabaseServerClient
    OfflineScanBatchRouteHandler ..> SupabaseAdminClient
    CardPhotoRouteHandler ..> SupabaseAdminClient
    NotificationQueueRepository ..> SupabaseAdminClient
    AbsenceRepository ..> SupabaseAdminClient
    ReportQueryService ..> SupabaseServerClient
```

## Cakupan fitur yang dipetakan

- **Akun dan hak akses:** login staf/siswa, role gate, cakupan kelas, dan
  kepemilikan QR/foto oleh akun siswa.
- **Master sekolah:** tahun ajaran, kelas, siswa, profil staf, dan pengaturan
  jam/hari/notifikasi.
- **Kehadiran:** scan QR online/offline, pemindaian idempotent, scan log,
  input manual, job alpa, hari sekolah, dan hari libur.
- **Notifikasi:** template, antrean WhatsApp, adapter mock/HTTP, retry, dan
  cron worker.
- **Portal:** akun siswa, jadwal, pengumuman/tugas, notifikasi koreksi,
  pengubahan kontak wali, serta portal orang tua bertautan token.
- **Kartu:** QR bertanda tangan, PDF cetak, dan foto kartu permanen melalui
  bucket privat.
- **Administrasi:** laporan/export, koreksi absensi, dan audit log.

Untuk nama tabel, field database, cardinality, dan constraint secara tepat,
gunakan [ERD Sistem](./ERD.md). Diagram kelas di atas adalah peta konseptual
lintas layer; sebagian halaman dan route ditampilkan sebagai grup agar diagram
tetap terbaca.
