'use client';

import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { useRef, useState, useSyncExternalStore } from 'react';
import { NomeApp } from '@/features/identidade/components/identidade';
import { FRASES } from '../frases';

gsap.registerPlugin(useGSAP);

export const CHAVE_SESSAO_FRASE = 'frase_vista';
export const COOKIE_ULTIMA_FRASE = 'ultima_frase';

/**
 * Lido uma única vez, quando o módulo carrega no navegador e antes de a frase marcar
 * a sessão. Assim a frase aparece ao abrir o app, mas não a cada navegação ou recarga.
 */
const vistaAoCarregar = (() => {
  if (typeof window === 'undefined') return false;
  try {
    return sessionStorage.getItem(CHAVE_SESSAO_FRASE) === '1';
  } catch {
    return false;
  }
})();

const semAssinatura = () => () => {};

/** Elipse como <path> para que `pathLength` funcione em todos os navegadores (desenho do traço). */
const ELIPSE = 'M -96 0 A 96 38 0 1 0 96 0 A 96 38 0 1 0 -96 0';
const CIRCULO = (r: number) => `M ${-r} 0 A ${r} ${r} 0 1 0 ${r} 0 A ${r} ${r} 0 1 0 ${-r} 0`;

/** Rosácea de linhas finas e abstratas; na abertura, cada linha se desenha. */
function Roseta({ className }: { className?: string }) {
  const elipses = Array.from({ length: 36 }, (_, i) => i * 5);
  return (
    <svg viewBox="-100 -100 200 200" aria-hidden="true" className={className}>
      <g fill="none" stroke="currentColor" strokeWidth="0.35">
        {elipses.map((graus) => (
          <path key={graus} className="roseta-linha" d={ELIPSE} pathLength={1} transform={`rotate(${graus})`} />
        ))}
        {[30, 52, 74].map((r) => (
          <path key={r} className="roseta-linha" d={CIRCULO(r)} pathLength={1} strokeWidth="0.25" />
        ))}
      </g>
    </svg>
  );
}

/**
 * Frase motivacional em tela cheia ao abrir o app. Fecha sozinha depois do tempo de
 * leitura (barra dourada), com um toque em qualquer lugar ou com Esc.
 */
export function FraseDeAbertura({ indice }: { indice: number }) {
  const jaVista = useSyncExternalStore(semAssinatura, () => vistaAoCarregar, () => false);
  const [fechada, setFechada] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);

  const frase = FRASES[indice] ?? FRASES[0]!;
  const palavras = frase.texto.split(' ');
  // Tempo de leitura: ~60 ms por caractere, entre 4,5 s e 9 s.
  const duracao = Math.min(9, Math.max(4.5, frase.texto.length * 0.06));
  const visivel = !jaVista && !fechada;

  // A saída é criada dentro do contexto do GSAP; cliques e teclas a chamam por aqui.
  const sair = useRef<() => void>(() => {});

  useGSAP(
    (_contexto, contextSafe) => {
      if (!visivel || !raiz.current || !contextSafe) return;
      try {
        sessionStorage.setItem(CHAVE_SESSAO_FRASE, '1');
      } catch {}
      document.cookie = `${COOKIE_ULTIMA_FRASE}=${indice}; path=/; max-age=31536000; SameSite=Lax`;

      const reduzido = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const elemento = raiz.current;
      let saindo = false;

      sair.current = contextSafe(() => {
        if (saindo) return;
        saindo = true;
        gsap.killTweensOf('.frase-progresso');
        gsap.to(elemento, {
          autoAlpha: 0,
          scale: reduzido ? 1 : 1.02,
          duration: reduzido ? 0.15 : 0.45,
          ease: 'power2.in',
          onComplete: () => setFechada(true),
        });
      });

      // Abertura em dois tempos: primeiro o nome do app enquanto as linhas se desenham,
      // depois a frase. A frase começa escondida no HTML para não aparecer antes da hora.
      const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
      let inicioFrase: number;
      if (reduzido) {
        inicioFrase = 0.9;
        tl.from('.frase-intro', { autoAlpha: 0, duration: 0.3 })
          .to('.frase-intro', { autoAlpha: 0, duration: 0.25 }, 0.7)
          .set('.frase-quadro', { autoAlpha: 1 }, inicioFrase)
          .from('.frase-quadro', { autoAlpha: 0, duration: 0.3 }, inicioFrase);
      } else {
        inicioFrase = 1.45;
        tl.from('.frase-roseta', { autoAlpha: 0, scale: 0.92, rotate: -8, duration: 1.8, ease: 'power2.out' }, 0)
          .fromTo(
            '.roseta-linha',
            { strokeDasharray: 1, strokeDashoffset: 1 },
            { strokeDashoffset: 0, duration: 1.3, stagger: { each: 0.012, from: 'random' }, ease: 'power2.inOut' },
            0,
          )
          .from('.frase-monograma', { autoAlpha: 0, scale: 0.6, rotate: -12, duration: 0.7, ease: 'back.out(1.8)' }, 0.1)
          .from('.frase-nome', { autoAlpha: 0, y: 14, duration: 0.6 }, 0.3)
          .to('.frase-intro', { autoAlpha: 0, y: -24, scale: 0.96, duration: 0.4, ease: 'power2.in' }, 1.15)
          .set('.frase-quadro', { autoAlpha: 1 }, inicioFrase)
          .from('.frase-aspas', { autoAlpha: 0, y: 16, duration: 0.6 }, inicioFrase)
          .from('.frase-palavra', { autoAlpha: 0, y: '0.45em', duration: 0.7, stagger: 0.045 }, inicioFrase + 0.1)
          .from('.frase-autor', { autoAlpha: 0, x: -12, duration: 0.6 }, '-=0.35')
          .from('.frase-rodape', { autoAlpha: 0, duration: 0.5 }, '<');
        gsap.to('.frase-roseta', { rotate: 6, duration: duracao + 4, ease: 'none' });
      }

      gsap.fromTo(
        '.frase-progresso',
        { scaleX: 0 },
        {
          scaleX: 1,
          duration: duracao,
          ease: 'none',
          delay: inicioFrase + (reduzido ? 0 : 0.6),
          onComplete: () => sair.current(),
        },
      );

      const aoTeclar = (e: KeyboardEvent) => {
        if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') sair.current();
      };
      window.addEventListener('keydown', aoTeclar);
      return () => window.removeEventListener('keydown', aoTeclar);
    },
    { scope: raiz, dependencies: [visivel] },
  );

  const fechar = () => sair.current();

  if (!visivel) return null;

  return (
    <div
      ref={raiz}
      data-frase-abertura
      role="dialog"
      aria-modal="true"
      aria-label={`Frase de ${frase.autor}`}
      onClick={fechar}
      className="fixed inset-0 z-[100] flex cursor-pointer select-none flex-col overflow-hidden bg-canvas text-label"
    >
      <Roseta className="frase-roseta pointer-events-none absolute -right-[38vmax] -top-[30vmax] size-[95vmax] text-accent opacity-[0.13]" />
      <Roseta className="pointer-events-none absolute -bottom-[40vmax] -left-[40vmax] size-[80vmax] text-gold opacity-[0.10]" />

      {/* Primeiro tempo: monograma e nome do app */}
      <div aria-hidden="true" className="frase-intro pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-4">
        <span className="frase-monograma flex size-20 items-center justify-center rounded-[1.6rem] bg-accent-fill font-frase text-5xl font-semibold text-on-accent shadow-float">
          <NomeApp inicial />
        </span>
        <span className="frase-nome font-frase text-4xl font-medium tracking-tight text-label">
          <NomeApp />
        </span>
      </div>

      <div className="frase-quadro invisible frase-conteudo relative mx-auto flex w-full max-w-3xl flex-1 flex-col px-[max(1.75rem,var(--safe-left))] pt-[max(2rem,var(--safe-top))] pb-[max(1.75rem,var(--safe-bottom))]">
        <div className="flex flex-1 flex-col justify-center">
          <span aria-hidden="true" className="frase-aspas -mb-6 block font-frase text-[7rem] leading-none text-gold sm:text-[9rem]">
            “
          </span>
          <blockquote className="font-frase text-[clamp(2.1rem,7.5vw,4.25rem)] font-medium leading-[1.08] tracking-[-0.01em] text-balance">
            {palavras.map((palavra, i) => (
              <span key={i}>
                <span className="frase-palavra inline-block">{palavra}</span>
                {i < palavras.length - 1 && ' '}
              </span>
            ))}
          </blockquote>
          <p className="frase-autor mt-7 flex items-center gap-3 text-headline font-semibold text-accent">
            <span aria-hidden="true" className="h-px w-8 bg-gold" />
            {frase.autor}
          </p>
        </div>

        <div className="frase-rodape">
          <div className="h-[3px] w-full overflow-hidden rounded-full bg-fill">
            <div className="frase-progresso h-full origin-left rounded-full bg-gold" />
          </div>
          <div className="mt-3 flex items-center justify-between text-footnote text-label-3">
            <span className="font-medium text-label-2">
              <NomeApp />
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                fechar();
              }}
              className="rounded-full px-3 py-1.5 font-semibold text-accent outline-none hover:bg-fill focus-visible:ring-2 focus-visible:ring-accent"
            >
              Continuar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
