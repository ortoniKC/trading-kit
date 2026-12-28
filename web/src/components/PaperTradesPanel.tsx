import { useEffect, useState } from "react"
import { Loader2, RefreshCw, Trash2, XCircle } from "lucide-react"
import { api, type PaperTrade } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import {
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

export function PaperTradesPanel() {
  const [trades, setTrades] = useState<PaperTrade[]>([])
  const [loading, setLoading] = useState(false)
  const [closingId, setClosingId] = useState<number | null>(null)

  const load = async () => {
    setLoading(true)
    try {
      const data = await api.paperTrades()
      setTrades(data.trades)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const closeTrade = async (id: number) => {
    setClosingId(id)
    try {
      await api.closePaperTrade(id)
      await load()
    } finally {
      setClosingId(null)
    }
  }

  const updateQty = async (id: number, qty: number) => {
    if (qty < 1) return
    const updated = await api.updatePaperTradeQty(id, qty)
    setTrades((prev) => prev.map((t) => (t.id === id ? updated : t)))
  }

  const removeTrade = async (id: number) => {
    await api.deletePaperTrade(id)
    setTrades((prev) => prev.filter((t) => t.id !== id))
  }

  const openCount = trades.filter((t) => t.status === "open").length
  const closed = trades.filter((t) => t.status === "closed")
  const wins = closed.filter((t) => t.pnl_pct > 0).length
  const winRate = closed.length ? ((wins / closed.length) * 100).toFixed(1) : "-"
  const totalInvested = trades.reduce((acc, t) => acc + t.entry_price * t.qty, 0)
  const totalPnlInr = trades.reduce((acc, t) => {
    const diff = t.side === "bull" ? t.current_price - t.entry_price : t.entry_price - t.current_price
    return acc + diff * t.qty
  }, 0)
  const totalPnlPct = totalInvested > 0 ? (totalPnlInr / totalInvested) * 100 : 0

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-5">
        <Card>
          <CardContent className="pt-5">
            <div className="text-xs text-[var(--muted-foreground)]">Open Paper Trades</div>
            <div className="mt-1 text-2xl font-bold tabular-nums">{openCount}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <div className="text-xs text-[var(--muted-foreground)]">Closed Trades</div>
            <div className="mt-1 text-2xl font-bold tabular-nums">{closed.length}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <div className="text-xs text-[var(--muted-foreground)]">Closed Win Rate</div>
            <div className="mt-1 text-2xl font-bold tabular-nums">{winRate === "-" ? "-" : `${winRate}%`}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <div className="text-xs text-[var(--muted-foreground)]">Total Invested</div>
            <div className="mt-1 text-2xl font-bold tabular-nums">₹{totalInvested.toFixed(2)}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <div className="text-xs text-[var(--muted-foreground)]">Overall Gain / Loss</div>
            <div className={`mt-1 text-2xl font-bold tabular-nums ${totalPnlInr >= 0 ? "text-emerald-500" : "text-rose-500"}`}>
              {totalPnlInr >= 0 ? "+" : ""}₹{totalPnlInr.toFixed(2)}
              <span className="ml-1.5 text-sm font-medium">
                ({totalPnlPct >= 0 ? "+" : ""}{totalPnlPct.toFixed(2)}%)
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle>Paper Trades</CardTitle>
              <CardDescription>
                Simulated positions opened from BUY-READY / SHORT-READY calls to track performance with zero real orders.
              </CardDescription>
            </div>
            <Button variant="outline" size="sm" onClick={load} disabled={loading}>
              {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              Refresh Prices
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {trades.length === 0 ? (
            <p className="text-sm text-[var(--muted-foreground)]">
              No paper trades yet. Run an analysis in the Analyze tab and click &quot;Paper Trade&quot; on any BUY-READY or SHORT-READY call.
            </p>
          ) : (
            <TableContainer label="Paper trades">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Symbol</TableHead>
                    <TableHead>Side</TableHead>
                    <TableHead>Qty</TableHead>
                    <TableHead>Invested (₹)</TableHead>
                    <TableHead>Entry (₹)</TableHead>
                    <TableHead>Current (₹)</TableHead>
                    <TableHead>Stop (₹)</TableHead>
                    <TableHead>Gain / Loss</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Opened</TableHead>
                    <TableHead>Closed</TableHead>
                    <TableHead></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {trades.map((t) => {
                    const invested = t.entry_price * t.qty
                    const pnlInr =
                      (t.side === "bull" ? t.current_price - t.entry_price : t.entry_price - t.current_price) * t.qty
                    return (
                      <TableRow key={t.id}>
                        <th className="p-3 text-left font-semibold">
                          {t.symbol}
                          <span className="ml-1.5 text-xs font-normal text-[var(--muted-foreground)]">
                            ({t.segment}{t.driving_rule ? ` • ${t.driving_rule}` : ""})
                          </span>
                        </th>
                        <TableCell>
                          <Badge variant={t.side === "bull" ? "bull" : "bear"}>{t.side}</Badge>
                        </TableCell>
                        <TableCell>
                          <Input
                            type="number"
                            min={1}
                            defaultValue={t.qty}
                            aria-label={`Quantity for ${t.symbol}`}
                            className="h-8 w-20"
                            onBlur={(e) => {
                              const next = parseInt(e.target.value, 10)
                              if (!Number.isNaN(next) && next >= 1 && next !== t.qty) {
                                updateQty(t.id, next)
                              }
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                (e.target as HTMLInputElement).blur()
                              }
                            }}
                          />
                        </TableCell>
                        <TableCell>₹{invested.toFixed(2)}</TableCell>
                        <TableCell>{t.entry_price.toFixed(2)}</TableCell>
                        <TableCell>{t.current_price.toFixed(2)}</TableCell>
                        <TableCell>{t.stop_price ? t.stop_price.toFixed(2) : "-"}</TableCell>
                        <TableCell className={t.pnl_pct >= 0 ? "text-emerald-500 font-medium" : "text-rose-500 font-medium"}>
                          {t.pnl_pct >= 0 ? "+" : ""}
                          {t.pnl_pct.toFixed(2)}% ({pnlInr >= 0 ? "+" : ""}₹{pnlInr.toFixed(2)})
                        </TableCell>
                        <TableCell>
                          <Badge variant={t.status === "open" ? "wait" : "secondary"}>{t.status}</Badge>
                        </TableCell>
                        <TableCell className="text-xs text-[var(--muted-foreground)] whitespace-nowrap">
                          {t.opened_at ? t.opened_at.slice(0, 16).replace("T", " ") : "-"}
                        </TableCell>
                        <TableCell className="text-xs text-[var(--muted-foreground)] whitespace-nowrap">
                          {t.closed_at ? t.closed_at.slice(0, 16).replace("T", " ") : "-"}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1.5">
                            {t.status === "open" && (
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={closingId === t.id}
                                onClick={() => closeTrade(t.id)}
                              >
                                {closingId === t.id ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <XCircle className="h-3.5 w-3.5" />
                                )}
                                Close
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="ghost"
                              aria-label={`Remove ${t.symbol} paper trade`}
                              title="Remove paper trade"
                              onClick={() => removeTrade(t.id)}
                            >
                              <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
