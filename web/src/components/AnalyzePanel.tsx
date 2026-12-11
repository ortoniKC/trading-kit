import { useState } from "react"
import { Activity, AlertTriangle, CheckCircle2, Loader2, ShieldAlert } from "lucide-react"
import { api, type AnalyzeResponse, type Segment } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"

export function actionBadge(action: string) {
  if (action.startsWith("BUY-READY")) return <Badge variant="bull">{action}</Badge>
  if (action.startsWith("SHORT-READY")) return <Badge variant="bear">{action}</Badge>
  return <Badge variant="wait">{action}</Badge>
}

export function AnalyzePanel({
  initialSymbol = "TRENT",
  initialSegment = "swing",
}: {
  initialSymbol?: string
  initialSegment?: Segment
}) {
  const [symbol, setSymbol] = useState(initialSymbol)
  const [segment, setSegment] = useState<Segment>(initialSegment)
  const [preview, setPreview] = useState(true)
  const [atIst, setAtIst] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [res, setRes] = useState<AnalyzeResponse | null>(null)
  const [paperQty, setPaperQty] = useState("10")
  const [paperSaved, setPaperSaved] = useState<string | null>(null)

  const run = async (e?: React.FormEvent) => {
    e?.preventDefault()
    if (!symbol.trim()) return
    setLoading(true)
    setError(null)
    setPaperSaved(null)
    try {
      const data = await api.analyze({
        symbol: symbol.trim().toUpperCase(),
        segment,
        preview,
        at_ist: atIst.trim() || undefined,
      })
      setRes(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Analyze NSE Equity</CardTitle>
          <CardDescription>
            Runs rule evaluation, per-symbol edge arbitration, and Gemini bull/bear debate with fail-closed claim verification.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={run} className="flex flex-wrap items-end gap-3">
            <div className="w-40">
              <label htmlFor="analyze-symbol" className="mb-1 block text-xs font-medium text-[var(--muted-foreground)]">
                Symbol
              </label>
              <Input
                id="analyze-symbol"
                value={symbol}
                onChange={(e) => setSymbol(e.target.value.toUpperCase())}
                placeholder="e.g. TRENT"
              />
            </div>

            <div>
              <span className="mb-1 block text-xs font-medium text-[var(--muted-foreground)]">Segment</span>
              <div className="flex rounded-md border border-[var(--border)] p-0.5">
                {(["swing", "intraday"] as const).map((seg) => (
                  <button
                    key={seg}
                    type="button"
                    onClick={() => setSegment(seg)}
                    className={`rounded px-3 py-1 text-xs font-medium capitalize cursor-pointer transition-colors ${
                      segment === seg
                        ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                        : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                    }`}
                  >
                    {seg}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-center gap-2 pb-2 text-xs font-medium cursor-pointer select-none">
              <input
                type="checkbox"
                checked={preview}
                onChange={(e) => setPreview(e.target.checked)}
                className="h-4 w-4 rounded accent-emerald-500"
              />
              Preview mode (dry-run, no DB log)
            </label>

            <div className="w-52">
              <label htmlFor="analyze-at" className="mb-1 block text-xs font-medium text-[var(--muted-foreground)]">
                Custom IST (optional ISO)
              </label>
              <Input
                id="analyze-at"
                value={atIst}
                onChange={(e) => setAtIst(e.target.value)}
                placeholder="2026-12-11T10:30:00"
              />
            </div>

            <Button type="submit" disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Activity className="h-4 w-4" />}
              Run Analysis
            </Button>
          </form>

          {error && (
            <div className="mt-4 rounded-md border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-500">
              {error}
            </div>
          )}
        </CardContent>
      </Card>

      {res && (
        <div className="space-y-4">
          <Card>
            <CardContent className="pt-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="text-xl font-bold tracking-tight">{symbol}</span>
                  <Badge variant="secondary" className="uppercase">
                    {segment}
                  </Badge>
                  {actionBadge(res.action)}
                  {res.preview && <Badge variant="secondary">PREVIEW</Badge>}
                </div>

                <div className="flex flex-wrap items-center gap-4 text-sm tabular-nums">
                  {res.driving_rule && (
                    <span>
                      Rule: <strong className="font-semibold">{res.driving_rule}</strong>
                    </span>
                  )}
                  {res.stop !== undefined && (
                    <span>
                      ATR Stop: <strong className="font-semibold">₹{res.stop}</strong>
                    </span>
                  )}
                  {res.arbiter?.bull_edge !== undefined && (
                    <span className="text-[var(--muted-foreground)]">
                      Bull {res.arbiter.bull_edge >= 0 ? "+" : ""}
                      {res.arbiter.bull_edge.toFixed(4)} / Bear {res.arbiter.bear_edge?.toFixed(4)}
                    </span>
                  )}
                  {(res.action.startsWith("BUY-READY") || res.action.startsWith("SHORT-READY")) && (
                    <div className="flex items-center gap-2">
                      <Input
                        type="number"
                        min={1}
                        value={paperQty}
                        onChange={(e) => setPaperQty(e.target.value)}
                        aria-label="Paper trade quantity"
                        className="h-8 w-20"
                      />
                      <Button
                        size="sm"
                        onClick={async () => {
                          const side = res.action.startsWith("SHORT") ? "bear" : "bull"
                          const t = await api.openPaperTrade({
                            symbol: symbol.trim().toUpperCase(),
                            segment,
                            side,
                            qty: Math.max(1, parseInt(paperQty || "1", 10)),
                            stop_price: res.stop ?? null,
                            driving_rule: res.driving_rule ?? null,
                          })
                          setPaperSaved(`Opened paper trade #${t.id} (${t.qty} @ ₹${t.entry_price})`)
                        }}
                      >
                        Paper Trade
                      </Button>
                    </div>
                  )}
                </div>
              </div>
              {paperSaved && (
                <div className="mt-3 rounded-md border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-xs text-emerald-500">
                  {paperSaved}
                </div>
              )}

              {res.reason && (
                <p className="mt-3 text-sm text-[var(--muted-foreground)]">Reason: {res.reason}</p>
              )}

              {res.blocks && res.blocks.length > 0 && (
                <div className="mt-3 flex items-start gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-500">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <div className="font-medium">Blocked (fail-closed)</div>
                    <ul className="list-disc pl-4 text-xs">
                      {res.blocks.map((b, i) => (
                        <li key={i}>{b}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {(res.bull || res.bear) && (
            <div className="grid gap-4 md:grid-cols-2">
              <Card className="border-emerald-500/20">
                <CardHeader>
                  <CardTitle className="text-emerald-500">Bull Case</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  {res.bull?.claims?.map((c, i) => (
                    <div key={i} className="rounded-md border border-[var(--border)] p-3">
                      <p>{c.text}</p>
                      <div className="mt-1.5 flex items-center gap-2 text-xs text-[var(--muted-foreground)] tabular-nums">
                        <Badge variant="secondary">{c.field}</Badge>
                        <span>{String(c.value)}</span>
                      </div>
                    </div>
                  ))}
                  {res.bull?.weakener && (
                    <div className="rounded-md bg-[var(--muted)] p-3 text-xs">
                      <span className="font-semibold">Weakener: </span>
                      {res.bull.weakener}
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card className="border-rose-500/20">
                <CardHeader>
                  <CardTitle className="text-rose-500">Bear Case</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  {res.bear?.claims?.map((c, i) => (
                    <div key={i} className="rounded-md border border-[var(--border)] p-3">
                      <p>{c.text}</p>
                      <div className="mt-1.5 flex items-center gap-2 text-xs text-[var(--muted-foreground)] tabular-nums">
                        <Badge variant="secondary">{c.field}</Badge>
                        <span>{String(c.value)}</span>
                      </div>
                    </div>
                  ))}
                  {res.bear?.weakener && (
                    <div className="rounded-md bg-[var(--muted)] p-3 text-xs">
                      <span className="font-semibold">Weakener: </span>
                      {res.bear.weakener}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          )}

          {res.judge && (
            <Card>
              <CardContent className="flex flex-wrap items-center gap-4 pt-5 text-sm">
                {res.judge.veto ? (
                  <AlertTriangle className="h-4 w-4 text-rose-500" />
                ) : (
                  <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                )}
                <span>
                  <strong>Judge:</strong> decisive_claims_verified=
                  {String(res.judge.decisive_claims_verified)}, veto={String(res.judge.veto)}
                </span>
                {res.judge.veto_reason && (
                  <span className="text-rose-500">({res.judge.veto_reason})</span>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </div>
  )
}
