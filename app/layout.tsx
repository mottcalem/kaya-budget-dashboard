import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Kaya Hotels · Media Budget Control",
  description: "Aylık dijital reklam bütçesi, pacing ve ay sonu risk dashboard'u.",
  icons: { icon: "/favicon.svg" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="tr"><body>{children}</body></html>;
}
