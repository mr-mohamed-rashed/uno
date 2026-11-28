import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: '🔴 كازينو أونو | UNO Casino',
  description: 'تحدي كروت الأونو السريع في صالة الكازينو، تصفية الكروت وسحب 4 وجلسات المتفرجين',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ar" dir="rtl">
      <body className="antialiased min-h-screen bg-[#031020] text-slate-100 overflow-x-hidden">
        {children}
      </body>
    </html>
  );
}
