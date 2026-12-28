// Comissões: o que cada comissão discutiu, decidiu e deixou na pauta numa semana.
// Dados: {base}comissoes/comissoes.json + {base}comissoes/{chave}/{AAAA-Www}.json (docs/contrato-dados.md).
// Rotas: #/comissoes (todas as comissões na semana) e #/comissoes/{chave}; a semana vai em ?semana=AAAA-Www.
import * as dados from '../data.js';
import { html, esc, fmtData, fmtN, plural, vazio, rotuloSemana, intervaloSemana, semanaISO, semanaAnterior, href, parseData } from '../ui.js';

const cache = new Map();
function getJSON(url) {
  if (!cache.has(url)) {
    const p = fetch(url, { cache: 'no-cache' }).then((r) => {
      if (!r.ok) throw Object.assign(new Error(`HTTP ${r.status}`), { status: r.status });
      return r.json();
    });
    p.catch(() => cache.delete(url));
    cache.set(url, p);
  }
  return cache.get(url);
}

const DECIDIDO = new Set(['aprovado', 'rejeitado', 'prejudicado']);
const SEM_DECISAO = new Set(['vista', 'retirado', 'adiado', 'nao_apreciado', 'sem_registro', 'andamento']);
const ROT_RES = {
  aprovado: 'Aprovado', rejeitado: 'Rejeitado', prejudicado: 'Prejudicado', vista: 'Pedido de vista', retirado: 'Retirado de pauta',
  adiado: 'Adiado', nao_apreciado: 'Não apreciado', andamento: 'Só andamento de rotina', recebido: 'Recebido', sem_registro: 'Sem registro de decisão', diligencia: 'Diligência', discutido: 'Discutido', outro: 'Outro',
};
const EXPLICA = {
  vista: 'um membro pediu mais tempo para examinar o parecer; volta numa próxima reunião',
  retirado: 'saiu da pauta desta reunião (a pedido ou de ofício); pode voltar depois',
  adiado: 'a discussão ou a votação ficou para outra reunião',
  nao_apreciado: 'estava na pauta, mas não foi examinado (reunião não realizada, falta de quórum ou parecer não apresentado)',
  sem_registro: 'estava na pauta e a fonte não registra decisão sobre ele nesta reunião',
  diligencia: 'a comissão pediu informações ou documentos antes de decidir',
  andamento: 'teve só um passo de rotina nesta reunião, como designação de relator ou prazo do relator',
};
const TIPO_REUNIAO = {
  deliberativa: 'Reunião deliberativa', ordinaria: 'Reunião ordinária', extraordinaria: 'Reunião extraordinária', conjunta: 'Reunião conjunta',
  audiencia_publica: 'Audiência pública', audiencia_deliberativa: 'Audiência pública e deliberação', seminario: 'Seminário', mesa_redonda: 'Mesa-redonda',
  visita_tecnica: 'Visita técnica', reuniao_tecnica: 'Reunião técnica', instalacao: 'Instalação e eleição', depoimento: 'Tomada de depoimento',
  homenagem: 'Entrega de homenagem', especial: 'Reunião especial', solene_especial: 'Reunião solene', outro: 'Outro evento',
};
const SITUACAO = { realizada: '', cancelada: 'cancelada', adiada: 'adiada', nao_realizada: 'não realizada', convocada: 'convocada' };
const ehDiscussao = (r) => r.audiencia || ['seminario', 'mesa_redonda', 'visita_tecnica', 'reuniao_tecnica', 'depoimento'].includes(r.tipo);

function injetarEstilo() {
  if (document.getElementById('css-comissoes')) return;
  const s = document.createElement('style');
  s.id = 'css-comissoes';
  s.textContent = `
  .com-ctrl { display: grid; gap: 10px; max-width: 640px; }
  .com-ctrl select.com-sel { min-height: 38px; width: 100%; padding: 6px 34px 6px 12px; border-radius: 999px; border: 1px solid var(--line-2); background: var(--surface); color: var(--ink); font-weight: 600; font-size: 14px; appearance: none; background-image: linear-gradient(45deg, transparent 50%, var(--ink-2) 50%), linear-gradient(135deg, var(--ink-2) 50%, transparent 50%); background-position: calc(100% - 17px) 55%, calc(100% - 12px) 55%; background-size: 5px 5px; background-repeat: no-repeat; text-overflow: ellipsis; }
  .com-lead { margin-top: 18px; font-size: 17px; overflow-wrap: anywhere; }
  .com-lista { display: grid; gap: 8px; list-style: none; padding: 0; margin: 0; }
  .com-item { display: grid; gap: 4px; padding: 12px 14px; background: var(--surface); border: 1px solid var(--line); border-radius: var(--r); min-width: 0; }
  .com-item__topo { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 10px; }
  .com-item__sigla { font-family: var(--f-mono); font-weight: 500; font-size: 14px; }
  .com-item__tit { font-size: 15px; color: var(--ink); overflow-wrap: anywhere; }
  .com-item__txt { font-size: 13.5px; color: var(--ink-2); overflow-wrap: anywhere; }
  .com-item__pe { display: flex; flex-wrap: wrap; gap: 4px 12px; font-size: 13px; color: var(--ink-3); }
  .com-item__pe a { white-space: nowrap; }
  .com-res { font-size: 12.5px; font-weight: 700; letter-spacing: .02em; padding: 1px 8px; border-radius: 999px; background: var(--surface-2); color: var(--ink-2); white-space: nowrap; }
  .com-res--aprovado { color: var(--sim); } .com-res--rejeitado { color: var(--nao); }
  .com-grupo { margin-top: 14px; font: 600 13px/1.3 var(--f-texto); color: var(--ink-3); text-transform: uppercase; letter-spacing: .06em; }
  .com-det { margin-top: 10px; } .com-det > summary { cursor: pointer; font-weight: 600; font-size: 14px; color: var(--link); padding: 6px 0; }
  .com-det[open] > summary { margin-bottom: 8px; }
  .com-cards { display: grid; gap: 10px; grid-template-columns: repeat(auto-fill, minmax(min(100%, 300px), 1fr)); }
  .com-card { display: grid; gap: 4px; padding: 12px 14px; background: var(--surface); border: 1px solid var(--line); border-radius: var(--r); text-decoration: none; color: var(--ink); min-width: 0; }
  .com-card:hover { border-color: var(--line-2); }
  .com-card b { font-weight: 600; font-size: 15px; overflow-wrap: anywhere; }
  .com-card span { font-size: 13px; color: var(--ink-3); }
  .com-mudo { color: var(--ink-3); font-size: 14px; overflow-wrap: anywhere; }
  .com-nota { font-size: 13px; color: var(--ink-3); margin-top: 6px; max-width: 70ch; }
  `;
  document.head.appendChild(s);
}

// lista contínua de semanas, da mais recente para a mais antiga
function semanasEntre(maisNova, maisAntiga) {
  const out = [];
  let s = maisNova;
  for (let i = 0; i < 600 && s >= maisAntiga; i++) { out.push(s); s = semanaAnterior(s); }
  return out;
}

function nomeCurto(c) {
  return (c.nome || c.sigla || c.chave).replace(/^Comissão (de |do |da |dos |das )?/i, '').replace(/^\w/, (x) => x.toUpperCase());
}

export default async function comissoes(main, ctx) {
  const { lista, casa } = ctx;
  injetarEstilo();
  const base = casa.base + 'comissoes/';
  if (!dados.tem('comissoes')) {
    main.innerHTML = String(html`<div class="cab"><p class="olho">${casa.nome}</p><h1>Comissões</h1></div>${vazio('Ainda não há dados de comissões publicados para esta casa.')}`);
    return 'Comissões';
  }
  let idx;
  try { idx = await getJSON(base + 'comissoes.json'); } catch (e) {
    main.innerHTML = String(html`<div class="cab"><p class="olho">${casa.nome}</p><h1>Comissões</h1></div>${vazio('Não deu para carregar a lista de comissões desta casa.')}`);
    return 'Comissões';
  }
  if (!ctx.valido()) return;
  const coms = idx.comissoes || [];
  const porChave = new Map(coms.map((c) => [c.chave, c]));
  const chave = ctx.params.comissao && porChave.has(ctx.params.comissao) ? ctx.params.comissao : null;
  const com = chave ? porChave.get(chave) : null;

  // semanas: da mais recente com dado (ou a atual) até a primeira com dado na casa
  const todasSem = coms.flatMap((c) => Object.keys(c.semanas || {}));
  const hoje = semanaISO(new Date());
  const maxDado = todasSem.reduce((a, b) => (b > a ? b : a), hoje);
  const minDado = todasSem.reduce((a, b) => (b < a ? b : a), hoje);
  const listaSem = semanasEntre(maxDado, minDado);
  const qSem = ctx.query.get('semana');
  // sem semana na URL: a atual, ou a última com dados se a coleta da casa estiver atrasada
  const semDados = idx.cobertura?.dados_ate ? semanaISO(parseData(idx.cobertura.dados_ate)) : hoje;
  let padrao = semDados < hoje ? semDados : hoje;
  // começo de semana sem nenhuma reunião realizada ainda: abre na semana passada (que está completa)
  if (padrao === hoje && !coms.some((c) => (c.semanas?.[hoje]?.[0] || 0) > 0)) padrao = semanaAnterior(hoje);
  const sel = qSem && listaSem.includes(qSem) ? qSem : (listaSem.includes(padrao) ? padrao : listaSem[0]);
  const iv = intervaloSemana(sel);
  const i = listaSem.indexOf(sel);
  const anterior = listaSem[i + 1], proxima = listaSem[i - 1];
  const ehAtual = sel === hoje;
  const futura = sel > hoje;
  // cobertura: antes de reunioes_desde só há andamento de proposições; depois de dados_ate, ainda não há dado
  const cob = idx.cobertura || {};
  const cobertura = {
    antes: cob.reunioes_desde && iv.fim < cob.reunioes_desde,
    depois: cob.dados_ate && iv.inicio > cob.dados_ate,
    parcial: cob.dados_ate && iv.inicio <= cob.dados_ate && cob.dados_ate < iv.fim,
    desde: cob.reunioes_desde, ate: cob.dados_ate,
  };
  const caminho = (ch, s) => href('/comissoes' + (ch ? '/' + ch : '')) + (s ? `?semana=${s}` : '');

  // ---------- seletor de comissão ----------
  const grupos = [
    ['Permanentes', coms.filter((c) => c.tipo === 'permanente')],
    ['Temporárias, especiais e outras (com atividade recente)', coms.filter((c) => c.tipo !== 'permanente' && c.ativa)],
    ['Sem atividade nos últimos 6 meses', coms.filter((c) => c.tipo !== 'permanente' && !c.ativa)],
  ].filter(([, l]) => l.length);
  const opt = (c) => `<option value="${esc(c.chave)}" ${c.chave === chave ? 'selected' : ''}>${esc(nomeCurto(c))}${c.sigla ? ` (${esc(c.sigla)})` : ''}</option>`;
  const selCom = `<option value="" ${!chave ? 'selected' : ''}>Todas as comissões</option>` +
    grupos.map(([rot, l]) => `<optgroup label="${esc(rot)}">${l.map(opt).join('')}</optgroup>`).join('');
  const opSem = listaSem.map((s) => `<option value="${s}" ${s === sel ? 'selected' : ''}>${rotuloSemana(s)}${s === hoje ? ' (atual)' : ''}</option>`).join('');
  const navSem = (alvo, rot, sim) => (alvo
    ? `<a class="btn btn--icone" href="${caminho(chave, alvo)}" aria-label="${rot}: ${rotuloSemana(alvo)}"><span aria-hidden="true">${sim}</span></a>`
    : `<span class="btn btn--icone is-off" aria-hidden="true">${sim}</span>`);

  const P = (id) => (id ? lista.porId.get(Number(id)) : null);
  const titulo = (id) => lista.resumos.get(Number(id))?.titulo || P(id)?.ementa || '';

  main.innerHTML = `
    <div class="cab">
      <p class="olho">${esc(casa.nome)} · <a href="${href('/semana/' + sel)}">Esta semana</a> › Comissões</p>
      <h1>${com ? esc(com.nome || com.sigla) : 'O que as comissões fizeram'}</h1>
      <p class="cab__data">${rotuloSemana(sel, iv.inicio, iv.fim)}${ehAtual ? ' · em andamento' : futura ? ' · agenda' : ''}</p>
      <div class="com-ctrl">
        <label class="vh" for="sel-com">Escolher comissão</label>
        <select id="sel-com" class="com-sel">${selCom}</select>
        <div class="seletor-semana">
          ${navSem(anterior, 'Semana anterior', '‹')}
          <label class="vh" for="sel-semana">Escolher semana</label>
          <select id="sel-semana">${opSem}</select>
          ${navSem(proxima, 'Semana seguinte', '›')}
        </div>
      </div>
    </div>
    <div id="corpo"><p class="carregando">Carregando…</p></div>`;
  main.querySelector('#sel-com').addEventListener('change', (e) => { location.hash = caminho(e.target.value, sel); });
  main.querySelector('#sel-semana').addEventListener('change', (e) => { location.hash = caminho(chave, e.target.value); });
  const corpo = main.querySelector('#corpo');

  if (!com) {
    corpo.innerHTML = avisoCobertura(cobertura) + visaoGeral(coms, sel, ehAtual, futura, caminho, cobertura);
    return ehAtual ? 'Comissões' : `Comissões · ${rotuloSemana(sel)}`;
  }

  let sem = null;
  if (com.semanas && com.semanas[sel]) {
    try { sem = await getJSON(`${base}${encodeURIComponent(chave)}/${sel}.json`); } catch (e) { sem = null; }
  }
  if (!ctx.valido()) return;
  corpo.innerHTML = avisoCobertura(cobertura) + visaoComissao(com, sem, { sel, ehAtual, futura, P, titulo, casa, cobertura, urlItem: idx.url_item });
  return `${nomeCurto(com)} · ${rotuloSemana(sel)}`;
}

function avisoCobertura(c) {
  if (c.antes) return `<p class="nota">As reuniões das comissões desta casa estão no site a partir de ${esc(fmtData(c.desde))}. Para esta semana, aparece só o andamento das proposições registrado na tramitação.</p>`;
  if (c.depois) return `<p class="nota">Os dados desta casa vão até ${esc(fmtData(c.ate))}; esta semana ainda não foi coletada, a não ser pelas reuniões já convocadas.</p>`;
  if (c.parcial) return `<p class="nota">Dados até ${esc(fmtData(c.ate))}.</p>`;
  return '';
}

// ---------- todas as comissões na semana ----------
function visaoGeral(coms, sel, ehAtual, futura, caminho, cob) {
  const com = coms.filter((c) => c.semanas && c.semanas[sel]);
  const nTot = (c) => (c.semanas[sel][2] ?? c.semanas[sel][0]);
  const reuniram = com.filter((c) => (futura ? nTot(c) : c.semanas[sel][0]) > 0);
  const soAndamento = com.filter((c) => !reuniram.includes(c));
  const nReun = reuniram.reduce((a, c) => a + c.semanas[sel][0], 0);
  const nDec = com.reduce((a, c) => a + (c.semanas[sel][1] || 0), 0);
  const perm = coms.filter((c) => c.tipo === 'permanente' && c.ativa);
  const naoReuniram = perm.filter((c) => !(c.semanas[sel] && c.semanas[sel][0] > 0));
  const quando = ehAtual ? 'até agora, nesta semana' : 'nesta semana';
  const lead = (cob.antes || cob.depois) && !reuniram.length ? ''
    : futura
    ? `<p class="lead com-lead">Semana ainda por vir: aparecem só as reuniões já convocadas.</p>`
    : reuniram.length
      ? `<p class="lead com-lead">${plural(reuniram.length, 'comissão se reuniu', 'comissões se reuniram')} ${quando}, em ${plural(nReun, 'reunião realizada', 'reuniões realizadas')}${nDec ? `, com ${plural(nDec, 'decisão registrada', 'decisões registradas')} sobre proposições e requerimentos` : ''}. Escolha uma comissão para ver o que ela discutiu, o que decidiu e o que ficou na pauta.</p>`
      : `<p class="lead com-lead">Nenhuma reunião de comissão realizada registrada ${quando}.</p>`;
  const cartao = (c) => {
    const [r, d, t = r] = c.semanas[sel];
    const partes = [r ? plural(r, 'reunião realizada', 'reuniões realizadas') : t > r ? plural(t - r, 'reunião convocada ou não realizada', 'reuniões convocadas ou não realizadas') : 'sem reunião realizada',
      d ? plural(d, 'decisão', 'decisões') : null].filter(Boolean);
    return `<a class="com-card" href="${caminho(c.chave, sel)}"><b>${esc(nomeCurto(c))}</b><span>${esc(partes.join(' · '))}</span></a>`;
  };
  const semDado = (cob.antes || cob.depois) && !reuniram.length;
  return `${lead}
    ${semDado ? '' : `<section class="secao" aria-labelledby="h-reun">
      <div class="secao__cab"><h2 id="h-reun">${futura ? 'Com reunião marcada' : 'Comissões que se reuniram'}</h2><p>Em ordem alfabética.</p></div>
      ${reuniram.length ? `<div class="com-cards">${reuniram.map(cartao).join('')}</div>` : String(vazio('Nenhuma nesta semana.'))}
    </section>`}
    ${soAndamento.length ? `<section class="secao" aria-labelledby="h-and">
      <div class="secao__cab"><h2 id="h-and">Sem reunião, mas com andamento</h2><p>Proposições chegaram, ganharam relator ou receberam parecer.</p></div>
      <div class="com-cards">${soAndamento.map(cartao).join('')}</div></section>` : ''}
    ${!futura && !cob.antes && !cob.depois && naoReuniram.length ? `<section class="secao" aria-labelledby="h-nao">
      <div class="secao__cab"><h2 id="h-nao">Comissões permanentes que não se reuniram nesta semana${cob.parcial ? ` (até ${esc(fmtData(cob.ate, { ano: false }))})` : ''}</h2></div>
      <p class="com-mudo">${naoReuniram.map((c) => `<a href="${caminho(c.chave, sel)}">${esc(nomeCurto(c))}</a>`).join(' · ')}</p></section>` : ''}
    <p class="com-nota">Fonte: agenda e resultado das reuniões publicados por cada casa, mais a tramitação das proposições. Contagens descrevem a atividade registrada; não medem desempenho de comissão nem de parlamentar.</p>`;
}

// ---------- uma comissão na semana ----------
function visaoComissao(com, sem, { sel, ehAtual, futura, P, titulo, casa, cobertura: cob, urlItem }) {
  const fonte = com.url ? ` <a href="${esc(com.url)}" rel="noopener" target="_blank">Página oficial da comissão</a>.` : '';
  if (!sem && (cob.antes || cob.depois)) return `<p class="com-nota">${fonte}</p>`;
  if (!sem) {
    const msg = futura ? 'Ainda não há reunião convocada desta comissão para esta semana.'
      : ehAtual ? 'A comissão ainda não se reuniu nesta semana, e não há andamento de proposições registrado nela até agora.'
        : 'A comissão não se reuniu nesta semana, e não há andamento de proposições registrado nela.';
    return `<p class="lead com-lead">${msg}</p><p class="com-nota">${fonte}</p>`;
  }
  const reun = sem.reunioes || [];
  const fatos = sem.fatos || [];
  const realizadas = reun.filter((r) => r.situacao === 'realizada');
  const naoReal = reun.filter((r) => ['cancelada', 'adiada', 'nao_realizada'].includes(r.situacao));
  const convocadas = reun.filter((r) => r.situacao === 'convocada');
  const itens = reun.flatMap((r) => (r.itens || []).map((it) => ({ ...it, _r: r })));

  // decisões: itens da pauta decididos + votações vindas da tramitação
  const decididos = itens.filter((it) => DECIDIDO.has(it.resultado));
  const votTram = fatos.filter((f) => f.tipo === 'votacao');
  const semDecisao = itens.filter((it) => SEM_DECISAO.has(it.resultado) && it._r.situacao !== 'convocada');
  const naPautaFutura = itens.filter((it) => it._r.situacao === 'convocada');
  const outrosItens = itens.filter((it) => ['diligencia', 'discutido', 'outro'].includes(it.resultado) && it._r.situacao !== 'convocada');
  const discussoes = realizadas.filter(ehDiscussao);
  const chegaram = fatos.filter((f) => f.tipo === 'chegou');
  const recebidos = itens.filter((it) => it.resultado === 'recebido');
  const relatores = fatos.filter((f) => f.tipo === 'relator');
  const pareceres = fatos.filter((f) => f.tipo === 'parecer');
  const semDecTram = fatos.filter((f) => ['vista', 'retirado', 'adiado', 'diligencia'].includes(f.tipo));

  // ---------- frase de abertura ----------
  const frases = [];
  const quando = futura ? 'nesta semana' : ehAtual ? 'até agora, nesta semana' : 'nesta semana';
  if (futura) {
    frases.push(convocadas.length ? `${plural(convocadas.length, 'reunião está convocada', 'reuniões estão convocadas')} para esta semana.` : 'Nenhuma reunião convocada até agora.');
  } else if (cob.antes) {
    // sem dado de reunião nesta época: não afirmar que a comissão não se reuniu
  } else if (realizadas.length) {
    const aud = realizadas.filter((r) => r.audiencia);
    const vis = realizadas.filter((r) => r.tipo === 'visita_tecnica');
    const outras = realizadas.length - aud.length - vis.length;
    const tipos = [
      outras ? plural(outras, aud.length || vis.length ? 'reunião de pauta' : 'reunião', aud.length || vis.length ? 'reuniões de pauta' : 'reuniões') : null,
      aud.length ? plural(aud.length, 'audiência pública ou debate', 'audiências públicas ou debates') : null,
      vis.length ? plural(vis.length, 'visita técnica', 'visitas técnicas') : null,
    ].filter(Boolean);
    let f = `A comissão se reuniu ${realizadas.length === 1 ? 'uma vez' : `${fmtN(realizadas.length)} vezes`} ${quando}: ${tipos.join(', ').replace(/, ([^,]*)$/, ' e $1')}`;
    if (aud.length === 1 && aud[0].tema) f += `. O debate tratou de: ${esc(encurta(aud[0].tema, 160)).replace(/\.$/, '')}`;
    frases.push(f.endsWith('…') ? f : f + '.');
  } else if (naoReal.length) {
    frases.push(`A comissão tinha ${plural(naoReal.length, 'reunião marcada', 'reuniões marcadas')} ${quando}, que não ${naoReal.length === 1 ? 'se realizou' : 'se realizaram'}.`);
  } else if (convocadas.length) {
    frases.push(`${plural(convocadas.length, 'reunião ainda está convocada', 'reuniões ainda estão convocadas')} para esta semana.`);
  } else {
    frases.push(`A comissão não se reuniu ${quando}.`);
  }
  const decProp = decididos.filter((it) => it.id), decOutros = decididos.filter((it) => !it.id);
  const contaRes = (arr) => {
    const n = (r) => arr.filter((x) => (x.resultado || 'aprovado') === r).length;
    return [['aprovado', 'aprovado', 'aprovados'], ['rejeitado', 'rejeitado', 'rejeitados'], ['prejudicado', 'prejudicado', 'prejudicados']]
      .map(([r, s, p]) => (n(r) ? `${fmtN(n(r))} ${n(r) === 1 ? s : p}` : null)).filter(Boolean);
  };
  const decTodos = [...decProp, ...votTram];
  if (decTodos.length || decOutros.length) {
    const partes = [];
    if (decTodos.length) partes.push(`${plural(decTodos.length, 'decisão sobre projeto', 'decisões sobre projetos')} (${contaRes(decTodos).join(', ')})`);
    if (decOutros.length) partes.push(`${plural(decOutros.length, 'decisão sobre requerimento ou outra proposição', 'decisões sobre requerimentos e outras proposições')}`);
    frases.push(`Registrou ${partes.join(' e ')}.`);
  }
  const sd = semDecisao.length + semDecTram.length;
  if (sd) {
    const motivo = (x) => (x._fato || x.tipo && !x._r ? x.tipo : x.resultado);
    const todos = [...semDecisao, ...semDecTram];
    const ROT = { vista: ['com pedido de vista', 'com pedido de vista'], retirado: ['retirado de pauta', 'retirados de pauta'], adiado: ['adiado', 'adiados'],
      nao_apreciado: ['não apreciado', 'não apreciados'], andamento: ['só com andamento de rotina', 'só com andamento de rotina'], sem_registro: ['sem registro de decisão', 'sem registro de decisão'], diligencia: ['em diligência', 'em diligência'] };
    const partes = Object.entries(ROT).map(([k, [s1, p1]]) => { const n = todos.filter((x) => motivo(x) === k).length; return n ? `${fmtN(n)} ${n === 1 ? s1 : p1}` : null; }).filter(Boolean);
    frases.push(`${plural(sd, 'item ficou', 'itens ficaram')} na pauta sem decisão (${partes.join(', ')}).`);
  }
  const mov = [
    chegaram.length ? `${plural(chegaram.length, 'proposição chegou', 'proposições chegaram')} à comissão` : null,
    relatores.length ? `${plural(relatores.length, 'proposição ganhou relator', 'proposições ganharam relator')}` : null,
    pareceres.length ? `${plural(pareceres.length, 'proposição recebeu parecer', 'proposições receberam parecer')} do relator` : null,
  ].filter(Boolean);
  if (mov.length) frases.push(`${mov.join(', ').replace(/, ([^,]*)$/, ' e $1').replace(/^\w/, (x) => x.toUpperCase())}.`);

  // ---------- peças ----------
  const urlDe = (it) => it.url || (it.fid && urlItem ? urlItem.replace('{fid}', it.fid) : null) || (it.id ? P(it.id)?.url_fonte : null);
  const linkProp = (it) => {
    if (it.id && P(it.id)) return `<a class="com-item__sigla" href="${href('/p/' + it.id)}">${esc(it.sigla)}</a>`;
    if (!it.url && urlDe(it)) it = { ...it, url: urlDe(it) };
    return it.url ? `<a class="com-item__sigla" href="${esc(it.url)}" rel="noopener" target="_blank">${esc(it.sigla)}</a>` : `<span class="com-item__sigla">${esc(it.sigla)}</span>`;
  };
  const resTag = (r, txt) => `<span class="com-res com-res--${esc(r)}" ${EXPLICA[r] ? `title="${esc(EXPLICA[r])}"` : ''}>${esc(txt || ROT_RES[r] || r)}</span>`;
  const itemHTML = (it, { comReuniao = true } = {}) => {
    const tit = it.id ? titulo(it.id) : it.ementa;
    const r = it._r;
    const pe = [
      it.relator ? `Relatoria: ${esc(it.relator)}` : null,
      it.turno ? esc(it.turno) : null,
      comReuniao && r ? `${fmtData(r.data, { ano: false })}${r.url ? ` · <a href="${esc(r.url)}" rel="noopener" target="_blank">reunião</a>` : ''}` : null,
      it.id && urlDe(it) ? `<a href="${esc(urlDe(it))}" rel="noopener" target="_blank">fonte oficial</a>` : null,
    ].filter(Boolean);
    return `<li class="com-item">
      <div class="com-item__topo">${linkProp(it)} ${resTag(it.resultado)}</div>
      ${tit ? `<p class="com-item__tit">${esc(encurta(tit, 220))}</p>` : ''}
      ${it.texto && it.texto !== ROT_RES[it.resultado] ? `<p class="com-item__txt">${esc(it.texto)}${it.parecer ? ` — parecer: ${esc(it.parecer)}` : ''}</p>` : it.parecer ? `<p class="com-item__txt">Parecer: ${esc(it.parecer)}</p>` : ''}
      ${pe.length ? `<p class="com-item__pe">${pe.join(' · ')}</p>` : ''}
    </li>`;
  };
  const fatoHTML = (f) => {
    const p = P(f.id);
    f = { ...f, sigla: f.sigla || p?.sigla || String(f.id), url: f.url || p?.url_fonte };
    const tit = titulo(f.id);
    const rot = { chegou: 'Chegou à comissão', relator: 'Ganhou relator', parecer: 'Parecer apresentado', votacao: ROT_RES[f.resultado] || 'Votada', vista: 'Pedido de vista', retirado: 'Retirado de pauta', adiado: 'Adiado', diligencia: 'Diligência' }[f.tipo] || f.tipo;
    const r = f.tipo === 'votacao' ? f.resultado || 'aprovado' : f.tipo;
    return `<li class="com-item">
      <div class="com-item__topo">${p ? `<a class="com-item__sigla" href="${href('/p/' + f.id)}">${esc(f.sigla)}</a>` : `<span class="com-item__sigla">${esc(f.sigla)}</span>`} ${resTag(r, rot)}</div>
      ${tit ? `<p class="com-item__tit">${esc(encurta(tit, 220))}</p>` : ''}
      ${f.texto ? `<p class="com-item__txt">${esc(encurta(f.texto, 280))}</p>` : ''}
      <p class="com-item__pe">${fmtData(f.data, { ano: false })}${f.relator && f.tipo !== 'relator' ? ` · Relatoria: ${esc(f.relator)}` : ''}${f.url ? ` · <a href="${esc(f.url)}" rel="noopener" target="_blank">fonte oficial</a>` : ''}</p>
    </li>`;
  };
  const lista = (arr, fn) => `<ul class="com-lista">${arr.map((x) => fn(x)).join('')}</ul>`;
  const dobra = (rot, arr, fn, aberto = false) => (arr.length
    ? `<details class="com-det" ${aberto ? 'open' : ''}><summary>${esc(rot)} (${fmtN(arr.length)})</summary>${lista(arr, fn)}</details>` : '');

  const reuniaoHTML = (r) => {
    const sit = SITUACAO[r.situacao];
    const links = [
      r.url ? `<a href="${esc(r.url)}" rel="noopener" target="_blank">página oficial</a>` : null,
      r.pauta_url ? `<a href="${esc(r.pauta_url)}" rel="noopener" target="_blank">pauta</a>` : null,
      r.resultado_url ? `<a href="${esc(r.resultado_url)}" rel="noopener" target="_blank">resultado</a>` : null,
      r.ata_url ? `<a href="${esc(r.ata_url)}" rel="noopener" target="_blank">ata</a>` : null,
      r.video_url ? `<a href="${esc(r.video_url)}" rel="noopener" target="_blank">vídeo</a>` : null,
    ].filter(Boolean);
    const orig = (r.origem || []).map((o) => (o.url ? `<a href="${esc(o.url)}" rel="noopener" target="_blank">${esc(o.sigla)}</a>` : esc(o.sigla)));
    const nItens = (r.itens || []).length;
    return `<li class="com-item">
      <div class="com-item__topo"><b>${fmtData(r.data, { ano: false })}${r.hora ? ` · ${esc(r.hora)}` : ''}</b> <span class="chip">${esc(TIPO_REUNIAO[r.tipo] || r.tipo_texto || 'Reunião')}</span>${sit ? ` <span class="com-res">${esc(sit)}</span>` : ''}${r.conjunta ? ' <span class="chip">conjunta</span>' : ''}</div>
      ${r.tema ? `<p class="com-item__tit">${esc(encurta(r.tema, 400))}</p>` : ''}
      ${r.aviso ? `<p class="com-item__txt">${esc(r.aviso)}</p>` : ''}
      <p class="com-item__pe">${[nItens ? plural(nItens, 'item na pauta', 'itens na pauta') : null, r.presentes ? `${fmtN(r.presentes)} presentes` : null, orig.length ? `pedida por ${orig.join(', ')}` : null, ...links].filter(Boolean).join(' · ')}</p>
    </li>`;
  };

  const grupoDec = [...decProp, ...votTram.map((f) => ({ ...f, _fato: true }))];
  const secDec = (grupoDec.length || decOutros.length) ? `
    <section class="secao" aria-labelledby="h-dec">
      <div class="secao__cab"><h2 id="h-dec">O que foi decidido</h2><p>Votações da comissão: pareceres, projetos e requerimentos.</p></div>
      ${grupoDec.length ? lista(grupoDec, (x) => (x._fato ? fatoHTML(x) : itemHTML(x))) : ''}
      ${dobra(grupoDec.length ? 'Requerimentos e outras proposições' : 'Requerimentos e outras proposições votados', decOutros, itemHTML, !grupoDec.length && decOutros.length <= 6)}
    </section>` : '';

  const discussItens = outrosItens;
  const secDisc = (discussoes.length || discussItens.length) ? `
    <section class="secao" aria-labelledby="h-disc">
      <div class="secao__cab"><h2 id="h-disc">O que foi discutido</h2><p>Audiências públicas, debates e visitas, com o tema registrado; e itens discutidos sem votação.</p></div>
      ${discussoes.length ? lista(discussoes.filter((r) => r.tipo !== 'visita_tecnica'), reuniaoHTML) : ''}
      ${dobra('Visitas técnicas', discussoes.filter((r) => r.tipo === 'visita_tecnica'), reuniaoHTML, discussoes.filter((r) => r.tipo === 'visita_tecnica').length <= 3)}
      ${discussItens.length ? `<p class="com-grupo">Itens discutidos ou em diligência</p>${lista(discussItens, itemHTML)}` : ''}
    </section>` : '';

  const semDecTodos = [...semDecisao, ...semDecTram.map((f) => ({ ...f, _fato: true }))];
  const porMotivo = ['vista', 'retirado', 'adiado', 'andamento', 'nao_apreciado', 'sem_registro', 'diligencia']
    .map((m) => [m, semDecTodos.filter((x) => (x._fato ? x.tipo : x.resultado) === m)]).filter(([, l]) => l.length);
  const secPauta = semDecTodos.length ? `
    <section class="secao" aria-labelledby="h-pauta">
      <div class="secao__cab"><h2 id="h-pauta">Ficou na pauta sem decisão</h2><p>Estava para ser examinado e não teve decisão nesta semana.</p></div>
      ${porMotivo.map(([m, l]) => {
        const projetos = l.filter((x) => x.id), outros = l.filter((x) => !x.id);
        return `<p class="com-grupo">${esc(ROT_RES[m])} <span style="text-transform:none;letter-spacing:0;font-weight:400">— ${esc(EXPLICA[m] || '')}</span></p>
          ${projetos.length ? lista(projetos, (x) => (x._fato ? fatoHTML(x) : itemHTML(x))) : ''}
          ${dobra('Requerimentos e outras proposições', outros, itemHTML, !projetos.length && outros.length <= 4)}`;
      }).join('')}
    </section>` : '';

  const secFutura = naPautaFutura.length ? `
    <section class="secao" aria-labelledby="h-fut">
      <div class="secao__cab"><h2 id="h-fut">Na pauta das reuniões convocadas</h2><p>Ainda sem resultado.</p></div>
      ${lista(naPautaFutura.filter((x) => x.id), itemHTML)}
      ${dobra('Requerimentos e outras proposições', naPautaFutura.filter((x) => !x.id), itemHTML)}
    </section>` : '';

  const andamentos = [...chegaram, ...recebidos, ...relatores, ...pareceres];
  const secAnd = andamentos.length ? `
    <section class="secao" aria-labelledby="h-and">
      <div class="secao__cab"><h2 id="h-and">Outros andamentos</h2><p>Da tramitação de cada proposição: chegadas, relatores designados e pareceres apresentados.</p></div>
      ${chegaram.length ? `<p class="com-grupo">Chegaram à comissão</p>${lista(chegaram, fatoHTML)}` : ''}
      ${dobra('Requerimentos e outras proposições recebidos na reunião', recebidos, itemHTML)}
      ${relatores.length ? `<p class="com-grupo">Ganharam relator</p>${lista(relatores, fatoHTML)}` : ''}
      ${pareceres.length ? `<p class="com-grupo">Parecer apresentado, ainda sem votação</p>${lista(pareceres, fatoHTML)}` : ''}
    </section>` : '';

  const secReun = reun.length ? `
    <section class="secao" aria-labelledby="h-reunioes">
      <div class="secao__cab"><h2 id="h-reunioes">Reuniões da semana</h2><p>Com links para a página oficial, pauta, resultado, ata ou vídeo, quando publicados.</p></div>
      ${lista(reun.filter((r) => r.tipo !== 'visita_tecnica'), reuniaoHTML)}
      ${dobra('Visitas técnicas', reun.filter((r) => r.tipo === 'visita_tecnica'), reuniaoHTML)}
    </section>` : '';

  const semResultado = realizadas.filter((r) => (r.itens || []).length && (r.resultado_coletado === false || r.pauta_coletada === false));
  const avisoRes = semResultado.length ? `<p class="com-nota">${plural(semResultado.length, 'reunião realizada ainda não tem', 'reuniões realizadas ainda não têm')} resultado publicado pela fonte; os itens dela aparecem como "sem registro de decisão" até a próxima atualização.</p>` : '';

  return `<p class="lead com-lead">${frases.join(' ')}</p>${avisoRes}
    ${secDec}${secDisc}${secPauta}${secFutura}${secAnd}${secReun}
    <p class="com-nota">Fontes: agenda e resultado das reuniões publicados pela ${esc(casa.curto || casa.nome)} e tramitação das proposições, com link para a fonte em cada item.${fonte} Os textos descrevem o que foi registrado; não avaliam a comissão nem seus membros.</p>`;
}

function encurta(t, n) {
  t = String(t || '').replace(/\s+/g, ' ').trim();
  return t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : t;
}
