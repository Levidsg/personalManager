import type { MetadataRoute } from 'next';
import { getIdentidade } from '@/features/identidade/queries';

// Lê o nome salvo em Ajustes a cada pedido, não no build.
export const dynamic = 'force-dynamic';

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  // Nome definido em Ajustes → aparece embaixo do ícone na tela inicial.
  const { nomeApp } = await getIdentidade();
  return {
    name: nomeApp,
    short_name: nomeApp.slice(0, 12),
    description: 'Gestão financeira pessoal e estúdio freelancer em um único lugar.',
    start_url: '/',
    display: 'standalone',
    background_color: '#000000',
    theme_color: '#007AFF',
    icons: [
      { src: '/icons/icon-192.svg', sizes: '192x192', type: 'image/svg+xml', purpose: 'any' },
      { src: '/icons/icon-512.svg', sizes: '512x512', type: 'image/svg+xml', purpose: 'any' },
      {
        src: '/icons/icon-maskable-512.svg',
        sizes: '512x512',
        type: 'image/svg+xml',
        purpose: 'maskable',
      },
    ],
  };
}
