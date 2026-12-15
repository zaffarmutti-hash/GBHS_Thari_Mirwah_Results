import { Cormorant_Garamond, Outfit } from 'next/font/google';
import './globals.css';

const display = Cormorant_Garamond({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-display',
});

const sans = Outfit({
  subsets: ['latin'],
  variable: '--font-sans',
});

export const metadata = {
  title: {
    default: 'GBHS Thari Mirwah',
    template: '%s · GBHS Thari Mirwah',
  },
  description:
    'Government Boys High School, Thari Mirwah — Classes VI to X, admissions, campus, notices, and official examination results.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${display.variable} ${sans.variable}`}>
      <body>{children}</body>
    </html>
  );
}
