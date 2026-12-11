import { Badge } from "@/components/ui/badge"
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

const RULES = [
  { id: "S1", segment: "Swing", side: "bull", desc: "Trend up: SMA50 > SMA200 and close > SMA50" },
  { id: "S2", segment: "Swing", side: "bear", desc: "Trend down: SMA50 < SMA200 and close < SMA50 (blocks buy only)" },
  { id: "S3", segment: "Swing", side: "bear", desc: "Overheated: RSI14 > 70 (blocks buy only)" },
  { id: "I1", segment: "Intraday", side: "bull", desc: "Close above VWAP with volume > 1.5x 20-bar average" },
  { id: "I2", segment: "Intraday", side: "bear", desc: "Close below VWAP with volume > 1.5x 20-bar average" },
  { id: "I3", segment: "Intraday", side: "bull", desc: "Close above first-30-minute high" },
  { id: "I4", segment: "Intraday", side: "bear", desc: "Last 5-min bar has upper wick > 2x its body (rejection)" },
] as const

export function HelpPanel() {
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Rule Reference (S1–S3 & I1–I4)</CardTitle>
          <CardDescription>
            Swing (CNC) is long-only; bear rules can block a buy but never create a short. Intraday (MIS) allows both long and short.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <TableContainer label="Rule reference">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Rule</TableHead>
                  <TableHead>Segment</TableHead>
                  <TableHead>Side</TableHead>
                  <TableHead>Condition</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {RULES.map((r) => (
                  <TableRow key={r.id}>
                    <th className="p-3 text-left font-semibold">{r.id}</th>
                    <TableCell>{r.segment}</TableCell>
                    <TableCell>
                      <Badge variant={r.side === "bull" ? "bull" : "bear"}>{r.side}</Badge>
                    </TableCell>
                    <TableCell>{r.desc}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>How Decisions Work</CardTitle>
            <CardDescription>Fail-closed pipeline: WAIT is always the default.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5 text-sm">
            <p>
              <strong>1. Measured Edge (&gt; 53%):</strong> Each rule&apos;s per-symbol backtest win rate is shrunk toward a 50% prior (<code>PRIOR_WEIGHT = 20</code>). It must beat <code>53%</code> (<code>MIN_EDGE = 0.03</code>) with enough trials (<code>15</code> swing, <code>30</code> intraday).
            </p>
            <p>
              <strong>2. Arbiter Margin:</strong> Bull and bear edges must differ by at least <code>0.02</code>; near-ties return <code>WAIT</code>.
            </p>
            <p>
              <strong>3. Gemini Bull/Bear Debate:</strong> Both sides cite exact numeric fields from the snapshot. Any unverified claim or Judge veto blocks the trade.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Windows, Stops & Safety Rules</CardTitle>
            <CardDescription>Hard constraints enforced in code.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5 text-sm">
            <p>
              <strong>Swing (CNC):</strong> Runs after <code>15:35 IST</code>, uses daily bars (<code>1095d</code> backtest), <code>10</code>-day horizon, and a <code>2.0× ATR</code> stop.
            </p>
            <p>
              <strong>Intraday (MIS):</strong> Entry window <code>09:30–14:45 IST</code>, flat by <code>15:15 IST</code>, uses today&apos;s 5-min bars (<code>60d</code> backtest), and a <code>1.5× ATR</code> stop.
            </p>
            <p>
              <strong>Preview Mode:</strong> Checking Preview in <em>Analyze</em> tests anytime without logging to <code>data/trading.db</code> or triggering the duplicate-position lock.
            </p>
            <p>
              <strong>Advisory Only:</strong> Cash equities only (no F&amp;O); automated order placement is disabled.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
