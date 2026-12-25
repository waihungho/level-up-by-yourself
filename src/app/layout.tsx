import type { Metadata } from "next";
import { Baloo_2, Fredoka, Geist, Geist_Mono, Nunito, Pixelify_Sans } from "next/font/google";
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

// TEMPORARY: fonts of the three candidate looks (all SIL Open Font License, served by the game
// itself). None is preloaded, so today's look downloads nothing new. Keep only the winner's.
const nunito = Nunito({ variable: "--font-nunito", subsets: ["latin"], weight: ["400", "700", "800"], preload: false });
const fredoka = Fredoka({ variable: "--font-fredoka", subsets: ["latin"], weight: ["500", "600"], preload: false });
const baloo = Baloo_2({ variable: "--font-baloo", subsets: ["latin"], weight: ["600", "700"], preload: false });
const pixelify = Pixelify_Sans({ variable: "--font-pixelify", subsets: ["latin"], weight: ["500", "600", "700"], preload: false });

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
    <html lang="en">
      <body
        className={`${geistSans.variable} ${geistMono.variable} ${nunito.variable} ${fredoka.variable} ${baloo.variable} ${pixelify.variable} antialiased`}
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
