// Share triggers: how close each share is to its buy level.
const API = "https://query1.finance.yahoo.com/v8/finance/chart/";
// Levels and fallback prices from 22-23 Dec 2026.
const SHARES = [
  { id: "HACK.AX", name: "HACK", cur: "A$", saved: 22.98, buy: 21.8, review: 19.3 },
  { id: "NVDA", name: "NVDA", cur: "US$", saved: 134.93, buy: 123, breakout: 141, review: 118 },
  { id: "ANT", name: "ANT", cur: "US$", saved: 137.85, buy: 118, review: 83 },
  { id: "BUGG.AX", name: "BUGG", cur: "A$", saved: 21.81, watch: true },
];
const M = Modifier;
const K = { ground: ColorProvider("#FFBFDC", "#3E162B"), ink: ColorProvider("#331123", "#FFECF4"), soft: ColorProvider("#66364E", "#CFB4C0"), box: ColorProvider("#FFA3CF", "#53223B"), paper: ColorProvider("#FFFFFF", "#EDEDED"), onMate: ColorProvider("#331123", "#3E162B") };
const edge = ctx => (ctx.width < 150 || ctx.height < 130 ? 16 : 20);
const say = (text, size, weight, color, m = M, more) => Text(String(text), m, { fontSize: size, fontWeight: weight, color, letterSpacing: 0, maxLines: 1, overflow: TextOverflow.Ellipsis, ...more });
const digits = (text, size) => CompositionLocalProvider(LocalLayoutDirection.provides(LayoutDirection.Ltr), Row(M.semantics({ contentDescription: String(text) }), { horizontalArrangement: Arrangement.spacedBy(3), verticalAlignment: Alignment.CenterVertically }, [...String(text)].map(c => (/\d/.test(c) ? Box(M.sizeIn({ minWidth: size * 0.9, minHeight: size * 1.4 }).background(K.paper, RoundedCornerShape(8)), { contentAlignment: Alignment.Center }, say(c, size, FontWeight.Bold, K.onMate)) : say(c, size, FontWeight.Bold, K.ink)))));

function read(s, price) {
  if (s.watch) return { flag: "Watch", gap: null, note: "not a buy" };
  if (price <= s.review) return { flag: "Review", gap: null, note: "below " + s.review };
  if (price <= s.buy) return { flag: "Buy", gap: 0, note: "at or under " + s.buy };
  if (s.breakout && price >= s.breakout) return { flag: "Check", gap: 0, note: "above " + s.breakout };
  const down = (price - s.buy) / price * 100, up = s.breakout ? (s.breakout - price) / price * 100 : Infinity;
  return up < down ? { flag: "Wait", gap: up, note: "rise to " + s.breakout } : { flag: "Wait", gap: down, note: "fall to " + s.buy };
}

widget = {
  initialState: { quotes: {}, at: null },
  refreshMinutes: 15,
  leftOut: { small: ["refresh"], wide: ["refresh"] },
  async load(ctx) {
    const found = await Promise.all(SHARES.map(async s => {
      const r = await fetch(API + s.id + "?range=1d&interval=1d");
      if (!r.ok) throw new Error("price " + r.status);
      const meta = (await r.json()).chart.result[0].meta;
      if (!(meta.regularMarketPrice > 0)) throw new Error("no price");
      return [s.id, meta.regularMarketPrice];
    }));
    ctx.state.quotes = Object.fromEntries(found);
    ctx.state.at = ctx.now;
  },
  actions: { async refresh(ctx) { await widget.load(ctx); } },
  render(ctx) {
    const W = ctx.width, H = ctx.height, E = edge(ctx), small = ctx.size === "small", wide = ctx.size === "wide", tight = W < 160;
    const rows = SHARES.map(s => { const price = ctx.state.quotes[s.id] ?? s.saved; return { ...s, price, ...read(s, price) }; });
    const near = rows.filter(r => r.gap !== null).sort((a, b) => a.gap - b.gap)[0];
    const stamp = ctx.state.at ? new Intl.DateTimeFormat(ctx.locale, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: ctx.timeZone }).format(new Date(ctx.state.at)) : "Saved prices, 23 Dec";
    const again = IconButton(M.size(20).requiredSize(32), { onClick: action("refresh") }, Icon("arrowClockwise", M.size(20), { tint: K.ink, bold: true, contentDescription: "Refresh" }));
    const hero = !near ? say("Review", 20, FontWeight.Bold, K.ink)
      : near.gap === 0 ? say(near.flag + " " + near.name, tight ? 17 : 28, FontWeight.Bold, K.ink, M, { maxLines: 2 })
        : digits(near.gap.toFixed(1) + "%", tight || wide ? 17 : 34);
    const why = !near ? "Check your shares" : near.gap === 0 ? near.note : near.name + " " + near.note;
    const title = button => Row(M.fillMaxWidth(), { verticalAlignment: Alignment.CenterVertically },
      say(tight ? "Nearest" : "Nearest trigger", 13, FontWeight.Normal, K.soft, M.weight(1)), button ? again : null);
    const answer = m => Column(m, { verticalArrangement: Arrangement.spacedBy(4) }, hero,
      say(why, 13, FontWeight.SemiBold, K.ink, M, { maxLines: 2 }),
      !small && H >= 160 ? say(stamp, 13, FontWeight.Normal, K.soft, M, { maxLines: 2 }) : null);
    const row = k => r => Column(M.fillMaxWidth().fillParentMaxHeight(1 / k).clickable(openUrl("https://finance.yahoo.com/quote/" + r.id)),
      { verticalArrangement: Arrangement.spacedBy(4) },
      Row(M.fillMaxWidth(), { horizontalArrangement: Arrangement.spacedBy(4) },
        say(r.name, 13, FontWeight.Bold, K.ink, M.weight(1)),
        say((tight ? "" : r.cur) + r.price.toFixed(2), 13, FontWeight.SemiBold, K.ink, M, { fontFeatureSettings: "tnum" })),
      say(r.flag + (r.gap ? " · " + r.gap.toFixed(1) + "%" : ""), 13, r.gap === 0 ? FontWeight.Bold : FontWeight.Normal, r.gap === 0 ? K.ink : K.soft));
    const list = (m, room, pitch) => {
      const k = Math.min(rows.length, Math.max(1, Math.floor(room / (pitch * Math.min(ctx.fontScale, 1.3)))));
      return LazyColumn(m, items(rows, { key: r => r.id }, row(k)));
    };
    // How close each share is to its level: a full bar is there, an empty one is 20% or more away.
    const lanes = () => Column(M.fillMaxWidth(), { verticalArrangement: Arrangement.spacedBy(8) }, rows.filter(r => r.gap !== null).map(r =>
      Row(M.fillMaxWidth().semantics({ contentDescription: r.name + ", " + r.gap.toFixed(1) + " percent from its level" }), { verticalAlignment: Alignment.CenterVertically, horizontalArrangement: Arrangement.spacedBy(8) },
        say(r.name, 13, FontWeight.Normal, K.soft, M.width(44)),
        LinearProgressIndicator(M.weight(1).height(10), { progress: Math.max(0.05, 1 - r.gap / 20), color: K.ink, trackColor: K.box }))));
    const root = child => Surface({ color: K.ground, contentColor: K.ink }, child);
    if (wide && H < 160) return root(Row(M.fillMaxSize().padding({ horizontal: E, vertical: 12 }), { horizontalArrangement: Arrangement.spacedBy(8), verticalAlignment: Alignment.CenterVertically },
      answer(M.weight(1)), list(M.weight(1).fillMaxHeight(), H - 24, 36)));
    const flag = r => r.flag + (r.gap ? " · " + r.gap.toFixed(1) + "%" : "");
    const link = r => openUrl("https://finance.yahoo.com/quote/" + r.id);
    const cell = r => Column(M.weight(1).height(36).clickable(link(r)), { verticalArrangement: Arrangement.spacedBy(2) },
      say(r.name + " " + r.price.toFixed(2), 13, FontWeight.SemiBold, K.ink),
      say(flag(r), 13, FontWeight.Normal, K.soft));
    if (wide) return root(Column(M.fillMaxSize().padding({ horizontal: E, top: E, bottom: 12 }),
      Row(M.fillMaxWidth(), { verticalAlignment: Alignment.CenterVertically, horizontalArrangement: Arrangement.spacedBy(8) }, hero,
        say(why, 13, FontWeight.SemiBold, K.ink, M.weight(1), { maxLines: 2 }), again),
      Spacer(M.weight(1)),
      Row(M.fillMaxWidth(), { horizontalArrangement: Arrangement.spacedBy(16) }, cell(rows[0]), cell(rows[1])),
      Spacer(M.height(8)),
      Row(M.fillMaxWidth(), { horizontalArrangement: Arrangement.spacedBy(16) }, cell(rows[2]), cell(rows[3]))));
    if (small) return root(Column(M.fillMaxSize().padding({ horizontal: E, top: E, bottom: 12 }), title(false), Spacer(M.height(4)), answer(M.fillMaxWidth()),
      Spacer(M.height(8)), list(M.weight(1).fillMaxWidth(), H - E - 104, 48)));
    const deep = H >= 440, showLanes = !deep && H >= 360;
    const levels = r => (r.watch ? "Compare" : "Buy " + r.buy + (tight ? "" : " · review " + r.review));
    const card = k => r => Column(M.fillMaxWidth().fillParentMaxHeight(1 / k).clickable(link(r)), { verticalArrangement: Arrangement.spacedBy(4) },
      Row(M.fillMaxWidth(), { horizontalArrangement: Arrangement.spacedBy(4) }, say(r.name, 13, FontWeight.Bold, K.ink, M.weight(1)),
        say((tight ? "" : r.cur) + r.price.toFixed(2), 13, FontWeight.SemiBold, K.ink, M, { fontFeatureSettings: "tnum" })),
      say(flag(r), 13, FontWeight.Normal, K.soft),
      say(levels(r), 13, FontWeight.Normal, K.soft),
      r.gap === null ? null : LinearProgressIndicator(M.fillMaxWidth().height(8), { progress: Math.max(0.05, 1 - r.gap / 20), color: K.ink, trackColor: K.box }));
    const room = H - E - (showLanes ? 200 : 130), pitch = ctx.size === "large" ? 44 : 52;
    const body = deep ? LazyColumn(M.weight(1).fillMaxWidth(), items(rows, { key: r => r.id }, card(Math.max(1, Math.min(4, Math.floor(room / (80 * Math.min(ctx.fontScale, 1.3))))))))
      : list(M.weight(1).fillMaxWidth(), room + (ctx.size === "large" ? 12 : 0), pitch);
    return root(Column(M.fillMaxSize().padding({ horizontal: E, top: E, bottom: 12 }), title(true), Spacer(M.height(4)), answer(M.fillMaxWidth()),
      Spacer(M.height(12)), showLanes ? lanes() : null, showLanes ? Spacer(M.height(12)) : null, body));
  },
};
