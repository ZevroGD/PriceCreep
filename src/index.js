import { PLANS } from "./plans.js";

const price = plan => plan.history.at(-1)[1];

// Looks for the known price shortly after the plan's name. It never edits a price:
// a miss is only reported, because page layouts change more often than prices.
export function judge(text, plan) {
  const name = plan.name.startsWith("Pro ") ? "Pro" : plan.name;
  const spots = [...text.matchAll(new RegExp("\\b" + name + "\\b", "g"))];
  const seen = spots.flatMap(m => [...text.slice(m.index, m.index + 300).matchAll(/\$\s?(\d+(?:\.\d\d)?)/g)].map(x => +x[1]));
  if (!seen.length) return { state: "unreadable" };
  return { state: seen.includes(price(plan)) ? "confirmed" : "differs", seen: [...new Set(seen)].slice(0, 5) };
}

async function read(url) {
  try {
    const r = await fetch(url, { headers: { "user-agent": "pricecreep (daily price check)", "accept-language": "en-US" }, signal: AbortSignal.timeout(10000) });
    if (!r.ok) return "";
    return (await r.text()).replace(/<(script|style)[\s\S]*?<\/\1>/g, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  } catch { return ""; }
}

const TABLE = "CREATE TABLE IF NOT EXISTS snapshots (day TEXT, plan TEXT, price REAL, state TEXT, seen TEXT, PRIMARY KEY (day, plan))";

async function check(env) {
  await env.DB.prepare(TABLE).run();
  const day = new Date().toISOString().slice(0, 10), pages = {}, rows = [];
  await Promise.all([...new Set(PLANS.map(p => p.url))].map(async u => { pages[u] = await read(u); }));
  for (const plan of PLANS) {
    const r = judge(pages[plan.url], plan);
    rows.push(env.DB.prepare("INSERT OR REPLACE INTO snapshots VALUES (?,?,?,?,?)")
      .bind(day, plan.id, price(plan), r.state, JSON.stringify(r.seen || [])));
  }
  await env.DB.batch(rows);
}

export default {
  async fetch(req, env, ctx) {
    if (new URL(req.url).pathname !== "/api/prices") return env.ASSETS.fetch(req);
    await env.DB.prepare(TABLE).run();
    const { results } = await env.DB.prepare("SELECT * FROM snapshots ORDER BY day").all();
    if (!results.length) ctx.waitUntil(check(env));
    return Response.json(PLANS.map(p => {
      const mine = results.filter(r => r.plan === p.id), last = mine.at(-1);
      return { ...p, series: mine.map(r => [r.day, r.price, r.state === "confirmed"]), check: last ? { day: last.day, state: last.state, seen: JSON.parse(last.seen) } : null };
    }));
  },
  async scheduled(_, env) { await check(env); }
};
