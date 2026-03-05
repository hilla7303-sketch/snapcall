import type { Metadata } from "next";
import { Bebas_Neue, Source_Serif_4 } from "next/font/google";
import "./globals.css";

const bebas = Bebas_Neue({
  variable: "--font-display",
  subsets: ["latin"],
  weight: "400",
});

const sourceSerif = Source_Serif_4({
  variable: "--font-body",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "ChipIn.us — The Great American Golf Trip",
  description:
    "Reverse-search golf travel. Enter a budget per person and get instant, bookable trip packages with golf, lodging, and events.",
  manifest: "/manifest.webmanifest",
  themeColor: "#0a1020",
  appleWebApp: {
    title: "ChipIn.us",
    statusBarStyle: "black-translucent",
  },
  icons: {
    icon: "/logo-chipin.png",
    apple: "/logo-chipin.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${bebas.variable} ${sourceSerif.variable} antialiased`}>
        {children}
      </body>
    </html>
  );
}
