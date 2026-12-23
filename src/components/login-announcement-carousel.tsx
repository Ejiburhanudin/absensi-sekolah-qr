"use client";

import { Bell, CalendarDays, ChevronLeft, ChevronRight, Megaphone, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";

type LoginAnnouncement = {
  id: string;
  title: string;
  body: string;
  created_at: string;
};

const AUTO_SLIDE_MS = 5000; // lama tiap pengumuman (5 detik)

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
  const dialogRef = useRef<HTMLDialogElement>(null);
  const dragStart = useRef<{ x: number; scrollLeft: number; index: number } | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [touching, setTouching] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [selected, setSelected] = useState<LoginAnnouncement | null>(null);
  const total = announcements.length;

  const showAnnouncement = useCallback(
    (index: number) => {
      const carousel = carouselRef.current;
      if (!carousel || total === 0) return;

      const nextIndex = (index + total) % total;
      setActiveIndex(nextIndex);
      carousel.scrollTo({ left: carousel.clientWidth * nextIndex, behavior: "smooth" });
    },
    [total],
  );

  // Geser otomatis; berhenti saat sedang dibaca, digeser, atau detail terbuka
  useEffect(() => {
    if (total < 2 || hovered || touching || dragging || selected) return;

    const timer = setTimeout(() => showAnnouncement(activeIndex + 1), AUTO_SLIDE_MS);
    return () => clearTimeout(timer);
  }, [activeIndex, total, hovered, touching, dragging, selected, showAnnouncement]);

  // Buka popup setelah pengumuman dipilih
  useEffect(() => {
    if (selected) dialogRef.current?.showModal();
  }, [selected]);

  // Tarik dengan mouse (geser jari di HP sudah ditangani browser)
  function startDrag(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "mouse" || event.button !== 0 || total < 2) return;

    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragStart.current = {
      x: event.clientX,
      scrollLeft: event.currentTarget.scrollLeft,
      index: activeIndex,
    };
    setDragging(true);
  }

  function moveDrag(event: PointerEvent<HTMLDivElement>) {
    const start = dragStart.current;
    if (!start) return;
    event.currentTarget.scrollLeft = start.scrollLeft - (event.clientX - start.x);
  }

  function endDrag(event: PointerEvent<HTMLDivElement>) {
    const start = dragStart.current;
    if (!start) return;
    dragStart.current = null;
    setDragging(false);

    const distance = event.clientX - start.x;
    const step = Math.abs(distance) < 50 ? 0 : distance < 0 ? 1 : -1;
    showAnnouncement(Math.max(0, Math.min(total - 1, start.index + step)));
  }

  return (
    <aside className="flex min-h-[430px] min-w-0 flex-col rounded-2xl bg-gradient-to-br from-[#3655a5] to-[#168fac] p-5 text-white shadow-lg sm:p-7">
      <header className="flex items-center gap-3 border-b border-white/20 pb-4">
        <span className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/20">
          <Bell aria-hidden="true" className="h-6 w-6" />
          {total > 0 && (
            <span className="absolute right-0 top-0 h-2.5 w-2.5 rounded-full bg-rose-400 ring-2 ring-[#3655a5]" />
          )}
        </span>
        <div>
          <h2 className="text-lg font-bold uppercase tracking-wide">Pengumuman sekolah</h2>
          <p className="mt-1 text-sm text-white/80">Informasi terbaru untuk siswa dan orang tua</p>
        </div>
      </header>

      {total === 0 ? (
        <p className="flex flex-1 items-center justify-center py-10 text-center text-base text-white/80">
          Belum ada pengumuman sekolah yang dipublikasikan.
        </p>
      ) : (
        <>
          <div
            ref={carouselRef}
            aria-label="Daftar pengumuman sekolah"
            className={`mt-5 flex flex-1 overflow-x-auto rounded-xl [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
              dragging ? "cursor-grabbing select-none" : "snap-x snap-mandatory scroll-smooth"
            } ${!dragging && total > 1 ? "cursor-grab" : ""}`}
            onPointerEnter={(event) => event.pointerType === "mouse" && setHovered(true)}
            onPointerLeave={() => setHovered(false)}
            onPointerDown={startDrag}
            onPointerMove={moveDrag}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onTouchStart={() => setTouching(true)}
            onTouchEnd={() => setTouching(false)}
            onTouchCancel={() => setTouching(false)}
            onScroll={(event) => {
              const { scrollLeft, clientWidth } = event.currentTarget;
              if (clientWidth > 0 && !dragging) {
                setActiveIndex(Math.min(total - 1, Math.round(scrollLeft / clientWidth)));
              }
            }}
          >
            {announcements.map((announcement) => (
              <article
                key={announcement.id}
                className="flex min-h-[280px] w-full shrink-0 snap-center flex-col rounded-xl border-l-4 border-emerald-400 bg-white/10 p-4 sm:p-5"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="rounded-full bg-emerald-500 px-3 py-1 text-xs font-bold uppercase tracking-wide">
                    Pengumuman
                  </span>
                  <span className="flex items-center gap-1.5 text-xs text-white/80">
                    <CalendarDays aria-hidden="true" className="h-3.5 w-3.5" />
                    {formatDate(announcement.created_at)}
                  </span>
                </div>
                <h3 className="mt-4 break-words text-xl font-bold leading-7">{announcement.title}</h3>
                <p className="mt-3 line-clamp-5 whitespace-pre-wrap break-words text-base leading-7 text-white/90">
                  {announcement.body}
                </p>
                <button
                  type="button"
                  // agar klik tombol tidak dianggap sebagai geseran
                  onPointerDown={(event) => event.stopPropagation()}
                  onClick={() => setSelected(announcement)}
                  className="mt-auto cursor-pointer self-end border-t border-transparent pt-4 text-sm font-semibold hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
                >
                  Baca Selengkapnya
                </button>
              </article>
            ))}
          </div>

          {total > 1 && (
            <nav aria-label="Navigasi pengumuman" className="mt-4 flex items-center justify-center gap-3">
              <button
                aria-label="Pengumuman sebelumnya"
                className="rounded-md bg-white/15 p-2 transition hover:bg-white/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                onClick={() => showAnnouncement(activeIndex - 1)}
                type="button"
              >
                <ChevronLeft aria-hidden="true" className="h-5 w-5" />
              </button>
              <div className="flex items-center gap-1.5">
                {announcements.map((announcement, index) => (
                  <button
                    key={announcement.id}
                    aria-current={index === activeIndex ? "true" : undefined}
                    aria-label={`Tampilkan pengumuman ${index + 1}`}
                    className={`h-2 rounded-full transition-all ${
                      index === activeIndex ? "w-5 bg-white" : "w-2 bg-white/40 hover:bg-white/70"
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
                <ChevronRight aria-hidden="true" className="h-5 w-5" />
              </button>
            </nav>
          )}
        </>
      )}

      <footer className="mt-4 border-t border-white/20 pt-3 text-center text-xs text-white/80">
        Informasi resmi SMP Negeri 23 Depok
      </footer>

      {selected && (
        <dialog
          ref={dialogRef}
          aria-labelledby="judul-detail"
          onClose={() => setSelected(null)}
          // klik area gelap di luar kotak untuk menutup
          onClick={(event) => event.target === event.currentTarget && event.currentTarget.close()}
          className="m-auto w-[calc(100%-2rem)] max-w-3xl overflow-hidden rounded-2xl bg-white p-0 text-zinc-800 shadow-2xl backdrop:bg-black/50"
        >
          <div className="flex max-h-[85vh] flex-col">
            <div className="flex items-center justify-between bg-gradient-to-r from-[#3655a5] to-[#168fac] px-6 py-4 text-white">
              <h2 id="judul-detail" className="flex items-center gap-2 text-lg font-bold">
                <Megaphone aria-hidden="true" className="h-5 w-5" />
                Detail Pengumuman
              </h2>
              <button type="button" aria-label="Tutup" onClick={() => dialogRef.current?.close()}>
                <X aria-hidden="true" className="h-6 w-6" />
              </button>
            </div>

            <div className="overflow-y-auto p-6">
              <div className="flex flex-wrap items-center gap-4 rounded-lg border border-zinc-200 bg-zinc-50 px-4 py-3">
                <span className="rounded-full bg-emerald-500 px-3 py-1 text-xs font-bold uppercase text-white">
                  Pengumuman
                </span>
                <span className="flex items-center gap-1.5 text-sm text-zinc-600">
                  <CalendarDays aria-hidden="true" className="h-4 w-4" />
                  {formatDate(selected.created_at)}
                </span>
              </div>
              <h3 className="mt-5 break-words text-xl font-bold">{selected.title}</h3>
              <p className="mt-4 whitespace-pre-wrap break-words text-base leading-7 text-zinc-700">
                {selected.body}
              </p>
            </div>

            <div className="flex justify-end border-t border-zinc-200 bg-zinc-50 px-6 py-4">
              <button
                type="button"
                onClick={() => dialogRef.current?.close()}
                className="rounded-lg bg-[#168fac] px-5 py-2.5 text-base font-medium text-white hover:bg-[#12768e]"
              >
                Tutup
              </button>
            </div>
          </div>
        </dialog>
      )}
    </aside>
  );
}