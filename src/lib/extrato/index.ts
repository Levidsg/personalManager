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
}

export type FormatoExtrato = 'ofx' | 'csv';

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
  else if ((r = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/.exec(s))) {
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

/* ---------------- entrada única ---------------- */

export function detectarFormato(nomeArquivo: string, texto: string): FormatoExtrato {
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

export function lerExtrato(nomeArquivo: string, texto: string): ResultadoCsv {
  if (detectarFormato(nomeArquivo, texto) === 'ofx') {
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
  { termos: /netflix|spotify|disney|hbo|prime video|youtube|apple|icloud|google one|deezer/, categoria: ['assinatura', 'lazer', 'entretenimento'] },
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
