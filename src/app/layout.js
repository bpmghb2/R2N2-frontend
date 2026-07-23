import './globals.css';
import Providers from './providers';
import RegisterSW from '../components/RegisterSW';

export const metadata = {
  title: 'RN Gerenciadora',
  description: 'Sistema R2DN — Gerenciamento de Cotações/Compras',
  manifest: '/manifest.json',
  icons: {
    // .ico servido pela convenção do App Router (src/app/favicon.ico).
    // PNGs por tamanho, iguais ao ProjetoCRU (index.html).
    icon: [
      { url: '/icon-16.png', type: 'image/png', sizes: '16x16' },
      { url: '/icon-32.png', type: 'image/png', sizes: '32x32' },
      { url: '/icon-48.png', type: 'image/png', sizes: '48x48' },
      { url: '/icon-192.png', type: 'image/png', sizes: '192x192' },
    ],
    apple: [
      { url: '/icon-192.png', sizes: '180x180' },
      { url: '/icon-512.png' },
    ],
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
    <html lang="pt-BR" suppressHydrationWarning>
      <body className="font-sans" suppressHydrationWarning>
        <RegisterSW />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
