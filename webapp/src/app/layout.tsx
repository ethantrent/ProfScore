import type { Metadata } from 'next';
import { Inter, Outfit } from 'next/font/google';
import './globals.css';

const inter = Inter({ 
  subsets: ['latin'],
  variable: '--font-sans',
});

const outfit = Outfit({ 
  subsets: ['latin'],
  variable: '--font-display',
});

export const metadata: Metadata = {
  title: 'ProfScore Scheduler — Optimize Your Classes',
  description: 'Generate the perfect college schedule optimized by RateMyProfessors ratings.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${inter.variable} ${outfit.variable}`}>
      <body>
        <main className="app-container">
          <nav className="navbar glass-panel">
            <div className="navbar-logo">
              <span className="logo-icon">⭐</span>
              <span className="logo-text">ProfScore</span>
            </div>
            <div className="navbar-links">
              <a href="https://chrome.google.com/webstore" target="_blank" rel="noreferrer" className="btn-secondary">
                Get Extension
              </a>
            </div>
          </nav>
          {children}
        </main>
      </body>
    </html>
  );
}
