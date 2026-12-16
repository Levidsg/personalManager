'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useLayoutEffect, useRef } from 'react';
import { cn } from '@/lib/cn';
import { PontoPendencia } from '@/features/pendencias/components/pendencias';

export const SECOES_FREELA = [
  { rotulo: 'Projetos', href: '/projetos' },
  { rotulo: 'Recebimentos', href: '/recebimentos' },
  { rotulo: 'Clientes', href: '/clientes' },
  { rotulo: 'Serviços', href: '/servicos' },
  { rotulo: 'Horas e meta', href: '/freela' },
] as const;

/**
 * Navegação entre as seções do Freela no celular: qualquer seção fica a 1 toque,
 * sem voltar ao hub. No desktop a barra lateral já faz esse papel.
 */
export function FreelaNav() {
  const pathname = usePathname();
  const ativoRef = useRef<HTMLAnchorElement>(null);

  // Mantém a seção ativa visível quando a barra rola horizontalmente.
  useLayoutEffect(() => {
    ativoRef.current?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [pathname]);

  return (
    <nav
      aria-label="Seções do Freela"
      className="mx-[calc(var(--gutter)*-1)] mb-5 overflow-x-auto px-gutter scrollbar-none lg:hidden"
    >
      <ul className="flex w-max gap-1.5">
        {SECOES_FREELA.map((secao) => {
          const ativo = pathname === secao.href || pathname.startsWith(`${secao.href}/`);
          return (
            <li key={secao.href} className="relative">
              <Link
                ref={ativo ? ativoRef : undefined}
                href={secao.href}
                aria-current={ativo ? 'page' : undefined}
                className={cn(
                  'flex h-9 items-center rounded-full px-4 text-footnote font-medium transition-colors duration-150',
                  ativo
                    ? 'bg-accent-fill text-on-accent'
                    : 'bg-fill text-label-2 active:bg-fill-2',
                )}
              >
                {secao.rotulo}
              </Link>
              {/* "/freela" agrega as outras seções; o ponto só faz sentido nas seções reais. */}
              {secao.href !== '/freela' && (
                <PontoPendencia rota={secao.href} className="absolute right-1 top-0.5" />
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
