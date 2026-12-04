type LegalBlock =
  | { type: "h1" | "h2" | "h3"; text: string }
  | { type: "p"; text: string }
  | { type: "hr" }
  | { type: "ul"; items: string[] }

function stripMarkdownInline(text: string) {
  return text.replace(/\*\*(.+?)\*\*/g, "$1").trim()
}

function parseLegalMarkdown(source: string): LegalBlock[] {
  const blocks: LegalBlock[] = []
  const lines = source.replace(/\r\n/g, "\n").split("\n")
  let paragraph: string[] = []
  let listItems: string[] = []

  const flushParagraph = () => {
    if (paragraph.length === 0) return
    blocks.push({ type: "p", text: paragraph.join(" ") })
    paragraph = []
  }

  const flushList = () => {
    if (listItems.length === 0) return
    blocks.push({ type: "ul", items: listItems })
    listItems = []
  }

  for (const raw of lines) {
    const line = raw.trimEnd()
    const trimmed = line.trim()
    if (!trimmed) {
      flushParagraph()
      flushList()
      continue
    }
    if (trimmed === "---") {
      flushParagraph()
      flushList()
      blocks.push({ type: "hr" })
      continue
    }
    if (trimmed.startsWith("### ")) {
      flushParagraph()
      flushList()
      blocks.push({ type: "h3", text: stripMarkdownInline(trimmed.slice(4)) })
      continue
    }
    if (trimmed.startsWith("## ")) {
      flushParagraph()
      flushList()
      blocks.push({ type: "h2", text: stripMarkdownInline(trimmed.slice(3)) })
      continue
    }
    if (trimmed.startsWith("# ")) {
      flushParagraph()
      flushList()
      blocks.push({ type: "h1", text: stripMarkdownInline(trimmed.slice(2)) })
      continue
    }
    if (trimmed.startsWith("- ")) {
      flushParagraph()
      listItems.push(stripMarkdownInline(trimmed.slice(2)))
      continue
    }
    flushList()
    paragraph.push(stripMarkdownInline(trimmed))
  }
  flushParagraph()
  flushList()
  return blocks
}

export { parseLegalMarkdown }
export type { LegalBlock }