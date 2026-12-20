'use client';

import { useMemo, useOptimistic, useRef, useState, useTransition } from 'react';
import { Moeda } from '@/components/ui/moeda';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCorners,
  defaultDropAnimationSideEffects,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
  type DropAnimation,
} from '@dnd-kit/core';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { cn } from '@/lib/cn';
import { toast } from '@/components/ui/toast';
import { formatarMoeda, somar } from '@/lib/money';
import { atualizarStatusProjeto } from '../actions';
import type { OpcoesDeProjeto, ProjetoComRelacoes } from '../queries';
import { COLUNAS_KANBAN, tituloDoStatus, type StatusDoQuadro } from '../schema';
import { ProjetoCard } from './projeto-card';
import { EditarProjetoSheet, type ProjetoEditavel } from './editar-projeto-sheet';
import { plural } from '@/lib/plural';

gsap.registerPlugin(useGSAP);

const EASE_SAIDA = 'cubic-bezier(0.22, 1, 0.36, 1)';

const DURACAO_SOLTAR_MS = 240;

const animacaoDeSoltar: DropAnimation = {
  duration: DURACAO_SOLTAR_MS,
  easing: EASE_SAIDA,
  sideEffects: defaultDropAnimationSideEffects({ styles: { active: { opacity: '0.35' } } }),
};

type Movimento = { id: string; status: StatusDoQuadro };

function paraEdicao(p: ProjetoComRelacoes): ProjetoEditavel {
  return {
    id: p.id,
    clienteId: p.clienteId,
    servicoId: p.servicoId,
    titulo: p.titulo,
    descricao: p.descricao,
    valorTotalCentavos: p.valorTotalCentavos,
    prazoEntrega: p.prazoEntrega,
    revisoesIncluidas: p.revisoesIncluidas,
    revisoesUsadas: p.revisoesUsadas,
    horasEstimadas: p.horasEstimadas,
    totalRecebidoCentavos: p.totalRecebidoCentavos,
  };
}

/* ---------- Card arrastável ---------- */

function CardArrastavel({
  projeto,
  onMover,
  onEditar,
}: {
  projeto: ProjetoComRelacoes;
  onMover: (status: StatusDoQuadro) => void;
  onEditar: () => void;
}) {
  const { setNodeRef, attributes, listeners, isDragging } = useDraggable({
    id: projeto.id,
    data: { status: projeto.status },
    // O card tem link e botões dentro: "group" evita um botão dentro de outro.
    attributes: { role: 'group', roleDescription: 'card arrastável' },
  });

  return (
    <ProjetoCard
      ref={setNodeRef}
      projeto={projeto}
      onMover={onMover}
      onEditar={onEditar}
      fantasma={isDragging}
      {...attributes}
      {...listeners}
      onKeyDown={(e) => {
        // Enter/espaço no título ou nos botões do card não devem iniciar o arraste pelo teclado.
        if (e.target !== e.currentTarget) return;
        listeners?.onKeyDown?.(e);
      }}
      aria-label={`${projeto.titulo}, ${projeto.clienteNome}`}
    />
  );
}

/* ---------- Coluna (área de soltar) ---------- */

function Coluna({
  status,
  titulo,
  projetos,
  arrastando,
  children,
}: {
  status: StatusDoQuadro;
  titulo: string;
  projetos: ProjetoComRelacoes[];
  arrastando: boolean;
  children: React.ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  const total = somar(projetos.map((p) => p.valorTotalCentavos));

  return (
    <section
      ref={setNodeRef}
      aria-label={`${titulo}: ${plural(projetos.length, 'projeto', 'projetos')}`}
      className={cn(
        'flex w-[85vw] max-w-[340px] shrink-0 flex-col rounded-2xl border p-3 sm:w-[300px]',
        'transition-[background-color,border-color,box-shadow] duration-150',
        !arrastando && 'snap-start',
        isOver
          ? 'border-accent/50 bg-accent/8 ring-2 ring-accent/20'
          : 'border-border/80 bg-card-secondary/50',
      )}
    >
      <header className="flex items-center justify-between border-b border-border/60 pb-3">
        <div className="flex items-center gap-2">
          <h3 className="text-caption1 font-semibold text-label">{titulo}</h3>
          <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full border border-border/60 bg-card px-1 text-caption2 font-semibold text-secondary tabular-nums">
            {projetos.length}
          </span>
        </div>
        <span className="text-caption2 font-semibold text-tertiary tabular-nums">
          {formatarMoeda(total)}
        </span>
      </header>

      <div className="min-h-[120px] flex-1 space-y-3 pt-3">
        {projetos.length === 0 ? (
          <div
            className={cn(
              'flex h-24 items-center justify-center rounded-xl border border-dashed text-caption2 transition-colors',
              isOver ? 'border-accent/60 text-accent' : 'border-border/60 text-tertiary',
            )}
          >
            {arrastando ? 'Solte aqui' : 'Nenhum projeto'}
          </div>
        ) : (
          children
        )}
      </div>
    </section>
  );
}

/* ---------- Quadro ---------- */

export function ProjetosKanban({
  projetos,
  opcoes,
}: {
  projetos: ProjetoComRelacoes[];
  opcoes: OpcoesDeProjeto;
}) {
  const quadroRef = useRef<HTMLDivElement>(null);
  const [, startTransition] = useTransition();
  const [otimistas, aplicarMovimento] = useOptimistic(
    projetos,
    (atual: ProjetoComRelacoes[], mov: Movimento) =>
      atual.map((p) => (p.id === mov.id ? { ...p, status: mov.status } : p)),
  );

  const [arrastandoId, setArrastandoId] = useState<string | null>(null);
  const [concluirPendente, setConcluirPendente] = useState<ProjetoComRelacoes | null>(null);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [editorAberto, setEditorAberto] = useState(false);

  const sensores = useSensors(
    // Mouse: arrasta depois de 6px, então clique em link/botão continua funcionando.
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    // Toque: segurar ~0,2s inicia o arraste; deslizar rápido continua rolando as colunas.
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    useSensor(KeyboardSensor),
  );

  const { context } = useGSAP({ scope: quadroRef });

  /** Resposta visual ao soltar: o card "assenta" na nova etapa com um brilho de destaque. */
  const destacarCard = (id: string) => {
    const alvo = quadroRef.current?.querySelector<HTMLElement>(`[data-projeto-id="${id}"]`);
    if (!alvo || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // Adicionada ao contexto do useGSAP: é revertida se o quadro desmontar no meio.
    context.add(() =>
      gsap.fromTo(
        alvo,
        { scale: 1.03, boxShadow: '0 0 0 2px var(--color-accent), 0 8px 24px rgb(0 0 0 / 0.12)' },
        {
          scale: 1,
          boxShadow: '0 0 0 0px var(--color-accent), 0 1px 2px rgb(0 0 0 / 0.04)',
          duration: 0.6,
          ease: 'power3.out',
          clearProps: 'transform,boxShadow',
        },
      ),
    );
  };

  const moverProjeto = (projeto: ProjetoComRelacoes, status: StatusDoQuadro) => {
    if (projeto.status === status) return;

    // Concluir com parcelas em aberto pede uma decisão antes (§8.1).
    if (status === 'concluido' && projeto.statusPagamento !== 'pago') {
      setConcluirPendente(projeto);
      return;
    }

    startTransition(async () => {
      aplicarMovimento({ id: projeto.id, status });
      try {
        await atualizarStatusProjeto(projeto.id, status);
        toast.sucesso(`"${projeto.titulo}" movido para ${tituloDoStatus(status)}.`);
      } catch (err: unknown) {
        toast.erro(err instanceof Error ? err.message : 'Não foi possível mover o projeto.');
      }
    });
    // Espera a cópia flutuante pousar antes de destacar.
    window.setTimeout(() => destacarCard(projeto.id), DURACAO_SOLTAR_MS);
  };

  const concluir = (registrarRecebimentos: boolean) => {
    const projeto = concluirPendente;
    setConcluirPendente(null);
    if (!projeto) return;
    startTransition(async () => {
      aplicarMovimento({ id: projeto.id, status: 'concluido' });
      try {
        await atualizarStatusProjeto(projeto.id, 'concluido', {
          registrarRecebimentosPendentes: registrarRecebimentos,
        });
        toast.sucesso(
          registrarRecebimentos
            ? 'Projeto concluído e parcelas pendentes registradas como recebidas.'
            : 'Projeto concluído. As parcelas continuam como estavam.',
        );
      } catch (err: unknown) {
        toast.erro(err instanceof Error ? err.message : 'Não foi possível concluir o projeto.');
      }
    });
    window.setTimeout(() => destacarCard(projeto.id), 60);
  };

  const aoComecar = (e: DragStartEvent) => {
    setArrastandoId(String(e.active.id));
    navigator.vibrate?.(8);
  };

  const aoSoltar = (e: DragEndEvent) => {
    setArrastandoId(null);
    const projeto = otimistas.find((p) => p.id === e.active.id);
    const destino = e.over?.id as StatusDoQuadro | undefined;
    if (projeto && destino) moverProjeto(projeto, destino);
  };

  const porColuna = useMemo(
    () =>
      COLUNAS_KANBAN.map((col) => ({
        ...col,
        projetos: otimistas.filter((p) => p.status === col.status),
      })),
    [otimistas],
  );

  const emAberto = somar(
    otimistas
      .filter((p) => p.status !== 'concluido' && p.status !== 'cancelado')
      .map((p) => p.valorTotalCentavos),
  );
  const aReceber = somar(
    otimistas.filter((p) => p.status !== 'cancelado').map((p) => p.totalAReceberCentavos),
  );

  const arrastado = otimistas.find((p) => p.id === arrastandoId) ?? null;
  const editando = otimistas.find((p) => p.id === editandoId) ?? null;

  return (
    <div ref={quadroRef} className="space-y-4">
      {/* Resumo do quadro */}
      <div className="rounded-2xl bg-card border border-border p-4">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <span className="text-caption2 text-tertiary block">Em aberto</span>
            <span className="text-title3 font-semibold text-label tabular-nums">
              <Moeda centavos={emAberto} />
            </span>
          </div>
          <div className="text-right">
            <span className="text-caption2 text-tertiary block">A receber</span>
            <span className="text-title3 font-semibold text-accent tabular-nums">
              <Moeda centavos={aReceber} />
            </span>
          </div>
        </div>
        <p className="mt-3 border-t border-separator pt-2.5 text-caption2 text-tertiary lg:hidden">
          Segure um card e arraste para trocar de etapa.
        </p>
      </div>

      <DndContext
        sensors={sensores}
        collisionDetection={closestCorners}
        // Rolagem automática mais calma: no celular cada coluna ocupa quase a tela toda.
        autoScroll={{ threshold: { x: 0.12, y: 0.1 }, acceleration: 4 }}
        onDragStart={aoComecar}
        onDragEnd={aoSoltar}
        onDragCancel={() => setArrastandoId(null)}
        accessibility={{
          screenReaderInstructions: {
            draggable:
              'Para mover um projeto, pressione espaço ou enter, use as setas para escolher a etapa e pressione espaço de novo para soltar. Esc cancela.',
          },
          announcements: {
            onDragStart: ({ active }) =>
              `Projeto ${otimistas.find((p) => p.id === active.id)?.titulo ?? ''} selecionado.`,
            onDragOver: ({ over }) =>
              over
                ? `Sobre a etapa ${tituloDoStatus(over.id as StatusDoQuadro)}.`
                : 'Fora das etapas.',
            onDragEnd: ({ over }) =>
              over
                ? `Solto em ${tituloDoStatus(over.id as StatusDoQuadro)}.`
                : 'Arraste cancelado.',
            onDragCancel: () => 'Arraste cancelado.',
          },
        }}
      >
        <div
          className={cn(
            'scrollbar-none flex w-full gap-4 overflow-x-auto pt-1 pb-4',
            // A rolagem com "snap" briga com a rolagem automática durante o arraste.
            !arrastado && 'snap-x snap-mandatory',
          )}
        >
          {porColuna.map((col) => (
            <Coluna
              key={col.status}
              status={col.status}
              titulo={col.titulo}
              projetos={col.projetos}
              arrastando={arrastado !== null}
            >
              {col.projetos.map((projeto) => (
                <CardArrastavel
                  key={projeto.id}
                  projeto={projeto}
                  onMover={(status) => moverProjeto(projeto, status)}
                  onEditar={() => {
                    setEditandoId(projeto.id);
                    setEditorAberto(true);
                  }}
                />
              ))}
            </Coluna>
          ))}
        </div>

        <DragOverlay dropAnimation={animacaoDeSoltar}>
          {arrastado ? <ProjetoCard projeto={arrastado} flutuando /> : null}
        </DragOverlay>
      </DndContext>

      <EditarProjetoSheet
        projeto={editando ? paraEdicao(editando) : null}
        clientes={opcoes.clientes}
        servicos={opcoes.servicos}
        aberto={editorAberto}
        onAbertoChange={setEditorAberto}
      />

      {/* Concluir com parcelas pendentes (§8.1) */}
      {concluirPendente && (
        <div
          className="fixed inset-0 z-50 flex animate-fade items-end justify-center bg-overlay p-4 pb-[max(1rem,var(--safe-bottom))] backdrop-blur-xs sm:items-center"
          onClick={() => setConcluirPendente(null)}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="titulo-concluir"
            className="w-full max-w-sm animate-pop space-y-4 rounded-2xl border border-border bg-card p-5 shadow-float"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 id="titulo-concluir" className="text-subhead font-semibold text-label">
              Concluir &quot;{concluirPendente.titulo}&quot;
            </h3>
            <p className="text-footnote leading-relaxed text-secondary">
              Ainda há {formatarMoeda(concluirPendente.totalAReceberCentavos)} em parcelas
              pendentes. Registrar tudo como recebido hoje?
            </p>
            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                autoFocus
                onClick={() => concluir(true)}
                className="h-11 w-full rounded-xl bg-accent-fill px-3 text-subhead font-semibold text-on-accent transition-colors active:bg-accent-fill-pressed"
              >
                Registrar recebimento e concluir
              </button>
              <button
                type="button"
                onClick={() => concluir(false)}
                className="h-11 w-full rounded-xl bg-fill px-3 text-subhead font-medium text-label transition-colors active:bg-fill-2"
              >
                Só concluir
              </button>
              <button
                type="button"
                onClick={() => setConcluirPendente(null)}
                className="h-9 w-full text-footnote text-tertiary transition-colors hover:text-label"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
