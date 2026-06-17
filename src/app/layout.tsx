import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";
import { ThemeProvider } from "@/components/theme-provider";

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
      <head>
        {/* Inline script to prevent flash of unstyled content (FOUC).
            Sets the dark/light class on <html> before React hydrates,
            based on localStorage or system preference. */}
        <script dangerouslySetInnerHTML={{ __html: `(function(){try{var t=localStorage.getItem('theme')||'dark';var m=window.matchMedia('(prefers-color-scheme: dark)').matches;if(t==='dark'||(t==='system'&&m)){document.documentElement.classList.add('dark')}else{document.documentElement.classList.remove('dark')}}catch(e){document.documentElement.classList.add('dark')}})()` }} />
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-background text-foreground`}
      >
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          enableSystem
          disableTransitionOnChange
        >
          {children}
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  );
}
