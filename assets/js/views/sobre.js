// Sobre e como ler: de onde vêm os dados, o que cada tela mostra, limites, como os resumos são feitos e a regra de neutralidade.
// Números da cobertura saem da lista da casa atual (nada escrito à mão que possa envelhecer).
import { html, raw, etapaTag, etapasDaCasa, explicacao, DESFECHOS, fmtN, fmtDataHoraBRT, href, nomeParl, TIPOS, proximoPasso } from '../ui.js';
import * as dados from '../data.js';

const FONTES = {
  camara: [
    ['Dados Abertos da Câmara dos Deputados', 'https://dadosabertos.camara.leg.br/', 'proposições, tramitação, votações, votos, discursos, comissões e deputados (API e arquivos anuais)'],
    ['Dados Abertos do Senado Federal e do Congresso Nacional', 'https://legis.senado.leg.br/dadosabertos/', 'tramitação no Senado, vetos e sua análise pelo Congresso'],
    ['Portal da Legislação do Planalto', 'https://www.planalto.gov.br/legislacao', 'texto das leis, mensagens de veto e medidas provisórias'],
  ],
  almg: [
    ['Dados Abertos da ALMG', 'https://dadosabertos.almg.gov.br/', 'proposições, tramitação, votações, vetos, comissões e deputados estaduais'],
    ['Portal da ALMG', 'https://www.almg.gov.br/', 'texto das proposições e das normas'],
  ],
  cmbh: [
    ['Câmara Municipal de Belo Horizonte', 'https://www.cmbh.mg.gov.br/', 'proposições, tramitação, reuniões de comissões e plenário, e presenças (sistema de informação legislativa)'],
  ],
};

export default async function sobre(main, ctx) {
  const { lista, casa } = ctx;
  const props = lista.proposicoes;
  const anos = props.map((p) => p.ano).filter(Boolean);
  const antigas = casa.desde ? props.filter((p) => p.ano && p.ano < casa.desde).length : 0;
  const tipos = [...new Set(props.map((p) => p.tipo))].map((t) => (TIPOS[t] ? `${TIPOS[t]} (${t})` : t));
  const outras = dados.listaCasas().filter((c) => c.id !== casa.id && dados.disponivel(c));
  const fontes = FONTES[casa.id] || [];
  const temResumos = dados.tem('resumos_individuais') || dados.tem('resumos');
  const ext = '<span class="vh"> (abre o site oficial)</span>';

  main.innerHTML = String(html`
    <div class="cab">
      <p class="olho">Sobre o Lei em Curso</p>
      <h1>Como ler este site</h1>
      <p class="lead">O Lei em Curso acompanha cada proposição do dia em que é protocolada até o desfecho: virar lei, ser vetada, arquivada ou retirada. A personagem principal é a lei; os parlamentares aparecem como autores, relatores e votantes. Entra tudo, inclusive o que nunca andou, porque o que fica parado também diz muito.</p>
    </div>

    <nav class="sobre-indice" aria-label="Nesta página">
      <a href="#s-dados" data-ir="s-dados">De onde vêm os dados</a>
      <a href="#s-etapas" data-ir="s-etapas">As etapas</a>
      <a href="#s-telas" data-ir="s-telas">O que cada tela mostra</a>
      <a href="#s-limites" data-ir="s-limites">O que o site não mostra</a>
      <a href="#s-resumos" data-ir="s-resumos">Resumos automáticos</a>
      <a href="#s-neutro" data-ir="s-neutro">Neutralidade</a>
    </nav>

    <section class="secao sobre" id="s-dados" aria-labelledby="h-dados">
      <h2 id="h-dados">De onde vêm os dados</h2>
      <p>Só de bases públicas oficiais. Cada proposição, votação e discurso tem link para a página oficial, para quem quiser conferir.</p>
      <ul class="sobre-fontes">
        ${fontes.map(([nome, url, oque]) => html`<li><a href="${url}" target="_blank" rel="noopener">${nome}${raw(ext)}</a> — ${oque}.</li>`)}
      </ul>
      <p><b>${casa.nome}:</b> ${fmtN(props.length)} proposições${tipos.length ? ` (${tipos.join(', ')})` : ''}${casa.desde
        ? `: todas as apresentadas desde ${casa.desde}${antigas ? `, mais ${fmtN(antigas)} de anos anteriores` : ''}`
        : anos.length ? `, apresentadas entre ${Math.min(...anos)} e ${Math.max(...anos)}` : ''}. Dados atualizados em ${fmtDataHoraBRT(lista.gerado_em)}.</p>
      ${outras.length ? html`<p class="sobre-outras">O site também cobre ${raw(outras.map((c) => `<a href="${href('/sobre', c)}">${c.nome}</a>`).join(' e '))}. Troque a casa no seletor do topo.</p>` : ''}
    </section>

    <section class="secao sobre" id="s-etapas" aria-labelledby="h-etapas">
      <h2 id="h-etapas">As etapas</h2>
      <p>Cada proposição está em uma etapa, deduzida da tramitação oficial. Em qualquer página, toque no nome da etapa para ver esta explicação.</p>
      <dl class="sobre-etapas">
        ${etapasDaCasa(casa).map((e) => html`<div><dt>${e.n}. ${etapaTag(e.id)}</dt><dd>${explicacao(e.id, casa)}${proximoPasso(e.id, casa) ? html` <span class="sobre-prox"><b>E depois?</b> ${proximoPasso(e.id, casa)}</span>` : ''}</dd></div>`)}
        ${DESFECHOS.filter((e) => !e.so || props.some((p) => p.tipo === e.so)).map((e) => html`<div><dt>${etapaTag(e.id)}</dt><dd>${explicacao(e.id, casa)}</dd></div>`)}
      </dl>
    </section>

    <section class="secao sobre" id="s-telas" aria-labelledby="h-telas">
      <h2 id="h-telas">O que cada tela mostra</h2>
      <dl class="sobre-lista">
        <div><dt><a href="${href('/')}">Esta semana</a></dt><dd>O que mudou de etapa, foi votado ou foi apresentado em cada semana (segunda a domingo), com um resumo de três frases no topo.</dd></div>
        <div><dt><a href="${href('/tabuleiro')}">Tabuleiro</a></dt><dd>Todas as proposições, cada uma na casa da etapa em que está. Dá para filtrar por tema, autor, partido, ano e tipo.</dd></div>
        <div><dt><a href="${href('/comissoes')}">Comissões</a></dt><dd>O que cada comissão discutiu, decidiu e deixou na pauta em cada semana: reuniões, audiências públicas, pareceres e votações, com link para a pauta oficial.</dd></div>
        <div><dt><a href="${href('/gaveta')}">Gaveta</a></dt><dd>O que está parado há mais tempo. "Parado" conta os dias desde a última movimentação registrada na tramitação, e não quer dizer que ninguém esteja trabalhando no texto.</dd></div>
        <div><dt><a href="${href('/funil')}">Funil</a></dt><dd>De tudo o que foi apresentado, quanto chegou a cada etapa e em quanto tempo.</dd></div>
        <div><dt><a href="${href('/parlamentares')}">Parlamentares</a></dt><dd>O que cada ${nomeParl(casa, 1)} propôs, relatou, votou e discursou, semana a semana, sempre com o que a Casa fez naquela semana como contexto.</dd></div>
        <div><dt><a href="${href('/seguindo')}">Seguindo</a></dt><dd>As proposições que você marcou para acompanhar. A lista fica só neste navegador: o site não tem cadastro nem guarda nada sobre você.</dd></div>
      </dl>
    </section>

    <section class="secao sobre" id="s-limites" aria-labelledby="h-limites">
      <h2 id="h-limites">O que o site não mostra</h2>
      <ul class="sobre-itens">
        <li><b>Votação simbólica não tem voto individual.</b> Quando o plenário ou a comissão vota sem painel, a base pública registra só o resultado. Por isso, muitas semanas mostram poucos votos por parlamentar.</li>
        <li><b>Ausência não tem motivo.</b> Voto ou presença sem registro pode ser falta, licença, missão oficial ou outra atividade da Casa, e a base pública não diz qual.</li>
        <li><b>Só entram as votações sobre as proposições acompanhadas aqui.</b> Votações de requerimentos e de outros tipos de documento ficam de fora.</li>
        ${casa.bicameral !== false ? html`<li><b>O Senado aparece só para os projetos que passaram pela Câmara.</b> Projetos que tramitam apenas no Senado ainda não estão no site.</li>` : ''}
        <li><b>A regulamentação é uma busca automática.</b> O site procura no texto da lei as expressões que remetem a regulamento e as normas relacionadas; pode deixar passar casos. A aplicação da lei na prática não aparece.</li>
        <li><b>A etapa é uma leitura da tramitação.</b> Ela segue regras sobre os registros oficiais e pode atrasar ou errar em casos raros. A tramitação oficial, sempre linkada, é a referência.</li>
      </ul>
    </section>

    <section class="secao sobre" id="s-resumos" aria-labelledby="h-resumos">
      <h2 id="h-resumos">Resumos automáticos</h2>
      <p>A ementa oficial costuma ser difícil de ler, então as proposições ganham uma frase simples no lugar do título${temResumos ? ', e as que andam ganham um resumo em três tópicos (o que muda, para quem e onde está hoje) e a seção "Entenda a lei", que descreve o que a proposta faz na prática. Toda semana entram as que mudaram de etapa ou foram votadas; as paradas ficam com a frase simples até andarem' : ''}. Esses textos são gerados por inteligência artificial (Claude, da Anthropic) e aparecem sempre com o selo "resumo automático".</p>
      <ul class="sobre-itens">
        <li><b>A fonte é o documento oficial:</b> a ementa${temResumos ? ', o texto integral e a tramitação' : ''}. O texto original da proposição é usado como fonte; emendas e substitutivos aprovados depois não entram.</li>
        <li><b>A regra é descrever, não opinar:</b> sem adjetivo de valor, sem nome de parlamentar, partido ou governo, sem afirmar o que o texto não diz.</li>
        <li><b>Há uma checagem automática antes de publicar.</b> Ela barra números que não aparecem nas fontes, nomes de pessoas ou partidos, palavras de juízo de valor e textos longos demais. O que não passa na segunda tentativa não é publicado.</li>
        <li><b>Pode haver erro.</b> Em caso de dúvida, vale a ementa oficial e o texto integral, linkados em cada página.</li>
      </ul>
    </section>

    <section class="secao sobre" id="s-neutro" aria-labelledby="h-neutro">
      <h2 id="h-neutro">Neutralidade</h2>
      <ul class="sobre-itens">
        <li>O site não dá nota nem faz ranking de parlamentares ou partidos.</li>
        <li>As autorias de homenagem, nome de lugar, data comemorativa ou utilidade pública ganham uma etiqueta que descreve o tipo, tirada da própria ementa, para que contagens não somem coisas diferentes como se fossem iguais. A etiqueta não julga a proposta.</li>
        <li>Quando o site mostra o que um parlamentar fez na semana, mostra junto o que a Casa fez, para que ninguém pareça parado numa semana sem votação.</li>
      </ul>
    </section>

  `);

  main.addEventListener('click', (e) => {
    const ir = e.target.closest('[data-ir]');
    if (!ir) return;
    e.preventDefault();
    document.getElementById(ir.dataset.ir)?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  });
  return 'Sobre e como ler';
}
