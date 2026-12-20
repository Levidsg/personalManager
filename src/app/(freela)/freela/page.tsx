import { isNull } from 'drizzle-orm';
import { db } from '@/db/client';
import { metas, projetos, recebimentos, registrosTempo } from '@/db/schema';
import { diasNoMes, hoje, mesDe } from '@/lib/dates';
import { somar, type Centavos } from '@/lib/money';
import { TimerGlobal } from '@/features/tempo/components/timer-global';
import { NovoTempoManualSheet } from '@/features/tempo/components/novo-tempo-manual-sheet';
import { MetaProgressoCard } from '@/features/metas/components/meta-progresso-card';

export const dynamic = 'force-dynamic';

export default async function HorasEMetaPage() {
  const dataHoje = hoje();
  const competencia = mesDe(dataHoje);

  const [todosProjetos, todosRecebimentos, todasMetas, timerRegistro] = await Promise.all([
    db.select({ id: projetos.id, titulo: projetos.titulo, status: projetos.status }).from(projetos),
    db.select().from(recebimentos),
    db.select().from(metas),
    db.query.registrosTempo.findFirst({ where: isNull(registrosTempo.fim) }),
  ]);

  // Timer Ativo
  const timerAtivo = timerRegistro
    ? {
        id: timerRegistro.id,
        projetoId: timerRegistro.projetoId,
        projetoTitulo:
          todosProjetos.find((p) => p.id === timerRegistro.projetoId)?.titulo ?? 'Projeto',
        inicio:
          timerRegistro.inicio instanceof Date
            ? timerRegistro.inicio.toISOString()
            : String(timerRegistro.inicio),
      }
    : null;

  // Projetos
  const projetosAtivos = todosProjetos
    .filter((p) => !['concluido', 'cancelado'].includes(p.status))
    .map((p) => ({ id: p.id, titulo: p.titulo }));

  // Meta de Faturamento do Mês
  const metaEspecifica = todasMetas.find(
    (m) => m.tipo === 'faturamento_mensal' && m.competencia === competencia,
  );
  const metaPadrao = todasMetas.find(
    (m) => m.tipo === 'faturamento_mensal' && m.competencia === null,
  );
  const metaCentavos: Centavos =
    metaEspecifica?.valorCentavos ?? metaPadrao?.valorCentavos ?? 500000;

  const recebidosNoMes = todosRecebimentos.filter(
    (r) => r.recebidoEm && mesDe(r.recebidoEm) === competencia,
  );
  const faturadoMesCentavos = somar(recebidosNoMes.map((r) => r.valorCentavos));

  const percentualPb =
    metaCentavos > 0 ? Math.round((faturadoMesCentavos * 10000) / metaCentavos) : 0;
  const percentualProgresso = Math.min(100, Math.round(percentualPb / 100));

  const totalDiasMes = diasNoMes(competencia);
  const diaAtual = Number(dataHoje.slice(8, 10));
  const diasRestantes = Math.max(1, totalDiasMes - diaAtual);
  const faltanteCentavos = Math.max(0, metaCentavos - faturadoMesCentavos);
  const ritmoNecessarioDiarioCentavos = Math.round(faltanteCentavos / diasRestantes);

  const dadosMeta = {
    competencia,
    metaCentavos,
    faturadoMesCentavos,
    percentualProgresso,
    percentualFormatado: `${(percentualPb / 100).toFixed(1).replace('.', ',')}%`,
    faltanteCentavos,
    diasRestantes,
    ritmoNecessarioDiarioCentavos,
    atingida: faturadoMesCentavos >= metaCentavos,
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-title1 font-semibold tracking-tight text-label">Horas e meta</h2>
          <p className="text-footnote text-secondary mt-0.5">
            Cronômetro de produção e meta de faturamento do mês
          </p>
        </div>

        <NovoTempoManualSheet projetos={projetosAtivos} />
      </div>

      {/* Timer de Produção (§8.5) */}
      <TimerGlobal timerAtivo={timerAtivo} projetos={projetosAtivos} />

      {/* Meta de Faturamento do Mês (§8.6) */}
      <MetaProgressoCard meta={dadosMeta} />

    </div>
  );
}
