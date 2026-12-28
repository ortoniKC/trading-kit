export type Segment = "swing" | "intraday";

export interface HealthResponse {
  ok: boolean;
  kite_logged_in: boolean;
  kite_token_date: string | null;
  advisory_only: boolean;
  model: string;
}

export interface Claim {
  text: string;
  field: string;
  value: number | string;
}

export interface AnalyzeResponse {
  action: string;
  reason?: string;
  driving_rule?: string | null;
  stop?: number;
  blocks?: string[];
  bull?: { claims?: Claim[]; weakener?: string };
  bear?: { claims?: Claim[]; weakener?: string };
  judge?: { decisive_claims_verified?: boolean; veto?: boolean; veto_reason?: string };
  fired?: string[];
  preview?: boolean;
  arbiter?: {
    bull_edge?: number;
    bear_edge?: number;
    blocked_by?: string | null;
  };
}

export interface DiscoverRow {
  symbol: string;
  action: string;
  rule: string;
  bull_edge: number;
  bear_edge: number;
  edge: number;
}

export interface ScreenRow {
  symbol: string;
  last: number;
  change_pct: number;
  turnover_cr: number;
}

export interface SymbolRuleStat {
  symbol: string;
  rule_id: string;
  bt_wins: number;
  bt_trials: number;
}

export interface GlobalRule {
  id: string;
  segment: string;
  side: string;
  name: string;
  bt_wins: number;
  bt_trials: number;
  status: string;
}

export interface DecisionRow {
  id: number;
  segment: string;
  symbol: string;
  ts: string;
  price: number;
  action: string;
  driving_rule: string | null;
  horizon_end: string;
  evaluated: number;
  outcome_reason: string | null;
  raw_pct: number | null;
  net_pct: number | null;
  correct: number | null;
}

export interface LessonRow {
  id: number;
  decision_id: number;
  segment: string;
  failure_type: string;
  signature: string;
  lesson: string;
  status: string;
  ts: string;
}

export interface PaperTrade {
  id: number;
  symbol: string;
  segment: Segment;
  side: "bull" | "bear";
  qty: number;
  entry_price: number;
  stop_price: number | null;
  current_price: number;
  pnl_pct: number;
  status: "open" | "closed";
  driving_rule: string | null;
  opened_at: string;
  closed_at: string | null;
  exit_reason: string | null;
}

async function req<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  if (!res.ok) {
    const msg = await res.text();
    throw new Error(msg || `HTTP ${res.status}`);
  }
  return res.json();
}

export const api = {
  health: () => req<HealthResponse>("/api/health"),
  analyze: (body: { symbol: string; segment: Segment; preview: boolean; at_ist?: string }) =>
    req<AnalyzeResponse>("/api/analyze", { method: "POST", body: JSON.stringify(body) }),
  discover: (segment: Segment, limit = 15) =>
    req<{ segment: Segment; results: DiscoverRow[] }>("/api/discover", {
      method: "POST",
      body: JSON.stringify({ segment, limit }),
    }),
  screen: (mode: "active" | "movers") =>
    req<{ mode: string; rows: ScreenRow[] }>(`/api/screen?mode=${mode}`),
  backtest: (segment: Segment, symbol?: string) =>
    req<{ segment: Segment; results: Record<string, Record<string, { wins: number; trials: number }>> }>(
      "/api/backtest",
      { method: "POST", body: JSON.stringify({ segment, symbol: symbol || null }) }
    ),
  ruleStats: () => req<{ rules: GlobalRule[]; symbol_rules: SymbolRuleStat[] }>("/api/rule-stats"),
  watchlist: () => req<{ intraday: string[]; swing: string[]; universe: string[] }>("/api/watchlist"),
  saveWatchlist: (body: { intraday: string[]; swing: string[]; universe?: string[] }) =>
    req<{ intraday: string[]; swing: string[]; universe: string[] }>("/api/watchlist", {
      method: "PUT",
      body: JSON.stringify(body),
    }),
  decisions: () => req<{ decisions: DecisionRow[]; lessons: LessonRow[] }>("/api/decisions"),
  runReview: () => req<{ ok: boolean }>("/api/review", { method: "POST" }),
  paperTrades: () => req<{ trades: PaperTrade[] }>("/api/paper-trades"),
  openPaperTrade: (body: {
    symbol: string;
    segment: Segment;
    side: "bull" | "bear";
    qty: number;
    stop_price?: number | null;
    driving_rule?: string | null;
  }) => req<PaperTrade>("/api/paper-trades", { method: "POST", body: JSON.stringify(body) }),
  closePaperTrade: (id: number) =>
    req<PaperTrade>(`/api/paper-trades/${id}/close`, { method: "POST" }),
  updatePaperTradeQty: (id: number, qty: number) =>
    req<PaperTrade>(`/api/paper-trades/${id}`, { method: "PATCH", body: JSON.stringify({ qty }) }),
  deletePaperTrade: (id: number) =>
    req<{ ok: boolean }>(`/api/paper-trades/${id}`, { method: "DELETE" }),
};
