const CHUNK = 256 * 1024;

/** A file to save. It goes out in pieces, because Vercel refuses a single reply over 4.5 MB. */
export function download(content: string, name: string, type: string): Response {
  const bytes = new TextEncoder().encode(content);
  let at = 0;
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (at >= bytes.length) return controller.close();
      controller.enqueue(bytes.subarray(at, at + CHUNK));
      at += CHUNK;
    },
  });
  return new Response(body, {
    headers: { "Content-Type": `${type}; charset=utf-8`, "Content-Disposition": `attachment; filename="${name}"`, "Cache-Control": "no-store" },
  });
}
