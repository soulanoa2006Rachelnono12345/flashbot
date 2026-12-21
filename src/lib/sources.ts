// Every data source and editorial rule lives here. Add a feed = add one line.

// ───────────── Categories ─────────────

export const CATEGORIES = ["faits-divers", "finances", "politique-fr", "international"] as const;
export type Category = (typeof CATEGORIES)[number];

export type NewsSource = {
  id: string;
  name: string;
  url: string;
  lang: "fr" | "en";
  /** Google News aggregates: the real outlet comes from each item's <source>. */
  aggregator?: boolean;
  /** Weight in the "importance" score (reference outlets > aggregators). */
  weight?: number;
  /** Feed dedicated to one category. Without it, articles are classified by keywords. */
  category?: Category;
};

const gn = (q: string, lang: "fr" | "en" = "fr") =>
  lang === "fr"
    ? `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=fr&gl=FR&ceid=FR:fr`
    : `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=en-US&gl=US&ceid=US:en`;
const gnTopic = (topic: string) => `https://news.google.com/rss/headlines/section/topic/${topic}?hl=fr&gl=FR&ceid=FR:fr`;

export const NEWS_SOURCES: NewsSource[] = [
  // ── General feeds (classified by keywords) ──
  { id: "gn-une", name: "Google News · À la une", url: "https://news.google.com/rss?hl=fr&gl=FR&ceid=FR:fr", lang: "fr", aggregator: true },
  { id: "gn-afp", name: "AFP (via Google News)", url: gn("AFP when:1d"), lang: "fr", aggregator: true, weight: 1.3 },
  { id: "franceinfo", name: "Franceinfo", url: "https://www.francetvinfo.fr/titres.rss", lang: "fr", weight: 1.4 },
  { id: "lemonde", name: "Le Monde", url: "https://www.lemonde.fr/rss/une.xml", lang: "fr", weight: 1.5 },
  { id: "bfmtv", name: "BFMTV", url: "https://www.bfmtv.com/rss/news-24-7/", lang: "fr", weight: 1.1 },
  { id: "lefigaro", name: "Le Figaro", url: "https://www.lefigaro.fr/rss/figaro_actualites.xml", lang: "fr", weight: 1.3 },
  { id: "20minutes", name: "20 Minutes", url: "https://www.20minutes.fr/feeds/rss-une.xml", lang: "fr", weight: 1.0 },

  // ── Faits divers ──
  { id: "gn-faitsdivers", name: "Google News · Faits divers", url: gn("faits divers when:1d"), lang: "fr", aggregator: true, category: "faits-divers" },
  { id: "gn-justice", name: "Google News · Justice & enquêtes", url: gn("(procès OR enquête OR gendarmerie OR \"garde à vue\" OR accident) when:1d"), lang: "fr", aggregator: true, category: "faits-divers" },
  { id: "franceinfo-fd", name: "Franceinfo · Faits divers", url: "https://www.francetvinfo.fr/faits-divers.rss", lang: "fr", weight: 1.3, category: "faits-divers" },
  { id: "20minutes-fd", name: "20 Minutes · Faits divers", url: "https://www.20minutes.fr/feeds/rss-faits_divers.xml", lang: "fr", weight: 1.0, category: "faits-divers" },

  // ── Finances ──
  { id: "gn-eco", name: "Google News · Économie", url: gnTopic("BUSINESS"), lang: "fr", aggregator: true, category: "finances" },
  { id: "gn-bourse", name: "Google News · Marchés", url: gn("(Bourse OR \"CAC 40\" OR \"Wall Street\" OR Nasdaq OR \"banque centrale\") when:1d"), lang: "fr", aggregator: true, category: "finances" },
  { id: "gn-crypto", name: "Google News · Crypto", url: gn("(bitcoin OR ethereum OR cryptomonnaie) when:1d"), lang: "fr", aggregator: true, category: "finances" },
  { id: "gn-players", name: "Google News · Acteurs (Trump, Nvidia, OpenAI, Musk)", url: gn("(Nvidia OR OpenAI OR \"Elon Musk\" OR Tesla OR \"droits de douane\") when:1d"), lang: "fr", aggregator: true, category: "finances" },
  { id: "gn-reuters-biz", name: "Reuters Business (via Google News)", url: gn("site:reuters.com markets OR business when:1d", "en"), lang: "en", aggregator: true, weight: 1.4, category: "finances" },
  { id: "bfmbusiness", name: "BFM Business", url: "https://www.bfmtv.com/rss/economie/", lang: "fr", weight: 1.2, category: "finances" },
  { id: "lesechos", name: "Les Échos", url: "https://syndication.lesechos.fr/rss/rss_une.xml", lang: "fr", weight: 1.4, category: "finances" },
  { id: "bbc-business", name: "BBC Business", url: "https://feeds.bbci.co.uk/news/business/rss.xml", lang: "en", weight: 1.2, category: "finances" },
  { id: "ft", name: "Financial Times", url: "https://www.ft.com/rss/home/international", lang: "en", weight: 1.4, category: "finances" },
  { id: "coindesk", name: "CoinDesk", url: "https://www.coindesk.com/arc/outboundfeeds/rss/", lang: "en", weight: 1.1, category: "finances" },
  { id: "cointelegraph-fr", name: "Cointelegraph FR", url: "https://fr.cointelegraph.com/rss", lang: "fr", weight: 1.0, category: "finances" },

  // ── Politique française ──
  { id: "gn-politique", name: "Google News · Politique française", url: gn("(gouvernement OR \"Assemblée nationale\" OR Sénat OR Élysée OR Matignon) when:1d"), lang: "fr", aggregator: true, category: "politique-fr" },
  { id: "franceinfo-pol", name: "Franceinfo · Politique", url: "https://www.francetvinfo.fr/politique.rss", lang: "fr", weight: 1.4, category: "politique-fr" },
  { id: "lemonde-pol", name: "Le Monde · Politique", url: "https://www.lemonde.fr/politique/rss_full.xml", lang: "fr", weight: 1.5, category: "politique-fr" },
  { id: "lefigaro-pol", name: "Le Figaro · Politique", url: "https://www.lefigaro.fr/rss/figaro_politique.xml", lang: "fr", weight: 1.3, category: "politique-fr" },

  // ── Politique internationale ──
  { id: "gn-monde", name: "Google News · Monde", url: gnTopic("WORLD"), lang: "fr", aggregator: true, category: "international" },
  { id: "gn-reuters-world", name: "Reuters World (via Google News)", url: gn("site:reuters.com world when:1d", "en"), lang: "en", aggregator: true, weight: 1.4, category: "international" },
  { id: "lemonde-intl", name: "Le Monde · International", url: "https://www.lemonde.fr/international/rss_full.xml", lang: "fr", weight: 1.5, category: "international" },
  { id: "franceinfo-monde", name: "Franceinfo · Monde", url: "https://www.francetvinfo.fr/monde.rss", lang: "fr", weight: 1.3, category: "international" },
  { id: "france24", name: "France 24", url: "https://www.france24.com/fr/rss", lang: "fr", weight: 1.2, category: "international" },
  { id: "bbc-world", name: "BBC News", url: "https://feeds.bbci.co.uk/news/world/rss.xml", lang: "en", weight: 1.4, category: "international" },
  { id: "guardian", name: "The Guardian", url: "https://www.theguardian.com/world/rss", lang: "en", weight: 1.3, category: "international" },
];

// ───────────── Editorial rules ─────────────
// Matched on lowercase text without accents (see normalizeForMatch).

export function normalizeForMatch(text: string): string {
  return text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

/** Topics never shown. */
export const EXCLUDED_TOPICS =
  /\b(israel\w*|gaza\w*|palestin\w*|hamas|hezbollah|netanyah\w*|cisjordanie|west bank|tel[- ]aviv|jerusalem|tsahal|idf|knesset|eisenkot|lapid|gantz|sionis\w*|antisionis\w*)\b/;
export const isExcluded = (text: string) => EXCLUDED_TOPICS.test(normalizeForMatch(text));

/** Out of scope for the four categories (sport, entertainment, lifestyle…). */
export const OFF_TOPIC =
  /\b(ligue ?1|ligue des champions|champions league|premier league|mercato|psg|om|ol|ballon d.or|match|matchs|entraineur|selectionneur|tennis|rugby|top 14|handball|basket|nba|nfl|f1|formule 1|moto ?gp|cyclisme|biathlon|ski alpin|jo|jeux olympiques|euro feminin|coupe du monde|athletisme|natation|judo|boxe|ufc|horoscope|recette|meteo|programme tv|netflix|cinema|film|album|concert|chanteu\w*|chanson\w*|musique|musicien\w*|rappeur|crooner|pop|rock|icone|artiste|acteur|actrice|people|festival|exposition|musee|serie televisee|series? tele|voyage de noces|destination|tourisme|star academy|telerealite|loto|euromillions|jeu concours|bons plans|soldes|black friday|promo\w*)\b/;

/** Keyword evidence for each category: [regex, points]. Highest total wins. */
export const CATEGORY_RULES: Record<Category, [RegExp, number][]> = {
  "faits-divers": [
    [/\b(faits? divers|meurtre|homicide|assassin\w*|tue\w*|poignard\w*|agress\w*|viol\w*|braquage|cambriol\w*|vol a|enlev\w*|sequestr\w*|disparition|disparu\w*|cadavre|corps sans vie|fusillade|balle|arme blanche)\b/, 3],
    [/\b(police|policiers?|gendarm\w*|garde a vue|interpell\w*|mis en examen|ecroue\w*|enquete|parquet|procureur|proces|tribunal|cour d.assises|condamne\w*|prison|juge\w*|suspect\w*|plainte)\b/, 2],
    [/\b(accident|collision|incendie|explosion|effondrement|noyade|chute|crash|deraill\w*|intoxication|inondation\w*|tempete|seisme|pompiers|secours|blesse\w*|victimes?|drame)\b/, 2],
  ],
  finances: [
    [/\b(bourse|cac ?40|wall street|nasdaq|dow jones|s&p|sp ?500|stoxx|dax|nikkei|hang seng|indice\w*|actions?|actionnaires?|marches? financiers|obligat\w*|taux d.interet|rendement)\b/, 3],
    [/\b(bitcoin|ethereum|ether|crypto\w*|stablecoin\w*|blockchain|binance|coinbase|solana|xrp)\b/, 3],
    [/\b(bce|fed|reserve federale|banque centrale|banque de france|inflation|recession|croissance|pib|chomage|dette publique|deficit|budget|impots?|fiscal\w*|taxe\w*|droits de douane|tarifs douaniers|guerre commerciale|sanctions economiques)\b/, 2],
    [/\b(nvidia|openai|tesla|apple|microsoft|alphabet|google|amazon|meta|lvmh|totalenergies|airbus|stellantis|renault|bnp|societe generale|axa|kering|hermes|sanofi|elon musk|bezos|zuckerberg|altman|jensen huang|arnault)\b/, 2],
    [/\b(resultats? (trimestriels?|annuels?)|chiffre d.affaires|benefice\w*|perte\w* nette|levee de fonds|introduction en bourse|ipo|rachat|fusion|acquisition|faillite|redressement judiciaire|licenciement\w*|plan social|valorisation|milliards?|petrole|brent|baril|dollar|devise\w*)\b/, 1],
    [/\b(economy|markets?|stocks?|shares|investors?|earnings|revenue|profit|tariffs?|trade war|interest rates?|bonds?)\b/, 2],
  ],
  "politique-fr": [
    [/\b(gouvernement|premier ministre|ministre|ministere|elysee|matignon|macron|assemblee nationale|senat|deputes?|senateurs?|motion de censure|49[.,]3|projet de loi|proposition de loi|amendement\w*|reforme|remaniement)\b/, 3],
    [/\b(lfi|france insoumise|insoumis|rassemblement national|rn|parti socialiste|ps|les republicains|lr|renaissance|modem|horizons|ecologistes?|eelv|melenchon|bardella|le pen|retailleau|attal|edouard philippe|hollande|wauquiez|lecornu|bayrou|tondelier|faure|ciotti|zemmour)\b/, 3],
    [/\b(presidentielle|legislatives|municipales|europeennes|election\w*|scrutin|sondage\w*|campagne electorale|prefet|maire|conseil constitutionnel|conseil d.etat)\b/, 2],
  ],
  international: [
    [/\b(diplomat\w*|ambassad\w*|sommet|onu|nations unies|otan|nato|union europeenne|commission europeenne|bruxelles|g7|g20|traite|accord de paix|cessez-le-feu|sanctions?|embargo)\b/, 3],
    [/\b(guerre|conflit|offensive|frappes?|missiles?|armee|militaires?|troupes|invasion|front|coup d.etat|rebelles|terroris\w*)\b/, 2],
    [/\b(etats-unis|americain\w*|washington|maison blanche|trump|biden|chine|chinois\w*|pekin|xi jinping|russie|russe\w*|moscou|poutine|ukraine|ukrainien\w*|kiev|zelensky|iran|inde|japon|coree|bresil|turquie|allemagne|royaume-uni|londres|berlin|merz|starmer|syrie|liban|venezuela|taiwan|afrique|europe)\b/, 1],
    [/\b(president \w+|premier ministre (britannique|japonais|indien|canadien|italien|espagnol)|chancelier|election presidentielle (americaine|aux etats-unis))\b/, 1],
  ],
};

/** Words that make a story urgent when it is also fresh and widely covered. */
export const URGENT_WORDS =
  /\b(urgent|alerte|breaking|derniere minute|attentat|attaque|explosion|seisme|tsunami|evacu\w*|demission|mort de|deces de|krach|effondrement|chute brutale|envolee|coup d.etat|declare la guerre|etat d.urgence)\b/;

// ───────────── Markets ─────────────

export type MarketSymbol = {
  symbol: string; // Yahoo Finance symbol
  name: string;
  group: "indices" | "actions" | "matieres" | "devises";
  region?: "europe" | "usa" | "asie";
  /** Keywords (normalised) that link a news item to this quote. */
  match?: RegExp;
};

export const MARKET_WATCHLIST: MarketSymbol[] = [
  { symbol: "^FCHI", name: "CAC 40", group: "indices", region: "europe", match: /\bcac ?40\b|bourse de paris/ },
  { symbol: "^STOXX50E", name: "Euro Stoxx 50", group: "indices", region: "europe", match: /stoxx/ },
  { symbol: "^GDAXI", name: "DAX", group: "indices", region: "europe", match: /\bdax\b/ },
  { symbol: "^GSPC", name: "S&P 500", group: "indices", region: "usa", match: /s&p|sp ?500|wall street/ },
  { symbol: "^IXIC", name: "Nasdaq", group: "indices", region: "usa", match: /nasdaq/ },
  { symbol: "^DJI", name: "Dow Jones", group: "indices", region: "usa", match: /dow jones/ },
  { symbol: "^N225", name: "Nikkei 225", group: "indices", region: "asie", match: /nikkei|bourse de tokyo/ },
  { symbol: "^HSI", name: "Hang Seng", group: "indices", region: "asie", match: /hang seng|bourse de hong kong/ },
  { symbol: "NVDA", name: "Nvidia", group: "actions", region: "usa", match: /nvidia/ },
  { symbol: "TSLA", name: "Tesla", group: "actions", region: "usa", match: /tesla/ },
  { symbol: "AAPL", name: "Apple", group: "actions", region: "usa", match: /\bapple\b/ },
  { symbol: "MSFT", name: "Microsoft", group: "actions", region: "usa", match: /microsoft/ },
  { symbol: "GOOGL", name: "Alphabet", group: "actions", region: "usa", match: /alphabet|\bgoogle\b/ },
  { symbol: "AMZN", name: "Amazon", group: "actions", region: "usa", match: /amazon/ },
  { symbol: "META", name: "Meta", group: "actions", region: "usa", match: /\bmeta\b|facebook/ },
  { symbol: "MC.PA", name: "LVMH", group: "actions", region: "europe", match: /lvmh|arnault/ },
  { symbol: "TTE.PA", name: "TotalEnergies", group: "actions", region: "europe", match: /totalenergies/ },
  { symbol: "AIR.PA", name: "Airbus", group: "actions", region: "europe", match: /airbus/ },
  { symbol: "BZ=F", name: "Pétrole (Brent)", group: "matieres", match: /petrole|brent|baril/ },
  { symbol: "GC=F", name: "Or", group: "matieres", match: /cours de l.or|once d.or|\bl.or\b/ },
  { symbol: "EURUSD=X", name: "EUR/USD", group: "devises", match: /euro.dollar|eur\/usd/ },
];

export const CRYPTO_WATCHLIST: { id: string; symbol: string; name: string; match?: RegExp }[] = [
  { id: "bitcoin", symbol: "BTC", name: "Bitcoin", match: /bitcoin|\bbtc\b/ },
  { id: "ethereum", symbol: "ETH", name: "Ethereum", match: /ethereum|\bether\b|\beth\b/ },
  { id: "solana", symbol: "SOL", name: "Solana", match: /solana/ },
  { id: "ripple", symbol: "XRP", name: "XRP", match: /\bxrp\b|ripple/ },
  { id: "binancecoin", symbol: "BNB", name: "BNB", match: /\bbnb\b/ },
  { id: "dogecoin", symbol: "DOGE", name: "Dogecoin", match: /dogecoin/ },
];
