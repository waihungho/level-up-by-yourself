import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import localFont from "next/font/local";
import "./globals.css";
import { WalletProvider } from "@/components/WalletProvider";
import { UnifiedWalletProvider } from "@/hooks/useUnifiedWallet";
import { GameProvider } from "@/components/GameProvider";
import { NavBar } from "@/components/NavBar";
import { LookSwitch } from "@/components/ui/LookSwitch";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// TEMPORARY: fonts of the three candidate looks (SIL Open Font License, files in src/fonts,
// served by the game itself). None is preloaded, so today's look downloads nothing new.
// Keep only the winner's.
const nunito = localFont({ src: "../fonts/nunito-latin.woff2", variable: "--font-nunito", weight: "400 900", preload: false });
const fredoka = localFont({ src: "../fonts/fredoka-latin.woff2", variable: "--font-fredoka", weight: "400 700", preload: false });
const baloo = localFont({ src: "../fonts/baloo2-latin.woff2", variable: "--font-baloo", weight: "400 800", preload: false });
const pixelify = localFont({ src: "../fonts/pixelify-sans-latin.woff2", variable: "--font-pixelify", weight: "400 700", preload: false });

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
    <html lang="en" className={`${nunito.variable} ${fredoka.variable} ${baloo.variable} ${pixelify.variable}`}>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        <WalletProvider>
          <UnifiedWalletProvider>
            <GameProvider>
              {children}
              <NavBar />
              <LookSwitch />
            </GameProvider>
          </UnifiedWalletProvider>
        </WalletProvider>
      </body>
    </html>
  );
}
