import type { Metadata } from "next";
import "../index.css";

export const metadata: Metadata = {
  title: "Rulebreakers Chess",
  description: "Realtime variant chess with Clerk login and Convex rooms.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
