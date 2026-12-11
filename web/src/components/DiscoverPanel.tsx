import { useState } from "react"
import { Compass, Loader2, TrendingUp } from "lucide-react"
import { api, type DiscoverRow, type ScreenRow, type Segment } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { actionBadge } from "@/components/AnalyzePanel"

export function DiscoverPanel({
  onSelectSymbol,
}: {
  onSelectSymbol: (symbol: string, segment: Segment) => void
}) {
  const [segment, setSegment] = useState<Segment>("swing")
  const [discoverRows, setDiscoverRows] = useState<DiscoverRow[]>([])
  const [screenRows, setScreenRows] = useState<ScreenRow[]>([])
  const [screenMode, setScreenMode] = useState<"active" | "movers">("active")
  const [loadingDiscover, setLoadingDiscover] = useState(false)
  const [loadingScreen, setLoadingScreen] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const runDiscover = async () => {
    setLoadingDiscover(true)
    setError(null)
    try {
      const data = await api.discover(segment, 20)
      setDiscoverRows(data.results)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoadingDiscover(false)
    }
  }

  const runScreen = async (mode: "active" | "movers") => {
    setScreenMode(mode)
    setLoadingScreen(true)
    setError(null)
    try {
      const data = await api.screen(mode)
      setScreenRows(data.rows)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoadingScreen(false)
    }
  }

  return (
    <div className="space-y-4">
      {error && (
        <div className="rounded-md border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-500">
          {error}
        </div>
      )}

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle>Universe Discover</CardTitle>
              <CardDescription>
                Backtests every symbol in data/universe.txt and ranks qualifying signals by measured edge.
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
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
              <Button onClick={runDiscover} disabled={loadingDiscover}>
                {loadingDiscover ? <Loader2 className="h-4 w-4 animate-spin" /> : <Compass className="h-4 w-4" />}
                Scan Universe
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {discoverRows.length === 0 ? (
            <p className="text-sm text-[var(--muted-foreground)]">
              Click "Scan Universe" to backtest and rank Nifty 50 / universe symbols (~1–2 min on first scan).
            </p>
          ) : (
            <TableContainer label="Universe discover results" className="max-h-[420px]">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Symbol</TableHead>
                    <TableHead>Action</TableHead>
                    <TableHead>Rule</TableHead>
                    <TableHead>Bull Edge</TableHead>
                    <TableHead>Bear Edge</TableHead>
                    <TableHead></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {discoverRows.map((r) => (
                    <TableRow key={r.symbol}>
                      <th className="p-3 text-left font-semibold">{r.symbol}</th>
                      <TableCell>{actionBadge(r.action)}</TableCell>
                      <TableCell>{r.rule}</TableCell>
                      <TableCell className={r.bull_edge > 0 ? "text-emerald-500" : ""}>
                        {r.bull_edge >= 0 ? "+" : ""}
                        {r.bull_edge.toFixed(4)}
                      </TableCell>
                      <TableCell className={r.bear_edge > 0 ? "text-rose-500" : ""}>
                        {r.bear_edge >= 0 ? "+" : ""}
                        {r.bear_edge.toFixed(4)}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button size="sm" variant="outline" onClick={() => onSelectSymbol(r.symbol, segment)}>
                          Analyze
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle>Watchlist Screener</CardTitle>
              <CardDescription>Top movers or highest-turnover equities from your watchlist.</CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Button variant={screenMode === "active" ? "default" : "outline"} size="sm" onClick={() => runScreen("active")} disabled={loadingScreen}>
                {loadingScreen && screenMode === "active" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <TrendingUp className="h-3.5 w-3.5" />}
                Most Active
              </Button>
              <Button variant={screenMode === "movers" ? "default" : "outline"} size="sm" onClick={() => runScreen("movers")} disabled={loadingScreen}>
                Top Movers
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {screenRows.length === 0 ? (
            <p className="text-sm text-[var(--muted-foreground)]">Click "Most Active" or "Top Movers" to fetch quotes.</p>
          ) : (
            <TableContainer label="Screener results">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Symbol</TableHead>
                    <TableHead>Last (₹)</TableHead>
                    <TableHead>Change %</TableHead>
                    <TableHead>Turnover (₹ Cr)</TableHead>
                    <TableHead></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {screenRows.map((r) => (
                    <TableRow key={r.symbol}>
                      <th className="p-3 text-left font-semibold">{r.symbol}</th>
                      <TableCell>{r.last.toFixed(2)}</TableCell>
                      <TableCell className={r.change_pct >= 0 ? "text-emerald-500" : "text-rose-500"}>
                        {r.change_pct >= 0 ? "+" : ""}
                        {r.change_pct.toFixed(2)}%
                      </TableCell>
                      <TableCell>{r.turnover_cr.toFixed(1)}</TableCell>
                      <TableCell className="text-right">
                        <Button size="sm" variant="outline" onClick={() => onSelectSymbol(r.symbol, "swing")}>
                          Analyze
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
