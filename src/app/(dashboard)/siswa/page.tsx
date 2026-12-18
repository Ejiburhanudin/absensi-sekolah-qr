import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { StudentClient } from "@/components/student-client";
import type { Student, Class } from "@/types/database";

export const metadata = {
  title: "Data Siswa | Absensi Sekolah QR",
};

interface SiswaPageProps {
  searchParams: Promise<{
    q?: string;
    class?: string;
    page?: string;
  }>;
}

export default async function SiswaPage({ searchParams }: SiswaPageProps) {
  await requireRole(["admin"]);
  const supabase = await createClient();

  const params = await searchParams;
  const q = params.q || "";
  const classFilter = params.class || "";
  const page = Math.max(1, parseInt(params.page || "1", 10));
  const pageSize = 15;
  const offset = (page - 1) * pageSize;

  // Query classes untuk dropdown filter
  const { data: classRows, error: classesError } = await supabase
    .from("classes")
    .select("*")
    .order("grade", { ascending: true })
    .order("name", { ascending: true });

  const classes = (classRows || []) as unknown as Class[];

  // Query students dengan pagination, search, dan class filter
  let query = supabase
    .from("students")
    .select("*, classes(*)", { count: "exact" });

  if (q) {
    query = query.or(`nis.ilike.%${q}%,full_name.ilike.%${q}%`);
  }

  if (classFilter) {
    query = query.eq("class_id", classFilter);
  }

  const { data: studentsData, count } = await query
    .order("nis", { ascending: true })
    .range(offset, offset + pageSize - 1);

  const students = (studentsData || []) as unknown as Array<
    Student & { classes?: Class | null }
  >;
  const totalCount = count || 0;

  return (
    <div
      className="
        [&_table_th]:px-2.5 [&_table_th]:py-2 [&_table_th]:text-[11px] [&_table_th]:whitespace-nowrap
        [&_table_td]:px-2.5 [&_table_td]:py-2 [&_table_td]:text-xs
        [&_table_td:nth-child(2)]:max-w-[160px] [&_table_td:nth-child(2)]:truncate
        [&_table_td:nth-child(5)]:max-w-[130px] [&_table_td:nth-child(5)]:truncate
        [&_table_td:last-child_button]:px-2 [&_table_td:last-child_button]:py-1 [&_table_td:last-child_button]:text-[11px]
      "
    >
      <StudentClient
        key={`${q}-${classFilter}-${page}`}
        initialStudents={students}
        classes={classes}
        classLoadError={classesError?.message ?? null}
        totalCount={totalCount}
        currentPage={page}
        pageSize={pageSize}
        currentSearch={q}
        currentClassId={classFilter}
      />
    </div>
  );
}