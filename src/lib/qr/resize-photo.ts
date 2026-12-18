const MAX_SOURCE_PHOTO_BYTES = 5 * 1024 * 1024;
export const MAX_PHOTO_DATA_URL_LENGTH = 120_000;

export function resizeStudentPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      reject(new Error("Gunakan foto JPEG, PNG, atau WebP."));
      return;
    }
    if (file.size > MAX_SOURCE_PHOTO_BYTES) {
      reject(new Error("Ukuran foto maksimal 5 MB."));
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const image = new window.Image();
    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const longestSide = Math.max(image.naturalWidth, image.naturalHeight);
      if (longestSide === 0) {
        reject(new Error("Foto tidak dapat dibaca."));
        return;
      }

      const scale = Math.min(1, 480 / longestSide);
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext("2d");
      if (!context) {
        reject(new Error("Browser tidak dapat memproses foto."));
        return;
      }

      try {
        context.fillStyle = "#ffffff";
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        let quality = 0.82;
        let dataUrl = canvas.toDataURL("image/jpeg", quality);
        while (
          dataUrl.length > MAX_PHOTO_DATA_URL_LENGTH &&
          quality > 0.42
        ) {
          quality -= 0.1;
          dataUrl = canvas.toDataURL("image/jpeg", quality);
        }

        if (dataUrl.length > MAX_PHOTO_DATA_URL_LENGTH) {
          reject(
            new Error(
              "Foto hasil kompresi masih terlalu besar. Pilih foto yang lebih kecil.",
            ),
          );
          return;
        }
        resolve(dataUrl);
      } catch {
        reject(new Error("Browser tidak dapat mengompres foto tersebut."));
      }
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Foto tidak dapat dibuka."));
    };
    image.src = objectUrl;
  });
}
