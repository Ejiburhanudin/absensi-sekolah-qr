"use client";

import { Bell, CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { useRef, useState } from "react";

type LoginAnnouncement = {
  id: string;
  title: string;
  body: string;
  created_at: string;
};

function formatDate(date: string): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(date));
}

export function LoginAnnouncementCarousel({
  announcements,
}: {
  announcements: LoginAnnouncement[];
}) {
  const carouselRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  function showAnnouncement(index: number) {
    const carousel = carouselRef.current;
    if (!carousel || announcements.length === 0) return;

    const nextIndex = (index + announcements.length) % announcements.length;
    setActiveIndex(nextIndex);
    carousel.scrollTo({
      left: carousel.clientWidth * nextIndex,
      behavior: "smooth",
    });
  }

  return (
    <aside className="flex min-h-[430px] min-w-0 flex-col rounded-2xl bg-gradient-to-br from-[#3655a5] to-[#168fac] p-5 text-white shadow-lg sm:p-7">
      <header className="flex items-center gap-3 border-b border-white/20 pb-4">
        <span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/20">
          <Bell aria-hidden="true" className="h-5 w-5" />
          {announcements.length > 0 && (
            <span className="absolute right-0 top-0 h-2.5 w-2.5 rounded-full bg-rose-400 ring-2 ring-[#3655a5]" />
          )}
        </span>
        <div>
          <h2 className="text-sm font-bold uppercase tracking-wide">
            Pengumuman sekolah
          </h2>
          <p className="mt-1 text-xs text-white/80">
            Informasi terbaru untuk siswa dan orang tua
          </p>
        </div>
      </header>

      {announcements.length === 0 ? (
        <p className="flex flex-1 items-center justify-center py-10 text-center text-sm text-white/80">
          Belum ada pengumuman sekolah yang dipublikasikan.
        </p>
      ) : (
        <>
          <div
            ref={carouselRef}
            aria-label="Daftar pengumuman sekolah"
            className="mt-5 flex flex-1 snap-x snap-mandatory overflow-x-auto scroll-smooth rounded-xl"
            onScroll={(event) => {
              const { scrollLeft, clientWidth } = event.currentTarget;
              if (clientWidth > 0) {
                setActiveIndex(
                  Math.min(
                    announcements.length - 1,
                    Math.round(scrollLeft / clientWidth),
                  ),
                );
              }
            }}
          >
            {announcements.map((announcement) => (
              <article
                key={announcement.id}
                className="flex min-h-[280px] w-full shrink-0 snap-center flex-col rounded-xl border-l-4 border-emerald-400 bg-white/10 p-4 sm:p-5"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="rounded-full bg-emerald-500 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide">
                    Pengumuman
                  </span>
                  <span className="flex items-center gap-1.5 text-[10px] text-white/80">
                    <CalendarDays aria-hidden="true" className="h-3 w-3" />
                    {formatDate(announcement.created_at)}
                  </span>
                </div>
                <h3 className="mt-4 text-base font-bold leading-6">
                  {announcement.title}
                </h3>
                <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-white/90">
                  {announcement.body}
                </p>
              </article>
            ))}
          </div>

          {announcements.length > 1 && (
            <nav
              aria-label="Navigasi pengumuman"
              className="mt-4 flex items-center justify-center gap-3"
            >
              <button
                aria-label="Pengumuman sebelumnya"
                className="rounded-md bg-white/15 p-2 transition hover:bg-white/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                onClick={() => showAnnouncement(activeIndex - 1)}
                type="button"
              >
                <ChevronLeft aria-hidden="true" className="h-4 w-4" />
              </button>
              <div className="flex items-center gap-1.5">
                {announcements.map((announcement, index) => (
                  <button
                    key={announcement.id}
                    aria-current={index === activeIndex ? "true" : undefined}
                    aria-label={`Tampilkan pengumuman ${index + 1}`}
                    className={`h-2 rounded-full transition-all ${
                      index === activeIndex
                        ? "w-5 bg-white"
                        : "w-2 bg-white/40 hover:bg-white/70"
                    }`}
                    onClick={() => showAnnouncement(index)}
                    type="button"
                  />
                ))}
              </div>
              <button
                aria-label="Pengumuman berikutnya"
                className="rounded-md bg-white/15 p-2 transition hover:bg-white/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                onClick={() => showAnnouncement(activeIndex + 1)}
                type="button"
              >
                <ChevronRight aria-hidden="true" className="h-4 w-4" />
              </button>
            </nav>
          )}
        </>
      )}

      <footer className="mt-4 border-t border-white/20 pt-3 text-center text-[10px] text-white/80">
        Informasi resmi SMP Negeri 23 Depok
      </footer>
    </aside>
  );
}
