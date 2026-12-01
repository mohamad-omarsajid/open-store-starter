import type { Metadata, Viewport } from "next";
import { Archivo, Cormorant_Garamond, DM_Sans, Inter, Inter_Tight, Manrope, Playfair_Display, Space_Grotesk } from "next/font/google";
import "./globals.css";

/*
 * Every font the theme can choose (src/config/site.ts → fontChoices), each as
 * a CSS variable --font-<id>. Browsers only download a font that is actually
 * used, so unused choices cost nothing. The theme maps --font-heading and
 * --font-body onto two of them (components/theme-style.tsx).
 */
const interTight = Inter_Tight({ variable: "--font-inter-tight", subsets: ["latin"], display: "swap" });
const inter = Inter({ variable: "--font-inter", subsets: ["latin"], display: "swap" });
const manrope = Manrope({ variable: "--font-manrope", subsets: ["latin"], display: "swap", preload: false });
const archivo = Archivo({ variable: "--font-archivo", subsets: ["latin"], display: "swap", preload: false });
const spaceGrotesk = Space_Grotesk({ variable: "--font-space-grotesk", subsets: ["latin"], display: "swap", preload: false });
const dmSans = DM_Sans({ variable: "--font-dm-sans", subsets: ["latin"], display: "swap", preload: false });
const playfair = Playfair_Display({ variable: "--font-playfair", subsets: ["latin"], display: "swap", preload: false });
const cormorant = Cormorant_Garamond({ variable: "--font-cormorant", subsets: ["latin"], weight: ["400", "500", "600", "700"], display: "swap", preload: false });
const fonts = [interTight, inter, manrope, archivo, spaceGrotesk, dmSans, playfair, cormorant];

// Store pages set their own title and description from the site settings.
export const metadata: Metadata = {
  title: "Store",
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${fonts.map((f) => f.variable).join(" ")} antialiased`} suppressHydrationWarning>
      {/* suppressHydrationWarning: browser extensions (e.g. ColorZilla) add attributes to <body> before React loads */}
      <body className="flex min-h-dvh flex-col" suppressHydrationWarning>{children}</body>
    </html>
  );
}
