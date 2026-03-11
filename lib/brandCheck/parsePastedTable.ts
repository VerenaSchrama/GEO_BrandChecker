/**
 * Parses pasted table text into a list of prompts.
 *
 * Supports:
 *  - Tab-separated (copied from Excel / Google Sheets)
 *  - Pipe-separated (| col | col |) Notion markdown tables
 *
 * @param text       Raw pasted text
 * @param colIndex   Zero-based column index to extract (default 0 = first column)
 */
export function parsePastedTable(text: string, colIndex = 0): string[] {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)

  // Detect pipe-separated (Notion / markdown table)
  const isPipe = lines.some((l) => l.startsWith("|") || l.endsWith("|"))

  return lines
    .flatMap((line) => {
      // Skip markdown separator rows like |---|---|
      if (/^\|[-| :]+\|$/.test(line)) return []

      let cols: string[]
      if (isPipe) {
        // Strip leading/trailing pipes, then split
        cols = line.replace(/^\||\|$/g, "").split("|").map((c) => c.trim())
      } else {
        // Tab-separated
        cols = line.split("\t").map((c) => c.trim())
      }

      const val = cols[colIndex] ?? ""
      return val ? [val] : []
    })
}
