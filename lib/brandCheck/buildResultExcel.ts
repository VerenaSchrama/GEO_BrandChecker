import ExcelJS from "exceljs"
import { detectBrand } from "./detectBrand"
import type { PromptResults } from "./runModels"

const ARGB_YELLOW  = "FFFFFF00"
const ARGB_RED     = "FFFFC7C7"
const ARGB_HEADER  = "FFD0D8E8"
const ARGB_TOTALS  = "FFE8EDF5"

interface ResultRow {
  prompt: string
  results: PromptResults
}

export async function buildResultExcel(
  rows: ResultRow[],
  brand: string
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet("Resultaten")

  sheet.columns = [
    { header: "Prompt",        key: "prompt",       width: 50 },
    { header: "GPT-4o",        key: "gpt",          width: 65 },
    { header: "Gemini",        key: "gemini",        width: 65 },
    { header: "Claude",        key: "claude",        width: 65 },
    { header: "GPT count",     key: "gptCount",     width: 12 },
    { header: "Gemini count",  key: "geminiCount",  width: 14 },
    { header: "Claude count",  key: "claudeCount",  width: 14 },
  ]

  // Style header row
  const headerRow = sheet.getRow(1)
  headerRow.eachCell((cell) => {
    cell.font      = { bold: true }
    cell.fill      = { type: "pattern", pattern: "solid", fgColor: { argb: ARGB_HEADER } }
    cell.alignment = { vertical: "middle" }
  })
  headerRow.height = 20

  // ── Pre-process all rows to know totals before writing ──────────────────────
  const totals    = { gpt: 0, gemini: 0, claude: 0 }
  const mentioned = { gpt: 0, gemini: 0, claude: 0 }

  type ProcessedRow = {
    prompt: string
    gptText: string
    geminiText: string
    claudeText: string
    gptMatch: { found: boolean; count: number }
    geminiMatch: { found: boolean; count: number }
    claudeMatch: { found: boolean; count: number }
    gptIsError: boolean
    geminiIsError: boolean
    claudeIsError: boolean
  }

  const processed: ProcessedRow[] = rows.map(({ prompt, results }) => {
    const gptText    = results.gpt.text    ?? `[FOUT: ${results.gpt.error}]`
    const geminiText = results.gemini.text ?? `[FOUT: ${results.gemini.error}]`
    const claudeText = results.claude.text ?? `[FOUT: ${results.claude.error}]`

    const gptMatch    = detectBrand(gptText,    brand)
    const geminiMatch = detectBrand(geminiText,  brand)
    const claudeMatch = detectBrand(claudeText,  brand)

    totals.gpt    += gptMatch.count
    totals.gemini += geminiMatch.count
    totals.claude += claudeMatch.count
    if (gptMatch.found)    mentioned.gpt++
    if (geminiMatch.found) mentioned.gemini++
    if (claudeMatch.found) mentioned.claude++

    return {
      prompt,
      gptText, geminiText, claudeText,
      gptMatch, geminiMatch, claudeMatch,
      gptIsError:    !results.gpt.text,
      geminiIsError: !results.gemini.text,
      claudeIsError: !results.claude.text,
    }
  })

  // ── Totals row (row 2, right below header) ───────────────────────────────────
  const n = rows.length
  const pct = (x: number) => (n > 0 ? `${((x / n) * 100).toFixed(1)}%` : "0%")

  const totalsRow = sheet.addRow({
    prompt:       `Totaal (${n} prompts)`,
    gpt:          `${mentioned.gpt} / ${n} vermeldingen  (${pct(mentioned.gpt)})`,
    gemini:       `${mentioned.gemini} / ${n} vermeldingen  (${pct(mentioned.gemini)})`,
    claude:       `${mentioned.claude} / ${n} vermeldingen  (${pct(mentioned.claude)})`,
    gptCount:     totals.gpt,
    geminiCount:  totals.gemini,
    claudeCount:  totals.claude,
  })
  totalsRow.eachCell((cell) => {
    cell.font      = { bold: true }
    cell.fill      = { type: "pattern", pattern: "solid", fgColor: { argb: ARGB_TOTALS } }
    cell.alignment = { vertical: "middle", wrapText: false }
  })
  totalsRow.height = 24

  // ── Data rows ─────────────────────────────────────────────────────────────────
  for (const p of processed) {
    const row = sheet.addRow({
      prompt:       p.prompt,
      gpt:          p.gptText,
      gemini:       p.geminiText,
      claude:       p.claudeText,
      gptCount:     p.gptMatch.count,
      geminiCount:  p.geminiMatch.count,
      claudeCount:  p.claudeMatch.count,
    })

    row.height = 80
    row.getCell("prompt").alignment = { wrapText: true, vertical: "top" }

    const applyCell = (key: string, found: boolean, isError: boolean) => {
      const cell = row.getCell(key)
      cell.alignment = { wrapText: true, vertical: "top" }
      if (isError) {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: ARGB_RED } }
      } else if (found) {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: ARGB_YELLOW } }
      }
    }

    applyCell("gpt",    p.gptMatch.found,    p.gptIsError)
    applyCell("gemini", p.geminiMatch.found,  p.geminiIsError)
    applyCell("claude", p.claudeMatch.found,  p.claudeIsError)
  }

  // ── Samenvatting sheet ────────────────────────────────────────────────────────
  const summary = workbook.addWorksheet("Samenvatting")
  summary.columns = [
    { header: "Model",                    key: "model", width: 20 },
    { header: "Totaal vermeldingen",      key: "total", width: 22 },
    { header: "Prompts met vermelding",   key: "count", width: 24 },
    { header: "% prompts met vermelding", key: "pct",   width: 26 },
  ]

  const summaryHeader = summary.getRow(1)
  summaryHeader.eachCell((cell) => {
    cell.font = { bold: true }
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: ARGB_HEADER } }
  })

  summary.addRow({ model: "GPT-4o",          total: totals.gpt,    count: mentioned.gpt,    pct: pct(mentioned.gpt) })
  summary.addRow({ model: "Gemini 2.0 Flash", total: totals.gemini, count: mentioned.gemini, pct: pct(mentioned.gemini) })
  summary.addRow({ model: "Claude Sonnet",    total: totals.claude, count: mentioned.claude, pct: pct(mentioned.claude) })
  summary.addRow({})
  summary.addRow({ model: `Merk: "${brand}"`, total: `Totaal prompts: ${n}` })

  const buf = await workbook.xlsx.writeBuffer()
  return Buffer.from(buf)
}
