import assert from "node:assert/strict";
import test from "node:test";
import { createSupabaseStoreForTests } from "./storage.ts";

test("supabase storage uses a private bucket and the service role", async () => {
  const calls: { url: string; method: string; headers: Headers; body?: string }[] = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    const headers = new Headers(init?.headers);
    calls.push({
      url: String(input),
      method: init?.method ?? "GET",
      headers,
      body: typeof init?.body === "string" ? init.body : undefined,
    });
    if (String(input).endsWith("/bucket")) {
      return new Response("{}", { status: 200 });
    }
    if (init?.method === "POST") return new Response("{}", { status: 200 });
    if (init?.method === "DELETE") return new Response("{}", { status: 200 });
    return new Response(Uint8Array.from([1, 2, 3]), { status: 200 });
  };
  const { store, restore } = createSupabaseStoreForTests(fetchImpl);
  try {
    await store.put("photos", "2026/mango.png", Buffer.from("png"), "image/png");
    const bytes = await store.get("photos", "2026/mango.png");
    await store.delete("records", "2026/exam.pdf");
    assert.deepEqual(bytes, Buffer.from([1, 2, 3]));
    const create = calls.find((call) => call.url.endsWith("/storage/v1/bucket"));
    assert.equal(JSON.parse(create?.body ?? "{}").public, false);
    assert.equal(create?.headers.get("authorization"), "Bearer service-role-test");
    assert.ok(calls.some((call) => call.url.endsWith("/storage/v1/object/photos/2026/mango.png") && call.method === "POST"));
    const removed = calls.find((call) => call.method === "DELETE");
    assert.match(removed?.url ?? "", /\/storage\/v1\/object\/records$/);
    assert.equal(JSON.parse(removed?.body ?? "{}").prefixes[0], "2026/exam.pdf");
  } finally {
    restore();
  }
});
