import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const BUCKET = "messages";

const TYPES = new Map([
  ["image/jpeg", "image/jpeg"],
  ["image/png", "image/png"],
  ["image/webp", "image/webp"],
]);

const MAX_BYTES = 4 * 1024 * 1024;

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

export function messageImageType(file: File) {
  const type = TYPES.get(file.type);
  if (!type) throw new Error("Use a JPG, PNG, or WebP image.");
  if (file.size > MAX_BYTES) throw new Error("Each image must be 4MB or smaller.");
  return type;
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
