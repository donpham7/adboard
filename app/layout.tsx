import type { Metadata } from "next"
import { Geist } from "next/font/google"

import { Toaster } from "@/components/ui/sonner"
import { TooltipProvider } from "@/components/ui/tooltip"

import "./globals.css"

// One family for everything, numbers included (design/DESIGN.md: no code font).
const geist = Geist({
  variable: "--font-geist",
  subsets: ["latin"],
})

export const metadata: Metadata = {
  title: {
    default: "ClearPath Adboard",
    template: "%s · Adboard",
  },
  description: "Marketing compliance review for ClearPath Financial.",
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geist.variable} h-full`}>
      <body className="flex min-h-full flex-col">
        <TooltipProvider delay={400}>{children}</TooltipProvider>
        <Toaster position="bottom-right" />
      </body>
    </html>
  )
}
