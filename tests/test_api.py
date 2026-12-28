"""API & screener regression tests (NaN handling, paper trades, preview analyze)."""
import json, math, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

import pandas as pd
from fastapi.testclient import TestClient

import api, config, engine, screener, store
from kite_adapter import KiteAdapter

passed = 0
failed = 0


def check(name: str, cond: bool) -> None:
    global passed, failed
    if cond:
        print(f"PASS {name}")
        passed += 1
    else:
        print(f"FAIL {name}")
        failed += 1


class NaNLatestAdapter:
    """Simulates yfinance returning a NaN close/volume on the newest bar."""
    def get_historical(self, symbol: str, interval: str, days: int) -> pd.DataFrame:
        idx = pd.date_range("2026-12-09", periods=3, freq="B", tz=store.IST)
        return pd.DataFrame(
            {
                "open": [100.0, 102.0, float("nan")],
                "high": [103.0, 105.0, float("nan")],
                "low": [99.0, 101.0, float("nan")],
                "close": [101.0, 104.0, float("nan")],
                "volume": [5_000_000.0, 6_000_000.0, float("nan")],
            },
            index=idx,
        )


# 1. screener._yfinance_rows drops NaN bars and stays JSON-serializable
rows = screener._yfinance_rows(NaNLatestAdapter())
check("screener skips NaN latest bar", len(rows) > 0 and all(not math.isnan(r["last"]) for r in rows))
check("screener rows JSON-serializable", bool(json.dumps(rows, allow_nan=False)))

# 2. paper trades API handles NaN latest bar and stays JSON-serializable
import tempfile
orig_db = config.DB_PATH
orig_adapter = api._adapter
tmp = tempfile.TemporaryDirectory()
config.DB_PATH = os.path.join(tmp.name, "test.db")
api._adapter = lambda: NaNLatestAdapter()

try:
    client = TestClient(api.app)
    r_post = client.post(
        "/api/paper-trades",
        json={"symbol": "MOCK", "segment": "swing", "side": "bull", "qty": 5, "stop_price": 95.0, "driving_rule": "S1"},
    )
    check("paper trade POST returns 200 with NaN tail", r_post.status_code == 200)
    trade = r_post.json()
    check("paper trade entry_price falls back to last valid close", trade["entry_price"] == 104.0)

    r_get = client.get("/api/paper-trades")
    check("paper trade GET returns 200", r_get.status_code == 200 and len(r_get.json()["trades"]) == 1)

    r_close = client.post(f"/api/paper-trades/{trade['id']}/close")
    check("paper trade CLOSE returns 200", r_close.status_code == 200 and r_close.json()["status"] == "closed")

    r_patch = client.patch(f"/api/paper-trades/{trade['id']}", json={"qty": 25})
    check("paper trade PATCH qty returns 200", r_patch.status_code == 200 and r_patch.json()["qty"] == 25)

    r_del = client.delete(f"/api/paper-trades/{trade['id']}")
    check("paper trade DELETE returns 200", r_del.status_code == 200)
    r_after = client.get("/api/paper-trades")
    check("paper trade removed after DELETE", len(r_after.json()["trades"]) == 0)

    r_an = client.post("/api/analyze", json={"symbol": "MOCK", "segment": "swing", "preview": True})
    check("analyze preview returns 200", r_an.status_code == 200 and r_an.json()["preview"] is True)
finally:
    config.DB_PATH = orig_db
    api._adapter = orig_adapter
    tmp.cleanup()

# 3. KiteAdapter._yfinance_historical drops trailing NaN OHLC rows so swing_fields never sees NaN tail
import sys as _sys, types as _types
idx_260 = pd.date_range("2025-01-01", periods=260, freq="B", tz=store.IST)
closes_260 = [100.0 + i * 0.2 for i in range(259)] + [float("nan")]
fake_df = pd.DataFrame(
    {
        "Open": [c - 0.5 for c in closes_260],
        "High": [c + 1.0 for c in closes_260],
        "Low": [c - 1.0 for c in closes_260],
        "Close": closes_260,
        "Volume": [100_000.0] * 260,
    },
    index=idx_260,
)
fake_yf = _types.SimpleNamespace(Ticker=lambda _t: _types.SimpleNamespace(history=lambda **_kw: fake_df))
_sys.modules["yfinance"] = fake_yf
try:
    adapter = KiteAdapter.__new__(KiteAdapter)
    cleaned = adapter._yfinance_historical("MOCK", "day", 400)
    check("_yfinance_historical drops NaN OHLC tail", len(cleaned) == 259 and not cleaned["close"].isna().any())
    sf = engine.swing_fields(adapter, "MOCK")
    check("swing_fields succeeds when trailing bar was NaN", sf is not None and sf["close"] > 0)
    short_adapter = _types.SimpleNamespace(get_historical=lambda *_a: cleaned.iloc[:50])
    check("swing_fields returns None when fewer than 200 bars", engine.swing_fields(short_adapter, "MOCK") is None)
finally:
    _sys.modules.pop("yfinance", None)

check("default Gemini model is gemini-3.5-flash-lite", config.MODEL == "gemini-3.5-flash-lite" or bool(os.environ.get("GEMINI_MODEL")))

# 4. config.ask enforces JSON output and sufficient token budget for thinking models
captured_cfg = {}
class FakeModels:
    def generate_content(self, model, contents, config):
        captured_cfg["cfg"] = config
        return _types.SimpleNamespace(text='{"ok": true}')

orig_client = config._client
config._client = _types.SimpleNamespace(models=FakeModels())
try:
    out = config.ask("sys", "user", max_tokens=700)
    check("config.ask returns JSON text", out == '{"ok": true}')
    check("config.ask sets response_mime_type=application/json", getattr(captured_cfg["cfg"], "response_mime_type", None) == "application/json")
    check("config.ask gives >= 2048 max_output_tokens for thinking models", getattr(captured_cfg["cfg"], "max_output_tokens", 0) >= 2048)
finally:
    config._client = orig_client

# 5. Single-call debate, compact payload, 5-min preview cache, and 429/503 retry
import datetime as _dt
debate_calls = []
def single_call_llm(system, user, max_tokens=700):
    debate_calls.append(user)
    ctx = json.loads(user)
    px = ctx["fields"]["close"]
    return json.dumps({
        "bull": {"claims": [{"text": "ok", "field": "close", "value": px}], "weakener": "w"},
        "bear": {"claims": [{"text": "ok", "field": "close", "value": px}], "weakener": "w"},
        "judge": {"decisive_claims_verified": True, "veto": False, "veto_reason": ""},
    })

engine._PREVIEW_CACHE.clear() if hasattr(engine, "_PREVIEW_CACHE") else None
tmp2 = tempfile.TemporaryDirectory()
c2 = store.connect(os.path.join(tmp2.name, "c2.db"))
c2.execute("INSERT INTO rules(id, segment, side, name, bt_wins, bt_trials, status) VALUES('S1','swing','bull','Trend',40,50,'active')")
c2.execute("INSERT INTO symbol_rules(symbol, rule_id, bt_wins, bt_trials) VALUES('MOCK','S1',40,50)")
c2.commit()
bars_260 = pd.DataFrame(
    {"open": [100.0 + i * 0.2 for i in range(260)], "high": [101.0 + i * 0.2 for i in range(260)],
     "low": [99.0 + i * 0.2 for i in range(260)], "close": [100.5 + i * 0.2 for i in range(260)],
     "volume": [100_000.0] * 260},
    index=idx_260,
)
a260 = _types.SimpleNamespace(get_historical=lambda *_a: bars_260)
at_prev = _dt.datetime(2026, 12, 12, 12, 0, tzinfo=store.IST)
r1 = engine.analyze("MOCK", "swing", a260, conn=c2, llm=single_call_llm, at=at_prev)
check("single-call debate uses 1 LLM call", len(debate_calls) == 1 and r1["action"] == "BUY-READY-SWING")
check("compact payload has no pretty spaces", len(debate_calls) >= 1 and '": ' not in debate_calls[0])
r2 = engine.analyze("MOCK", "swing", a260, conn=c2, llm=single_call_llm, at=at_prev)
check("preview cache avoids repeat LLM call", len(debate_calls) == 1 and r2["action"] == "BUY-READY-SWING")
tmp2.cleanup()

# 6. config.ask retries on 429/503
attempts = {"n": 0}
class RetryModels:
    def generate_content(self, model, contents, config):
        attempts["n"] += 1
        if attempts["n"] == 1:
            raise RuntimeError("429 RESOURCE_EXHAUSTED")
        return _types.SimpleNamespace(text='{"ok": true}')

config._client = _types.SimpleNamespace(models=RetryModels())
try:
    out_retry = config.ask("sys", "usr")
    check("config.ask retries on 429/503 and succeeds", attempts["n"] == 2 and out_retry == '{"ok": true}')
finally:
    config._client = orig_client

print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
