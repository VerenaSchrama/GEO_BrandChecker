import { Client } from "@notionhq/client"
import type { PageObjectResponse } from "@notionhq/client/build/src/api-endpoints"

// ── Notion ────────────────────────────────────────────────────────────────────

function parseNotionId(url: string): string | null {
  const match = url.match(/([a-f0-9]{32})(?:[?#]|$)/i)
  if (!match) return null
  const id = match[1]
  return `${id.slice(0, 8)}-${id.slice(8, 12)}-${id.slice(12, 16)}-${id.slice(16, 20)}-${id.slice(20)}`
}

function extractTitle(page: PageObjectResponse): string {
  for (const prop of Object.values(page.properties)) {
    if (prop.type === "title") {
      return prop.title.map((t) => t.plain_text).join("").trim()
    }
  }
  return ""
}

async function fetchNotionDatabasePrompts(
  notion: Client,
  id: string
): Promise<string[]> {
  const prompts: string[] = []
  let cursor: string | undefined

  do {
    const res = await notion.databases.query({
      database_id: id,
      start_cursor: cursor,
      page_size: 100,
    })
    for (const result of res.results) {
      if (result.object === "page") {
        const title = extractTitle(result as PageObjectResponse)
        if (title) prompts.push(title)
      }
    }
    cursor = res.has_more ? (res.next_cursor ?? undefined) : undefined
  } while (cursor)

  return prompts
}

async function fetchNotionPagePrompts(
  notion: Client,
  id: string
): Promise<string[]> {
  const prompts: string[] = []
  const res = await notion.blocks.children.list({ block_id: id, page_size: 100 })

  for (const block of res.results) {
    const b = block as Record<string, any>
    const richText = b[b.type]?.rich_text
    if (Array.isArray(richText)) {
      const text = richText.map((t: any) => t.plain_text).join("").trim()
      if (text) prompts.push(text)
    }
    // Table rows: each cell's rich_text
    if (b.type === "table_row") {
      const firstCell: any[] = b.table_row?.cells?.[0] ?? []
      const text = firstCell.map((t: any) => t.plain_text).join("").trim()
      if (text) prompts.push(text)
    }
  }

  return prompts
}

async function fetchFromNotion(url: string, token: string): Promise<string[]> {
  const id = parseNotionId(url)
  if (!id) throw new Error("Kon geen geldig Notion ID vinden in de URL")

  const notion = new Client({ auth: token })

  // Try as database first, fall back to page
  try {
    const prompts = await fetchNotionDatabasePrompts(notion, id)
    if (prompts.length > 0) return prompts
  } catch {
    // not a database
  }

  return fetchNotionPagePrompts(notion, id)
}

// ── Google Sheets ─────────────────────────────────────────────────────────────

function buildSheetsCsvUrl(url: string): string | null {
  // https://docs.google.com/spreadsheets/d/{id}/edit#gid={gid}
  const idMatch = url.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/)
  if (!idMatch) return null
  const sheetId = idMatch[1]
  const gidMatch = url.match(/[#&]gid=(\d+)/)
  const gid = gidMatch ? gidMatch[1] : "0"
  return `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv&gid=${gid}`
}

function parseCsvFirstColumn(csv: string): string[] {
  return csv
    .split("\n")
    .map((line) => {
      // Handle quoted fields
      const col = line.startsWith('"')
        ? (line.match(/^"((?:[^"]|"")*)"/) ?? [])[1]?.replace(/""/g, '"') ?? line.split(",")[0]
        : line.split(",")[0]
      return col.trim()
    })
    .filter(Boolean)
}

async function fetchFromGoogleSheets(url: string): Promise<string[]> {
  const csvUrl = buildSheetsCsvUrl(url)
  if (!csvUrl) throw new Error("Kon geen Google Sheets ID vinden in de URL")

  const res = await fetch(csvUrl)
  if (!res.ok) {
    throw new Error(
      "Kon Google Sheet niet ophalen — controleer of de sheet openbaar is (Delen → Iedereen met de link)"
    )
  }

  const text = await res.text()
  return parseCsvFirstColumn(text)
}

// ── Router ─────────────────────────────────────────────────────────────────────

export async function fetchPromptsFromUrl(
  url: string,
  notionToken?: string
): Promise<string[]> {
  const trimmed = url.trim()

  if (trimmed.includes("notion.so") || trimmed.includes("notion.com")) {
    if (!notionToken?.trim()) {
      throw new Error(
        "Notion vereist een integratie-token. Voeg NOTION_TOKEN toe aan .env of vul hem in bij de instellingen."
      )
    }
    return fetchFromNotion(trimmed, notionToken.trim())
  }

  if (trimmed.includes("docs.google.com/spreadsheets")) {
    return fetchFromGoogleSheets(trimmed)
  }

  throw new Error(
    "URL niet herkend. Ondersteunde bronnen: Notion (notion.so) en Google Sheets (docs.google.com/spreadsheets)"
  )
}
