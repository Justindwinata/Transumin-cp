import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import './globals.css';
import './redesign.css';
import './companion.css';
import './playful.css';
import './atlas.css';

export const metadata: Metadata = {
  title: 'TRANSUM-IN NEXUS',
  description:
    'Development foundation for an adaptive urban mobility decision-support system.',
};

export default function RootLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
