import { ProfilePhotoUploader } from "@/components/profile-photo-uploader";

export function StudentProfilePhoto({
  studentId,
  fullName,
}: {
  studentId: string;
  fullName: string;
}) {
  return (
    <ProfilePhotoUploader
      ownerId={studentId}
      endpoint={`/api/students/${studentId}/card-photo`}
      fullName={fullName}
      helperText="Foto tersimpan permanen dan juga digunakan pada kartu QR siswa."
    />
  );
}
