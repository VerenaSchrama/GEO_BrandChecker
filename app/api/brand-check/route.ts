import { NextRequest, NextResponse } from "next/server"
import { parsePrompts } from "@/lib/brandCheck/parsePrompts"
import { fetchPromptsFromUrl } from "@/lib/brandCheck/fetchFromUrl"
import { parsePastedTable } from "@/lib/brandCheck/parsePastedTable"
import { runAllModels } from "@/lib/brandCheck/runModels"
import { buildResultExcel } from "@/lib/brandCheck/buildResultExcel"

export const maxDuration = 120

export async function POST(req: NextRequest) {
  const form = await req.formData()

  const brand = (form.get("brand") as string | null)?.trim()
  if (!brand) {
    return NextResponse.json({ error: "Merknaam is verplicht" }, { status: 400 })
  }

  const openaiKey =
    ((form.get("openaiKey") as string) || "").trim() || process.env.OPENAI_API_KEY || ""
  const geminiKey =
    ((form.get("geminiKey") as string) || "").trim() || process.env.GEMINI_API_KEY || ""
  const anthropicKey =
    ((form.get("anthropicKey") as string) || "").trim() || process.env.ANTHROPIC_API_KEY || ""
  const notionToken =
    ((form.get("notionToken") as string) || "").trim() || process.env.NOTION_TOKEN || ""

  // Resolve prompts from URL, uploaded file, or pasted table
  let prompts: string[]

  const sourceUrl = (form.get("sourceUrl") as string | null)?.trim()
  const pastedTable = (form.get("pastedTable") as string | null)?.trim()

  if (sourceUrl) {
    try {
      prompts = await fetchPromptsFromUrl(sourceUrl, notionToken)
    } catch (e) {
      return NextResponse.json(
        { error: e instanceof Error ? e.message : "Kon prompts niet ophalen via URL" },
        { status: 400 }
      )
    }
  } else if (pastedTable) {
    const colIndex = Math.max(0, parseInt((form.get("pasteColIndex") as string) || "1", 10) - 1)
    prompts = parsePastedTable(pastedTable, colIndex)
  } else {
    const file = form.get("file") as File | null
    if (!file) {
      return NextResponse.json(
        { error: "Geef een bestand, een URL of geplakte tekst op" },
        { status: 400 }
      )
    }
    const hasHeader = form.get("hasHeader") === "true"
    const arrayBuffer = await file.arrayBuffer()
    prompts = await parsePrompts(arrayBuffer, hasHeader)
  }

  if (!prompts.length) {
    return NextResponse.json(
      { error: "Geen prompts gevonden in de opgegeven bron" },
      { status: 400 }
    )
  }

  const rows: { prompt: string; results: Awaited<ReturnType<typeof runAllModels>> }[] = []
  for (const prompt of prompts) {
    const results = await runAllModels(prompt, {
      openai: openaiKey,
      gemini: geminiKey,
      anthropic: anthropicKey,
    })
    rows.push({ prompt, results })
  }

  const resultBuffer = await buildResultExcel(rows, brand)

  return new NextResponse(new Uint8Array(resultBuffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="brand-check-resultaten.xlsx"`,
    },
  })
}
