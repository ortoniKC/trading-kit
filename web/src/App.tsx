import { useEffect, useState } from "react"
import { ShieldCheck } from "lucide-react"
import { api, type HealthResponse, type Segment } from "@/lib/api"
import { Badge } from "@/components/ui/badge"
import { TabButton, TabsList } from "@/components/ui/tabs"
import { ThemeToggle } from "@/components/ThemeToggle"
import { AnalyzePanel } from "@/components/AnalyzePanel"
import { DiscoverPanel } from "@/components/DiscoverPanel"
import { BacktestPanel } from "@/components/BacktestPanel"
import { WatchlistPanel } from "@/components/WatchlistPanel"
import { DecisionsPanel } from "@/components/DecisionsPanel"
import { PaperTradesPanel } from "@/components/PaperTradesPanel"
import { HelpPanel } from "@/components/HelpPanel"

type TabId = "analyze" | "discover" | "backtest" | "watchlist" | "decisions" | "paper" | "help"

export default function App() {
  const [tab, setTab] = useState<TabId>("discover")
  const [health, setHealth] = useState<HealthResponse | null>(null)
  const [selectedSymbol, setSelectedSymbol] = useState("TRENT")
  const [selectedSegment, setSelectedSegment] = useState<Segment>("swing")

  useEffect(() => {
    api.health().then(setHealth).catch(() => setHealth(null))
  }, [])

  const jumpToAnalyze = (symbol: string, segment: Segment) => {
    setSelectedSymbol(symbol)
    setSelectedSegment(segment)
    setTab("analyze")
  }

  return (
    <div className="min-h-screen bg-[var(--background)] text-[var(--foreground)]">
      <header className="border-b border-[var(--border)] bg-[var(--card)]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <span className="text-lg font-bold tracking-tight">trading-kit</span>
            <Badge variant="secondary" className="gap-1">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
              Advisory Only
            </Badge>
            {health && (
              <>
                <Badge variant={health.kite_logged_in ? "bull" : "wait"}>
                  {health.kite_logged_in
                    ? `Kite Ready (${health.kite_token_date})`
                    : "Kite Login Needed (./setup.sh login)"}
                </Badge>
                <span className="hidden text-xs text-[var(--muted-foreground)] sm:inline">
                  {health.model}
                </span>
              </>
            )}
          </div>
          <ThemeToggle />
        </div>

        <div className="mx-auto max-w-6xl px-4">
          <TabsList label="Trading kit sections">
            <TabButton selected={tab === "discover"} onClick={() => setTab("discover")}>
              Discover & Screener
            </TabButton>
            <TabButton selected={tab === "analyze"} onClick={() => setTab("analyze")}>
              Analyze
            </TabButton>
            <TabButton selected={tab === "backtest"} onClick={() => setTab("backtest")}>
              Backtest
            </TabButton>
            <TabButton selected={tab === "watchlist"} onClick={() => setTab("watchlist")}>
              Watchlist & Universe
            </TabButton>
            <TabButton selected={tab === "decisions"} onClick={() => setTab("decisions")}>
              Decisions & Review
            </TabButton>
            <TabButton selected={tab === "paper"} onClick={() => setTab("paper")}>
              Paper Trades
            </TabButton>
            <TabButton selected={tab === "help"} onClick={() => setTab("help")}>
              Help
            </TabButton>
          </TabsList>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6">
        <div hidden={tab !== "discover"}>
          <DiscoverPanel onSelectSymbol={jumpToAnalyze} />
        </div>
        {tab === "analyze" && (
          <AnalyzePanel key={`${selectedSymbol}-${selectedSegment}`} initialSymbol={selectedSymbol} initialSegment={selectedSegment} />
        )}
        {tab === "backtest" && <BacktestPanel />}
        {tab === "watchlist" && <WatchlistPanel />}
        {tab === "decisions" && <DecisionsPanel />}
        {tab === "paper" && <PaperTradesPanel />}
        {tab === "help" && <HelpPanel />}
      </main>
    </div>
  )
}
