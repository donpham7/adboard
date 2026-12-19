import "server-only"

import { ContentError } from "@/lib/content/text"
import { callTranscribe, transcribe, type ImageMediaType, type Transcribe } from "@/lib/content/transcribe"

// Image submissions (banners, social posts, screenshots): Claude reads every word in the
// picture, fine print included, and that text is what gets checked.

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024

const ACCEPTED: Record<string, ImageMediaType> = {
  "image/png": "image/png",
  "image/jpeg": "image/jpeg",
  "image/jpg": "image/jpeg",
  "image/pjpeg": "image/jpeg",
  "image/gif": "image/gif",
  "image/webp": "image/webp",
}

const WRONG_TYPE = "We can read PNG, JPEG, GIF or WebP images. Save the image in one of those formats and try again."

/** The image format from the file's first bytes, or null when it isn't one we accept. */
export function sniffImageType(bytes: Uint8Array): ImageMediaType | null {
  const at = (offset: number, ...values: number[]) => values.every((v, i) => bytes[offset + i] === v)
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "image/png"
  if (at(0, 0xff, 0xd8, 0xff)) return "image/jpeg"
  if (at(0, 0x47, 0x49, 0x46, 0x38)) return "image/gif" // GIF8
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return "image/webp" // RIFF....WEBP
  return null
}

/** Every word visible in the image, one line per line of text, in reading order. */
export async function imageText(bytes: Uint8Array, mime: string, call: Transcribe = callTranscribe): Promise<string> {
  const declared = ACCEPTED[mime.split(";")[0].trim().toLowerCase()]
  if (!declared) throw new ContentError(WRONG_TYPE, { detail: `unsupported type ${mime}` })
  if (bytes.byteLength === 0) throw new ContentError("This image file is empty. Choose the image again.")
  if (bytes.byteLength > MAX_IMAGE_BYTES) throw new ContentError("Images can be up to 5 MB.")
  // Trust the file's contents over its label: a mislabeled file would otherwise be refused by Claude.
  const mediaType = sniffImageType(bytes)
  if (!mediaType)
    throw new ContentError(WRONG_TYPE, {
      detail: `contents don't match ${mime}`,
    })

  const text = await transcribe({ kind: "image", mediaType, data: bytes }, call)
  if (!text) throw new ContentError("We couldn't find any words in this image.")
  return text
}
