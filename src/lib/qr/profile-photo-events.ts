export const PROFILE_PHOTO_UPDATED_EVENT = "profile-photo-updated";

export interface ProfilePhotoUpdatedDetail {
  ownerId: string;
  photoDataUrl: string | null;
}

export function notifyProfilePhotoUpdated(
  ownerId: string,
  photoDataUrl: string | null,
): void {
  if (typeof window === "undefined") return;

  window.dispatchEvent(
    new CustomEvent<ProfilePhotoUpdatedDetail>(PROFILE_PHOTO_UPDATED_EVENT, {
      detail: { ownerId, photoDataUrl },
    }),
  );
}
