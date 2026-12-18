export interface NavItem {
  title: string;
  href: string;
  icon: string;
}

export function getNavItemsByRole(role: string): NavItem[] {
  switch (role) {
    case "admin":
      return [
        { title: "Dashboard", href: "/dashboard", icon: "LayoutDashboard" },
        { title: "Siswa", href: "/siswa", icon: "GraduationCap" },
        { title: "Kelas", href: "/kelas", icon: "Building2" },
        { title: "Jadwal Pelajaran", href: "/jadwal", icon: "BookOpen" },
        { title: "Pengumuman & Tugas", href: "/pengumuman", icon: "FileText" },
        { title: "Guru", href: "/guru", icon: "Users" },
        { title: "Pengaturan", href: "/pengaturan", icon: "Settings" },
        { title: "Laporan", href: "/laporan", icon: "FileText" },
        { title: "Monitoring QR", href: "/monitoring-scan", icon: "ScanLine" },
        { title: "Permintaan Koreksi", href: "/permintaan-absensi", icon: "ClipboardCheck" },
        { title: "Jejak Audit", href: "/audit", icon: "FileText" },
        { title: "Notifikasi", href: "/notifikasi", icon: "Bell" },
        { title: "Scanner", href: "/scanner", icon: "QrCode" },
      ];
    case "wali_kelas":
      return [
        { title: "Dashboard", href: "/dashboard", icon: "LayoutDashboard" },
        { title: "Profil Saya", href: "/profil-saya", icon: "Users" },
        { title: "Kelas Saya", href: "/kelas-saya", icon: "Building2" },
        { title: "Jadwal Pelajaran", href: "/jadwal", icon: "BookOpen" },
        { title: "Absensi Manual", href: "/absensi-manual", icon: "ClipboardCheck" },
        { title: "Permintaan Koreksi", href: "/permintaan-absensi", icon: "ClipboardCheck" },
        { title: "Laporan", href: "/laporan", icon: "FileText" },
        { title: "Pengumuman & Tugas", href: "/pengumuman", icon: "FileText" },
        { title: "Scanner", href: "/scanner", icon: "QrCode" },
      ];
    case "guru":
      return [
        { title: "Dashboard", href: "/dashboard", icon: "LayoutDashboard" },
        { title: "Profil Saya", href: "/profil-saya", icon: "Users" },
        { title: "Jadwal Pelajaran", href: "/jadwal", icon: "BookOpen" },
        { title: "Absensi Manual", href: "/absensi-manual", icon: "ClipboardCheck" },
        { title: "Permintaan Koreksi", href: "/permintaan-absensi", icon: "ClipboardCheck" },
        { title: "Laporan", href: "/laporan", icon: "FileText" },
        { title: "Pengumuman & Tugas", href: "/pengumuman", icon: "FileText" },
        { title: "Scanner", href: "/scanner", icon: "QrCode" },
      ];
    case "siswa":
      return [
        { title: "Beranda Siswa", href: "/dashboard", icon: "LayoutDashboard" },
        { title: "Profil Saya", href: "/profil-saya", icon: "Users" },
        { title: "Kartu QR Saya", href: "/kartu-saya", icon: "QrCode" },
        { title: "Rekap Absensi", href: "/rekap-saya", icon: "FileText" },
        { title: "Riwayat Koreksi", href: "/permintaan-saya", icon: "ClipboardCheck" },
        { title: "Pengumuman & Tugas", href: "/pengumuman-siswa", icon: "FileText" },
        { title: "Notifikasi", href: "/pemberitahuan", icon: "Bell" },
        { title: "Kontak Wali", href: "/profil-wali", icon: "Users" },
        { title: "Ubah Kata Sandi", href: "/ubah-sandi", icon: "Settings" },
      ];
    default:
      return [
        { title: "Dashboard", href: "/dashboard", icon: "LayoutDashboard" },
      ];
  }
}
