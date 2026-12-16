import type { Metadata } from "next";
import "./globals.css";
import { Sidebar } from "@/components/Sidebar";

export const metadata: Metadata = {
  title: "修道冥想 & 海外联盟工作台",
  description: "基于 Monid 的国内外爆款雷达、修道冥想多账号运营、AI/数码双市场交叉评测与本地知识库",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body className="antialiased">
        <div className="flex min-h-screen">
          <Sidebar />
          <main className="flex-1 min-w-0 w-full px-5 py-5 lg:px-6 lg:py-5">
            {children}
          </main>
        </div>
      </body>
    </html>
  );
}
