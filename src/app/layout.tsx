import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, Oswald, Pinyon_Script } from "next/font/google";
import "./globals.css";

const oswald = Oswald({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-oswald",
  display: "swap",
});

const pinyonScript = Pinyon_Script({
  subsets: ["latin"],
  weight: ["400"],
  variable: "--font-script",
  display: "swap",
});

const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600"],
  style: ["normal", "italic"],
  variable: "--font-cormorant",
  display: "swap",
});

export const metadata: Metadata = {
  title: "EPOCH — Lost Empires",
  description:
    "Echoes beyond the frame. Wander through the cities of the past.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${oswald.variable} ${pinyonScript.variable} ${cormorant.variable}`}
    >
      <body className="overflow-x-hidden overflow-y-hidden bg-[#090604] text-[#efe6d6] antialiased selection:bg-[#b89762]/40 selection:text-[#f8f1e3]">
        {children}
      </body>
    </html>
  );
}
