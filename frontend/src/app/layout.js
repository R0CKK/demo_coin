import './globals.css';
import ToastProvider from '../components/Toast';

export const metadata = {
  title: 'CarbonCoin — Carbon Capitalization Marketplace',
  description: 'AI & Satellite-Powered Carbon Capitalization Marketplace under Viksit Bharat 2047 Roadmap',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>
        <ToastProvider>
          {children}
        </ToastProvider>
      </body>
    </html>
  );
}
