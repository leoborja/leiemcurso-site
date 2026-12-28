// Home: "o que andou esta semana" — mudanças de etapa, votações e apresentações, com seletor de semana e filtros.
import * as dados from '../data.js';
import { html, raw, cartao, etapaTag, fmtData, fmtN, plural, vazio, ICONE, rotuloSemana, fmtIntervalo, intervaloSemana, href, botaoMais, rolarPara, nomeOrgao, esc, ETAPA, TERMINAIS, ORDEM_FUNDO, proximoPasso, etapasDaCasa } from '../ui.js';
import { montarFiltros, lerEstado, paraQuery, predicado, nAtivos } from '../filtros.js';
import { placarHTML } from './proposicao.js';

const PASSO = 12;

export default async function home(main, ctx) {
  const { lista, casa } = ctx;
  const semanas = await dados.semanas();
  if (!ctx.valido()) return;
  if (!semanas.length) {
    main.innerHTML = String(html`<div class="cab"><p class="olho">${casa.nome}</p><h1>O que andou esta semana</h1></div>${vazio('Ainda não há resumos semanais publicados para esta casa.')}`);
    return 'Esta semana';
  }
  const lista_s = semanas.map((s) => s.semana);
  const sel = ctx.params.semana && lista_s.includes(ctx.params.semana) ? ctx.params.semana : lista_s[0];
  const info = semanas.find((s) => s.semana === sel);
  const sem = await dados.semana(sel);
  if (!ctx.valido()) return;
  const iv = sem.inicio && sem.fim ? sem : info.inicio ? info : intervaloSemana(sel);
  const i = lista_s.indexOf(sel);
  const anterior = lista_s[i + 1], proxima = lista_s[i - 1];
  const ehAtual = i === 0;
  const numSem = Number(sel.split('-W')[1]);
  const P = (id) => lista.porId.get(Number(id));
  const todos = {
    mud: (sem.mudaram_de_etapa || []).filter((m) => P(m.id)),
    vot: (sem.votadas || []).filter((v) => P(v.id)),
    apr: (sem.apresentadas || []).map((x) => P(typeof x === 'object' ? x.id : x)).filter(Boolean),
  };
  const st = lerEstado(ctx.query, { ordem: '' });
  const vistos = { mud: PASSO, vot: PASSO, apr: PASSO };

  const seguidos = dados.listaSeguidos();
  const idsSemana = new Set([...todos.mud.map((m) => Number(m.id)), ...todos.vot.map((v) => Number(v.id))]);
  const meus = Object.values(seguidos).filter((s) => s.casa === casa.id && idsSemana.has(Number(s.id)));

  const opcoesSemana = semanas.map((s) => raw(`<option value="${s.semana}" ${s.semana === sel ? 'selected' : ''}>${rotuloSemana(s.semana, s.inicio, s.fim)}${s.semana === lista_s[0] ? ' (atual)' : ''}</option>`));
  const navSem = (alvo, rot, sim) => (alvo ? raw(`<a class="btn btn--icone" href="${href('/semana/' + alvo)}" aria-label="${rot}: ${rotuloSemana(alvo)}"><span aria-hidden="true">${sim}</span></a>`) : raw(`<span class="btn btn--icone is-off" aria-hidden="true">${sim}</span>`));

  main.innerHTML = String(html`
    <div class="cab">
      <p class="olho">${casa.nome}</p>
      <h1>${ehAtual ? 'O que andou esta semana' : 'O que andou nesta semana'}</h1>
      <p class="cab__data">${rotuloSemana(sel, iv.inicio, iv.fim)}${ehAtual ? ' · em andamento' : ''}</p>
      <div class="seletor-semana">
        ${navSem(anterior, 'Semana anterior', '‹')}
        <label class="vh" for="sel-semana">Escolher semana</label>
        <select id="sel-semana">${opcoesSemana}</select>
        ${navSem(proxima, 'Semana seguinte', '›')}
      </div>
      ${dados.tem('comissoes') ? html`<p class="nota" style="margin-top:2px"><a href="${href('/comissoes') + '?semana=' + sel}">Por comissão: o que cada uma discutiu, decidiu e deixou na pauta nesta semana →</a></p>` : ''}
    </div>
    <div id="lead"></div>
    <button type="button" class="btn btn--mini btn--leve lead-mais" id="lead-mais" hidden aria-controls="lead" aria-expanded="false">Ler as três frases inteiras</button>
    <div class="placar-semana" id="placar"></div>
    <div id="filtros"></div>
    ${meus.length ? html`<p class="nota nota--seguindo"><span class="parado">${plural(meus.length, 'proposição que você segue andou', 'proposições que você segue andaram')} nesta semana</span> <a href="${href('/seguindo')}">ver as que você segue</a></p>` : ''}
    <section class="secao" id="mudaram" aria-labelledby="h-mud">
      <div class="secao__cab"><h2 id="h-mud">Mudaram de etapa</h2><p>Do que chegou mais longe ao que está começando. Toque no nome de uma etapa para saber o que ela quer dizer.</p></div>
      <div id="l-mud"></div>
    </section>
    <section class="secao" id="votadas" aria-labelledby="h-vot">
      <div class="secao__cab"><h2 id="h-vot">Votadas</h2><p>Resultado de cada votação; placar quando a votação foi nominal.</p></div>
      <div id="l-vot"></div>
    </section>
    <section class="secao" id="apresentadas" aria-labelledby="h-apr">
      <div class="secao__cab"><h2 id="h-apr">Apresentadas</h2><p>Entraram no tabuleiro nesta semana.</p></div>
      <div id="l-apr"></div>
    </section>
    <section class="secao">
      <div class="secao__cab"><h2>E o que não andou?</h2></div>
      <p class="lead" style="font-size:16px">O parado também é dado. <a href="${href('/gaveta')}">Veja a gaveta</a> — o que está há mais tempo sem movimentação —, <a href="${href('/funil')}">o funil</a> — quanto do que é apresentado chega a cada etapa — ou <a href="${href('/tabuleiro')}">o tabuleiro inteiro</a>. Dúvidas sobre o que cada número quer dizer? <a href="${href('/sobre')}">Veja como ler o site</a>.</p>
    </section>
  `);

  const $ = (s) => main.querySelector(s);

  // ---------- "Em três frases": desfechos, Plenário e o resto, só com fatos dos dados da semana ----------
  const unicos = (arr) => [...new Map(arr.map((x) => [Number(x.id), x])).values()];
  function nomeCurto(id) {
    const p = P(id);
    let t = lista.resumos.get(Number(id))?.titulo || p?.ementa || '';
    t = t.replace(/\s+/g, ' ').trim().replace(/\.$/, '');
    if (t.length > 110) t = t.slice(0, 105).replace(/\s+\S*$/, '') + '…';
    if (/^[A-ZÀ-Ú][a-zà-ú]/.test(t)) t = t[0].toLowerCase() + t.slice(1);
    return `<a href="${href('/p/' + id)}" title="${esc(p?.sigla || '')}">${esc(t || p?.sigla || id)}</a>`;
  }
  function exemplos(itens, max = 2) {
    const l = itens.slice(0, max).map((x) => nomeCurto(x.id));
    const resto = itens.length - l.length;
    if (resto > 0) l.push(`mais ${fmtN(resto)}`);
    return l.length > 1 ? `${l.slice(0, -1).join('; ')} e ${l[l.length - 1]}` : l[0];
  }
  function tresFrases(f, filtrando) {
    const quando = ehAtual ? 'até agora' : 'nesta semana';
    const para = (e) => unicos(f.mud.filter((m) => m.para === e));
    const lei = para('lei'), san = para('sancao'), vet = para('vetado');
    const fim = [];
    if (lei.length) fim.push(`<b>${lei.length === 1 ? '1 virou lei' : `${fmtN(lei.length)} viraram lei`}</b>: ${exemplos(lei)}.`);
    if (san.length) fim.push(`<b>${san.length === 1 ? '1 foi' : `${fmtN(san.length)} foram`} à sanção</b> do ${esc(casa.executivo || 'Executivo')}: ${exemplos(san)}.`);
    if (vet.length) fim.push(`<b>${vet.length === 1 ? '1 foi vetada' : `${fmtN(vet.length)} foram vetadas`}</b> por inteiro: ${exemplos(vet, 1)}.`);
    if (!fim.length) fim.push(`Nenhuma proposição virou lei ou foi à sanção ${quando}.`);

    const plen = f.vot.filter((v) => v.orgao === 'PLEN');
    const ap = unicos(plen.filter((v) => v.aprovada));
    const idsAp = new Set(ap.map((v) => Number(v.id)));
    const rej = unicos(plen.filter((v) => !v.aprovada && !idsAp.has(Number(v.id))));
    let pl;
    if (ap.length) pl = `<b>O Plenário aprovou ${fmtN(ap.length)}</b>: ${exemplos(ap)}` + (rej.length ? ` — e rejeitou ${fmtN(rej.length)}.` : '.');
    else if (rej.length) pl = `<b>O Plenário rejeitou ${fmtN(rej.length)}</b>: ${exemplos(rej)}.`;
    else pl = `Não há votação do Plenário registrada ${quando}.`;

    const com = unicos(f.vot.filter((v) => v.orgao && v.orgao !== 'PLEN'));
    const prontas = para('plenario_origem'), paradas = unicos(f.mud.filter((m) => m.para === 'arquivado' || m.para === 'retirado'));
    const resto = [
      com.length ? `${plural(com.length, 'proposição foi votada', 'proposições foram votadas')} nas comissões` : null,
      prontas.length ? `${plural(prontas.length, 'ficou pronta', 'ficaram prontas')} para o Plenário` : null,
      f.apr.length ? `${plural(f.apr.length, 'nova foi apresentada', 'novas foram apresentadas')}` : null,
      paradas.length ? `${plural(paradas.length, 'foi arquivada ou retirada', 'foram arquivadas ou retiradas')}` : null,
    ].filter(Boolean);
    const r = resto.length ? `Fora isso, ${resto.join(', ').replace(/, ([^,]*)$/, ' e $1')}.` : `Sem outras movimentações registradas ${quando}.`;
    if (!lei.length && !san.length && !vet.length && !ap.length && !rej.length && !resto.length) {
      return `<p class="lead lead--semana">${filtrando ? 'Com os filtros escolhidos, nada' : 'Nada'} registrado ${quando}: nenhuma mudança de etapa, votação ou proposição nova${ehAtual && !filtrando ? '. A semana ainda está em andamento' : ''}.</p>`;
    }
    const semanaPassada = ehAtual && anterior && !f.vot.length && !filtrando
      ? `<li class="tres-frases__dica">A semana começou na segunda e ainda tem pouca coisa registrada. <a href="${href('/semana/' + anterior)}">Ver a semana passada inteira</a>.</li>` : '';
    return `<p class="tres-frases__pre">Em três frases${filtrando ? ', com os filtros escolhidos' : ''}</p><ul class="tres-frases"><li>${fim.join(' ')}</li><li>${pl}</li><li>${r}</li>${semanaPassada}</ul>`;
  }
  let filtrados;

  function cartaoMud(m) {
    const p = P(m.id);
    const extra = html`<p class="movimento">${etapaTag(m.de)} ${raw(ICONE.seta)} ${etapaTag(m.para)} <span class="discreto">· ${fmtData(m.data, { ano: false })}</span></p>`;
    return cartao(p, { extra, resumo: lista.resumos.get(Number(p.id)) });
  }
  function cartaoVot(v) {
    const p = P(v.id);
    const chave = `${v.id}|${v.votacao_id}`;
    const extra = html`<p class="movimento"><span class="voto-res ${v.aprovada ? 'is-sim' : 'is-nao'}">${v.aprovada ? 'Aprovada' : 'Rejeitada'}</span><span class="discreto">${v.orgao ? `· ${v.orgao === 'PLEN' ? 'Plenário' : v.orgao}` : ''}${v.data ? ` · ${fmtData(v.data, { ano: false })}` : ''}</span></p><div class="placar-slot" data-placar="${chave}"></div>`;
    return cartao(p, { extra, resumo: lista.resumos.get(Number(p.id)) });
  }
  const desenha = { mud: cartaoMud, vot: cartaoVot, apr: (p) => cartao(p, { resumo: lista.resumos.get(Number(p.id)) }) };
  const vazios = { mud: 'Nenhuma mudança de etapa', vot: 'Nenhuma votação registrada', apr: 'Nenhuma proposição nova' };

  // "Mudaram de etapa" agrupado pela etapa de chegada, do fundo do funil (virou lei) para o começo
  const PASSO_G = 6;
  const vistosG = {};
  const TITULO_G = { lei: ['virou lei', 'viraram lei'], sancao: ['foi à sanção', 'foram à sanção'], retorno_origem: ['voltou à casa de origem', 'voltaram à casa de origem'],
    casa_revisora: ['foi para o Senado', 'foram para o Senado'], plenario_origem: ['ficou pronta para o Plenário', 'ficaram prontas para o Plenário'],
    comissoes: ['entrou nas comissões', 'entraram nas comissões'], apresentado: ['foi apresentada', 'foram apresentadas'], vetado: ['foi vetada por inteiro', 'foram vetadas por inteiro'],
    perdeu_validade: ['MP perdeu a validade', 'MPs perderam a validade'], arquivado: ['foi arquivada', 'foram arquivadas'], retirado: ['foi retirada', 'foram retiradas'] };
  function secaoMud() {
    const arr = filtrados.mud;
    const alvo = $('#l-mud');
    if (!arr.length) { alvo.innerHTML = String(vazio(`${vazios.mud} nesta semana${nAtivos(st) || st.q ? ' com esses filtros' : ''}.`)); return; }
    const grupos = new Map();
    for (const m of arr) { if (!grupos.has(m.para)) grupos.set(m.para, []); grupos.get(m.para).push(m); }
    const ordem = [...grupos.keys()].sort((a, b) => (ORDEM_FUNDO.indexOf(a) + 99 * (ORDEM_FUNDO.indexOf(a) < 0)) - (ORDEM_FUNDO.indexOf(b) + 99 * (ORDEM_FUNDO.indexOf(b) < 0)));
    const caminho = etapasDaCasa(casa).map((e) => `<span class="caminho__passo">${String(etapaTag(e.id))}${grupos.has(e.id) ? `<a class="caminho__n" href="#g-${e.id}" data-ir="g-${e.id}">${fmtN(grupos.get(e.id).length)}</a>` : ''}</span>`).join('<span class="caminho__seta" aria-hidden="true">→</span>');
    alvo.innerHTML = `<div class="caminho" aria-label="O caminho de uma lei nesta casa e quantas chegaram a cada etapa nesta semana"><span class="caminho__rot">O caminho</span>${caminho}</div>` + ordem.map((et) => {
      const g = grupos.get(et);
      const n = vistosG[et] || PASSO_G;
      const t = TITULO_G[et] || [ETAPA[et]?.nome || et, ETAPA[et]?.nome || et];
      const prox = proximoPasso(et);
      const fora = TERMINAIS.has(et) && et !== 'lei';
      return `<div class="grupo-etapa${fora ? ' grupo-etapa--fora' : ''}" id="g-${esc(et)}">
        <div class="grupo-etapa__cab"><h3>${String(etapaTag(et))} <span>${fmtN(g.length)} ${g.length === 1 ? t[0] : t[1]}</span></h3>
        ${prox ? `<p><b>E depois?</b> ${esc(prox)}</p>` : ''}</div>
        <div class="lista lista--grade">${g.slice(0, n).map((x) => String(cartaoMud(x))).join('')}</div>${botaoMais('mud:' + et, g.length - Math.min(n, g.length), PASSO_G)}
      </div>`;
    }).join('');
  }

  function secao(k) {
    if (k === 'mud') return secaoMud();
    const arr = filtrados[k];
    const alvo = $(`#l-${k}`);
    const fatia = arr.slice(0, vistos[k]);
    alvo.innerHTML = arr.length
      ? `<div class="lista lista--grade">${fatia.map((x) => String(desenha[k](x))).join('')}</div>${botaoMais(k, arr.length - fatia.length, PASSO)}`
      : String(vazio(`${vazios[k]} nesta semana${nAtivos(st) || st.q ? ' com esses filtros' : ''}.`));
    if (k === 'vot') carregarPlacares(fatia);
  }

  function aplicar() {
    const ok = predicado(st);
    filtrados = {
      mud: todos.mud.filter((m) => ok(P(m.id))),
      vot: todos.vot.filter((v) => ok(P(v.id))).sort((a, b) => (b.orgao === 'PLEN') - (a.orgao === 'PLEN')),
      apr: todos.apr.filter(ok),
    };
    const f = filtrados;
    const filtrando = nAtivos(st) || st.q;
    $('#lead').innerHTML = tresFrases(f, filtrando);
    recolherLead();
    $('#placar').innerHTML = [['mudaram', f.mud.length, 'mudaram de etapa', todos.mud.length], ['votadas', f.vot.length, 'votações', todos.vot.length], ['apresentadas', f.apr.length, 'apresentadas', todos.apr.length]]
      .map(([id, n, rot, tot]) => `<a href="${href('/')}" data-ir="${id}"><b>${fmtN(n)}</b><span>${rot}${filtrando && n !== tot ? ` <small>de ${fmtN(tot)}</small>` : ''}</span></a>`).join('');
    vistos.mud = vistos.vot = vistos.apr = PASSO;
    ['mud', 'vot', 'apr'].forEach(secao);
  }

  // no celular as três frases (com muitos títulos) ocupavam a tela toda: mostra o começo e um "ler tudo"
  function recolherLead() {
    const lead = $('#lead'), b = $('#lead-mais');
    lead.classList.remove('is-aberto');
    lead.classList.add('lead--recolhe');
    requestAnimationFrame(() => {
      const passa = lead.scrollHeight > lead.clientHeight + 4;
      b.hidden = !passa;
      b.setAttribute('aria-expanded', 'false');
      if (!passa) lead.classList.remove('lead--recolhe');
    });
  }
  $('#lead-mais').addEventListener('click', (e) => {
    const lead = $('#lead');
    const abre = !lead.classList.contains('is-aberto');
    lead.classList.toggle('is-aberto', abre);
    e.currentTarget.setAttribute('aria-expanded', String(abre));
    e.currentTarget.textContent = abre ? 'Mostrar menos' : 'Ler as três frases inteiras';
  });

  // placar de cada votação visível: vem do detalhe (o resumo semanal só traz aprovada/rejeitada)
  function carregarPlacares(fatia) {
    for (const v of fatia) {
      const slot = main.querySelector(`[data-placar="${CSS.escape(v.id + '|' + v.votacao_id)}"]`);
      if (!slot || slot.dataset.ok) continue;
      slot.dataset.ok = '1';
      dados.detalhe(v.id).then((d) => {
        const vv = (d.votacoes || []).find((x) => x.id === v.votacao_id);
        if (!vv || !ctx.valido() || !slot.isConnected) return;
        slot.innerHTML = placarHTML(vv, true);
      }).catch(() => {});
    }
  }

  montarFiltros($('#filtros'), {
    lista, st, ordens: false, abertoPadrao: false, placeholder: 'Buscar nesta semana',
    contar: () => (filtrados ? filtrados.mud.length + filtrados.vot.length + filtrados.apr.length : null),
    aoMudar: () => { aplicar(); ctx.trocarQuery(paraQuery(st, {}, { ordem: '' })); },
  });
  aplicar();

  $('#sel-semana').addEventListener('change', (e) => { location.hash = href('/semana/' + e.target.value) + (paraQuery(st, {}, { ordem: '' }).toString() ? '?' + paraQuery(st, {}, { ordem: '' }) : ''); });
  main.addEventListener('click', (e) => {
    const ir = e.target.closest('[data-ir]');
    if (ir) { e.preventDefault(); rolarPara(document.getElementById(ir.dataset.ir)); return; }
    const mais = e.target.closest('[data-mais]');
    if (mais && mais.dataset.mais.startsWith('mud:')) { const et = mais.dataset.mais.slice(4); vistosG[et] = (vistosG[et] || PASSO_G) + PASSO_G * 2; secaoMud(); return; }
    if (mais && ['mud', 'vot', 'apr'].includes(mais.dataset.mais)) { vistos[mais.dataset.mais] += PASSO; secao(mais.dataset.mais); }
  });
  return ehAtual ? 'Esta semana' : rotuloSemana(sel, iv.inicio, iv.fim);
}

export { fmtIntervalo, nomeOrgao };
