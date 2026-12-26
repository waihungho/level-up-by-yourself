import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { WalletProvider } from "@/components/WalletProvider";
import { UnifiedWalletProvider } from "@/hooks/useUnifiedWallet";
import { GameProvider } from "@/components/GameProvider";
import { NavBar } from "@/components/NavBar";
import { SignInHost } from "@/components/sign-in/SignInHost";

// Both fonts are under the SIL Open Font License and served by the game itself (src/fonts).
const nunito = localFont({ src: "../fonts/nunito-latin.woff2", variable: "--font-nunito", weight: "400 900", display: "swap" });
// The pixel face is for titles only. It is declared WITHOUT digits (unicode-range), so every
// number falls through to Nunito and can't be misread. No size-adjusted fallback either:
// it would sit between the two and catch the digits.
const pixelify = localFont({
  src: "../fonts/pixelify-sans-latin.woff2",
  variable: "--font-pixelify",
  weight: "400 700",
  display: "swap",
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0020-002F, U+003A-007E, U+00A0-00FF" }],
});

export const metadata: Metadata = {
  title: "Level Up By Yourself",
  description: "A Solana-connected idle/collection game",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${nunito.variable} ${pixelify.variable}`}>
      <body className="antialiased">
        <WalletProvider>
          <UnifiedWalletProvider>
            <GameProvider>
              {children}
              <NavBar />
              <SignInHost />
            </GameProvider>
          </UnifiedWalletProvider>
        </WalletProvider>
      </body>
    </html>
  );
}
