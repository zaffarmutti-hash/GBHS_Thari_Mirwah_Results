import { Inter, JetBrains_Mono } from 'next/font/google';
import './portal.css';
import './teachers.css';

const portalSans = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-portal-sans',
  display: 'swap',
});

const portalMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['500', '600'],
  variable: '--font-portal-mono',
  display: 'swap',
});

export const metadata = { title: 'Secured staff portal' };

export default function PortalLayout({ children }) {
  return <div className={`${portalSans.variable} ${portalMono.variable}`}>{children}</div>;
}
