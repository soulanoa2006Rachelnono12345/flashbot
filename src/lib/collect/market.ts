import "server-only";
import { fetchJson } from "./http";
import { CRYPTO_WATCHLIST, MARKET_WATCHLIST } from "../sources";

export type Quote = {
  symbol: string;
  name: string;
  group: "indices" | "actions" | "matieres" | "devises" | "crypto";
  region?: string;
  price: number;
  currency: string;
  changePct: number | null; // vs previous close (markets) or 24 h (crypto)
  at: string; // ISO time of the price
  source: "Yahoo Finance" | "CoinGecko";
};

const UA = { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36" };

type Chart = {
  chart: {
    result?: { meta: { regularMarketPrice?: number; chartPreviousClose?: number; previousClose?: number; regularMarketTime?: number; currency?: string } }[];
    error?: { description?: string } | null;
  };
};

/** Last price and change vs previous close, from Yahoo Finance's public chart endpoint. */
async function yahooQuote(symbol: string): Promise<{ price: number; prev: number | null; at: string; currency: string }> {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=1d&interval=15m`;
  const r = await fetchJson<Chart>(url, { headers: UA, timeoutMs: 8000 });
  const meta = r.chart.result?.[0]?.meta;
  if (!meta?.regularMarketPrice) throw new Error(r.chart.error?.description ?? `Pas de cours pour ${symbol}`);
  return {
    price: meta.regularMarketPrice,
    prev: meta.chartPreviousClose ?? meta.previousClose ?? null,
    at: new Date((meta.regularMarketTime ?? Date.now() / 1000) * 1000).toISOString(),
    currency: meta.currency ?? "",
  };
}

export async function marketQuotes(): Promise<{ quotes: Quote[]; failed: string[] }> {
  const results = await Promise.allSettled(MARKET_WATCHLIST.map((m) => yahooQuote(m.symbol)));
  const quotes: Quote[] = [];
  const failed: string[] = [];
  results.forEach((r, i) => {
    const m = MARKET_WATCHLIST[i];
    if (r.status === "rejected") return void failed.push(m.name);
    const { price, prev, at, currency } = r.value;
    quotes.push({
      symbol: m.symbol, name: m.name, group: m.group, region: m.region, price, currency, at, source: "Yahoo Finance",
      changePct: prev ? ((price - prev) / prev) * 100 : null,
    });
  });
  if (quotes.length === 0) throw new Error(`Yahoo Finance ne répond pas (${failed.length} cours en échec)`);
  return { quotes, failed };
}

export async function cryptoQuotes(): Promise<Quote[]> {
  type R = { id: string; current_price: number; price_change_percentage_24h: number | null; last_updated: string }[];
  const ids = CRYPTO_WATCHLIST.map((c) => c.id).join(",");
  const r = await fetchJson<R>(`https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=${ids}&price_change_percentage=24h`, { headers: UA, timeoutMs: 8000 });
  return CRYPTO_WATCHLIST.flatMap((c) => {
    const x = r.find((y) => y.id === c.id);
    if (!x) return [];
    return [{
      symbol: c.symbol, name: c.name, group: "crypto" as const, price: x.current_price, currency: "USD",
      changePct: x.price_change_percentage_24h, at: x.last_updated, source: "CoinGecko" as const,
    }];
  });
}
