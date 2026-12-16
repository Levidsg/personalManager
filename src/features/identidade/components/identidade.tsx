'use client';

import { createContext, Suspense, use, type ReactNode } from 'react';
import type { Identidade } from '../tipos';

const PADRAO: Identidade = { nomeApp: 'Controle', nomeExibicao: null };
const IdentidadeContext = createContext<Promise<Identidade>>(Promise.resolve(PADRAO));

/** Recebe a promessa sem aguardar: o shell aparece na hora e o nome entra quando chegar. */
export function IdentidadeProvider({
  identidade,
  children,
}: {
  identidade: Promise<Identidade>;
  children: ReactNode;
}) {
  return <IdentidadeContext value={identidade}>{children}</IdentidadeContext>;
}

function NomeAppInterno({ inicial }: { inicial?: boolean }) {
  const { nomeApp } = use(use(IdentidadeContext));
  return <>{inicial ? nomeApp.slice(0, 1).toUpperCase() : nomeApp}</>;
}

/** Nome do app definido em Ajustes (ou só a inicial, para o selo da barra lateral). */
export function NomeApp({ inicial = false }: { inicial?: boolean }) {
  const fallback = inicial ? PADRAO.nomeApp.slice(0, 1) : PADRAO.nomeApp;
  return (
    <Suspense fallback={fallback}>
      <NomeAppInterno inicial={inicial} />
    </Suspense>
  );
}
