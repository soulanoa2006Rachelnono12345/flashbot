import "server-only";

const UA = "Mozilla/5.0 (compatible; FlashbotReader/1.0; personal news reader)";

export async function fetchText(url: string, opts: { timeoutMs?: number; headers?: Record<string, string> } = {}): Promise<string> {
  const res = await fetch(url, {
    headers: { "User-Agent": UA, Accept: "application/rss+xml, application/xml, text/xml, application/json, text/html;q=0.8, */*;q=0.5", ...opts.headers },
    signal: AbortSignal.timeout(opts.timeoutMs ?? 10000),
    redirect: "follow",
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

export async function fetchJson<T>(url: string, opts: { timeoutMs?: number; headers?: Record<string, string> } = {}): Promise<T> {
  return JSON.parse(await fetchText(url, opts)) as T;
}

export function errorMessage(e: unknown): string {
  if (e instanceof Error) {
    if (e.name === "TimeoutError" || e.name === "AbortError") return "Délai dépassé";
    return e.message.slice(0, 200);
  }
  return String(e).slice(0, 200);
}
