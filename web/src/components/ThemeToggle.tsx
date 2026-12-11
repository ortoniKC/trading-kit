import { useEffect, useState } from "react"
import { Moon, Sun } from "lucide-react"
import { Button } from "@/components/ui/button"

function getSystemScheme(): "light" | "dark" {
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"
}

function getEffectiveScheme(): "light" | "dark" {
  try {
    const stored = localStorage.getItem("color-scheme")
    if (stored === "light" || stored === "dark") return stored
  } catch {
    // ignore
  }
  return getSystemScheme()
}

export function ThemeToggle() {
  const [scheme, setScheme] = useState<"light" | "dark">(getEffectiveScheme)

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === "color-scheme") setScheme(getEffectiveScheme())
    }
    const mq = window.matchMedia("(prefers-color-scheme: dark)")
    const onMq = () => setScheme(getEffectiveScheme())
    window.addEventListener("storage", onStorage)
    mq.addEventListener("change", onMq)
    return () => {
      window.removeEventListener("storage", onStorage)
      mq.removeEventListener("change", onMq)
    }
  }, [])

  const toggle = () => {
    const next = scheme === "dark" ? "light" : "dark"
    const sys = getSystemScheme()
    const meta = document.querySelector('meta[name="color-scheme"]')
    try {
      if (next === sys) {
        localStorage.removeItem("color-scheme")
        if (meta) meta.setAttribute("content", "light dark")
      } else {
        localStorage.setItem("color-scheme", next)
        if (meta) meta.setAttribute("content", next)
      }
    } catch {
      if (meta) meta.setAttribute("content", next)
    }
    setScheme(next)
  }

  return (
    <Button
      variant="outline"
      size="icon"
      onClick={toggle}
      aria-label={scheme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
      title={scheme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
    >
      {scheme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </Button>
  )
}
