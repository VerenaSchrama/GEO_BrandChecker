"use client"

import { useState } from "react"

type SourceMode = "upload" | "url" | "paste"

export default function BrandCheckPage() {
  const [sourceMode, setSourceMode] = useState<SourceMode>("upload")
  const [file, setFile] = useState<File | null>(null)
  const [hasHeader, setHasHeader] = useState(true)
  const [sourceUrl, setSourceUrl] = useState("")
  const [pastedTable, setPastedTable] = useState("")
  const [pasteColIndex, setPasteColIndex] = useState(1) // 1-based column number
  const [brand, setBrand] = useState("")
  const [notionToken, setNotionToken] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)

  const isNotionUrl = sourceUrl.includes("notion")

  async function handleRun() {
    const sourceReady =
      sourceMode === "upload" ? !!file :
      sourceMode === "url" ? !!sourceUrl.trim() :
      !!pastedTable.trim()
    if (!sourceReady || !brand.trim()) return

    setLoading(true)
    setError(null)
    setDone(false)

    try {
      const form = new FormData()
      form.append("brand", brand.trim())
      if (notionToken.trim()) form.append("notionToken", notionToken.trim())

      if (sourceMode === "upload" && file) {
        form.append("file", file)
        form.append("hasHeader", String(hasHeader))
      } else if (sourceMode === "url") {
        form.append("sourceUrl", sourceUrl.trim())
      } else {
        form.append("pastedTable", pastedTable.trim())
        form.append("pasteColIndex", String(pasteColIndex))
      }

      const res = await fetch("/api/brand-check", { method: "POST", body: form })

      if (!res.ok) {
        const body = await res.json().catch(() => ({ error: "Onbekende fout" }))
        setError(body.error ?? "Verzoek mislukt")
        return
      }

      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = "brand-check-resultaten.xlsx"
      a.click()
      URL.revokeObjectURL(url)
      setDone(true)
    } catch {
      setError("Er is iets misgegaan. Controleer de console voor details.")
    } finally {
      setLoading(false)
    }
  }

  const sourceReady =
    sourceMode === "upload" ? !!file :
    sourceMode === "url" ? !!sourceUrl.trim() :
    !!pastedTable.trim()
  const canRun = sourceReady && !!brand.trim() && !loading

  return (
    <main className="mx-auto max-w-2xl p-8">
      <h1 className="mb-2 text-2xl font-semibold text-slate-800">Brand Check</h1>
      <p className="mb-8 text-sm text-slate-600">
        Laad prompts via een Excel-bestand, Notion-database of Google Sheet. De tool
        runt elke prompt in GPT-4o, Gemini en Claude en exporteert de antwoorden met
        highlighting wanneer het merk wordt genoemd.
      </p>

      <div className="space-y-6">

        {/* Source toggle */}
        <div>
          <label className="mb-2 block text-sm font-medium text-slate-700">
            Bron van prompts
          </label>
          <div className="flex gap-2 flex-wrap">
            {([
              { mode: "upload" as SourceMode, label: "Upload Excel (.xlsx)" },
              { mode: "url" as SourceMode, label: "Plak een link" },
              { mode: "paste" as SourceMode, label: "Plak een tabel" },
            ]).map(({ mode, label }) => (
              <button
                key={mode}
                type="button"
                onClick={() => { setSourceMode(mode); setError(null); setDone(false) }}
                className={`rounded-md px-4 py-2 text-sm font-medium transition-colors ${
                  sourceMode === mode
                    ? "bg-slate-800 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Upload mode */}
        {sourceMode === "upload" && (
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Excel-bestand (.xlsx) *
            </label>
            <input
              type="file"
              accept=".xlsx"
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null)
                setError(null)
                setDone(false)
              }}
              className="block w-full text-sm text-slate-600 file:mr-4 file:rounded-md file:border-0 file:bg-slate-200 file:px-4 file:py-2 file:text-slate-800 hover:file:bg-slate-300"
            />
            <label className="mt-2 flex items-center gap-2 text-sm text-slate-600">
              <input
                type="checkbox"
                checked={hasHeader}
                onChange={(e) => setHasHeader(e.target.checked)}
                className="rounded"
              />
              Eerste rij is koptekst (overslaan)
            </label>
          </div>
        )}

        {/* URL mode */}
        {sourceMode === "url" && (
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Link naar Notion-database of Google Sheet *
              </label>
              <input
                type="text"
                value={sourceUrl}
                onChange={(e) => { setSourceUrl(e.target.value); setError(null) }}
                placeholder="https://www.notion.so/... of https://docs.google.com/spreadsheets/..."
                className="w-full rounded border border-slate-300 px-3 py-2 text-sm"
              />
              <p className="mt-1 text-xs text-slate-500">
                Google Sheet moet openbaar zijn (Delen → Iedereen met de link).
                Notion vereist een integratie-token (zie hieronder).
              </p>
            </div>

            {/* Notion token — only show when URL looks like Notion */}
            {isNotionUrl && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 space-y-3">
                <p className="text-sm font-semibold text-amber-900">
                  Eenmalige instelling: Notion integratie
                </p>

                <p className="text-xs text-amber-800">
                  Notion staat externe apps niet zomaar toe om je database te lezen.
                  Je moet zelf een gratis &quot;integratie&quot; aanmaken en die toegang
                  geven tot deze specifieke database. Dit doe je één keer.
                </p>

                <ol className="space-y-2 text-xs text-amber-800 list-none">
                  <li className="flex gap-2">
                    <span className="flex-shrink-0 font-bold">1.</span>
                    <span>
                      Ga naar{" "}
                      <a
                        href="https://www.notion.so/my-integrations"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline font-medium"
                      >
                        notion.so/my-integrations
                      </a>{" "}
                      en klik op <strong>New integration</strong>. Geef het een naam
                      (bijv. &quot;Brand Check&quot;) en klik op <strong>Save</strong>.
                    </span>
                  </li>
                  <li className="flex gap-2">
                    <span className="flex-shrink-0 font-bold">2.</span>
                    <span>
                      Kopieer de <strong>Internal Integration Token</strong>{" "}
                      (begint met <span className="font-mono">secret_</span>) en plak
                      hem hieronder.
                    </span>
                  </li>
                  <li className="flex gap-2">
                    <span className="flex-shrink-0 font-bold">3.</span>
                    <span>
                      Open de Notion-database die je wilt gebruiken. Klik rechtsboven
                      op <strong>···</strong> → <strong>Verbindingen</strong> →
                      zoek je integratie en klik <strong>Bevestigen</strong>.
                    </span>
                  </li>
                </ol>

                <div>
                  <label className="mb-1 block text-xs font-medium text-amber-800">
                    Integratie-token *
                  </label>
                  <input
                    type="password"
                    value={notionToken}
                    onChange={(e) => setNotionToken(e.target.value)}
                    placeholder="secret_..."
                    className="w-full rounded border border-amber-300 bg-white px-3 py-1.5 text-sm"
                  />
                  <p className="mt-1 text-xs text-amber-700">
                    De token wordt niet opgeslagen. Zet hem in <span className="font-mono">.env</span>{" "}
                    als <span className="font-mono">NOTION_TOKEN=secret_...</span> om dit te
                    onthouden.
                  </p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Paste mode */}
        {sourceMode === "paste" && (
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Geplakte tabel *
              </label>
              <textarea
                value={pastedTable}
                onChange={(e) => { setPastedTable(e.target.value); setError(null); setDone(false) }}
                placeholder={"Kopieer een tabel uit Excel, Notion of Google Sheets en plak hier.\nWerkt met tabs (Excel/Sheets) en pipes | (Notion)."}
                rows={8}
                className="w-full rounded border border-slate-300 px-3 py-2 text-sm font-mono leading-relaxed"
              />
            </div>

            {/* Column picker */}
            <div className="flex items-center gap-3">
              <label className="text-sm font-medium text-slate-700 whitespace-nowrap">
                Welke kolom bevat de prompts?
              </label>
              <div className="flex gap-1">
                {[1, 2, 3].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setPasteColIndex(n)}
                    className={`w-9 h-9 rounded text-sm font-medium transition-colors ${
                      pasteColIndex === n
                        ? "bg-slate-800 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
              <span className="text-xs text-slate-400">(kolom {pasteColIndex})</span>
            </div>

            {/* Live preview of parsed prompts */}
            {pastedTable.trim() && (() => {
              const isPipe = pastedTable.split(/\r?\n/).some((l) => { const t = l.trim(); return t.startsWith("|") || t.endsWith("|") })
              const preview = pastedTable
                .split(/\r?\n/)
                .map((l) => l.trim())
                .filter(Boolean)
                .filter((l) => !/^\|[-| :]+\|$/.test(l))
                .flatMap((line) => {
                  const cols = isPipe
                    ? line.replace(/^\||\|$/g, "").split("|").map((c) => c.trim())
                    : line.split("\t").map((c) => c.trim())
                  const val = cols[pasteColIndex - 1] ?? ""
                  return val ? [val] : []
                })
                .slice(0, 5)
              return preview.length > 0 ? (
                <div className="rounded border border-slate-200 bg-slate-50 px-3 py-2">
                  <p className="mb-1 text-xs font-medium text-slate-500">
                    Voorbeeld prompts (kolom {pasteColIndex}):
                  </p>
                  <ul className="space-y-0.5">
                    {preview.map((p, i) => (
                      <li key={i} className="truncate text-xs text-slate-700">• {p}</li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="text-xs text-red-500">
                  Kolom {pasteColIndex} is leeg — kies een andere kolom.
                </p>
              )
            })()}
          </div>
        )}

        {/* Brand name */}
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">
            Merknaam *
          </label>
          <input
            type="text"
            value={brand}
            onChange={(e) => setBrand(e.target.value)}
            placeholder="bijv. Xomnia"
            className="w-full rounded border border-slate-300 px-3 py-2 text-sm"
          />
          <p className="mt-1 text-xs text-slate-500">
            Detectie is niet hoofdlettergevoelig.
          </p>
        </div>

        {/* Run button */}
        <button
          onClick={handleRun}
          disabled={!canRun}
          className="rounded-md bg-slate-800 px-5 py-3 text-sm font-medium text-white hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? "Bezig met verwerken…" : "Run & download resultaten"}
        </button>

        {loading && (
          <p className="text-sm text-slate-500">
            Prompts worden verstuurd naar GPT-4o, Gemini en Claude. Dit kan even duren…
          </p>
        )}

        {done && !error && (
          <div className="rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-800">
            Klaar. Het Excel-bestand is gedownload.
          </div>
        )}

        {error && (
          <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-800">
            <p className="font-medium">Fout</p>
            <p className="mt-1 text-sm">{error}</p>
          </div>
        )}
      </div>

      {/* Legend */}
      <div className="mt-10 border-t border-slate-200 pt-6">
        <h2 className="mb-3 text-sm font-semibold text-slate-700">Legenda output Excel</h2>
        <div className="space-y-2 text-sm text-slate-600">
          <div className="flex items-center gap-3">
            <span className="inline-block h-4 w-8 rounded bg-yellow-200" />
            <span>Merk gevonden in antwoord</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="inline-block h-4 w-8 rounded bg-red-200" />
            <span>API-fout bij dit model</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="inline-block h-4 w-8 rounded bg-white border border-slate-200" />
            <span>Geen vermelding</span>
          </div>
        </div>
        <p className="mt-3 text-xs text-slate-400">
          Tab &quot;Samenvatting&quot;: totaal vermeldingen + % prompts met vermelding per model.
        </p>
      </div>
    </main>
  )
}
