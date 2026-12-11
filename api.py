"""Local FastAPI backend exposing trading-kit engine, backtest, screener, and review."""
import datetime as dt
import json
import os
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

import backtest
import config
import engine
import review
import screener
import store
from kite_adapter import KiteAdapter

app = FastAPI(title="trading-kit API", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)


def _adapter() -> KiteAdapter:
    return KiteAdapter()


class AnalyzeReq(BaseModel):
    symbol: str
    segment: str = "swing"
    preview: bool = False
    at_ist: str | None = None


class BacktestReq(BaseModel):
    symbol: str | None = None
    segment: str = "swing"


class DiscoverReq(BaseModel):
    segment: str = "swing"
    limit: int = 15


class WatchlistReq(BaseModel):
    intraday: list[str]
    swing: list[str]
    universe: list[str] | None = None


@app.get("/api/health")
def health():
    today = dt.datetime.now(store.IST).date().isoformat()
    token_date = os.environ.get("KITE_TOKEN_DATE", "")
    return {
        "ok": True,
        "kite_logged_in": bool(os.environ.get("KITE_ACCESS_TOKEN")) and token_date == today,
        "kite_token_date": token_date or None,
        "advisory_only": True,
        "model": config.MODEL,
    }


@app.post("/api/analyze")
def analyze_endpoint(req: AnalyzeReq):
    if req.segment not in config.SEGMENTS:
        raise HTTPException(400, f"Invalid segment: {req.segment}")
    at = None
    if req.at_ist:
        try:
            parsed = dt.datetime.fromisoformat(req.at_ist)
            at = parsed if parsed.tzinfo else parsed.replace(tzinfo=store.IST)
        except ValueError as e:
            raise HTTPException(400, f"Invalid at_ist timestamp: {e}")
    elif req.preview:
        today = dt.datetime.now(store.IST).date()
        at = dt.datetime.combine(
            today,
            dt.time(8, 30) if req.segment == "intraday" else dt.time(12, 0),
            tzinfo=store.IST,
        )
    conn = store.connect(config.DB_PATH)
    res = engine.analyze(
        req.symbol.strip().upper(),
        req.segment,
        _adapter(),
        conn=conn,
        at=at,
    )
    return res


@app.post("/api/discover")
def discover_endpoint(req: DiscoverReq):
    if req.segment not in config.SEGMENTS:
        raise HTTPException(400, f"Invalid segment: {req.segment}")
    conn = store.connect(config.DB_PATH)
    rows = screener.discover(req.segment, _adapter(), conn, limit=req.limit)
    return {"segment": req.segment, "results": rows}


@app.get("/api/screen")
def screen_endpoint(mode: str = "active"):
    df = screener.run(mode, _adapter())
    return {"mode": mode, "rows": df.to_dict(orient="records")}


@app.post("/api/backtest")
def backtest_endpoint(req: BacktestReq):
    if req.segment not in config.SEGMENTS:
        raise HTTPException(400, f"Invalid segment: {req.segment}")
    conn = store.connect(config.DB_PATH)
    adapter = _adapter()
    symbols = (
        [req.symbol.strip().upper()]
        if req.symbol and req.symbol.strip()
        else engine.load_watchlist().get(req.segment, [])
    )
    out = {}
    for sym in symbols:
        out[sym] = backtest.backtest_symbol(sym, req.segment, adapter, conn)
    return {"segment": req.segment, "results": out}


@app.get("/api/rule-stats")
def rule_stats_endpoint():
    conn = store.connect(config.DB_PATH)
    global_rules = [dict(r) for r in conn.execute("SELECT * FROM rules ORDER BY id")]
    per_symbol = [
        dict(r)
        for r in conn.execute(
            "SELECT symbol, rule_id, bt_wins, bt_trials FROM symbol_rules ORDER BY symbol, rule_id"
        )
    ]
    return {"rules": global_rules, "symbol_rules": per_symbol}


@app.get("/api/watchlist")
def get_watchlist():
    wl = engine.load_watchlist()
    universe = screener.load_universe()
    return {"intraday": wl.get("intraday", []), "swing": wl.get("swing", []), "universe": universe}


@app.put("/api/watchlist")
def update_watchlist(req: WatchlistReq):
    payload = {
        "_note": "Put NSE equity symbols here (exactly as Kite spells them, e.g. RELIANCE, INFY). No F&O. Keys starting with _ are ignored.",
        "intraday": [s.strip().upper() for s in req.intraday if s.strip()],
        "swing": [s.strip().upper() for s in req.swing if s.strip()],
    }
    with open(config.WATCHLIST_PATH, "w") as f:
        json.dump(payload, f, indent=2)
        f.write("\n")
    if req.universe is not None:
        with open("data/universe.txt", "w") as f:
            for s in req.universe:
                if s.strip():
                    f.write(s.strip().upper() + "\n")
    return get_watchlist()


@app.get("/api/decisions")
def get_decisions(limit: int = 50):
    conn = store.connect(config.DB_PATH)
    decisions = [
        dict(r)
        for r in conn.execute(
            """SELECT d.id, d.segment, d.symbol, d.ts, d.price, d.action, d.driving_rule,
                      d.horizon_end, d.evaluated, o.reason AS outcome_reason,
                      o.raw_pct, o.net_pct, o.correct
               FROM decisions d
               LEFT JOIN outcomes o ON o.decision_id = d.id
               ORDER BY d.id DESC LIMIT ?""",
            (limit,),
        )
    ]
    lessons = [
        dict(r)
        for r in conn.execute(
            "SELECT id, decision_id, segment, failure_type, signature, lesson, status, ts FROM lessons ORDER BY id DESC LIMIT 30"
        )
    ]
    return {"decisions": decisions, "lessons": lessons}


@app.post("/api/review")
def run_review():
    conn = store.connect(config.DB_PATH)
    review.evaluate(conn, _adapter())
    review.health_check(conn)
    return {"ok": True}
