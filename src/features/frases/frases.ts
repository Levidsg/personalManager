/**
 * Frases da tela de abertura. Lista local (sem API externa): abre instantâneo,
 * funciona offline no PWA e não depende de serviço de terceiros.
 * Só entram frases com autoria bem estabelecida.
 */
export interface Frase {
  texto: string;
  autor: string;
}

export const FRASES: readonly Frase[] = [
  { texto: 'Regra nº 1: nunca perca dinheiro. Regra nº 2: nunca esqueça a regra nº 1.', autor: 'Warren Buffett' },
  { texto: 'Preço é o que você paga. Valor é o que você leva.', autor: 'Warren Buffett' },
  { texto: 'Não poupe o que sobra depois de gastar; gaste o que sobra depois de poupar.', autor: 'Warren Buffett' },
  { texto: 'O risco vem de não saber o que você está fazendo.', autor: 'Warren Buffett' },
  { texto: 'Seja ganancioso quando os outros têm medo, e cauteloso quando os outros são gananciosos.', autor: 'Warren Buffett' },
  { texto: 'O grande dinheiro não está em comprar ou vender, mas em esperar.', autor: 'Charlie Munger' },
  { texto: 'O investimento em conhecimento paga os melhores juros.', autor: 'Benjamin Franklin' },
  { texto: 'Cuidado com as pequenas despesas: um pequeno vazamento afunda um grande navio.', autor: 'Benjamin Franklin' },
  { texto: 'Bem feito é melhor que bem dito.', autor: 'Benjamin Franklin' },
  { texto: 'Tempo é dinheiro.', autor: 'Benjamin Franklin' },
  { texto: 'O dinheiro é um bom servo, mas um mau senhor.', autor: 'Francis Bacon' },
  { texto: 'Não é pobre quem tem pouco, mas quem deseja mais.', autor: 'Sêneca' },
  { texto: 'A riqueza não consiste em ter grandes posses, mas em ter poucas necessidades.', autor: 'Epicteto' },
  { texto: 'Riqueza é o que você não vê.', autor: 'Morgan Housel' },
  { texto: 'Busque riqueza, não dinheiro ou status.', autor: 'Naval Ravikant' },
  { texto: 'A educação formal lhe dará o sustento; a autoeducação lhe dará uma fortuna.', autor: 'Jim Rohn' },
  { texto: 'Disciplina é a ponte entre metas e realizações.', autor: 'Jim Rohn' },
  { texto: 'O sucesso é a soma de pequenos esforços repetidos dia após dia.', autor: 'Robert Collier' },
  { texto: 'Quanto mais eu treino, mais sorte eu tenho.', autor: 'Gary Player' },
  { texto: 'Disciplina é liberdade.', autor: 'Jocko Willink' },
  { texto: 'Quer você acredite que consegue, quer acredite que não consegue, você está certo.', autor: 'Henry Ford' },
  { texto: 'Obstáculos são aquelas coisas assustadoras que você vê quando tira os olhos do seu objetivo.', autor: 'Henry Ford' },
  { texto: 'Eu não falhei. Apenas descobri 10 mil maneiras que não funcionam.', autor: 'Thomas Edison' },
  { texto: 'Gênio é 1% inspiração e 99% transpiração.', autor: 'Thomas Edison' },
  { texto: 'A única maneira de fazer um excelente trabalho é amar o que você faz.', autor: 'Steve Jobs' },
  { texto: 'Continue faminto, continue tolo.', autor: 'Steve Jobs' },
  { texto: 'Sua margem é a minha oportunidade.', autor: 'Jeff Bezos' },
  { texto: 'Sonhar grande e sonhar pequeno dá o mesmo trabalho.', autor: 'Jorge Paulo Lemann' },
  {
    texto: 'Se você quer ser bem-sucedido, precisa ter dedicação total, buscar seu último limite e dar o melhor de si.',
    autor: 'Ayrton Senna',
  },
  {
    texto: 'Tudo o que um sonho precisa para ser realizado é alguém que acredite que ele possa ser realizado.',
    autor: 'Roberto Shinyashiki',
  },
  { texto: 'Tudo vale a pena se a alma não é pequena.', autor: 'Fernando Pessoa' },
  { texto: 'Sonho que se sonha só é só um sonho; sonho que se sonha junto é realidade.', autor: 'Raul Seixas' },
  { texto: 'Aprender é a única coisa de que a mente nunca se cansa, nunca tem medo e nunca se arrepende.', autor: 'Leonardo da Vinci' },
  { texto: 'A simplicidade é o último grau de sofisticação.', autor: 'Leonardo da Vinci' },
  { texto: 'Não importa o quão devagar você vá, desde que não pare.', autor: 'Confúcio' },
  { texto: 'Comece onde você está. Use o que você tem. Faça o que você pode.', autor: 'Arthur Ashe' },
  { texto: 'A melhor maneira de prever o futuro é criá-lo.', autor: 'Peter Drucker' },
  { texto: 'O sucesso costuma vir para quem está ocupado demais para procurá-lo.', autor: 'Henry David Thoreau' },
  { texto: 'Vida é o que acontece enquanto você está ocupado fazendo outros planos.', autor: 'John Lennon' },
];

/** Sorteia uma frase diferente da última mostrada. */
export function sortearIndice(ultimo: number | null, aleatorio: number = Math.random()): number {
  const total = FRASES.length;
  if (ultimo === null || ultimo < 0 || ultimo >= total) return Math.floor(aleatorio * total);
  // Sorteia entre as outras total-1 e pula a última.
  const i = Math.floor(aleatorio * (total - 1));
  return i >= ultimo ? i + 1 : i;
}
