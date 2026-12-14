import { Inter } from "next/font/google";
import "./globals.css";
import {ReactNode} from "react";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export const metadata = { title: "Voyage Ops" };

export default function RootLayout({ children } : {children : ReactNode}) {
  return (
    <html lang="en" className={inter.variable}>
      <body>{children}</body>
    </html>
  );
}