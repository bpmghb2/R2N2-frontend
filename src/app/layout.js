import './globals.css';
import Providers from './providers';
import RegisterSW from '../components/RegisterSW';

export const metadata = {
  title: 'RN Gerenciadora',
  description: 'Sistema R2DN — Gerenciamento de Cotações/Compras',
  manifest: '/manifest.json',
  icons: {
    icon: '/favicon.ico',
    apple: '/icon-192.png',
  },
};

export const viewport = {
  themeColor: '#0f172a',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
};

export default function RootLayout({ children }) {
  return (
    <html lang="pt-BR">
      <body className="font-sans">
        <RegisterSW />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
