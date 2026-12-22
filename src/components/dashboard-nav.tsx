"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  LayoutDashboard,
  GraduationCap,
  Building2,
  Users,
  Settings,
  FileText,
  Bell,
  QrCode,
  ClipboardCheck,
  BookOpen,
  ScanLine,
  Menu,
  X,
  LogOut,
  Sparkles,
} from "lucide-react";
import { logoutAction } from "@/app/actions/auth";
import { getCorrectionRequestNotificationCountAction } from "@/app/actions/attendance-corrections";
import type { NavItem } from "@/lib/navigation";
import {
  PROFILE_PHOTO_UPDATED_EVENT,
  type ProfilePhotoUpdatedDetail,
} from "@/lib/qr/profile-photo-events";
import type { Profile } from "@/types/database";

interface DashboardNavProps {
  navItems: NavItem[];
  profile: Profile | null;
  profilePhotoKey?: string;
  profilePhotoEndpoint?: string;
  userEmail?: string;
  announcementUnreadCount?: number;
  studentNotificationUnreadCount?: number;
  correctionRequestNotificationCount?: number;
  children: React.ReactNode;
}

const iconMap: Record<string, React.ComponentType<{ className?: string }>> = {
  LayoutDashboard,
  GraduationCap,
  Building2,
  Users,
  Settings,
  FileText,
  Bell,
  QrCode,
  ClipboardCheck,
  BookOpen,
  ScanLine,
};

export function DashboardNav({
  navItems,
  profile,
  profilePhotoKey,
  profilePhotoEndpoint,
  userEmail,
  announcementUnreadCount = 0,
  studentNotificationUnreadCount = 0,
  correctionRequestNotificationCount = 0,
  children,
}: DashboardNavProps) {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [liveCorrectionRequestCount, setLiveCorrectionRequestCount] = useState(
    correctionRequestNotificationCount,
  );
  const [profilePhotoUpdate, setProfilePhotoUpdate] = useState<{
    ownerId: string;
    photoDataUrl: string | null;
  }>();
  const profilePhotoUrl =
    profilePhotoUpdate &&
    profilePhotoUpdate.ownerId === profilePhotoKey
      ? (profilePhotoUpdate.photoDataUrl ?? undefined)
      : profilePhotoEndpoint;

  useEffect(() => {
    function handleProfilePhotoUpdated(event: Event) {
      const { ownerId, photoDataUrl } = (
        event as CustomEvent<ProfilePhotoUpdatedDetail>
      ).detail;
      if (ownerId === profilePhotoKey) {
        setProfilePhotoUpdate({ ownerId, photoDataUrl });
      }
    }

    window.addEventListener(
      PROFILE_PHOTO_UPDATED_EVENT,
      handleProfilePhotoUpdated,
    );
    return () => {
      window.removeEventListener(
        PROFILE_PHOTO_UPDATED_EVENT,
        handleProfilePhotoUpdated,
      );
    };
  }, [profilePhotoKey]);

  useEffect(() => {
    if (
      profile?.role !== "admin" &&
      profile?.role !== "guru" &&
      profile?.role !== "wali_kelas"
    ) {
      return;
    }

    let active = true;
    const refreshCount = async () => {
      try {
        const count = await getCorrectionRequestNotificationCountAction();
        if (active) setLiveCorrectionRequestCount(count);
      } catch (error) {
        console.error("Could not refresh correction request notifications", error);
      }
    };

    void refreshCount();
    const intervalId = window.setInterval(() => {
      void refreshCount();
    }, 15_000);

    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [profile?.id, profile?.role]);

  const roleLabel =
    profile?.role === "admin"
      ? "Administrator"
      : profile?.role === "wali_kelas"
        ? "Wali Kelas"
        : profile?.role === "siswa"
          ? "Siswa"
          : "Guru Pengajar";
  const activeNavItem = navItems.find(
    (item) =>
      pathname === item.href || pathname.startsWith(`${item.href}/`),
  );
  const initials = (profile?.full_name || "Absensi")
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  function handlePhotoUnavailable(failedUrl: string) {
    if (!profilePhotoKey || profilePhotoUrl !== failedUrl) return;
    setProfilePhotoUpdate({ ownerId: profilePhotoKey, photoDataUrl: null });
  }

  return (
    <div className="flex min-h-screen bg-background">
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 lg:hidden print:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        id="app-sidebar"
        className={`fixed inset-y-0 left-0 z-50 flex w-[260px] flex-col border-r border-border bg-card transition-transform duration-200 print:hidden lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          mobileMenuOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-[76px] items-center justify-between border-b border-border px-5">
          <Link
            href="/dashboard"
            className="flex min-w-0 items-center gap-3 font-bold tracking-tight text-foreground"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-primary ring-1 ring-blue-100">
              <ClipboardCheck className="h-5 w-5" />
            </span>
            <span className="truncate text-[15px]">Absensi Sekolah QR</span>
          </Link>
          <button
            type="button"
            className="rounded-lg p-2 text-muted-foreground hover:bg-accent hover:text-foreground lg:hidden"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Tutup menu sidebar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="border-b border-border px-4 py-4">
          <div className="flex items-center gap-3 rounded-2xl bg-muted p-3 ring-1 ring-border">
            <ProfileAvatar
              initials={initials}
              photoUrl={profilePhotoUrl}
              onPhotoUnavailable={handlePhotoUnavailable}
              className="h-11 w-11 shrink-0 text-sm"
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-foreground">
                {profile?.full_name || "Pengguna"}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {profile?.role === "siswa"
                  ? "Masuk dengan NIS"
                  : userEmail || "email@sekolah.sch.id"}
              </p>
              <div className="mt-1.5 inline-flex items-center rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-800 dark:bg-blue-950 dark:text-blue-200">
                {roleLabel}
              </div>
            </div>
          </div>
        </div>

        <nav
          aria-label="Navigasi utama"
          className="flex-1 space-y-1 overflow-y-auto px-3 py-5"
        >
          <p className="mb-3 px-3 text-[10px] font-bold tracking-[0.16em] text-slate-400 uppercase">
            Menu utama
          </p>
          {navItems.map((item) => {
            const Icon = iconMap[item.icon] || LayoutDashboard;
            const isActive =
              pathname === item.href || pathname.startsWith(item.href + "/");
            const unreadCount =
              item.href === "/pengumuman-siswa"
                ? announcementUnreadCount
                : item.href === "/pemberitahuan"
                  ? studentNotificationUnreadCount
                  : item.href === "/permintaan-absensi"
                    ? liveCorrectionRequestCount
                  : 0;
            const unreadLabel =
              item.href === "/pengumuman-siswa"
                ? "pengumuman atau tugas"
                : item.href === "/permintaan-absensi"
                  ? "permintaan koreksi"
                  : "notifikasi";

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                aria-current={isActive ? "page" : undefined}
                className={`group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
                  isActive
                    ? "bg-primary text-white shadow-md shadow-blue-900/15"
                    : "text-slate-600 hover:bg-blue-50 hover:text-primary dark:text-slate-300 dark:hover:bg-blue-950"
                }`}
              >
                <Icon
                  className={`h-[18px] w-[18px] shrink-0 ${isActive ? "text-white" : "text-slate-400 group-hover:text-primary"}`}
                />
                <span>{item.title}</span>
                {unreadCount > 0 && (
                  <span
                    aria-label={
                      item.href === "/permintaan-absensi" &&
                      profile?.role === "admin"
                        ? `${unreadCount} permintaan koreksi menunggu peninjauan`
                        : `${unreadCount} ${unreadLabel} belum dibaca`
                    }
                    className="ml-auto inline-flex min-w-5 items-center justify-center rounded-full bg-red-500 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white"
                  >
                    {unreadCount > 99 ? "99+" : unreadCount}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="mx-3 mb-4 rounded-2xl border border-blue-100 bg-gradient-to-br from-blue-50 to-white p-3.5 dark:border-blue-900 dark:from-blue-950 dark:to-slate-900">
          <div className="flex items-center gap-2 text-xs font-bold text-blue-900 dark:text-blue-100">
            <Sparkles className="h-4 w-4 text-blue-600" />
            Absensi lebih teratur
          </div>
          <p className="mt-1.5 text-[11px] leading-5 text-slate-600 dark:text-slate-300">
            Pantau kehadiran kelas melalui satu sistem yang terhubung.
          </p>
        </div>

        <div className="border-t border-border p-3">
          <form action={logoutAction}>
            <button
              type="submit"
              className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-rose-600 transition hover:bg-rose-50 dark:hover:bg-rose-950/40"
            >
              <LogOut className="h-4 w-4 shrink-0" />
              <span>Keluar</span>
            </button>
          </form>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-[76px] items-center justify-between border-b border-border bg-card/95 px-4 shadow-[0_2px_12px_rgba(24,56,110,0.04)] backdrop-blur print:hidden sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              className="rounded-xl border border-border p-2 text-slate-600 hover:bg-muted lg:hidden"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu navigasi"
              aria-controls="app-sidebar"
              aria-expanded={mobileMenuOpen}
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <p className="truncate text-[15px] font-bold text-foreground sm:text-base">
                {activeNavItem?.title || "Absensi Sekolah QR"}
              </p>
              <p className="hidden text-xs text-muted-foreground sm:block">
                Portal manajemen kehadiran siswa
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            <span className="hidden rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 sm:inline-flex sm:items-center sm:gap-2">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              Sistem aktif
            </span>
            <div className="flex items-center gap-2.5 border-l border-border pl-3 sm:pl-4">
              <ProfileAvatar
                initials={initials}
                photoUrl={profilePhotoUrl}
                onPhotoUnavailable={handlePhotoUnavailable}
                className="h-9 w-9 shrink-0 text-xs"
              />
              <div className="hidden min-w-0 sm:block">
                <p className="max-w-40 truncate text-xs font-semibold text-foreground">
                  {profile?.full_name || "Pengguna"}
                </p>
                <p className="text-[11px] text-muted-foreground">{roleLabel}</p>
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 print:p-0 sm:p-6 lg:p-8">
          <div className="mx-auto w-full max-w-[1500px] print:max-w-none">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}

function ProfileAvatar({
  initials,
  photoUrl,
  onPhotoUnavailable,
  className,
}: {
  initials: string;
  photoUrl?: string;
  onPhotoUnavailable: (failedUrl: string) => void;
  className: string;
}) {
  const [loadedUrl, setLoadedUrl] = useState<string>();

  return (
    <span className={`relative flex items-center justify-center overflow-hidden rounded-full bg-blue-100 font-bold text-blue-800 dark:bg-blue-950 dark:text-blue-200 ${className}`}>
      {photoUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={photoUrl}
          alt=""
          onLoad={() => setLoadedUrl(photoUrl)}
          onError={() => onPhotoUnavailable(photoUrl)}
          className={`absolute inset-0 h-full w-full object-cover ${
            loadedUrl === photoUrl ? "opacity-100" : "opacity-0"
          }`}
        />
      )}
      {loadedUrl !== photoUrl && initials}
    </span>
  );
}
