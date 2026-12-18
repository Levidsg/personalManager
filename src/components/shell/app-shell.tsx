'use client';

import { type ReactNode, useSyncExternalStore } from 'react';
import { cn } from '@/lib/cn';
import { IdentidadeProvider } from '@/features/identidade/components/identidade';
import { FraseDeAbertura } from '@/features/frases/components/frase-de-abertura';
import type { Identidade } from '@/features/identidade/tipos';
import { Sidebar } from '@/components/shell/sidebar';
import { TopBar } from '@/components/shell/top-bar';
import { TabBar } from '@/components/shell/tab-bar';
import { Fab } from '@/components/shell/fab';
import { Toaster } from '@/components/ui/toast';
import { CommandPalette } from '@/components/ui/command-palette';
import {
  AvisoPendencias,
  PendenciasProvider,
} from '@/features/pendencias/components/pendencias';
import type { Pendencia } from '@/features/pendencias/tipos';

const CHAVE_SIDEBAR = 'controle_sidebar_recolhida';

function getSidebarSnapshot(): boolean {
  return localStorage.getItem(CHAVE_SIDEBAR) === 'true';
}

function getSidebarServerSnapshot(): boolean {
  return false;
}

function subscribeSidebar(callback: () => void) {
  window.addEventListener('storage', callback);
  window.addEventListener('controle_sidebar_change', callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener('controle_sidebar_change', callback);
  };
}

export interface AppShellProps {
  children: ReactNode;
  pendencias: Promise<Pendencia[]>;
  identidade: Promise<Identidade>;
  /** Frase sorteada no servidor para a tela de abertura. */
  indiceFrase: number;
}

export function AppShell({ children, pendencias, identidade, indiceFrase }: AppShellProps) {
  const sidebarRecolhida = useSyncExternalStore(
    subscribeSidebar,
    getSidebarSnapshot,
    getSidebarServerSnapshot,
  );

  const toggleSidebar = () => {
    const proximo = !getSidebarSnapshot();
    localStorage.setItem(CHAVE_SIDEBAR, String(proximo));
    window.dispatchEvent(new Event('controle_sidebar_change'));
  };

  return (
    <IdentidadeProvider identidade={identidade}>
    <PendenciasProvider pendencias={pendencias}>
    <div className="flex min-h-screen bg-canvas text-label overflow-x-hidden max-w-full w-full">
      {/* Sidebar no desktop (fixa) */}
      <Sidebar recolhida={sidebarRecolhida} />
      <div
        className={cn(
          'hidden lg:block shrink-0 transition-all duration-200',
          sidebarRecolhida ? 'w-[var(--sidebar-w-collapsed)]' : 'w-[var(--sidebar-w)]',
        )}
        aria-hidden="true"
      />

      {/* Conteúdo principal */}
      <div className="flex flex-1 flex-col min-w-0 overflow-x-hidden max-w-full w-full">
        <TopBar
          onToggleSidebar={toggleSidebar}
          sidebarRecolhida={sidebarRecolhida}
        />

        <main className="flex-1 px-gutter py-4 lg:py-6 pb-[calc(var(--tabbar-h)+var(--safe-bottom)+2rem)] lg:pb-8 max-w-[var(--content-max)] w-full mx-auto min-w-0 overflow-x-hidden">
          <AvisoPendencias />
          {children}
        </main>
      </div>

      {/* Navegação e ações móveis */}
      <Fab />
      <TabBar />

      {/* Notificações toast com Desfazer */}
      <Toaster />

      {/* Paleta de comandos (⌘K) */}
      <CommandPalette />

      {/* Frase em tela cheia ao abrir o app */}
      <FraseDeAbertura indice={indiceFrase} />
    </div>
    </PendenciasProvider>
    </IdentidadeProvider>
  );
}
