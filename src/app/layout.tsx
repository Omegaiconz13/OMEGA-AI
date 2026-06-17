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
  description: "AI-powered MetaTrader 5 copilot — analyze, propose, execute.",
  keywords: ["MetaTrader 5", "MT5", "AI trading", "Z.ai", "trading copilot"],
  authors: [{ name: "AI Trading Copilot" }],
  icons: { icon: "https://z-cdn.chatglm.cn/z-ai/static/logo.svg" },
};

// All valid themes
export const VALID_THEMES = ['light', 'dark', 'system', 'pine', 'onyx', 'plum', 'blueyellow', 'redcream', 'navysky'];

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Inline script to prevent FOUC — applies theme class before React hydrates */}
        <script dangerouslySetInnerHTML={{ __html: `
          (function(){
            try {
              var t = localStorage.getItem('theme') || 'dark';
              var customs = ['pine','onyx','plum','blueyellow','redcream','navysky'];
              var html = document.documentElement;
              html.classList.remove('dark','theme-pine','theme-onyx','theme-plum','theme-blueyellow','theme-redcream','theme-navysky');
              if (t === 'dark') {
                html.classList.add('dark');
              } else if (t === 'system') {
                if (window.matchMedia('(prefers-color-scheme: dark)').matches) html.classList.add('dark');
              } else if (customs.indexOf(t) >= 0) {
                html.classList.add('theme-' + t);
              }
            } catch(e) {
              document.documentElement.classList.add('dark');
            }
          })()
        ` }} />
      </head>
      <body className={`${geistSans.variable} ${geistMono.variable} antialiased bg-background text-foreground`}>
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          enableSystem
          disableTransitionOnChange
          themes={VALID_THEMES}
          value={{
            light: 'light',
            dark: 'dark',
            pine: 'theme-pine',
            onyx: 'theme-onyx',
            plum: 'theme-plum',
            blueyellow: 'theme-blueyellow',
            redcream: 'theme-redcream',
            navysky: 'theme-navysky',
          }}
        >
          {children}
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  );
}
