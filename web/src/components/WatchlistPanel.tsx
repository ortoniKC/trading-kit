import { useEffect, useState } from "react"
import { Loader2, Save } from "lucide-react"
import { api } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

export function WatchlistPanel() {
  const [swingText, setSwingText] = useState("")
  const [intradayText, setIntradayText] = useState("")
  const [universeText, setUniverseText] = useState("")
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)

  useEffect(() => {
    api.watchlist().then((w) => {
      setSwingText(w.swing.join("\n"))
      setIntradayText(w.intraday.join("\n"))
      setUniverseText(w.universe.join("\n"))
    })
  }, [])

  const splitLines = (s: string) =>
    s
      .split(/[\n,]+/)
      .map((x) => x.trim().toUpperCase())
      .filter(Boolean)

  const save = async () => {
    setSaving(true)
    setMsg(null)
    try {
      await api.saveWatchlist({
        swing: splitLines(swingText),
        intraday: splitLines(intradayText),
        universe: splitLines(universeText),
      })
      setMsg("Saved watchlist.json and data/universe.txt.")
    } catch (err) {
      setMsg(err instanceof Error ? err.message : String(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle>Watchlist & Universe</CardTitle>
            <CardDescription>
              One NSE equity symbol per line (no F&O). Changes write directly to watchlist.json and data/universe.txt.
            </CardDescription>
          </div>
          <Button onClick={save} disabled={saving}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Save Changes
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {msg && <div className="rounded-md bg-[var(--muted)] p-2.5 text-sm">{msg}</div>}
        <div className="grid gap-4 md:grid-cols-3">
          <div>
            <label htmlFor="wl-swing" className="mb-1.5 block text-xs font-medium text-[var(--muted-foreground)]">
              Swing Watchlist (CNC)
            </label>
            <textarea
              id="wl-swing"
              rows={12}
              value={swingText}
              onChange={(e) => setSwingText(e.target.value)}
              className="w-full rounded-md border border-[var(--border)] bg-transparent p-3 font-mono text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400"
            />
          </div>
          <div>
            <label htmlFor="wl-intraday" className="mb-1.5 block text-xs font-medium text-[var(--muted-foreground)]">
              Intraday Watchlist (MIS)
            </label>
            <textarea
              id="wl-intraday"
              rows={12}
              value={intradayText}
              onChange={(e) => setIntradayText(e.target.value)}
              className="w-full rounded-md border border-[var(--border)] bg-transparent p-3 font-mono text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400"
            />
          </div>
          <div>
            <label htmlFor="wl-universe" className="mb-1.5 block text-xs font-medium text-[var(--muted-foreground)]">
              Discover Universe (data/universe.txt)
            </label>
            <textarea
              id="wl-universe"
              rows={12}
              value={universeText}
              onChange={(e) => setUniverseText(e.target.value)}
              className="w-full rounded-md border border-[var(--border)] bg-transparent p-3 font-mono text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400"
            />
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
