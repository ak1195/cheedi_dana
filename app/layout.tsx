import type { Metadata, Viewport } from "next";
import { Baloo_2, Mukta } from "next/font/google";
import "./globals.css";

const baloo = Baloo_2({ variable: "--font-baloo", subsets: ["latin"], weight: ["600", "700"] });
const mukta = Mukta({ variable: "--font-mukta", subsets: ["latin"], weight: ["400", "600"] });

export const metadata: Metadata = {
  title: "Cheedi Daana",
  description: "Refine your whole wheat bread, one bake at a time.",
  applicationName: "Cheedi Daana",
  appleWebApp: { capable: true, title: "Cheedi Daana", statusBarStyle: "black" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#000000",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${baloo.variable} ${mukta.variable}`}>
      <body>{children}</body>
    </html>
  );
}
