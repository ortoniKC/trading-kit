"""Equity screener: today's movers or most-traded NSE stocks from Kite quotes."""
import time, pandas as pd

MIN_PRICE = 50
MIN_TURNOVER_CR = 10
TOP_N = 25

def load_universe(path: str = "data/universe.txt") -> list[str]:
    import os
    if os.path.exists(path):
        with open(path) as f:
            return [line.strip().upper() for line in f if line.strip() and not line.startswith("#")]
    import engine
    wl = engine.load_watchlist()
    return sorted({s for syms in wl.values() for s in syms})


def discover(segment: str, adapter, conn, limit: int = 10) -> list[dict]:
    """Backtest universe symbols and rank those with active signals by measured edge."""
    import backtest, engine, rules
    results = []
    for sym in load_universe():
        try:
            backtest.backtest_symbol(sym, segment, adapter, conn)
            fields = engine.swing_fields(adapter, sym) if segment == "swing" else engine.intraday_fields(adapter, sym)
            if not fields:
                continue
            fired = rules.fired_rules(segment, fields)
            arb = rules.arbitrate(conn, segment, fired, symbol=sym)
            edge = max(arb["bull_edge"], arb["bear_edge"])
            results.append({"symbol": sym, "action": arb["action"], "rule": arb.get("driving_rule") or "-",
                            "bull_edge": arb["bull_edge"], "bear_edge": arb["bear_edge"], "edge": edge})
        except Exception:
            continue
    results.sort(key=lambda r: (r["action"] != "WAIT", r["edge"]), reverse=True)
    return results[:limit]


def _yfinance_rows(adapter) -> list[dict]:
    import math, engine
    wl = engine.load_watchlist()
    symbols = sorted({s for syms in wl.values() for s in syms})
    rows = []
    for sym in symbols:
        try:
            df = adapter.get_historical(sym, "day", 5).dropna(subset=["close", "volume"])
        except Exception:
            continue
        if len(df) < 2:
            continue
        last, prev = float(df["close"].iloc[-1]), float(df["close"].iloc[-2])
        vol = float(df["volume"].iloc[-1])
        if any(math.isnan(x) for x in (last, prev, vol)) or not prev or last < MIN_PRICE:
            continue
        turnover_cr = last * vol / 1e7
        if turnover_cr < MIN_TURNOVER_CR:
            continue
        rows.append({"symbol": sym, "last": round(last, 2),
                     "change_pct": round((last / prev - 1) * 100, 2),
                     "turnover_cr": round(turnover_cr, 1)})
    return rows


def run(mode: str, adapter) -> pd.DataFrame:
    rows = []
    try:
        keys = [f"NSE:{s}" for s in sorted(adapter.equity_symbols())]
        quotes = {}
        for i in range(0, len(keys), 500):
            quotes.update(adapter.kite.quote(keys[i:i + 500]))
            time.sleep(1.1)  # stay under the quote rate limit
        for key, q in quotes.items():
            last, prev = q["last_price"], q["ohlc"]["close"]
            if not prev or last < MIN_PRICE:
                continue
            turnover_cr = last * q["volume"] / 1e7
            if turnover_cr < MIN_TURNOVER_CR:
                continue
            rows.append({"symbol": key.split(":")[1], "last": last,
                         "change_pct": round((last / prev - 1) * 100, 2),
                         "turnover_cr": round(turnover_cr, 1)})
    except Exception:
        rows = _yfinance_rows(adapter)
    df = pd.DataFrame(rows)
    if df.empty:
        return df
    col = "change_pct" if mode == "movers" else "turnover_cr"
    return df.sort_values(col, ascending=False).head(TOP_N).reset_index(drop=True)
