import { ApiError } from "../../application/backend";

/** Décodage réel puis optimisation des images pour le quota limité de localStorage. */
export async function prepareLocalImage(file: File) {
  if (file.size > 10_485_760)
    throw new ApiError(413, "IMAGE_TOO_LARGE", "10 Mio maximum par image.");
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const png = [137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => bytes[i] === v);
  const jpeg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  const webp =
    new TextDecoder().decode(bytes.slice(0, 4)) === "RIFF" &&
    new TextDecoder().decode(bytes.slice(8, 12)) === "WEBP";
  if (!png && !jpeg && !webp)
    throw new ApiError(
      422,
      "INVALID_IMAGE",
      "Choisissez une vraie image PNG, JPEG ou WebP.",
    );
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new ApiError(422, "INVALID_IMAGE", "Cette image est corrompue.");
  }
  try {
    if (bitmap.width * bitmap.height > 20_000_000)
      throw new ApiError(422, "IMAGE_DIMENSIONS", "20 mégapixels maximum.");
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context)
      throw new ApiError(
        503,
        "IMAGE_UNAVAILABLE",
        "Impossible de préparer cette image.",
      );
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const contentUrl = canvas.toDataURL("image/webp", 0.82);
    if (contentUrl.length > 750_000)
      throw new ApiError(
        413,
        "LOCAL_IMAGE_TOO_LARGE",
        "Cette image reste trop volumineuse pour la démo locale. Choisissez une image plus petite.",
      );
    return {
      contentUrl,
      width: canvas.width,
      height: canvas.height,
      sizeBytes: Math.ceil(contentUrl.length * 0.75),
    };
  } finally {
    bitmap.close();
  }
}
