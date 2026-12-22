import { redirect } from "next/navigation";
import { getCurrentUserWithProfile } from "@/lib/auth";
import { getNavItemsByRole } from "@/lib/navigation";
import { DashboardNav } from "@/components/dashboard-nav";
import { createClient } from "@/lib/supabase/server";
import { getUnreadAnnouncementIds } from "@/lib/announcements/unread";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, profile, authUnavailable } = await getCurrentUserWithProfile();

  if (authUnavailable) {
    redirect("/auth-unavailable");
  }
  if (!user || !profile || !profile.active) {
    redirect("/login");
  }
  if (
    profile.role === "siswa" &&
    user.user_metadata?.must_change_password === true
  ) {
    redirect("/ubah-sandi");
  }

  const navItems = getNavItemsByRole(profile.role);
  let announcementUnreadCount = 0;
  let studentNotificationUnreadCount = 0;
  let correctionRequestNotificationCount = 0;
  let profilePhotoKey: string | undefined;
  let profilePhotoEndpoint: string | undefined;

  if (profile.role === "siswa") {
    const supabase = await createClient();
    const { data: studentProfiles, error: profileError } = await supabase.rpc(
      "get_student_portal_profile",
    );
    if (profileError) {
      throw new Error(`Gagal memuat profil siswa: ${profileError.message}`);
    }

    const student = studentProfiles?.[0];
    if (student) {
      profilePhotoKey = student.student_id;
      profilePhotoEndpoint = `/api/students/${student.student_id}/card-photo`;
      const { data: announcements, error: announcementsError } = await supabase
        .from("school_announcements")
        .select("id")
        .eq("published", true)
        .order("created_at", { ascending: false })
        .limit(100);
      if (announcementsError) {
        throw new Error(
          `Gagal menghitung pengumuman yang belum dibaca: ${announcementsError.message}`,
        );
      }

      const { data: notifications, error: notificationsError } = await supabase
        .from("student_notifications")
        .select("id, read_at")
        .order("created_at", { ascending: false })
        .limit(100);
      if (notificationsError) {
        throw new Error(
          `Gagal menghitung notifikasi yang belum dibaca: ${notificationsError.message}`,
        );
      }
      studentNotificationUnreadCount = (notifications ?? []).filter(
        (notification) => !notification.read_at,
      ).length;

      const announcementIds = (announcements ?? []).map(
        (announcement) => announcement.id,
      );
      if (announcementIds.length > 0) {
        const { data: reads, error: readsError } = await supabase
          .from("student_announcement_reads")
          .select("announcement_id")
          .eq("student_id", student.student_id)
          .in("announcement_id", announcementIds);
        if (readsError) {
          throw new Error(
            `Gagal memuat status baca pengumuman: ${readsError.message}`,
          );
        }

        announcementUnreadCount = getUnreadAnnouncementIds(
          announcementIds,
          (reads ?? []).map((read) => read.announcement_id),
        ).length;
      }
    }
  } else if (profile.role === "admin") {
    const supabase = await createClient();
    const { count, error } = await supabase
      .from("attendance_correction_requests")
      .select("id", { count: "exact", head: true })
      .eq("status", "pending");
    if (error) {
      throw new Error(
        `Gagal menghitung permintaan koreksi yang menunggu: ${error.message}`,
      );
    }
    correctionRequestNotificationCount = count ?? 0;
  } else if (profile.role === "guru" || profile.role === "wali_kelas") {
    profilePhotoKey = user.id;
    profilePhotoEndpoint = "/api/profile/photo";
    const supabase = await createClient();
    const { data: pendingRequests, error: requestsError } = await supabase
      .from("attendance_correction_requests")
      .select("id")
      .eq("status", "pending")
      .order("created_at", { ascending: false })
      .limit(100);
    if (requestsError) {
      throw new Error(
        `Gagal menghitung permintaan koreksi yang belum dibaca: ${requestsError.message}`,
      );
    }

    const requestIds = (pendingRequests ?? []).map((request) => request.id);
    if (requestIds.length > 0) {
      const { data: reads, error: readsError } = await supabase
        .from("attendance_correction_request_reads")
        .select("request_id")
        .eq("user_id", user.id)
        .in("request_id", requestIds);
      if (readsError) {
        throw new Error(
          `Gagal membaca status baca permintaan koreksi: ${readsError.message}`,
        );
      }

      const readIds = new Set((reads ?? []).map((read) => read.request_id));
      correctionRequestNotificationCount = requestIds.filter(
        (requestId) => !readIds.has(requestId),
      ).length;
    }
  }

  return (
    <DashboardNav
      navItems={navItems}
      profile={profile}
      profilePhotoKey={profilePhotoKey}
      profilePhotoEndpoint={profilePhotoEndpoint}
      userEmail={user.email}
      announcementUnreadCount={announcementUnreadCount}
      studentNotificationUnreadCount={studentNotificationUnreadCount}
      correctionRequestNotificationCount={correctionRequestNotificationCount}
    >
      {children}
    </DashboardNav>
  );
}
