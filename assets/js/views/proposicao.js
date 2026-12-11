// Página da proposição: resumo, percurso com tempo em cada etapa, votações (com hemiciclo), tramitações,
// autoria/relatoria (com link para a página do parlamentar) e fonte oficial.
import * as dados from '../data.js';
import { html, raw, etapaTag, trilhaMini, contadorParado, botaoSeguir, fmtData, fmtDataHoraBRT, fmtN, fmtDuracao, diasEntre, ETAPA, TERMINAIS, TIPOS, nomeOrgao, ICONE, vazio, href, estado, seloResumo, proximoPasso } from '../ui.js';
import { hemiciclo, gruposVotacao } from '../hemiciclo.js';
import { blocoMP, blocoDepois, ligarExecutivo } from './executivo.js';

const somaPlacar = (pl) => (pl ? (pl.sim || 0) + (pl.nao || 0) + (pl.abstencao || 0) + (pl.obstrucao || 0) + (pl.outros || 0) : 0);
// O que a votação decidiu, nas palavras da Casa ("Mantido o texto", "Aprovado o Substitutivo…"), sem o placar.
// "Aprovada/Rejeitada" sozinho engana quando a votação é de destaque ou emenda (rejeitar o destaque mantém o texto).
export function resultadoVotacao(v) {
  const d = String(v.descricao || '').replace(/\s*Sim:.*$/s, '').replace(/\.$/, '').trim();
  if (d && d.length <= 90) return d;
  return v.aprovada ? 'Aprovada' : 'Rejeitada';
}
export const ehNominal = (v) => v && v.nominal !== false && somaPlacar(v.placar) > 0;

// Barra de placar. Aceita a votação inteira (para saber se foi simbólica) ou só o placar.
export function placarHTML(v, compacto = false) {
  const pl = v.placar ? v.placar : v;
  if (v.placar !== undefined && !ehNominal(v)) return String(html`<p class="discreto">Votação simbólica — sem placar nominal.</p>`);
  const sim = pl.sim || 0, nao = pl.nao || 0, abst = pl.abstencao || 0, obst = (pl.obstrucao || 0) + (pl.outros || 0);
  const tot = sim + nao + abst + obst || 1;
  const pct = (x) => (100 * x / tot).toFixed(2);
  return String(html`
    <div class="placar" role="img" aria-label="Placar: ${sim} sim, ${nao} não, ${abst} abstenções${obst ? `, ${obst} obstrução ou outros` : ''}">
      <span class="s" style="width:${pct(sim)}%"></span><span class="n" style="width:${pct(nao)}%"></span>${abst ? html`<span class="a" style="width:${pct(abst)}%"></span>` : ''}${obst ? html`<span class="o" style="width:${pct(obst)}%"></span>` : ''}
    </div>
    <div class="placar-leg ${compacto ? 'placar-leg--mini' : ''}">
      <span><i style="--c:var(--sim)"></i>Sim <b>${fmtN(sim)}</b></span>
      <span><i style="--c:var(--nao)"></i>Não <b>${fmtN(nao)}</b></span>
      ${abst || !compacto ? html`<span><i style="--c:var(--abst)"></i>Abstenção <b>${fmtN(abst)}</b></span>` : ''}
      ${obst ? html`<span><i style="--c:var(--obst)"></i>Obstrução/outros <b>${fmtN(obst)}</b></span>` : ''}
    </div>`);
}

const idParl = (x) => x?.id_parlamentar ?? x?.id_deputado ?? null;

// Situações do Senado vêm em maiúsculas ("REMETIDA À CÂMARA DOS DEPUTADOS")
const NOMES_PROPRIOS = [['câmara dos deputados', 'Câmara dos Deputados'], ['senado federal', 'Senado Federal'], ['congresso nacional', 'Congresso Nacional'], ['cn)', 'CN)'], ['pdl', 'PDL'], ['plv', 'PLV']];
export function frase(s) {
  if (!s || s !== s.toUpperCase()) return s || '';
  let t = s.charAt(0) + s.slice(1).toLowerCase();
  for (const [a, b] of NOMES_PROPRIOS) t = t.split(a).join(b);
  return t;
}
// Em que casa a etapa aconteceu (para marcar "no Senado" no percurso)
function noSenado(e, p) {
  if (!p.senado) return false;
  if (e.fonte === 'senado') return !['sancao', 'lei', 'vetado'].includes(e.etapa);
  return p.casa_origem === 'Senado' ? e.etapa === 'retorno_origem' : e.etapa === 'casa_revisora';
}
function nomePessoa(a) {
  const tit = /Deputad|Vereador|Senador/.test(a.tipo || '') ? ({ Senador: 'Sen. ', Vereador: 'Ver. ' }[a.tipo] || 'Dep. ') : '';
  const nome = html`${tit}${a.nome}`;
  const id = idParl(a);
  return estado.temParlamentares && id ? html`<a href="${href('/parlamentar/' + id)}">${nome}</a>` : nome;
}

// o resumo usa o texto do projeto; depois de aprovado ele pode ter virado outro (substitutivo, emendas)
const JA_APROVADA = new Set(['casa_revisora', 'retorno_origem', 'sancao', 'lei', 'vetado']);

export default async function proposicao(main, ctx) {
  const { lista, casa } = ctx;
  const id = Number(ctx.params.id);
  const linha = lista.porId.get(id);
  let d;
  try { d = await dados.detalhe(id); } catch (e) {
    if (!linha) throw new Error('Proposição não encontrada nesta casa.');
    d = { ...linha, etapas: [], tramitacoes: [], votacoes: [], autores: [linha.autor_principal], relatores: [], _semDetalhe: true };
  }
  const resumo = await dados.resumo(id);
  if (!ctx.valido()) return;
  const p = { ...linha, ...d };
  const hoje = (lista.gerado_em || new Date().toISOString()).slice(0, 10);
  const etapas = (p.etapas || []).map((e) => ({ ...e, dias: diasEntre(e.inicio, e.fim || hoje) }));
  const vividas = etapas.map((e) => e.etapa);
  const inicioVida = etapas[0]?.inicio && etapas[0].inicio < p.data_apresentacao ? etapas[0].inicio : p.data_apresentacao;
  const total = diasEntre(inicioVida, TERMINAIS.has(p.etapa) ? (etapas.at(-1)?.inicio || hoje) : hoje);
  const sen = p.senado || null;
  const senTram = sen ? [...(sen.tramitacoes || [])].sort((a, b) => (a.data < b.data ? 1 : -1)) : [];
  const senVot = sen ? [...(sen.votacoes || [])].sort((a, b) => (a.data < b.data ? 1 : -1)) : [];
  const tram = [...(p.tramitacoes || [])].sort((a, b) => (a.data < b.data ? 1 : -1));
  const votos = [...(p.votacoes || [])].sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : 0));
  const plenNominais = votos.filter((v) => v.orgao === 'PLEN' && ehNominal(v));
  let votoHemi = plenNominais[0] || null;
  const vinc = p.vinculo_outra_casa;
  const fonte = p.url_fonte;
  const autores = (p.autores?.length ? p.autores : [p.autor_principal]).filter(Boolean);

  main.innerHTML = String(html`
    <a class="volta" href="${href('/tabuleiro')}">${raw(ICONE.volta)} Tabuleiro</a>
    <header class="prop-cab">
      <div class="prop-cab__linha">
        <span class="sigla">${p.sigla}</span>
        <span class="discreto">${TIPOS[p.tipo] || p.tipo} · ${casa.nome}</span>
      </div>
      <h1>${resumo?.titulo || p.ementa}</h1>
      ${resumo ? html`<p class="prop-cab__ementa"><span class="rot">Ementa oficial</span> ${p.ementa}</p>` : ''}
      ${resumo && !resumo.tldr?.length ? html`<p class="prop-cab__selo">${seloResumo()}</p>` : ''}
      <div class="prop-cab__linha">${etapaTag(p.etapa)} ${trilhaMini(p.etapa, vividas)} ${contadorParado(p)}</div>
      <div class="chips">${(p.tema || []).map((t) => html`<a class="chip" href="${href('/tabuleiro?tema=' + encodeURIComponent(t))}">${t}</a>`)}</div>
      <div class="prop-cab__acoes">
        ${botaoSeguir(id, dados.seguindo(id))}
        ${fonte ? html`<a class="btn" href="${fonte}" target="_blank" rel="noopener">${raw(ICONE.externo)} Ficha oficial (${casa.curto || casa.nome})</a>` : ''}
        ${vinc?.url ? html`<a class="btn" href="${vinc.url}" target="_blank" rel="noopener">${raw(ICONE.externo)} ${vinc.sigla || 'Na outra casa'} no ${vinc.casa}</a>` : ''}
      </div>
    </header>

    ${resumo?.tldr?.length ? html`<section class="resumo" aria-labelledby="h-resumo">
      <div class="resumo__cab"><h2 id="h-resumo">Em resumo</h2>${seloResumo()}</div>
      ${JA_APROVADA.has(p.etapa) && !resumo.texto_final ? html`<p class="resumo__aviso"><b>Atenção:</b> a explicação foi feita com o texto do projeto, não com o texto final${p.etapa === 'lei' ? ' da lei' : ''}. Ele pode ter mudado até a aprovação. ${fonte ? html`Confira <a href="${fonte}" target="_blank" rel="noopener">na ficha oficial ↗</a>.` : ''}</p>` : ''}
      <dl class="resumo__campos">${(resumo.tldr || []).map((t, i) => html`<div><dt>${['O que muda', 'Quem é afetado', 'Onde está agora'][i] || ''}</dt><dd>${t}</dd></div>`)}</dl>
      <p class="resumo__pe">Gerado automaticamente${resumo.gerado_em ? ` em ${fmtData(resumo.gerado_em)}` : ''} a partir de ${(resumo.fontes || ['ementa']).join(', ').replace('inteiro_teor', 'inteiro teor').replace('lei_publicada', resumo.texto_final?.includes('cmbhsil') ? 'texto final enviado ao prefeito' : 'texto da lei publicada').replace('tramitacao', 'tramitação').replace('lei_atual', 'lei em vigor (Planalto)').replace('justificacao_senado', 'justificação no Senado').replace('justificacao,', 'justificação do projeto,')}${resumo.revisado ? ', revisado por pessoa' : ', sem revisão humana'}. Pode conter imprecisões: confira ${fonte ? html`<a href="${fonte}" target="_blank" rel="noopener">a fonte oficial ↗</a>` : 'a fonte oficial'}.</p>
    </section>` : ''}

    ${resumo?.entenda?.na_pratica?.length ? html`<section class="entenda" aria-labelledby="h-entenda">
      <div class="resumo__cab"><h2 id="h-entenda">Entenda a lei</h2>${seloResumo()}</div>
      ${resumo.entenda.contexto ? html`<div class="entenda__contexto"><h3>Para entender</h3><p>${resumo.entenda.contexto}</p></div>` : ''}
      <div class="entenda__grade">
        <div class="entenda__bloco">
          <h3>${resumo.texto_final ? 'O que a lei faz, na prática' : p.etapa === 'lei' ? 'O que o projeto previa' : TERMINAIS.has(p.etapa) ? 'O que o texto previa' : 'Na prática, se virar lei'}</h3>
          <ul>${resumo.entenda.na_pratica.map((t) => html`<li>${t}</li>`)}</ul>
        </div>
        <div class="entenda__lado">
        ${resumo.entenda.hoje ? html`<div class="entenda__bloco"><h3>${p.etapa === 'lei' ? 'Como era antes' : 'Como é hoje'}</h3><p>${resumo.entenda.hoje}</p></div>` : ''}
        ${resumo.entenda.depende_de ? html`<div class="entenda__bloco"><h3>Para valer</h3><p>${resumo.entenda.depende_de}</p></div>` : ''}

        </div>
      </div>
      ${resumo.entenda.segundo_o_autor ? html`<div class="entenda__bloco entenda__autor"><h3>Por que foi proposto, segundo quem propôs</h3><p>${resumo.entenda.segundo_o_autor}</p><p class="entenda__nota">É o argumento do autor, tirado da justificação do projeto, não um fato verificado pelo site.</p></div>` : ''}
      <p class="resumo__pe">Só o que está no texto, na justificação e na lei em vigor: o site não prevê consequências. Gerado automaticamente${resumo.entenda.gerado_em ? ` em ${fmtData(resumo.entenda.gerado_em)}` : ''}, sem revisão humana; confira ${fonte ? html`<a href="${fonte}" target="_blank" rel="noopener">a fonte oficial ↗</a>` : 'a fonte oficial'}.</p>
    </section>` : html`<section class="sem-explica" aria-label="Explicação da proposta">
      <p>${TERMINAIS.has(p.etapa) && !['lei', 'vetado'].includes(p.etapa)
        ? 'Esta proposta não ganhou explicação automática: o site explica as que andam na casa, e esta saiu de tramitação antes disso.'
        : p.etapa === 'lei' || p.etapa === 'vetado' ? 'Esta proposta ainda não tem explicação feita com o texto final.'
        : 'A explicação do que esta proposta faz na prática aparece quando ela mudar de etapa ou for votada. O site atualiza as explicações toda semana.'}
      ${fonte ? html` Enquanto isso, a ementa e o texto completo estão na <a href="${fonte}" target="_blank" rel="noopener">ficha oficial ↗</a>.` : ''}</p>
    </section>`}

    ${proximoPasso(p.etapa, casa, p) ? html`<section class="proximo" aria-labelledby="h-prox">
      <h2 id="h-prox">${TERMINAIS.has(p.etapa) ? 'E agora?' : 'Próximo passo'}</h2>
      <p><span class="proximo__onde">${etapaTag(p.etapa)}${!TERMINAIS.has(p.etapa) && p.ultima_movimentacao ? html` <span class="discreto">desde ${fmtData(p.ultima_movimentacao)}</span>` : ''}</span> ${proximoPasso(p.etapa, casa, p)}</p>
    </section>` : ''}

    <div class="prop-grade">
      <div>
        ${blocoMP(p)}
        <section aria-labelledby="h-etapas">
          <div class="secao__cab"><h2 id="h-etapas">Percurso</h2><p>${total != null ? `${fmtDuracao(total)} desde a apresentação` : ''}</p></div>
          ${etapas.length ? html`
            <div class="faixa" role="img" aria-label="Proporção do tempo em cada etapa">
              ${etapas.filter((e) => !TERMINAIS.has(e.etapa)).map((e) => html`<span class="${e.fim ? '' : 'atual'}" style="flex:${Math.max(e.dias || 0, 1)} 0 0;--cor:${raw(ETAPA[e.etapa]?.cor || 'var(--e-fim)')}" title="${ETAPA[e.etapa]?.nome}: ${fmtDuracao(e.dias)}"></span>`)}
            </div>
            <div class="faixa-eixo"><span>${fmtData(inicioVida)}</span><span>${TERMINAIS.has(p.etapa) ? fmtData(etapas.at(-1).inicio) : 'hoje'}</span></div>
            <ol class="linha-tempo">
              ${etapas.map((e) => {
                const meta = ETAPA[e.etapa] || { nome: e.etapa, cor: 'var(--e-fim)' };
                const term = TERMINAIS.has(e.etapa);
                const cls = e.etapa === 'lei' ? 'lei' : term ? 'fim' : !e.fim ? 'atual' : '';
                return html`<li class="${cls}" style="--cor:${raw(meta.cor)}">
                  <span class="ponto" aria-hidden="true"></span>
                  <h3>${meta.nome}${!e.fim && !term ? ' — agora' : ''}${noSenado(e, p) ? html` <span class="chip chip--casa">no Senado</span>` : ''}</h3>
                  ${term ? html`<span class="dur"></span>` : html`<span class="dur">${fmtDuracao(e.dias)}<small>${e.fim ? 'nesta etapa' : 'até agora'}</small></span>`}
                  <span class="datas">${term ? `em ${fmtData(e.inicio)}` : `${fmtData(e.inicio)} → ${e.fim ? fmtData(e.fim) : 'hoje'}`}</span>
                  ${e.orgaos?.length ? html`<span class="orgaos chips">${e.orgaos.map((o) => html`<span class="chip" title="${nomeOrgao(o)}">${o}</span>`)}</span>` : ''}
                </li>`;
              })}
            </ol>` : vazio(p._semDetalhe ? 'Detalhe desta proposição ainda não coletado.' : 'Sem etapas registradas.')}
        </section>
        ${blocoDepois(p, casa)}

        <section class="secao" aria-labelledby="h-vot">
          <div class="secao__cab"><h2 id="h-vot">Votações</h2><p>${votos.length ? `${votos.length} registrada${votos.length > 1 ? 's' : ''}` : ''}</p></div>
          ${votoHemi ? html`<div class="plenario-vot" id="plenario-vot"></div>` : ''}
          ${votos.length ? html`<div class="lista" id="lista-vot">${votos.map((v) => html`
            <article class="votacao ${v === votoHemi ? 'is-sel' : ''}" data-vid="${v.id}">
              <div class="votacao__topo"><strong><span class="voto-res ${v.aprovada ? 'is-sim' : 'is-nao'}">${v.aprovada ? 'Aprovada' : 'Rejeitada'}</span> · ${v.orgao === 'PLEN' ? 'Plenário' : nomeOrgao(v.orgao)}${v.turno ? ` · ${v.turno}º turno` : ''}</strong><span class="discreto">${fmtData(v.data)}</span></div>
              <p class="votacao__desc">${v.descricao}</p>
              ${raw(placarHTML(v))}
              <div class="votacao__pe">
                ${v.orgao === 'PLEN' && ehNominal(v) ? html`<button type="button" class="btn btn--mini" data-hemi="${v.id}">Ver no plenário</button>` : ''}
                ${v.url ? html`<a class="discreto" href="${v.url}" target="_blank" rel="noopener">Fonte da votação ↗</a>` : ''}
              </div>
            </article>`)}</div>` : vazio('Nenhuma votação registrada até agora.')}
        </section>

        ${sen ? html`<section class="secao senado" aria-labelledby="h-sen">
          <div class="secao__cab"><h2 id="h-sen">No Senado</h2><p><a href="${sen.url}" target="_blank" rel="noopener">${sen.sigla} — página no Senado ↗</a></p></div>
          <div class="senado__resumo">
            <div><span class="rot">Situação no Senado</span><span>${frase(sen.situacao) || '—'}${sen.situacao_desde ? html` <small class="mudo">desde ${fmtData(sen.situacao_desde)}</small>` : ''}</span></div>
            ${sen.deliberacao ? html`<div><span class="rot">Decisão</span><span>${sen.deliberacao.descricao}${sen.deliberacao.destino ? ` — ${sen.deliberacao.destino.replace(/^À /, 'à ').replace(/^Ao /, 'ao ')}` : ''} <small class="mudo">${fmtData(sen.deliberacao.data)}</small></span></div>` : ''}
            ${sen.norma ? html`<div><span class="rot">Norma</span><span>${sen.norma.descricao}</span></div>` : ''}
            ${(sen.relacionados || []).map((r) => html`<div><span class="rot">${r.objetivo === 'Emenda' ? 'Emendas da Câmara' : 'Substitutivo da Câmara'}</span><a href="${r.url}" target="_blank" rel="noopener">${r.sigla} ↗</a>${r.situacao ? html` <small class="mudo">${frase(r.situacao)}</small>` : ''}</div>`)}
          </div>
          ${senVot.length ? html`<h3 class="senado__sub">Votações nominais no Senado</h3><div class="lista">${senVot.map((v) => html`
            <article class="votacao">
              <div class="votacao__topo"><strong>${v.aprovada == null ? '' : html`<span class="voto-res ${v.aprovada ? 'is-sim' : 'is-nao'}">${v.aprovada ? 'Aprovada' : 'Rejeitada'}</span> · `}Plenário do Senado${v.secreta ? ' · votação secreta' : ''}</strong><span class="discreto">${fmtData(v.data)}</span></div>
              <p class="votacao__desc">${v.descricao}</p>
              ${v.secreta && !somaPlacar(v.placar) ? html`<p class="discreto">Votação secreta — o Senado não publica o voto de cada senador.</p>` : raw(placarHTML(v))}
              ${v.nao_votaram ? html`<p class="discreto">${fmtN(v.nao_votaram)} senador${v.nao_votaram > 1 ? 'es' : ''} sem voto registrado (ausência, licença, missão ou presente sem votar).</p>` : ''}
              <div class="votacao__pe"><a class="discreto" href="${v.url}" target="_blank" rel="noopener">Fonte da votação ↗</a></div>
            </article>`)}</div>` : ''}
          <h3 class="senado__sub">Andamentos no Senado</h3>
          ${senTram.length ? html`<ol class="tramites" id="tramites-sen">${senTram.map((t, i) => html`
            <li ${i >= 8 ? raw('data-extra hidden') : ''}><time datetime="${t.data}">${fmtDataHoraBRT(t.data)}</time>
              <span>${t.orgao ? html`<span class="org" title="${t.orgao_nome || t.orgao}">${t.orgao}</span>` : ''}${t.processo && t.processo !== sen.sigla ? html`<b class="tram-tipo">${t.processo} · </b>` : ''}<span class="tram-desp">${t.descricao}</span> <a href="${t.url}" target="_blank" rel="noopener" aria-label="${t.documento ? `Documento: ${t.documento}` : 'Página da matéria no Senado'}">↗</a></span></li>`)}</ol>
            ${senTram.length > 8 ? html`<div class="mais"><button class="btn" type="button" id="mais-sen">Mostrar todos os ${fmtN(senTram.length)}</button></div>` : ''}` : vazio('Sem andamentos registrados no Senado.')}
          <p class="nota">Dados abertos do Senado Federal. Cada andamento leva ao documento citado ou, sem documento, à página da matéria.</p>
        </section>` : ''}

        <section class="secao" aria-labelledby="h-tram">
          <div class="secao__cab"><h2 id="h-tram">Tramitações${sen ? ' na Câmara' : ''}</h2><p>${tram.length ? `${fmtN(tram.length)} movimentações, da mais recente para a mais antiga` : ''}</p></div>
          ${tram.length ? html`<ol class="tramites" id="tramites">${tram.map((t, i) => html`
            <li ${i >= 8 ? raw('data-extra hidden') : ''}><time datetime="${t.data}">${fmtDataHoraBRT(t.data)}</time>
              <span><span class="org" title="${nomeOrgao(t.orgao)}">${t.orgao}</span><b class="tram-tipo">${t.descricao}</b>${t.despacho ? html` <span class="tram-desp">${t.despacho}</span>` : ''}${t.url ? html` <a href="${t.url}" target="_blank" rel="noopener" aria-label="Fonte desta movimentação">↗</a>` : ''}</span></li>`)}</ol>
            ${tram.length > 8 ? html`<div class="mais"><button class="btn" type="button" id="mais-tram">Mostrar todas as ${fmtN(tram.length)}</button></div>` : ''}` : vazio('Sem tramitações registradas.')}
        </section>
      </div>

      <aside class="ficha" aria-label="Ficha da proposição">
        ${!TERMINAIS.has(p.etapa) ? html`<div><span class="rot">Última movimentação</span><span class="grande">${fmtN(p.dias_parado)}<small> dias atrás</small></span><span class="discreto">${fmtData(p.ultima_movimentacao)} · ${nomeOrgao(p.orgao_atual)}</span></div>` : ''}
        <div><span class="rot">Apresentada em</span><span>${fmtData(p.data_apresentacao)}</span></div>
        <div><span class="rot">Autoria</span>${autores.map((a) => html`<span class="pessoa">${nomePessoa(a)}${a.partido ? html` <small>${a.partido}${a.uf ? '-' + a.uf : ''}</small>` : ''}</span>`)}</div>
        <div><span class="rot">Relatoria</span>${p.relatores?.length ? p.relatores.map((r) => html`<span class="pessoa">${nomePessoa({ ...r, tipo: 'Deputado' })} <small>${r.orgao} · desde ${fmtData(r.desde)}</small></span>`) : html`<span class="mudo">Sem relator designado</span>`}</div>
        ${p.regime ? html`<div><span class="rot">Regime</span><span>${p.regime}</span></div>` : ''}
        ${p.orgao_atual ? html`<div><span class="rot">Órgão atual</span><span>${nomeOrgao(p.orgao_atual)}${nomeOrgao(p.orgao_atual) !== p.orgao_atual ? html` <small class="mudo mono">${p.orgao_atual}</small>` : ''}</span></div>` : ''}
        ${casa.bicameral !== false ? html`<div><span class="rot">Na outra casa</span>${vinc?.sigla ? html`<a href="${vinc.url}" target="_blank" rel="noopener">${vinc.sigla} (${vinc.casa}) ↗</a>${sen?.situacao ? html`<span class="discreto">${frase(sen.situacao)}</span>` : ''}` : html`<span class="mudo">${p.etapa === 'lei' || vinc?.data ? 'Passou pela outra casa (vínculo não identificado)' : 'Ainda não chegou à outra casa'}</span>`}</div>` : ''}
        <div><span class="rot">Fonte</span>${fonte ? html`<a href="${fonte}" target="_blank" rel="noopener">${casa.nome} — ficha de tramitação ↗</a>` : html`<span class="mudo">—</span>`}</div>
      </aside>
    </div>
  `);

  function mostrarHemi(v) {
    const alvo = main.querySelector('#plenario-vot');
    if (!alvo || !v) return;
    const pres = somaPlacar(v.placar);
    alvo.innerHTML = String(html`
      <div class="plenario-vot__cab"><span class="rot">No plenário</span><strong>${resultadoVotacao(v)} em ${fmtData(v.data)}${v.turno ? ` · ${v.turno}º turno` : ''}</strong>
        <span class="discreto">${fmtN(pres)} votos registrados de ${fmtN(casa.membros)} cadeiras</span></div>
      ${hemiciclo({ membros: casa.membros || pres, grupos: gruposVotacao(v.placar) })}
      <p class="nota">Cada bolinha é uma cadeira. As cores mostram só o voto; os grupos são preenchidos da fila da frente para a de trás, sem relação com partido ou posição real no plenário.</p>`);
    main.querySelectorAll('.votacao').forEach((a) => a.classList.toggle('is-sel', a.dataset.vid === v.id));
  }
  mostrarHemi(votoHemi);
  ligarExecutivo(main);

  main.addEventListener('click', (e) => {
    const b = e.target.closest('[data-hemi]');
    if (b) {
      votoHemi = votos.find((v) => v.id === b.dataset.hemi);
      mostrarHemi(votoHemi);
      main.querySelector('#plenario-vot').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
    if (e.target.id === 'mais-tram') { main.querySelectorAll('#tramites [data-extra]').forEach((li) => (li.hidden = false)); e.target.parentElement.remove(); }
    if (e.target.id === 'mais-sen') { main.querySelectorAll('#tramites-sen [data-extra]').forEach((li) => (li.hidden = false)); e.target.parentElement.remove(); }
  });
  return p.sigla;
}
