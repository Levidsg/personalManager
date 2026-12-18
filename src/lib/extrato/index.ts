/**
 * Leitura de extratos bancários (OFX e CSV) para importação de lançamentos.
 * Funções puras: recebem o texto do arquivo e devolvem transações normalizadas.
 */

export interface TransacaoExtrato {
  /** YYYY-MM-DD */
  data: string;
  descricao: string;
  /** Negativo = saída (despesa); positivo = entrada (receita). */
  valorCentavos: number;
  /**
   * Movimento que não é gasto nem receita de verdade (transferência entre contas suas,
   * dinheiro guardado em caixinha, estorno). Vem desmarcado na revisão.
   */
  movimentoInterno?: MotivoInterno;
}

export type MotivoInterno = 'transferencia' | 'reserva' | 'estorno';

export type FormatoExtrato = 'ofx' | 'csv' | 'pdf';

export class ErroExtrato extends Error {}

/* ---------------- utilidades ---------------- */

/** "1.234,56", "-45,90", "45.90", "R$ 1.234,56", "(12,00)" → centavos com sinal. */
export function lerValor(bruto: string): number | null {
  let s = bruto.trim().replace(/\s|R\$|"/g, '');
  if (!s) return null;
  let negativo = false;
  if (/^\(.*\)$/.test(s)) {
    negativo = true;
    s = s.slice(1, -1);
  }
  if (s.startsWith('-')) {
    negativo = !negativo;
    s = s.slice(1);
  } else if (s.startsWith('+')) {
    s = s.slice(1);
  }
  if (s.endsWith('-')) {
    negativo = !negativo;
    s = s.slice(0, -1);
  }
  const ultimaVirgula = s.lastIndexOf(',');
  const ultimoPonto = s.lastIndexOf('.');
  if (ultimaVirgula > ultimoPonto) {
    // Formato brasileiro: ponto de milhar, vírgula decimal.
    s = s.replace(/\./g, '').replace(',', '.');
  } else {
    s = s.replace(/,/g, '');
  }
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const centavos = Math.round(Number(s) * 100);
  return negativo ? -centavos : centavos;
}

/** "31/12/2026", "31/12/26", "2026-12-31", "20261231..." → "2026-12-31". */
export function lerData(bruto: string): string | null {
  const s = bruto.trim().replace(/"/g, '');
  let a: string, m: string, d: string;
  let r = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (r) [, a, m, d] = r as unknown as [string, string, string, string];
  else if ((r = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/.exec(s))) {
    [, d, m, a] = r as unknown as [string, string, string, string];
    if (a.length === 2) a = `20${a}`;
  } else if ((r = /^(\d{4})(\d{2})(\d{2})/.exec(s))) [, a, m, d] = r as unknown as [string, string, string, string];
  else return null;
  const mm = m.padStart(2, '0');
  const dd = d.padStart(2, '0');
  const data = new Date(`${a}-${mm}-${dd}T12:00:00Z`);
  if (Number.isNaN(data.getTime()) || data.getUTCDate() !== Number(dd)) return null;
  return `${a}-${mm}-${dd}`;
}

function limparDescricao(s: string): string {
  return s
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 100);
}

/* ---------------- OFX ---------------- */

function tag(bloco: string, nome: string): string | null {
  // OFX 1.x (SGML) nem sempre fecha as tags: lê até a próxima tag ou quebra de linha.
  const r = new RegExp(`<${nome}>([^<\\r\\n]*)`, 'i').exec(bloco);
  return r ? r[1]!.trim() : null;
}

export function lerOfx(texto: string): TransacaoExtrato[] {
  const blocos = texto.match(/<STMTTRN>[\s\S]*?(?=<\/STMTTRN>|<STMTTRN>|<\/BANKTRANLIST>)/gi) ?? [];
  if (blocos.length === 0) throw new ErroExtrato('Nenhuma transação encontrada no arquivo OFX.');
  const saida: TransacaoExtrato[] = [];
  for (const b of blocos) {
    const data = lerData(tag(b, 'DTPOSTED') ?? '');
    const valor = lerValor(tag(b, 'TRNAMT') ?? '');
    const descricao = limparDescricao(tag(b, 'MEMO') || tag(b, 'NAME') || 'Sem descrição');
    if (!data || valor === null || valor === 0) continue;
    saida.push({ data, descricao, valorCentavos: valor });
  }
  return saida;
}

/* ---------------- CSV ---------------- */

function separarLinha(linha: string, sep: string): string[] {
  const campos: string[] = [];
  let atual = '';
  let aspas = false;
  for (let i = 0; i < linha.length; i++) {
    const c = linha[i];
    if (c === '"') {
      if (aspas && linha[i + 1] === '"') {
        atual += '"';
        i++;
      } else aspas = !aspas;
    } else if (c === sep && !aspas) {
      campos.push(atual);
      atual = '';
    } else atual += c;
  }
  campos.push(atual);
  return campos.map((c) => c.trim());
}

function normalizar(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

const COLUNAS = {
  data: ['data', 'date', 'data lancamento', 'data do lancamento', 'dt'],
  descricao: ['descricao', 'description', 'historico', 'lancamento', 'title', 'titulo', 'estabelecimento', 'memo'],
  valor: ['valor', 'amount', 'valor (r$)', 'valor r$', 'quantia'],
};

function acharColuna(cabecalho: string[], nomes: string[]): number {
  const norm = cabecalho.map(normalizar);
  const exato = norm.findIndex((c) => nomes.includes(c));
  if (exato >= 0) return exato;
  return norm.findIndex((c) => nomes.some((n) => c.startsWith(n)));
}

export interface ResultadoCsv {
  transacoes: TransacaoExtrato[];
  /** Todos os valores vieram positivos: provável fatura de cartão (positivo = gasto). */
  pareceFatura: boolean;
}

export function lerCsv(texto: string): ResultadoCsv {
  const linhas = texto.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim());
  if (linhas.length < 2) throw new ErroExtrato('O CSV está vazio.');

  const primeira = linhas[0]!;
  const sep = (primeira.match(/;/g)?.length ?? 0) >= (primeira.match(/,/g)?.length ?? 0) ? ';' : ',';
  const cabecalho = separarLinha(primeira, sep);
  const iData = acharColuna(cabecalho, COLUNAS.data);
  const iDesc = acharColuna(cabecalho, COLUNAS.descricao);
  const iValor = acharColuna(cabecalho, COLUNAS.valor);
  if (iData < 0 || iValor < 0) {
    throw new ErroExtrato('Não achei as colunas de data e valor. O CSV precisa de um cabeçalho com "Data" e "Valor".');
  }

  const transacoes: TransacaoExtrato[] = [];
  for (const linha of linhas.slice(1)) {
    const campos = separarLinha(linha, sep);
    const data = lerData(campos[iData] ?? '');
    const valor = lerValor(campos[iValor] ?? '');
    if (!data || valor === null || valor === 0) continue;
    const descricao = limparDescricao((iDesc >= 0 ? campos[iDesc] : '') || 'Sem descrição');
    transacoes.push({ data, descricao, valorCentavos: valor });
  }
  if (transacoes.length === 0) throw new ErroExtrato('Nenhuma linha válida encontrada no CSV.');
  return { transacoes, pareceFatura: transacoes.every((t) => t.valorCentavos > 0) };
}

/* ---------------- PDF (texto já extraído) ---------------- */

const DATA_PDF = String.raw`\d{2}[/-]\d{2}[/-]\d{4}`;
const VALOR_PDF = String.raw`R\$\s*-?\s*[\d.]+,\d{2}`;

/**
 * Linha de movimento no formato do extrato de conta do Mercado Pago (e parecidos):
 * `Data  Descrição (pode quebrar linha)  ID da operação  R$ valor  R$ saldo`.
 * A descrição não pode conter outra data nem "R$", o que impede que o cabeçalho
 * ("Periodo: De 01-11-2026 al 30-11-2026 … Saldo inicial: R$ …") vire transação.
 */
const LINHA_PDF = new RegExp(
  String.raw`(${DATA_PDF})\s+((?:(?!${DATA_PDF}|R\$)[\s\S])+?)\s+(?:(\d{6,})\s+)?(${VALOR_PDF})(?:\s+(${VALOR_PDF}))?`,
  'g',
);

export interface Conferencia {
  entradasCentavos: number;
  saidasCentavos: number;
  lidasEntradas: number;
  lidasSaidas: number;
}

export interface ResultadoPdf extends ResultadoCsv {
  /** Totais do cabeçalho, quando o banco informa; usados para conferir a leitura. */
  conferencia: Conferencia | null;
  /** Saldo no fim do período e a data final do período (YYYY-MM-DD), quando o extrato informa. */
  saldoFinal: { valorCentavos: number; data: string } | null;
}

function titularDoExtrato(texto: string): string | null {
  // Mercado Pago: "EXTRATO DE CONTA" seguido do nome do titular e de "CPF/CNPJ:".
  const r = /EXTRATO DE CONTA\s+([^\n]+?)\s+CPF/i.exec(texto);
  const nome = r?.[1]?.trim();
  return nome && nome.split(/\s+/).length >= 2 ? normalizar(nome) : null;
}

function totalDoCabecalho(texto: string, rotulo: string): number | null {
  const r = new RegExp(`${rotulo}:?\\s*(${VALOR_PDF})`, 'i').exec(texto);
  return r ? lerValor(r[1]!) : null;
}

/** Classifica movimentos que não devem entrar como despesa/receita. */
function motivoInterno(descricao: string, titular: string | null): MotivoInterno | undefined {
  const d = normalizar(descricao);
  if (/^dinheiro (reservado|retirado)\b/.test(d)) return 'reserva';
  if (/^(reembolso|estorno|devolucao)\b/.test(d)) return 'estorno';
  if (titular && /^(pix|transferencia)\b/.test(d)) {
    // Primeiro e último nome do titular na descrição = conta sua (em outro banco ou não).
    const partes = titular.replace(/[^a-z\s]/g, '').split(/\s+/);
    const primeiro = partes[0];
    const ultimo = partes[partes.length - 1];
    if (primeiro && ultimo && new RegExp(`\\b${primeiro}\\b[\\s\\S]*\\b${ultimo}\\b`).test(d)) return 'transferencia';
  }
  return undefined;
}

/**
 * Lê o texto extraído de um extrato em PDF. Junta as quebras de linha das descrições,
 * agrupa os "Rendimentos" diários em um lançamento por mês e marca como internos
 * os movimentos entre contas do próprio titular, caixinhas e estornos.
 */
export function lerPdf(texto: string): ResultadoPdf {
  const inicioTabela = texto.search(/DETALHE DOS MOVIMENTOS|\bData\s+Descri/i);
  const corpo = inicioTabela >= 0 ? texto.slice(inicioTabela) : texto;
  const titular = titularDoExtrato(texto);

  const lidas: (TransacaoExtrato & { id?: string })[] = [];
  for (const m of corpo.matchAll(LINHA_PDF)) {
    const data = lerData(m[1]!);
    const valor = lerValor(m[4]!);
    if (!data || valor === null || valor === 0) continue;
    lidas.push({ data, descricao: limparDescricao(m[2]!), valorCentavos: valor, id: m[3] });
  }
  if (lidas.length === 0) {
    throw new ErroExtrato('Não encontrei movimentações neste PDF. Ele precisa ser o extrato com texto (não uma foto).');
  }

  const conferencia = (() => {
    const entradas = totalDoCabecalho(texto, 'Entradas');
    const saidas = totalDoCabecalho(texto, 'Sa[ií]das');
    if (entradas === null || saidas === null) return null;
    return {
      entradasCentavos: entradas,
      saidasCentavos: saidas,
      lidasEntradas: lidas.filter((t) => t.valorCentavos > 0).reduce((s, t) => s + t.valorCentavos, 0),
      lidasSaidas: lidas.filter((t) => t.valorCentavos < 0).reduce((s, t) => s + t.valorCentavos, 0),
    };
  })();

  // Estorno com o mesmo ID da operação original anula as duas pontas.
  const estornados = new Set<number>();
  lidas.forEach((t, i) => {
    if (motivoInterno(t.descricao, titular) !== 'estorno') return;
    const original = lidas.findIndex(
      (o, j) => j !== i && !estornados.has(j) && o.valorCentavos === -t.valorCentavos && (t.id ? o.id === t.id : true),
    );
    if (original >= 0) estornados.add(original);
  });

  const transacoes: TransacaoExtrato[] = [];
  const rendimentos = new Map<string, { data: string; valorCentavos: number }>();
  lidas.forEach((t, i) => {
    if (/^rendimentos?$/i.test(t.descricao)) {
      const mes = t.data.slice(0, 7);
      const atual = rendimentos.get(mes) ?? { data: t.data, valorCentavos: 0 };
      atual.valorCentavos += t.valorCentavos;
      if (t.data > atual.data) atual.data = t.data;
      rendimentos.set(mes, atual);
      return;
    }
    const motivo = estornados.has(i) ? 'estorno' : motivoInterno(t.descricao, titular);
    transacoes.push({
      data: t.data,
      descricao: t.descricao,
      valorCentavos: t.valorCentavos,
      ...(motivo ? { movimentoInterno: motivo } : {}),
    });
  });
  for (const r of rendimentos.values()) {
    if (r.valorCentavos !== 0) transacoes.push({ data: r.data, descricao: 'Rendimentos da conta', valorCentavos: r.valorCentavos });
  }
  transacoes.sort((a, b) => a.data.localeCompare(b.data));

  const saldoFinal = (() => {
    const valor = totalDoCabecalho(texto, 'Saldo final');
    const fim = new RegExp(String.raw`Per[ií]odo:?[\s\S]{0,40}?${DATA_PDF}\s+(?:al|a|at[eé])\s+(${DATA_PDF})`, 'i').exec(texto)
      ?? new RegExp(String.raw`De\s+${DATA_PDF}\s+(?:al|a|at[eé])\s+(${DATA_PDF})`, 'i').exec(texto);
    const data = fim ? lerData(fim[1]!) : (lidas[lidas.length - 1]?.data ?? null);
    return valor !== null && data ? { valorCentavos: valor, data } : null;
  })();

  return { transacoes, pareceFatura: false, conferencia, saldoFinal };
}

/* ---------------- entrada única ---------------- */

export function detectarFormato(nomeArquivo: string, texto: string): FormatoExtrato {
  if (/\.pdf$/i.test(nomeArquivo)) return 'pdf';
  if (/\.ofx$/i.test(nomeArquivo) || /<OFX>|OFXHEADER/i.test(texto.slice(0, 2000))) return 'ofx';
  return 'csv';
}

/** OFX brasileiro costuma vir em Windows-1252; o resto, em UTF-8. */
export function decodificarArquivo(bytes: ArrayBuffer): string {
  const utf8 = new TextDecoder('utf-8').decode(bytes);
  const cabecalho = utf8.slice(0, 600);
  if (/CHARSET:\s*1252|ENCODING:\s*USASCII/i.test(cabecalho) || utf8.includes('\uFFFD')) {
    return new TextDecoder('windows-1252').decode(bytes);
  }
  return utf8;
}

export function lerExtrato(nomeArquivo: string, texto: string): ResultadoCsv & Partial<Omit<ResultadoPdf, keyof ResultadoCsv>> {
  const formato = detectarFormato(nomeArquivo, texto);
  if (formato === 'pdf') return lerPdf(texto);
  if (formato === 'ofx') {
    return { transacoes: lerOfx(texto), pareceFatura: false };
  }
  return lerCsv(texto);
}

/* ---------------- sugestão de categoria ---------------- */

/** Chave para comparar descrições: sem acentos, números e sufixos de parcela/cidade. */
export function chaveDescricao(descricao: string): string {
  return normalizar(descricao)
    .replace(/\b(pix|compra|pagamento|pagto|debito|credito|cartao|transferencia|enviad[oa]|recebid[oa]|no|na|em|de|do|da)\b/g, ' ')
    .replace(/[^a-z ]/g, ' ')
    .split(/\s+/)
    .filter((p) => p.length > 2)
    .slice(0, 2)
    .join(' ');
}

/** Palavras-chave → trechos do nome da categoria do usuário. */
const PALAVRAS: { termos: RegExp; categoria: string[] }[] = [
  { termos: /mercado|supermerc|atacad|assai|carrefour|extra|pao de acucar|hortifruti|sacolao|feira/, categoria: ['supermercado', 'mercado', 'alimenta'] },
  { termos: /ifood|rappi|restaurante|lanchonete|padaria|burger|pizza|mcdonald|bar |cafe/, categoria: ['alimenta', 'restaurante', 'lazer'] },
  { termos: /uber|99app|99 tecnologia|posto|shell|ipiranga|petrobras|combust|estacion|sem parar|metro|onibus/, categoria: ['transporte', 'gasolina', 'combust'] },
  { termos: /aluguel|condominio|enel|light|cemig|sabesp|copasa|energia|agua|gas |internet|vivo|claro|tim /, categoria: ['moradia', 'aluguel', 'casa', 'contas'] },
  { termos: /netflix|spotify|disney|hbo|prime video|amazon prime|youtube|apple|icloud|google|deezer|max\.com|globoplay/, categoria: ['assinatura', 'lazer', 'entretenimento'] },
  { termos: /farmacia|drogaria|droga raia|drogasil|pague menos|hospital|clinica|laborat|unimed|amil/, categoria: ['saude', 'farmacia'] },
  { termos: /academia|smart fit|smartfit|bluefit|crossfit/, categoria: ['academia'] },
  { termos: /renner|riachuelo|c&a|zara|shein|centauro|nike|adidas|netshoes/, categoria: ['roupa', 'vestu'] },
  { termos: /adobe|kabum|terabyte|pichau|figma|canva|github|notion|aws|vercel/, categoria: ['equipamento', 'software', 'trabalho'] },
  { termos: /cinema|ingresso|show|steam|playstation|xbox|nintendo/, categoria: ['lazer', 'entretenimento'] },
  { termos: /faculdade|curso|udemy|alura|escola|livraria/, categoria: ['estudo', 'faculdade', 'educa'] },
];

export interface CategoriaSimples {
  id: string;
  nome: string;
}

/**
 * Sugere a categoria de uma despesa: primeiro pelo histórico (o que você já usou para
 * uma descrição parecida), depois por palavras-chave comuns. Sem palpite → null.
 */
export function sugerirCategoria(
  descricao: string,
  categorias: CategoriaSimples[],
  historico: Map<string, string>,
): string | null {
  const chave = chaveDescricao(descricao);
  const doHistorico = chave ? historico.get(chave) : undefined;
  if (doHistorico && categorias.some((c) => c.id === doHistorico)) return doHistorico;

  const texto = ` ${normalizar(descricao)} `;
  for (const regra of PALAVRAS) {
    if (!regra.termos.test(texto)) continue;
    for (const trecho of regra.categoria) {
      const cat = categorias.find((c) => normalizar(c.nome).includes(trecho));
      if (cat) return cat.id;
    }
  }
  return null;
}
