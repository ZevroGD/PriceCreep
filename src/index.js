import { DurableObject } from "cloudflare:workers";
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
    const r = await fetch(url, { headers: { "user-agent": "pricecreep (daily price check)", "accept-language": "en-US" }, signal: AbortSignal.timeout(15000) });
    if (!r.ok) return "";
    return (await r.text()).replace(/<(script|style)[\s\S]*?<\/\1>/g, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  } catch { return ""; }
}

export class PriceLog extends DurableObject {
  async check() {
    const pages = {};
    const checks = (await this.ctx.storage.get("checks")) || {};
    const day = new Date().toISOString().slice(0, 10);
    for (const plan of PLANS) {
      pages[plan.url] ??= await read(plan.url);
      const result = judge(pages[plan.url], plan);
      const old = checks[plan.id] || {};
      checks[plan.id] = { ...result, day, confirmed: result.state === "confirmed" ? day : old.confirmed };
    }
    await this.ctx.storage.put("checks", checks);
  }
  async checks() { return (await this.ctx.storage.get("checks")) || {}; }
}

const log = env => env.LOG.get(env.LOG.idFromName("main"));

export default {
  async fetch(req, env, ctx) {
    if (new URL(req.url).pathname !== "/api/prices") return env.ASSETS.fetch(req);
    const checks = await log(env).checks();
    if (!Object.keys(checks).length) ctx.waitUntil(log(env).check());
    return Response.json(PLANS.map(p => ({ ...p, check: checks[p.id] || null })));
  },
  async scheduled(_, env) { await log(env).check(); }
};
