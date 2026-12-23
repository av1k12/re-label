import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const BUCKET = "messages";

const MAX_BYTES = 4 * 1024 * 1024;

// Sniffed image types: the MIME type always comes from the file's magic
// bytes, never from the client-supplied file.type.
const SNIFFED_TYPES = [
  { mime: "image/jpeg", match: (b: Uint8Array) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  {
    mime: "image/png",
    match: (b: Uint8Array) =>
      b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a,
  },
  {
    mime: "image/webp",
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
    throw new Error("Add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY before sending a photo.");
  }
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function privateBucket(client: SupabaseClient) {
  const { data } = await client.storage.getBucket(BUCKET);
  if (data) return;
  const { error } = await client.storage.createBucket(BUCKET, { public: false });
  if (error && !/already exists/i.test(error.message)) throw new Error(error.message);
}

export async function messageImageType(file: File) {
  if (file.size > MAX_BYTES) throw new Error("Each image must be 4MB or smaller.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const sniffed = sniffImageType(bytes);
  if (!sniffed) throw new Error("Use a JPG, PNG, or WebP image.");
  return sniffed.mime;
}

export async function uploadMessageCipher(body: Uint8Array) {
  const client = supabaseAdmin();
  await privateBucket(client);
  const path = crypto.randomUUID();
  const { error } = await client.storage.from(BUCKET).upload(path, body, {
    contentType: "application/octet-stream",
    upsert: false,
  });
  if (error) throw new Error(error.message);
  return path;
}

export async function downloadMessageCipher(path: string) {
  if (!/^[0-9a-f-]{36}$/i.test(path)) throw new Error("Missing photo.");
  const { data, error } = await supabaseAdmin().storage.from(BUCKET).download(path);
  if (error || !data) throw new Error(error?.message ?? "Missing photo.");
  return new Uint8Array(await data.arrayBuffer());
}

export async function deleteMessageCipher(path: string) {
  if (!/^[0-9a-f-]{36}$/i.test(path)) return;
  await supabaseAdmin().storage.from(BUCKET).remove([path]);
}
