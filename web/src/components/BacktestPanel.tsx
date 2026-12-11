import { useEffect, useState } from "react"
import { Loader2, Play, RefreshCw } from "lucide-react"
import { api, type GlobalRule, type Segment, type SymbolRuleStat } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

export function BacktestPanel() {
  const [symbol, setSymbol] = useState("")
  const [segment, setSegment] = useState<Segment>("swing")
  const [loading, setLoading] = useState(false)
  const [rules, setRules] = useState<GlobalRule[]>([])
  const [symbolRules, setSymbolRules] = useState<SymbolRuleStat[]>([])
  const [filter, setFilter] = useState("")
  const [error, setError] = useState<string | null>(null)

  const loadStats = async () => {
    try {
      const data = await api.ruleStats()
      setRules(data.rules)
      setSymbolRules(data.symbol_rules)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  useEffect(() => {
    loadStats()
  }, [])

  const runBacktest = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)
    try {
      await api.backtest(segment, symbol.trim() || undefined)
      await loadStats()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }

  const filtered = symbolRules.filter(
    (r) => !filter.trim() || r.symbol.includes(filter.trim().toUpperCase())
  )

  const grouped = Object.values(
    filtered.reduce<Record<string, { symbol: string; rules: Record<string, SymbolRuleStat> }>>(
      (acc, r) => {
        if (!acc[r.symbol]) acc[r.symbol] = { symbol: r.symbol, rules: {} }
        acc[r.symbol].rules[r.rule_id] = r
        return acc
      },
      {}
    )
  )

  const ruleCols = Array.from(new Set(filtered.map((r) => r.rule_id))).sort()

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Run Non-Overlapping Backtest</CardTitle>
          <CardDescription>
            Leave Symbol blank to backtest all symbols in watchlist.json for the selected segment.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={runBacktest} className="flex flex-wrap items-end gap-3">
            <div className="w-48">
              <label htmlFor="bt-symbol" className="mb-1 block text-xs font-medium text-[var(--muted-foreground)]">
                Symbol (optional)
              </label>
              <Input
                id="bt-symbol"
                value={symbol}
                onChange={(e) => setSymbol(e.target.value.toUpperCase())}
                placeholder="Blank = full watchlist"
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
                    className={`rounded px-3 py-1 text-xs font-medium capitalize cursor-pointer ${
                      segment === seg
                        ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                        : "text-[var(--muted-foreground)]"
                    }`}
                  >
                    {seg}
                  </button>
                ))}
              </div>
            </div>

            <Button type="submit" disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
              Run Backtest
            </Button>

            <Button type="button" variant="outline" onClick={loadStats}>
              <RefreshCw className="h-4 w-4" />
              Refresh
            </Button>
          </form>

          {error && (
            <div className="mt-4 rounded-md border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-500">
              {error}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle>Per-Symbol Rule Statistics</CardTitle>
              <CardDescription>Stored in symbol_rules (overwritten on each re-backtest).</CardDescription>
            </div>
            <Input
              className="w-44"
              placeholder="Filter symbol..."
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
          </div>
        </CardHeader>
        <CardContent>
          <TableContainer label="Per-symbol backtest statistics" className="max-h-[380px]">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Symbol</TableHead>
                  {ruleCols.map((rid) => (
                    <TableHead key={rid}>{rid}</TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {grouped.map((g) => (
                  <TableRow key={g.symbol}>
                    <th className="p-3 text-left font-semibold">{g.symbol}</th>
                    {ruleCols.map((rid) => {
                      const s = g.rules[rid]
                      if (!s || s.bt_trials === 0) {
                        return (
                          <TableCell key={rid} className="text-[var(--muted-foreground)]">
                            -
                          </TableCell>
                        )
                      }
                      const pct = (s.bt_wins / s.bt_trials) * 100
                      return (
                        <TableCell key={rid} className={pct >= 55 ? "text-emerald-500 font-medium" : ""}>
                          {s.bt_wins}/{s.bt_trials} ({pct.toFixed(1)}%)
                        </TableCell>
                      )
                    })}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Rule Definitions & Health</CardTitle>
        </CardHeader>
        <CardContent>
          <TableContainer label="Rule definitions">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>ID</TableHead>
                  <TableHead>Segment</TableHead>
                  <TableHead>Side</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rules.map((r) => (
                  <TableRow key={r.id}>
                    <th className="p-3 text-left font-semibold">{r.id}</th>
                    <TableCell className="capitalize">{r.segment}</TableCell>
                    <TableCell>
                      <Badge variant={r.side === "bull" ? "bull" : "bear"}>{r.side}</Badge>
                    </TableCell>
                    <TableCell>{r.name}</TableCell>
                    <TableCell>
                      <Badge variant={r.status === "active" ? "secondary" : "wait"}>{r.status}</Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </CardContent>
      </Card>
    </div>
  )
}
