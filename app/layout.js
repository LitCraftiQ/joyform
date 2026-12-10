import './globals.css';
export const metadata = { title: 'JoyForm', description: 'Forms that never save duplicates' };
export const viewport = { width: 'device-width', initialScale: 1 };
export default function RootLayout({ children }) {
  return (<html lang="en"><body>{children}</body></html>);
}
