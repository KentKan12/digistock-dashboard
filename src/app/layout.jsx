import { Inter, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['500', '600', '700', '800'],
  variable: '--font-jakarta',
  display: 'swap',
});

export const metadata = {
  title: 'DigiStock — Internal Operations & Inventory Control Dashboard',
  description:
    'Dashboard operasional internal DigiStock untuk manajemen stok SKU, supplier, gudang, pesanan, pelanggan, dan tindak lanjut ulasan.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="id" className={`${inter.variable} ${plusJakarta.variable}`}>
      <body className="min-h-screen bg-[#F3F4F6] text-gray-900 antialiased font-sans">
        {children}
      </body>
    </html>
  );
}
