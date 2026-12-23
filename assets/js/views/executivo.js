// Parte do Executivo no ciclo da lei (campo `executivo` de proposicao/{id}.json, vindo de coleta/executivo):
// ciclo da medida provisória e o bloco "Depois da aprovação" (sanção, vetos, decisão sobre o veto, regulamentação).
import { html, raw, etapaTag, fmtData, fmtN, diasEntre, plural } from '../ui.js';

const link = (url, texto) => (url ? html`<a href="${url}" target="_blank" rel="noopener">${texto} ↗</a>` : '');

const SITUACAO_MP = {
  em_vigor: 'mp_vigor', aprovada: 'mp_aprovada', convertida: 'mp_convertida', perdeu_validade: 'perdeu_validade', rejeitada: 'mp_rejeitada', revogada: 'mp_revogada',
};
const DECISAO_VETO = {
  mantido: 'veto_mantido', derrubado: 'veto_derrubado', derrubado_em_parte: 'veto_derrubado_em_parte', prejudicado: 'veto_prejudicado',
};
// situação de cada dispositivo vetado, como o Congresso registra
const SIT_DISP = {
  Mantido: 'veto mantido', Rejeitado: 'veto derrubado', 'Não Apreciado': 'ainda não votado', Prejudicado: 'prejudicado',
};
const SIT_DISP_PL = {
  Mantido: 'com veto mantido', Rejeitado: 'com veto derrubado', 'Não Apreciado': 'ainda não votados', Prejudicado: 'prejudicados',
};
const contaSit = (s, n) => `${fmtN(n)} ${(n === 1 ? SIT_DISP : SIT_DISP_PL)[s] || String(s).toLowerCase()}`;

// ------------------------------------------------------------------ MP
// hoje no horário de Brasília (a contagem regressiva usa o dia real, não a data do arquivo)
const hojeBRT = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());

export function blocoMP(p) {
  const mp = p.executivo?.mp;
  if (!mp) return '';
  const hoje = hojeBRT();
  const fim = mp.prazo_final;
  const vigor = mp.situacao === 'em_vigor' || mp.situacao === 'aprovada';
  const falta = vigor && fim ? diasEntre(hoje, fim) : null;
  const desfecho = mp.situacao && mp.situacao !== 'em_vigor' ? SITUACAO_MP[mp.situacao] : null;
  return html`<section class="exec exec--mp" aria-labelledby="h-mp">
    <div class="secao__cab"><h2 id="h-mp">Ciclo da medida provisória</h2><p>${vigor ? 'em vigor' : ''}</p></div>
    <ol class="exec-passos">
      <li class="ok"><span class="rot">Publicada e em vigor</span>
        <span>${etapaTag('mp_vigor')} desde ${fmtData(mp.em_vigor_desde)}</span>
        <span class="discreto">vale como lei desde a publicação no Diário Oficial</span></li>
      <li class="${vigor ? 'agora' : 'ok'}"><span class="rot">Prazo para o Congresso votar</span>
        <span>${fim ? html`até ${fmtData(fim)}` : html`<span class="mudo">prazo não informado</span>`}${mp.prorrogada ? ' (já prorrogado)' : ''}</span>
        ${falta != null ? html`<span class="exec-contagem">${falta >= 0 ? html`faltam <b>${fmtN(falta)}</b> ${falta === 1 ? 'dia' : 'dias'}` : 'prazo encerrado; aguardando registro do desfecho'}</span>` : ''}</li>
      <li class="${desfecho ? 'fim' : ''}"><span class="rot">Desfecho</span>
        ${desfecho ? html`<span>${etapaTag(desfecho)}${mp.data_desfecho ? ` em ${fmtData(mp.data_desfecho)}` : ''}</span>` : html`<span class="mudo">ainda não decidido</span>`}
        ${mp.norma ? html`<span>${link(mp.norma.url || mp.norma.url_planalto, mp.norma.nome)}${mp.com_veto_parcial ? ' · com veto parcial' : ''}</span>` : ''}
        ${mp.deliberacao && !mp.norma ? html`<span class="discreto exec-quebra">${mp.deliberacao}</span>` : ''}</li>
    </ol>
    <p class="nota">Fonte: ${link(mp.url, `${mp.sigla} no Congresso Nacional`)}${mp.situacao_oficial ? ` · situação oficial: ${mp.situacao_oficial.toLowerCase()}` : ''}.</p>
  </section>`;
}

// ---------------------------------------------------- depois da aprovação
function veto(v, casa) {
  const dec = v.decisao?.resultado;
  const tag = DECISAO_VETO[dec] || (v.tramitando ? 'veto_pendente' : null);
  const disp = v.dispositivos || [];
  const cont = disp.reduce((m, d) => ((m[d.situacao] = (m[d.situacao] || 0) + 1), m), {});
  return html`<article class="exec-veto">
    <div class="exec-veto__topo">
      <strong>${v.tipo ? `Veto ${v.tipo}` : 'Veto'}${v.assunto ? html` <span class="mudo">· ${v.assunto}</span>` : ''}</strong>
      <span class="discreto">${v.sigla}${v.data ? ` · ${fmtData(v.data)}` : ''}</span>
    </div>
    <dl class="exec-dl">
      ${v.mensagem || !v.semLista ? html`<div><dt>Razões do veto</dt><dd>${v.mensagem?.url ? link(v.mensagem.url, v.mensagem.rotulo ? `${String(v.mensagem.sigla).replace(/[.\s-]*Veto do prefeito\.?$/i, '')} (${v.mensagem.rotulo})` : `Mensagem ${(v.mensagem.sigla || '').replace(/^MSG /, 'nº ')} (Planalto)`) : html`<span class="mudo">${v.mensagem?.sigla || 'mensagem não localizada'}</span>`}</dd></div>` : ''}
      <div><dt>Decisão ${casa?.id === 'camara' ? 'do Congresso' : 'do Legislativo'}</dt><dd>${tag ? etapaTag(tag) : html`<span class="mudo">${v.situacao_oficial ? v.situacao_oficial.toLowerCase() : 'sem registro'}</span>`}${v.decisao?.data ? ` em ${fmtData(v.decisao.data)}` : ''}
        ${!dec && v.sobrestando_pauta_desde ? html`<span class="discreto exec-quebra">tranca a pauta das sessões conjuntas desde ${fmtData(v.sobrestando_pauta_desde)}</span>` : ''}</dd></div>
    </dl>
    ${disp.length ? html`
      <p class="exec-veto__n">${plural(disp.length, 'trecho vetado', 'trechos vetados')}${Object.keys(cont).length ? ': ' + Object.entries(cont).map(([s, n]) => contaSit(s, n)).join(', ') : ''}</p>
      <ul class="exec-disp">${disp.map((d, i) => html`<li ${i >= 6 ? raw('data-extra hidden') : ''}>
        <details><summary><span class="mono">${d.descricao || d.id}</span> <span class="exec-sit exec-sit--${(d.situacao || '').normalize('NFD').replace(/[^a-zA-Z]/g, '').toLowerCase()}">${SIT_DISP[d.situacao] || d.situacao || ''}</span></summary>
          ${d.texto ? html`<p class="exec-disp__txt"><span class="rot">Texto vetado</span> ${d.texto}</p>` : ''}
          ${d.razao ? html`<p class="exec-disp__txt"><span class="rot">Razões do Executivo</span> ${d.razao}</p>` : ''}
        </details></li>`)}</ul>
      ${disp.length > 6 ? html`<button type="button" class="btn btn--mini" data-mais-disp>Mostrar os ${fmtN(disp.length)} trechos</button>` : ''}`
      : v.semLista ? '' : html`<p class="discreto">${v.tipo === 'total' ? 'O texto inteiro foi vetado.' : 'Lista de trechos ainda não publicada pelo Congresso.'}</p>`}
    <p class="nota">Fonte: ${link(v.url, v.semLista ? `${v.sigla} na página oficial` : `${v.sigla} no Congresso Nacional`)}.</p>
  </article>`;
}

function regulamentacao(r) {
  if (!r) return '';
  const regs = r.decretos.filter((d) => d.regulamenta);
  const outros = r.decretos.filter((d) => !d.regulamenta);
  return html`<div class="exec-reg">
    <h3>${etapaTag('regulamentacao')}</h3>
    ${r.pede_regulamento === true ? html`<p>O texto da lei remete a regulamento${r.trechos.length ? html` em ${plural(r.trechos.length, 'trecho', 'trechos')}${r.trechos.length >= 5 ? ' ou mais' : ''}` : ''}, por exemplo:</p>
      <blockquote class="exec-cita">${r.trechos[0]}</blockquote>`
      : r.pede_regulamento === false ? html`<p class="discreto exec-quebra">O texto da lei não usa as expressões comuns que remetem a regulamento.</p>` : ''}
    ${regs.length ? html`<p>Decreto que declara regulamentar esta lei:</p><ul class="exec-lista">${regs.map((d) => html`<li>${link(d.url, d.nome)}${d.ementa ? html` — <span class="mudo">${d.ementa}</span>` : ''}</li>`)}</ul>`
      : r.pede_regulamento ? html`<p class="discreto exec-quebra">Nenhum decreto que declare regulamentar esta lei foi encontrado na base de normas do Senado até agora.</p>` : ''}
    ${outros.length ? html`<p>Outros decretos ligados a esta lei:</p><ul class="exec-lista">${outros.map((d) => html`<li>${link(d.url, d.nome)}${d.ementa ? html` — <span class="mudo">${d.ementa}</span>` : ''}</li>`)}</ul>` : ''}
    <p class="nota">Fontes: ${link(r.fonte_texto, 'texto da lei no Planalto')}${r.fonte_texto ? ' · ' : ''}${link(r.fonte_decretos, 'normas relacionadas (Senado)')}. A busca pelas expressões é automática e pode deixar passar casos.</p>
  </div>`;
}

// ALMG e CMBH: as coletas dessas casas já publicam a norma e os vetos (ALMG: `vetos[]`; CMBH: documentos da
// fase "Cadastro de Veto" e a decisão do Plenário na tramitação). Montamos o mesmo formato do bloco federal.
const VETO_ALMG = { 'Veto mantido': 'mantido', 'Veto rejeitado totalmente': 'derrubado', 'Veto rejeitado parcialmente': 'derrubado_em_parte' };
function executivoDaCasa(p) {
  const e = {};
  if (p.norma?.url && p.etapa === 'lei') e.norma = { nome: p.norma.descricao || `${p.norma.tipo} ${p.norma.numero}/${p.norma.ano}`, url: p.norma.url, publicacao: p.norma.data_publicacao };
  if (Array.isArray(p.vetos) && p.vetos.length) {  // ALMG
    e.vetos = p.vetos.map((v) => ({ sigla: v.sigla, tipo: v.tipo, url: v.url, situacao_oficial: v.situacao, tramitando: !VETO_ALMG[v.situacao],
      decisao: VETO_ALMG[v.situacao] ? { resultado: VETO_ALMG[v.situacao] } : null, dispositivos: [], semLista: true }));
  } else {  // CMBH
    const ts = p.tramitacoes || [];
    const of = ts.filter((t) => t.fase === 'Cadastro de Veto');
    if (of.length) {
      const dec = [...ts].reverse().find((t) => /Decis[ãa]o e ocorr[êe]ncias: veto (mantido|rejeitado)/i.test(t.descricao || ''));
      const res = dec ? (/mantido/i.test(dec.descricao) ? 'mantido' : 'derrubado') : null;
      e.vetos = of.map((t) => ({ sigla: 'Veto do Prefeito', data: t.data, url: p.url_fonte, mensagem: { sigla: t.descricao, url: t.url, rotulo: 'Prefeito' },
        tipo: p.etapa === 'vetado' ? 'total' : res === 'mantido' && p.etapa === 'lei' ? 'parcial' : null,
        tramitando: !dec, decisao: dec ? { resultado: res, data: dec.data } : null, dispositivos: [], semLista: true }));
    }
  }
  if (!e.norma && !e.vetos) return null;
  if (e.vetos?.length) {
    const tot = e.vetos.some((v) => v.tipo === 'total');
    e.sancao = { resultado: p.etapa === 'lei' ? (tot ? 'promulgada_apos_derrubada' : 'sancionada_com_vetos') : p.etapa === 'vetado' ? 'vetada' : null };
    if (!e.sancao.resultado) delete e.sancao;
  }
  return e;
}

export function blocoDepois(p, casa) {
  const e = p.executivo || (casa?.id !== 'camara' ? executivoDaCasa(p) : null);
  if (!e || !(e.sancao || e.vetos?.length || e.norma)) return '';
  const s = e.sancao;
  const n = e.norma;
  return html`<section class="secao exec" aria-labelledby="h-depois">
    <div class="secao__cab"><h2 id="h-depois">Depois da aprovação</h2><p>${casa?.executivo || 'Executivo'} e ${casa?.id === 'camara' ? 'Congresso' : 'Legislativo'}</p></div>
    <dl class="exec-dl exec-dl--linha">
      ${s?.resultado ? html`<div><dt>${s.resultado === 'promulgada' ? 'Promulgação' : 'Sanção ou veto'}</dt><dd>${etapaTag(s.resultado)}${s.data ? ` em ${fmtData(s.data)}` : ''}</dd></div>` : ''}
      ${n ? html`<div><dt>Norma</dt><dd>${link(n.url || n.url_planalto, n.nome)}${n.url && n.url_planalto ? html` · ${link(n.url_planalto, 'texto no Planalto')}` : ''}${n.publicacao ? html` <span class="discreto">publicada em ${fmtData(n.publicacao)}</span>` : ''}</dd></div>` : ''}
    </dl>
    ${(e.vetos || []).map((v) => veto(v, casa))}
    ${regulamentacao(e.regulamentacao)}
  </section>`;
}

// Eventos dos blocos (mostrar todos os trechos vetados)
export function ligarExecutivo(main) {
  main.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-mais-disp]');
    if (!b) return;
    b.previousElementSibling.querySelectorAll('[data-extra]').forEach((li) => (li.hidden = false));
    b.remove();
  });
}
