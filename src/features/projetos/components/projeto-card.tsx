'use client';

import { createElement, forwardRef, type HTMLAttributes } from 'react';
import Link from 'next/link';
import { AlertCircle, Clock, MoreHorizontal, Pencil } from 'lucide-react';
import { iconePorChave } from '@/lib/icons';
import { cn } from '@/lib/cn';
import { Badge } from '@/components/ui/badge';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { formatarMoeda } from '@/lib/money';
import type { ProjetoComRelacoes } from '../queries';
import { COLUNAS_KANBAN, type StatusDoQuadro } from '../schema';

export interface ProjetoCardProps extends HTMLAttributes<HTMLDivElement> {
  projeto: ProjetoComRelacoes;
  onMover?: (status: StatusDoQuadro) => void;
  onEditar?: () => void;
  /** Card original enquanto a cópia flutuante está sendo arrastada. */
  fantasma?: boolean;
  /** Cópia que segue o dedo/cursor durante o arraste. */
  flutuando?: boolean;
}

/**
 * Card do quadro de projetos. Arraste para trocar de etapa (no celular: segure e arraste),
 * ou use "Mover para" no menu. O lápis abre a edição sem sair do quadro.
 */
export const ProjetoCard = forwardRef<HTMLDivElement, ProjetoCardProps>(function ProjetoCard(
  { projeto, onMover, onEditar, fantasma, flutuando, className, ...props },
  ref,
) {
  const iconeServico = iconePorChave(projeto.servicoIcone);

  return (
    <div
      ref={ref}
      data-projeto-id={projeto.id}
      className={cn(
        'group relative rounded-2xl bg-card border border-border p-4 shadow-xs space-y-3 select-none touch-manipulation [-webkit-touch-callout:none]',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
        'transition-[opacity,border-color] duration-150',
        !flutuando && 'cursor-grab hover:border-accent/40',
        fantasma && 'opacity-35',
        flutuando && 'cursor-grabbing border-accent/50 shadow-float rotate-[1.5deg] scale-[1.03]',
        className,
      )}
      {...props}
    >
      {/* Topo: cliente, título e ações */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <span className="text-caption2 text-tertiary block truncate">{projeto.clienteNome}</span>
          <Link
            href={`/projetos/${projeto.id}`}
            draggable={false}
            className="text-subhead font-semibold text-label hover:text-accent transition-colors block truncate mt-0.5"
          >
            {projeto.titulo}
          </Link>
        </div>

        {!flutuando && (
          <div className="flex shrink-0 items-center -mr-1.5 -mt-1">
            <button
              type="button"
              onClick={onEditar}
              className="size-8 rounded-lg flex items-center justify-center text-tertiary hover:text-label hover:bg-card-secondary transition-colors cursor-pointer"
              aria-label={`Editar ${projeto.titulo}`}
            >
              <Pencil className="size-4" />
            </button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="size-8 rounded-lg flex items-center justify-center text-tertiary hover:text-label hover:bg-card-secondary transition-colors cursor-pointer"
                  aria-label={`Mover ${projeto.titulo} para outra etapa`}
                >
                  <MoreHorizontal className="size-4" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <div className="px-2 py-1.5 text-caption2 font-medium text-tertiary">
                  Mover para
                </div>
                {COLUNAS_KANBAN.map((col) => (
                  <DropdownMenuItem
                    key={col.status}
                    onClick={() => onMover?.(col.status)}
                    disabled={col.status === projeto.status}
                    className={cn(
                      'text-caption1 flex items-center justify-between',
                      col.status === projeto.status && 'font-semibold text-accent',
                    )}
                  >
                    <span>{col.titulo}</span>
                    {col.status === projeto.status && (
                      <span className="size-1.5 rounded-full bg-accent" />
                    )}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}
      </div>

      {/* Serviço e prazo */}
      <div className="flex items-center justify-between gap-2 text-caption2">
        <div className="inline-flex min-w-0 items-center gap-1.5 px-2 py-0.5 rounded-md bg-card-secondary border border-border/40 text-secondary">
          {createElement(iconeServico, {
            className: 'size-3.5 shrink-0',
            style: { color: projeto.servicoCor },
          })}
          <span className="truncate max-w-[120px]">{projeto.servicoNome}</span>
        </div>

        <span
          className={cn(
            'inline-flex shrink-0 items-center gap-1 font-medium tabular-nums',
            projeto.estaAtrasado ? 'text-red-600 dark:text-red-400 font-semibold' : 'text-tertiary',
          )}
        >
          {projeto.estaAtrasado ? (
            <AlertCircle className="size-3 shrink-0" />
          ) : (
            <Clock className="size-3 shrink-0" />
          )}
          {projeto.prazoRotulo}
        </span>
      </div>

      {/* Valor, revisões e pagamento */}
      <div className="pt-2 border-t border-border/40 flex items-center justify-between gap-2">
        <div>
          <span className="text-caption2 text-tertiary block">Valor total</span>
          <span className="text-callout font-semibold text-label tabular-nums">
            {formatarMoeda(projeto.valorTotalCentavos)}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span
            className="text-caption2 text-tertiary tabular-nums"
            title="Revisões usadas / incluídas"
          >
            {projeto.revisoesUsadas}/{projeto.revisoesIncluidas} rev.
          </span>

          {projeto.statusPagamento === 'pago' ? (
            <Badge variant="sucesso">Pago</Badge>
          ) : projeto.statusPagamento === 'parcial' ? (
            <Badge variant="aviso">Parcial</Badge>
          ) : (
            <Badge variant="outline">Pendente</Badge>
          )}
        </div>
      </div>
    </div>
  );
});
