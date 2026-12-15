import type { Metadata } from "next";
import { Figtree, Instrument_Sans, JetBrains_Mono } from "next/font/google";
import { AuthProvider } from "@/components/AuthProvider";
import { ChristmasSky } from "@/components/ChristmasSky";
import { SnowfallCanvas } from "@/components/SnowfallCanvas";
import "./globals.css";

const instrumentSans = Instrument_Sans({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-instrument-sans",
  display: "swap",
});

const figtree = Figtree({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-figtree",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Mindful AI: Guided Meditation, Breathing, and Reflection",
  description:
    "Quiet, private mindfulness practice with streaming AI meditations, voice narration, multi-turn reflection journaling, and an interactive breathing pacer.",
};

const FOUC_THEME_SCRIPT =
  'try{var t=localStorage.getItem("color-scheme");var m=document.querySelector(\'meta[name="color-scheme"]\');var d=new Date();var hol=d.getMonth()===11||(d.getMonth()===0&&d.getDate()<=7);if(t==="winter"||(!t&&hol)){document.documentElement.dataset.season="winter";m.content="dark"}else if(t==="light"||t==="dark"){m.content=t}}catch(e){}';

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${instrumentSans.variable} ${figtree.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <meta name="color-scheme" content="light dark" />
        <script dangerouslySetInnerHTML={{ __html: FOUC_THEME_SCRIPT }} />
      </head>
      <body>
        <AuthProvider>
          <SnowfallCanvas />
          <ChristmasSky />
          {children}
        </AuthProvider>
      </body>
    </html>
  );
}
