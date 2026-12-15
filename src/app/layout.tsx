import type { Metadata } from 'next';
import './globals.css';
import './studio.css';
export const metadata: Metadata = {
  title:
    process.env.DOMORA_ENV === 'development' ? 'Domora razvoj · Testno okolje' : 'Domora · Dom pod nadzorom',
  description: 'Zaseben pregled stroškov in dokumentov tvojega doma.',
  robots: { index: false, follow: false },
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="sl">
      <body>{children}</body>
    </html>
  );
}
