import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "AI Trading Copilot",
  description: "AI-powered MetaTrader 5 copilot — analyze, propose, execute. Z.ai by default, switchable to OpenRouter, Ollama, LM Studio, Google AI, NVIDIA, OpenAI, Anthropic.",
  keywords: ["MetaTrader 5", "MT5", "AI trading", "Z.ai", "trading copilot", "FX", "XAUUSD", "BTCUSD"],
  authors: [{ name: "AI Trading Copilot" }],
  icons: {
    icon: "https://z-cdn.chatglm.cn/z-ai/static/logo.svg",
  },
  openGraph: {
    title: "AI Trading Copilot",
    description: "AI-powered MetaTrader 5 copilot",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "AI Trading Copilot",
    description: "AI-powered MetaTrader 5 copilot",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-background text-foreground`}
      >
        {children}
        <Toaster />
      </body>
    </html>
  );
}
