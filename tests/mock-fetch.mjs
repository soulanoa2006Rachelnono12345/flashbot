// TEST HARNESS ONLY — never loaded in production.
// Preload with: NODE_OPTIONS="--import ./tests/mock-fetch.mjs"
// Serves synthetic RSS feeds (clearly fake "[TEST]" stories) and simulated Claude
// responses so the whole pipeline can run without internet access.
const realFetch = globalThis.fetch;
const now = Date.now();
const iso = (h) => new Date(now - h * 3600e3).toUTCString();

const STORIES = {
  A: { fr: "[TEST] Le gouvernement annonce une réforme des retraites complémentaires", en: "[TEST] French government announces pension reform overhaul" },
  B: { fr: "[TEST] La BCE baisse ses taux directeurs de 0,25 point", en: "[TEST] ECB cuts key interest rates by 0.25 points" },
  C: { fr: "[TEST] Une IA open source dépasse les modèles propriétaires sur un benchmark", en: "[TEST] Open source AI beats proprietary models on benchmark" },
  D: { fr: "[TEST] Polémique après les propos d'un influenceur sur les impôts", en: "" },
  E: { fr: "[TEST] Un village vend ses maisons à un euro pour attirer des habitants", en: "" },
  F: { fr: "[TEST] Un incendie ravage un entrepôt près de Lyon, deux pompiers blessés", en: "" },
  G: { fr: "[TEST] Sommet de l'OTAN : les alliés s'accordent sur de nouvelles sanctions contre la Russie", en: "[TEST] NATO summit: allies agree new sanctions on Russia" },
  H: { fr: "[TEST] Nvidia chute de 4 % à Wall Street après des résultats décevants", en: "[TEST] Nvidia shares fall 4% on Wall Street after disappointing results" },
  I: { fr: "[TEST] Le bitcoin repasse au-dessus de 100 000 dollars", en: "" },
};
const COVER = {
  lemonde: ["A", "B", "D", "G"], franceinfo: ["A", "C", "E", "F"], lesechos: ["B", "A", "H"], bfmbusiness: ["B", "D", "H", "I"],
  "bbc-world": ["A", "G"], "bbc-business": ["B", "H"], guardian: ["C", "G"], numerama: ["C"], "20minutes": ["E", "D", "F"], france24: ["A", "G"],
};
function rss(sourceId, items) {
  return `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/"><channel><title>${sourceId}</title>${items
    .map(
      (it, i) => `<item><title><![CDATA[${it.title}]]></title><link>https://example.test/${sourceId}/${i}</link>
<description><![CDATA[<p>${it.desc} &eacute;l&eacute;ments d&#233;taill&eacute;s.</p>]]></description><pubDate>${iso(i + 1)}</pubDate>
${i === 0 ? `<media:content url="https://picsum.photos/seed/${sourceId}/800/450" medium="image" width="800"/>` : ""}</item>`,
    )
    .join("")}</channel></rss>`;
}
function feedFor(url) {
  const u = new URL(url);
  const map = {
    "www.lemonde.fr": "lemonde", "www.francetvinfo.fr": "franceinfo", "syndication.lesechos.fr": "lesechos", "www.bfmtv.com": u.pathname.includes("economie") ? "bfmbusiness" : "bfmtv",
    "feeds.bbci.co.uk": u.pathname.includes("business") ? "bbc-business" : "bbc-world", "www.theguardian.com": "guardian", "www.numerama.com": "numerama",
    "www.20minutes.fr": "20minutes", "www.france24.com": "france24",
  };
  const id = map[u.hostname];
  if (u.hostname === "news.google.com") {
    const items = ["A", "B", "C"].map((k) => ({ title: `${STORIES[k].fr} - Ouest-France`, desc: STORIES[k].fr }));
    return rss("gnews", items).replace(/<\/item>/g, '<source url="https://www.ouest-france.fr">Ouest-France</source></item>');
  }
  if (!id || !COVER[id]) return null; // → simulated failure
  const en = id.startsWith("bbc") || id === "guardian";
  return rss(id, COVER[id].map((k) => ({ title: en ? STORIES[k].en : STORIES[k].fr, desc: `Résumé de test pour l'histoire ${k}.` })));
}

function claude(body) {
  const sys = String(body.system ?? "");
  const user = JSON.stringify(body.messages);
  let out;
  const content = [];
  if (sys.includes("rédacteur en chef")) {
    const ids = [...user.matchAll(/\\"id\\":(\d+)/g)].map((m) => Number(m[1]));
    out = { items: ids.slice(0, 5).map((id, i) => ({
      cluster_ids: [id], title: `[TEST] Sujet sélectionné n°${i + 1}`, category: ["politique", "économie", "tech & IA", "polémique", "insolite"][i],
      summary: "Résumé simulé (test).", facts: ["Fait simulé 1", "Fait simulé 2"], claims: [{ who: "Un ministre (test)", what: "Déclaration simulée" }],
      analysis: "Analyse simulée.", status: i === 3 ? "non confirmé" : "confirmé", why_video: "Raison simulée.", angle: "Angle simulé.",
      virality: ["élevé", "moyen", "élevé", "moyen", "faible"][i], virality_reason: "Justification simulée.", priority: i === 0 })) };
  } else if (sys.includes("analyste tendances")) {
    content.push({ type: "server_tool_use", id: "srvtoolu_1", name: "web_search", input: { query: "tendance TikTok" } });
    content.push({ type: "web_search_tool_result", tool_use_id: "srvtoolu_1", content: [{ type: "web_search_result", url: "https://media.test/article-tendance", title: "Article de test sur une tendance", page_age: "2 days ago", encrypted_content: "x" }] });
    out = { trends: [1, 2, 3, 4, 5].map((n) => ({
      name: `[TEST] Tendance ${n}`, description: "Description simulée.", platform: n % 2 ? "TikTok" : "Instagram", why_now: "Simulé.",
      format_example: "Format simulé.", adaptation: "Adaptation simulée.",
      example_url: n === 1 ? "https://media.test/article-tendance" : "https://invente.test/hallucination",
      evidence: n === 5 ? ["https://invente.test/x"] : ["S1", "https://media.test/article-tendance"], freshness: "vérifiée", evolution: n === 1 ? "+200 % (test)" : "" })) };
  } else if (sys.includes("accroches")) {
    out = { hooks: ["curiosité", "chiffre", "question", "opposition", "suspense"].map((t, i) => ({ text: `[TEST] Accroche simulée ${i + 1} (${body.messages[0].content.match(/Ton demandé : (\S+)/)?.[1]})`, technique: t, news_index: i })) };
  } else {
    out = { angle: "Angle test", summary: "Résumé test", key_points: ["Point 1", "Point 2", "Point 3", "Point 4"], question: "Question test ?", conclusion: "Conclusion test", hook: "Hook test", script: "Ligne 1\nLigne 2", to_verify: ["Vérifier X"] };
  }
  content.push({ type: "text", text: JSON.stringify(out) });
  return { id: "msg_test", type: "message", role: "assistant", model: body.model, content, stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10 } };
}

globalThis.fetch = async (input, init) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  const host = new URL(url).hostname;
  if (host === "api.anthropic.com") {
    const body = JSON.parse(init?.body ?? (await input.text()));
    globalThis.__claudeCalls = (globalThis.__claudeCalls ?? 0) + 1;
    return new Response(JSON.stringify(claude(body)), { status: 200, headers: { "content-type": "application/json", "request-id": "req_test" } });
  }
  if (host === "trends.google.com") {
    return new Response(`<?xml version="1.0"?><rss xmlns:ht="https://trends.google.com/trending/rss"><channel><item><title>[TEST] recherche tendance</title><ht:approx_traffic>200 k+</ht:approx_traffic><pubDate>${iso(2)}</pubDate><ht:news_item><ht:news_item_title>Titre test</ht:news_item_title><ht:news_item_url>https://example.test/gt</ht:news_item_url></ht:news_item></item></channel></rss>`);
  }
  if (host === "wikimedia.org") {
    return new Response(JSON.stringify({ items: [{ articles: [{ article: "Accueil", views: 9, rank: 1 }, { article: "Page_de_test", views: 123456, rank: 2 }] }] }));
  }
  if (host === "www.reddit.com") return new Response("blocked", { status: 403 });
  if (host === "query1.finance.yahoo.com") {
    const sym = decodeURIComponent(new URL(url).pathname.split("/").pop());
    const base = 100 + sym.length * 37;
    const change = ((sym.charCodeAt(1) % 9) - 4) / 100;
    return new Response(JSON.stringify({ chart: { result: [{ meta: { regularMarketPrice: base * (1 + change), chartPreviousClose: base, regularMarketTime: Math.floor(now / 1000) - 600, currency: "USD" } }], error: null } }));
  }
  if (host === "api.coingecko.com") {
    return new Response(JSON.stringify([
      { id: "bitcoin", current_price: 101234, price_change_percentage_24h: 2.41, last_updated: new Date(now).toISOString() },
      { id: "ethereum", current_price: 3890.5, price_change_percentage_24h: -1.12, last_updated: new Date(now).toISOString() },
      { id: "solana", current_price: 212.3, price_change_percentage_24h: 5.6, last_updated: new Date(now).toISOString() },
    ]));
  }
  if (host.endsWith("example.test") || host.endsWith("picsum.photos") || host === "www.ft.com" || host === "www.lefigaro.fr" || host === "www.theverge.com") {
    return new Response("not found", { status: 404 });
  }
  const feed = feedFor(url);
  if (feed !== null && (url.includes("rss") || url.includes("feed") || url.includes("titres") || url.includes("une.xml") || host === "news.google.com")) {
    return new Response(feed, { headers: { "content-type": "application/rss+xml" } });
  }
  return realFetch(input, init);
};
console.log("[mock-fetch] test network mocks active");
