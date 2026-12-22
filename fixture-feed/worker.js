const DEFAULT_COMPETITIONS = ["PL", "PD", "BL1", "SA", "FL1", "MLS", "CL", "EL", "ECL"];
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Cache-Control": "public, max-age=900"
};

function utcDate(date) { return date.toISOString().slice(0, 10); }
function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), { status, headers: { ...CORS, "Content-Type": "application/json; charset=utf-8", ...headers } });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
    if (request.method !== "GET" || url.pathname !== "/fixtures") return json({ error: "Use GET /fixtures" }, 404);
    if (!env.FOOTBALL_DATA_TOKEN) return json({ error: "Missing FOOTBALL_DATA_TOKEN Worker secret" }, 503);

    const cacheKey = new Request(url.origin + "/fixtures-cache-v1", request);
    const cache = caches.default;
    const cached = await cache.match(cacheKey);
    if (cached) return cached;

    const codes = String(env.FOOTBALL_DATA_COMPETITIONS || DEFAULT_COMPETITIONS.join(","))
      .split(",").map(x => x.trim().toUpperCase()).filter(Boolean).slice(0, 15);
    const from = new Date(); from.setUTCDate(from.getUTCDate() - 1);
    const to = new Date(); to.setUTCDate(to.getUTCDate() + 210);
    const dateFrom = utcDate(from), dateTo = utcDate(to);

    const results = await Promise.all(codes.map(async code => {
      const endpoint = new URL(`https://api.football-data.org/v4/competitions/${encodeURIComponent(code)}/matches`);
      endpoint.searchParams.set("dateFrom", dateFrom);
      endpoint.searchParams.set("dateTo", dateTo);
      try {
        const response = await fetch(endpoint, { headers: { "X-Auth-Token": env.FOOTBALL_DATA_TOKEN } });
        if (!response.ok) return { code, error: response.status };
        const data = await response.json();
        return { code, matches: Array.isArray(data.matches) ? data.matches : [] };
      } catch (error) {
        return { code, error: "network" };
      }
    }));

    const successful = results.filter(r => Array.isArray(r.matches));
    if (!successful.length) return json({ error: "No competitions were available. Check the API token and the selected competition codes.", details: results.map(r => ({ code: r.code, error: r.error })) }, 502);

    const fixtures = successful.flatMap(({ matches }) => matches.map(match => {
      const finished = ["FINISHED", "AET", "PEN"].includes(match.status);
      const score = match.score && match.score.fullTime ? match.score.fullTime : {};
      return {
        id: `fd-${match.id}`,
        league: match.competition?.name || "Other leagues",
        leagueCode: match.competition?.code || "",
        home: match.homeTeam?.name || "",
        away: match.awayTeam?.name || "",
        ko: Date.parse(match.utcDate),
        md: match.matchday ? `Matchday ${match.matchday}` : (match.stage || null),
        g: match.group || null,
        r: match.stage || null,
        status: match.status || "SCHEDULED",
        hs: finished ? score.home : null,
        as: finished ? score.away : null
      };
    })).filter(f => f.home && f.away && Number.isFinite(f.ko));

    const response = json({
      provider: "football-data.org",
      updatedAt: new Date().toISOString(),
      dateFrom,
      dateTo,
      requestedCompetitions: codes,
      unavailableCompetitions: results.filter(r => !Array.isArray(r.matches)).map(r => ({ code: r.code, error: r.error })),
      fixtures
    });
    ctx.waitUntil(cache.put(cacheKey, response.clone()));
    return response;
  }
};
