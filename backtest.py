"""Historical backtest that populates rule win/trial counts in data/trading.db."""
import datetime as dt
import pandas as pd
import config, indicators, risk, rules, store


def _record_rule(conn, symbol: str, rule, wins: int, trials: int) -> None:
    conn.execute(
        "INSERT OR IGNORE INTO rules(id, segment, side, name, status) VALUES(?, ?, ?, ?, 'active')",
        (rule.id, rule.segment, rule.side, rule.name),
    )
    conn.execute(
        """INSERT INTO symbol_rules(symbol, rule_id, bt_wins, bt_trials)
           VALUES(?, ?, ?, ?)
           ON CONFLICT(symbol, rule_id) DO UPDATE SET
             bt_wins = excluded.bt_wins,
             bt_trials = excluded.bt_trials""",
        (symbol, rule.id, wins, trials),
    )


def _swing_fields_at(df: pd.DataFrame) -> dict | None:
    if len(df) < 200:
        return None
    close = df["close"]
    f = {
        "close": float(close.iloc[-1]),
        "sma_50": float(indicators.sma(close, 50).iloc[-1]),
        "sma_200": float(indicators.sma(close, 200).iloc[-1]),
        "rsi_14": float(indicators.rsi(close).iloc[-1]),
        "atr_14": risk.atr(df),
        "entry_price": float(close.iloc[-1]),
    }
    if any(pd.isna(v) for v in f.values()) or f["atr_14"] <= 0:
        return None
    return f


def _intraday_fields_at(day_df: pd.DataFrame, i: int) -> dict | None:
    sub = day_df.iloc[: i + 1]
    if len(sub) < 25:
        return None
    price = float(sub["close"].iloc[-1])
    f = {
        "close": price,
        "entry_price": price,
        "vwap": float(indicators.vwap(sub).iloc[-1]),
        "vol_ratio": indicators.vol_ratio(sub),
        "first30_high": indicators.first_30_high(sub),
        "wick_ratio": indicators.upper_wick_ratio(sub.iloc[-1]),
        "atr_14": risk.atr(sub),
    }
    if any(pd.isna(v) for v in f.values()) or f["atr_14"] <= 0:
        return None
    return f


def _is_win(out: dict | None, side: str, entry: float, cost_pct: float) -> bool:
    if not out or entry <= 0:
        return False
    raw_pct = ((out["exit"] - entry) if side == "bull" else (entry - out["exit"])) / entry * 100
    return raw_pct - cost_pct > 0


def backtest_symbol(symbol: str, segment: str, adapter, conn, days: int | None = None) -> dict:
    """Run non-overlapping rule backtest on historical bars for symbol/segment."""
    cfg = config.SEGMENTS[segment]
    lookback = days or (60 if segment == "intraday" else 1095)
    bars = adapter.get_historical(symbol, cfg["interval"], lookback)
    if bars.empty:
        return {}

    seg_rules = [r for r in rules.RULES if r.segment == segment]
    stats = {r.id: {"wins": 0, "trials": 0} for r in seg_rules}

    if segment == "swing":
        horizon = cfg["horizon_days"]
        cooldown = {r.id: -1 for r in seg_rules}
        for i in range(200, len(bars) - horizon):
            fields = _swing_fields_at(bars.iloc[: i + 1])
            if not fields:
                continue
            entry_ts = bars.index[i]
            horizon_ts = bars.index[i + horizon]
            for r in seg_rules:
                if i < cooldown[r.id]:
                    continue
                if r.test(fields):
                    stop = risk.stop_for(r.side, fields["entry_price"], fields["atr_14"], cfg["stop_atr"])
                    out = risk.path_outcome(bars, r.side, entry_ts, stop, horizon_ts)
                    if out is not None:
                        stats[r.id]["trials"] += 1
                        if _is_win(out, r.side, fields["entry_price"], cfg["cost_pct"]):
                            stats[r.id]["wins"] += 1
                        cooldown[r.id] = i + horizon
    else:
        for _, day_df in bars.groupby(bars.index.date):
            if len(day_df) < 25:
                continue
            exit_ts = day_df.index[-1]
            taken = set()
            for i in range(14, len(day_df) - 1):
                ts = day_df.index[i]
                hhmm = ts.strftime("%H:%M")
                if not (cfg["window"][0] <= hhmm <= cfg["window"][1]):
                    continue
                fields = _intraday_fields_at(day_df, i)
                if not fields:
                    continue
                for r in seg_rules:
                    if r.id in taken:
                        continue
                    if r.test(fields):
                        stop = risk.stop_for(r.side, fields["entry_price"], fields["atr_14"], cfg["stop_atr"])
                        out = risk.path_outcome(day_df, r.side, ts, stop, exit_ts)
                        if out is not None:
                            stats[r.id]["trials"] += 1
                            if _is_win(out, r.side, fields["entry_price"], cfg["cost_pct"]):
                                stats[r.id]["wins"] += 1
                            taken.add(r.id)

    for r in seg_rules:
        s = stats[r.id]
        _record_rule(conn, symbol, r, s["wins"], s["trials"])
    conn.commit()
    return stats
