export function normalizeImportedClassName(name: string): string {
  return name.trim().replace(/\s+/g, " ");
}

export function importedClassLookupKey(name: string): string {
  return normalizeImportedClassName(name).toLowerCase();
}

export function inferImportedClassGrade(name: string): number | null {
  const normalizedName = normalizeImportedClassName(name);
  const numericGrade = normalizedName.match(/^(1[0-2]|[1-9])(?=$|\s|[A-Z])/i)?.[1];
  if (numericGrade) return Number(numericGrade);

  const romanGrade = normalizedName.match(
    /^(XII|XI|IX|VIII|VII|VI|V|IV|III|II|I|X)(?=$|\s)/i,
  )?.[1];
  if (!romanGrade) return null;

  const normalizedToken = romanGrade.toUpperCase();
  const romanGrades: Record<string, number> = {
    I: 1,
    II: 2,
    III: 3,
    IV: 4,
    V: 5,
    VI: 6,
    VII: 7,
    VIII: 8,
    IX: 9,
    X: 10,
    XI: 11,
    XII: 12,
  };

  return romanGrades[normalizedToken] ?? null;
}
