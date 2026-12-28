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


class PaperTradeReq(BaseModel):
    symbol: str
    segment: str = "swing"
    side: str = "bull"
    qty: int = 1
    entry_price: float | None = None
    stop_price: float | None = None
    driving_rule: str | None = None


class PaperTradeUpdateReq(BaseModel):
    qty: int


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


def _latest_price(adapter: KiteAdapter, symbol: str) -> float:
    import math
    df = adapter.get_historical(symbol, "day", 10)
    closes = df["close"].dropna() if not df.empty else []
    if len(closes) == 0:
        raise HTTPException(400, f"No price data for {symbol}")
    val = round(float(closes.iloc[-1]), 2)
    if math.isnan(val):
        raise HTTPException(400, f"Invalid price for {symbol}")
    return val


@app.get("/api/paper-trades")
def list_paper_trades():
    conn = store.connect(config.DB_PATH)
    adapter = _adapter()
    rows = [dict(r) for r in conn.execute("SELECT * FROM paper_trades ORDER BY id DESC")]
    prices: dict[str, float] = {}
    for r in rows:
        if r["status"] == "open":
            sym = r["symbol"]
            if sym not in prices:
                try:
                    prices[sym] = _latest_price(adapter, sym)
                except Exception:
                    prices[sym] = r["current_price"] or r["entry_price"]
            cur = prices[sym]
            entry = r["entry_price"]
            pnl_pct = (((cur - entry) if r["side"] == "bull" else (entry - cur)) / entry * 100) if entry else 0.0
            r["current_price"] = cur
            r["pnl_pct"] = round(pnl_pct, 2)
            conn.execute(
                "UPDATE paper_trades SET current_price=?, pnl_pct=? WHERE id=?",
                (cur, r["pnl_pct"], r["id"]),
            )
    conn.commit()
    return {"trades": rows}


@app.post("/api/paper-trades")
def create_paper_trade(req: PaperTradeReq):
    conn = store.connect(config.DB_PATH)
    adapter = _adapter()
    sym = req.symbol.strip().upper()
    entry = req.entry_price or _latest_price(adapter, sym)
    now_ts = store.now()
    cur = conn.execute(
        """INSERT INTO paper_trades(symbol, segment, side, qty, entry_price, stop_price, current_price, pnl_pct, status, driving_rule, opened_at)
           VALUES(?, ?, ?, ?, ?, ?, ?, 0.0, 'open', ?, ?)""",
        (sym, req.segment, req.side, max(req.qty, 1), entry, req.stop_price, entry, req.driving_rule, now_ts),
    )
    conn.commit()
    row = conn.execute("SELECT * FROM paper_trades WHERE id=?", (cur.lastrowid,)).fetchone()
    return dict(row)


@app.post("/api/paper-trades/{trade_id}/close")
def close_paper_trade(trade_id: int):
    conn = store.connect(config.DB_PATH)
    row = conn.execute("SELECT * FROM paper_trades WHERE id=?", (trade_id,)).fetchone()
    if not row:
        raise HTTPException(404, "Paper trade not found")
    r = dict(row)
    cur_px = _latest_price(_adapter(), r["symbol"])
    entry = r["entry_price"]
    pnl_pct = round((((cur_px - entry) if r["side"] == "bull" else (entry - cur_px)) / entry * 100) if entry else 0.0, 2)
    conn.execute(
        "UPDATE paper_trades SET current_price=?, pnl_pct=?, status='closed', closed_at=?, exit_reason='manual' WHERE id=?",
        (cur_px, pnl_pct, store.now(), trade_id),
    )
    conn.commit()
    return dict(conn.execute("SELECT * FROM paper_trades WHERE id=?", (trade_id,)).fetchone())


@app.patch("/api/paper-trades/{trade_id}")
def update_paper_trade(trade_id: int, req: PaperTradeUpdateReq):
    conn = store.connect(config.DB_PATH)
    row = conn.execute("SELECT * FROM paper_trades WHERE id=?", (trade_id,)).fetchone()
    if not row:
        raise HTTPException(404, "Paper trade not found")
    conn.execute("UPDATE paper_trades SET qty=? WHERE id=?", (max(req.qty, 1), trade_id))
    conn.commit()
    return dict(conn.execute("SELECT * FROM paper_trades WHERE id=?", (trade_id,)).fetchone())


@app.delete("/api/paper-trades/{trade_id}")
def delete_paper_trade(trade_id: int):
    conn = store.connect(config.DB_PATH)
    cur = conn.execute("DELETE FROM paper_trades WHERE id=?", (trade_id,))
    conn.commit()
    if cur.rowcount == 0:
        raise HTTPException(404, "Paper trade not found")
    return {"ok": True}
