import { useEffect, useState } from "react"
import { ClipboardCheck, Loader2, RefreshCw } from "lucide-react"
import { api, type DecisionRow, type LessonRow } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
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
import { actionBadge } from "@/components/AnalyzePanel"

export function DecisionsPanel() {
  const [decisions, setDecisions] = useState<DecisionRow[]>([])
  const [lessons, setLessons] = useState<LessonRow[]>([])
  const [running, setRunning] = useState(false)

  const load = async () => {
    const data = await api.decisions()
    setDecisions(data.decisions)
    setLessons(data.lessons)
  }

  useEffect(() => {
    load()
  }, [])

  const runReview = async () => {
    setRunning(true)
    try {
      await api.runReview()
      await load()
    } finally {
      setRunning(false)
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle>Logged Decisions & Outcomes</CardTitle>
              <CardDescription>Every live analysis decision, its horizon, and post-mortem score.</CardDescription>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={load}>
                <RefreshCw className="h-3.5 w-3.5" />
                Refresh
              </Button>
              <Button size="sm" onClick={runReview} disabled={running}>
                {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ClipboardCheck className="h-3.5 w-3.5" />}
                Run Review
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <TableContainer label="Logged decisions" className="max-h-[380px]">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Symbol</TableHead>
                  <TableHead>Segment</TableHead>
                  <TableHead>Action</TableHead>
                  <TableHead>Price</TableHead>
                  <TableHead>Rule</TableHead>
                  <TableHead>Outcome</TableHead>
                  <TableHead>Net %</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {decisions.map((d) => (
                  <TableRow key={d.id}>
                    <th className="p-3 text-left font-semibold">{d.symbol}</th>
                    <TableCell className="capitalize">{d.segment}</TableCell>
                    <TableCell>{actionBadge(d.action)}</TableCell>
                    <TableCell>{d.price ? `₹${d.price.toFixed(2)}` : "-"}</TableCell>
                    <TableCell>{d.driving_rule || "-"}</TableCell>
                    <TableCell>
                      {d.evaluated ? (
                        <Badge variant={d.correct ? "bull" : "bear"}>{d.outcome_reason || "scored"}</Badge>
                      ) : (
                        <Badge variant="secondary">open / pending</Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      {d.net_pct !== null && d.net_pct !== undefined ? `${d.net_pct.toFixed(2)}%` : "-"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Post-Mortem Lessons</CardTitle>
          <CardDescription>Lessons extracted from losing trades to guard future Judge checks.</CardDescription>
        </CardHeader>
        <CardContent>
          {lessons.length === 0 ? (
            <p className="text-sm text-[var(--muted-foreground)]">No lessons recorded yet.</p>
          ) : (
            <div className="space-y-2">
              {lessons.map((l) => (
                <div key={l.id} className="rounded-md border border-[var(--border)] p-3 text-sm">
                  <div className="flex items-center gap-2 text-xs text-[var(--muted-foreground)]">
                    <Badge variant="secondary">{l.segment}</Badge>
                    <span>{l.failure_type}</span>
                    <span>•</span>
                    <span>{l.signature}</span>
                  </div>
                  <p className="mt-1">{l.lesson}</p>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
