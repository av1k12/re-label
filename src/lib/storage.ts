import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const BUCKET = "listings";

const TYPES = new Map([
  ["image/jpeg", ".jpg"],
  ["image/png", ".png"],
  ["image/webp", ".webp"],
]);

const MAX_BYTES = 4 * 1024 * 1024;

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
  const extension = TYPES.get(file.type);
  if (!extension) {
    throw new Error("Use a JPG, PNG, or WebP image.");
  }
  if (file.size > MAX_BYTES) {
    throw new Error("Each image must be 4MB or smaller.");
  }
  return uploadListingBytes(new Uint8Array(await file.arrayBuffer()), file.type, extension);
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
