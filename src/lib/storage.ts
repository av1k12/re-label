import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const BUCKET = "listings";

const MAX_BYTES = 4 * 1024 * 1024;

// Sniffed image types: the MIME type and extension always come from the
// file's magic bytes, never from the client-supplied file.type.
const SNIFFED_TYPES = [
  { mime: "image/jpeg", extension: ".jpg", match: (b: Uint8Array) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  {
    mime: "image/png",
    extension: ".png",
    match: (b: Uint8Array) =>
      b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a,
  },
  {
    mime: "image/webp",
    extension: ".webp",
    match: (b: Uint8Array) =>
      b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50,
  },
] as const;

function sniffImageType(bytes: Uint8Array) {
  if (bytes.length < 12) return null;
  return SNIFFED_TYPES.find((type) => type.match(bytes)) ?? null;
}

function supabaseAdmin() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("Add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY before uploading photos.");
  }
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function uploadListingBytes(
  body: Uint8Array,
  contentType: string,
  extension: string,
  client: SupabaseClient = supabaseAdmin(),
) {
  const filename = `${crypto.randomUUID()}${extension}`;
  const { error } = await client.storage.from(BUCKET).upload(filename, body, {
    contentType,
    upsert: false,
  });
  if (error) throw new Error(error.message);
  const { data } = client.storage.from(BUCKET).getPublicUrl(filename);
  return data.publicUrl;
}

export async function saveListingImage(file: File) {
  if (file.size > MAX_BYTES) {
    throw new Error("Each image must be 4MB or smaller.");
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const sniffed = sniffImageType(bytes);
  if (!sniffed) {
    throw new Error("Use a JPG, PNG, or WebP image.");
  }
  return uploadListingBytes(bytes, sniffed.mime, sniffed.extension);
}

export async function deleteStoredImage(url: string) {
  const base = process.env.SUPABASE_URL?.replace(/\/$/, "");
  if (!base) return;
  const marker = `/storage/v1/object/public/${BUCKET}/`;
  const index = url.indexOf(marker);
  if (index === -1 || !url.startsWith(base)) return;
  const objectPath = decodeURIComponent(url.slice(index + marker.length));
  if (!objectPath || objectPath.includes("..")) return;
  await supabaseAdmin().storage.from(BUCKET).remove([objectPath]);
}

export function filesFromForm(formData: FormData) {
  return formData
    .getAll("images")
    .filter((item): item is File => item instanceof File && item.size > 0);
}
