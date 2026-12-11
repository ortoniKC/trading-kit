import os, json, re
import envfile
envfile.load_env()

try:
    from google import genai
    from google.genai import types
    _client = genai.Client() if os.environ.get("GEMINI_API_KEY") else None
except Exception:
    _client = None  # tests and offline runs use stubs

MODEL = os.environ.get("GEMINI_MODEL", "gemini-3.5-flash-lite")
DB_PATH = os.environ.get("TRADING_DB", "data/trading.db")
WATCHLIST_PATH = "watchlist.json"
MIS_PATH = "data/mis_allowed.txt"

SEGMENTS = {
    "intraday": {"product": "MIS", "window": ("09:30", "14:45"), "exit_by": "15:15",
                 "interval": "5minute", "lookback_days": 5, "allow_short": True,
                 "cost_pct": 0.10, "min_trials": 30, "stop_atr": 1.5, "horizon_days": 0},
    "swing": {"product": "CNC", "window_from": "15:35", "interval": "day",
              "lookback_days": 60, "allow_short": False, "cost_pct": 0.30,
              "min_trials": 15, "stop_atr": 2.0, "horizon_days": 10},
}  # cost_pct values are placeholders; calibrate before use

PRIOR_RATE, PRIOR_WEIGHT = 0.5, 20
MIN_EDGE, MARGIN = 0.03, 0.02
SUSPEND_GAP, SUSPEND_WINDOW = 0.15, 20

def ask(system: str, user: str, max_tokens: int = 700) -> str:
    import time
    if _client is None:
        raise RuntimeError("Gemini client not configured. Run ./setup.sh to add GEMINI_API_KEY.")
    cfg = types.GenerateContentConfig(
        system_instruction=system,
        max_output_tokens=max(max_tokens, 2048),
        response_mime_type="application/json",
    )
    for attempt in range(2):
        try:
            r = _client.models.generate_content(model=MODEL, contents=user, config=cfg)
            return r.text or ""
        except Exception as e:
            msg = str(e)
            if attempt == 0 and any(k in msg for k in ("429", "503", "RESOURCE_EXHAUSTED", "UNAVAILABLE")):
                time.sleep(1.5)
                continue
            raise

def parse_json(text: str) -> dict:
    m = re.search(r"\{.*\}", text, re.S)
    if not m:
        raise ValueError("no JSON object in model output")
    return json.loads(m.group(0))
