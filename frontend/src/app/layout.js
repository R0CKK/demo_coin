import './globals.css';
import { Newsreader, Geist, Geist_Mono } from 'next/font/google';
import ToastProvider from '../components/Toast';

const newsreader = Newsreader({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  style: ['normal', 'italic'],
  variable: '--font-serif',
  display: 'swap'
});

const geist = Geist({
  subsets: ['latin'],
  variable: '--font-sans',
  display: 'swap'
});

const geistMono = Geist_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
  display: 'swap'
});

export const metadata = {
  title: 'CarbonCoin — Verified Agroforestry Carbon Registry',
  description:
    'Satellite-verified agroforestry carbon removal accounting, parcel boundary governance, and CCTS-aligned offset settlement.'
};

export default function RootLayout({ children }) {
  return (
    <html
      lang="en"
      className={`${newsreader.variable} ${geist.variable} ${geistMono.variable}`}
    >
      <body>
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
