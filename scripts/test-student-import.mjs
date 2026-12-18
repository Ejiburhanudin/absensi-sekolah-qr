import assert from "node:assert/strict";

const {
  importedClassLookupKey,
  inferImportedClassGrade,
  normalizeImportedClassName,
} = await import("../src/lib/students/csv-import.ts");

assert.equal(normalizeImportedClassName("  X   IPA  2 "), "X IPA 2");
assert.equal(importedClassLookupKey(" x   ipa 2 "), "x ipa 2");
assert.equal(inferImportedClassGrade("X IPA 2"), 10);
assert.equal(inferImportedClassGrade("XI IPS 1"), 11);
assert.equal(inferImportedClassGrade("XII RPL 1"), 12);
assert.equal(inferImportedClassGrade("7A"), 7);
assert.equal(inferImportedClassGrade("VIII B"), 8);
assert.equal(inferImportedClassGrade("IPA 2"), null);

console.log("Semua tes parsing kelas impor CSV lulus.");
