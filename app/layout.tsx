import type { Metadata } from "next"
import "./globals.css"

export const metadata: Metadata = {
  title: "Brand Check",
  description: "Test hoe vaak een merk wordt genoemd door GPT, Gemini en Claude",
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="nl">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        {children}
      </body>
    </html>
  )
}
