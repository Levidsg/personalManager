import type { Metadata, Viewport } from 'next';
import { Cormorant_Garamond, Inter } from 'next/font/google';
import { cookies } from 'next/headers';
import type { ReactNode } from 'react';
import './globals.css';
import { AppShell } from '@/components/shell/app-shell';
import { getPendencias } from '@/features/pendencias/queries';
import { getIdentidade } from '@/features/identidade/queries';
import { sortearIndice } from '@/features/frases/frases';

// Roda antes da hidratação: se a frase já apareceu nesta sessão, esconde o HTML dela
// de imediato (sem piscar numa recarga).
const SCRIPT_FRASE_VISTA =
  "try{if(sessionStorage.getItem('frase_vista')==='1')document.documentElement.setAttribute('data-frase-vista','')}catch(e){}";

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

const cormorant = Cormorant_Garamond({
  subsets: ['latin'],
  weight: ['500', '600'],
  style: ['normal', 'italic'],
  variable: '--font-cormorant',
  display: 'swap',
});

export async function generateMetadata(): Promise<Metadata> {
  const { nomeApp } = await getIdentidade();
  return {
    title: nomeApp,
    description: 'Controle financeiro pessoal e estúdio freelancer.',
    appleWebApp: {
      capable: true,
      statusBarStyle: 'black-translucent',
      title: nomeApp,
    },
    robots: {
      index: false,
      follow: false,
    },
  };
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f5f5f7' },
    { media: '(prefers-color-scheme: dark)', color: '#000000' },
  ],
};

export default async function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  const cookieStore = await cookies();
  const aparenciaCookie = cookieStore.get('controle_aparencia')?.value;
  const aparencia =
    aparenciaCookie === 'claro' || aparenciaCookie === 'escuro'
      ? aparenciaCookie
      : undefined;

  const ultimaFrase = Number(cookieStore.get('ultima_frase')?.value);
  const indiceFrase = sortearIndice(Number.isInteger(ultimaFrase) ? ultimaFrase : null);

  // Não aguarda: o ponto/aviso de pendências carrega em paralelo, sem segurar a página.
  const pendencias = getPendencias().catch((erro: unknown) => {
    console.error('[pendencias]', erro);
    return [];
  });

  return (
    <html
      lang="pt-BR"
      className={`${inter.variable} ${cormorant.variable}`}
      data-aparencia={aparencia}
      suppressHydrationWarning
    >
      <body className="antialiased">
        <script dangerouslySetInnerHTML={{ __html: SCRIPT_FRASE_VISTA }} />
        <AppShell pendencias={pendencias} identidade={getIdentidade()} indiceFrase={indiceFrase}>
          {children}
        </AppShell>
      </body>
    </html>
  );
}
