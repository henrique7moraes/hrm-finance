'use strict';
/* HRM Finance — app de controle financeiro pessoal
   Dados: Google Sheets (via Apps Script). Telas: este arquivo. */

const VERSAO_APP = '3.0';
const NOME = 'Henrique';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const BRL_CURTO = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', notation: 'compact', maximumFractionDigits: 1 });
const r2 = v => Math.round((+v || 0) * 100) / 100;
const num = v => { const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(',', '.')); return isNaN(n) ? 0 : n; };
const fmt = v => BRL.format(r2(v));
const BRL_INTEIRO = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
/* Sem centavos quando o valor é redondo */
const fmtSimples = v => Math.abs(r2(v) % 1) < 0.005 ? BRL_INTEIRO.format(r2(v)) : fmt(v);
const fmtCurto = v => Math.abs(v) >= 10000 ? BRL_CURTO.format(v) : fmt(v);
const sinal = v => (v > 0.004 ? '+' : v < -0.004 ? '−' : '') + fmt(Math.abs(v));

const PAGAMENTOS = ['Pix', 'Débito', 'Dinheiro', 'Crédito'];
const CAT_FATURA = 'Fatura do cartão';
const CAT_DIZIMO = 'Dízimos e ofertas';
/* Dízimo = 10% arredondado para cima no centavo; a oferta começa igual ao dízimo e pode ser mudada */
const dizimoDe = v => Math.ceil(Math.round(num(v) * 100) / 10) / 100;
const ehSeparacao = l => !!l.origemId;
/* Cartão de crédito: a compra é gasto no dia, mas só sai da carteira quando a fatura é paga */
const ehFatura = l => l.tipo !== 'Entrada' && l.categoria === CAT_FATURA;
const ehCredito = l => l.tipo !== 'Entrada' && l.pagamento === 'Crédito' && !ehFatura(l);
// Dízimo/oferta lançado direto na Fidelidade: não há entrada de origem (o origemId é só o grupo do dízimo + oferta)
const ehSepAvulsa = (d, l) => ehSeparacao(l) && !d.lancamentos.some(x => String(x.id) === String(l.origemId));
// Valor a receber avulso (ex.: um serviço): não veio de uma saída; quando pago, vira uma entrada
const ehAvulso = r => !r.lancamentoId;
const CORES = ['#F2994A', '#56CCF2', '#F2C94C', '#BB6BD9', '#27AE60', '#6FCF97', '#EB5757', '#2D9CDB',
  '#FF8FB1', '#A3E635', '#FFB86B', '#9B8CFF', '#4DD4C6', '#C0C7D6'];

/* Palavras que ajudam a sugerir a categoria quando a descrição é nova */
const PALAVRAS = {
  'Alimentação': ['mercado', 'supermercado', 'almoco', 'jantar', 'lanche', 'padaria', 'ifood', 'restaurante', 'cafe', 'acai', 'pizza', 'feira', 'acougue', 'comida', 'hortifruti', 'sorvete'],
  'Transporte': ['uber', '99', 'onibus', 'gasolina', 'combustivel', 'passagem', 'taxi', 'estacionamento', 'moto', 'oficina', 'pedagio', 'mototaxi', 'barco'],
  'Dízimos e ofertas': ['dizimo', 'oferta', 'igreja', 'missoes', 'pacto'],
  'Lazer/social': ['cinema', 'passeio', 'aniversario', 'viagem', 'praia', 'show', 'jogo', 'festa', 'sorveteria', 'confraternizacao'],
  'Salário': ['salario', 'pagamento', 'holerite'],
  'Rendimento': ['rendimento', 'juros', 'cdb'],
  'Presente': ['presente', 'aniversario'],
  'Subsídio': ['subsidio', 'bolsa', 'ajuda de custo', 'auxilio']
};

/* Ícone de cada categoria, pelo nome (categorias novas sem ícone conhecido ficam com a inicial) */
const SVG_CAT = p => `<svg viewBox="0 0 24 24">${p}</svg>`;
const ICONES_CAT = [
  [/aliment|mercado|comida|refei/, SVG_CAT('<circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/><path d="M2.5 3h2.6l2.6 12.2a2 2 0 0 0 2 1.6h7.9a2 2 0 0 0 1.9-1.5L21 7H6.1"/>')],
  [/transport|carro|combust|uber|moto/, SVG_CAT('<path d="M5 17h14M5 17a2 2 0 1 0 4 0M15 17a2 2 0 1 0 4 0"/><path d="M3 17v-4.5l2.2-5A2 2 0 0 1 7 6.3h10a2 2 0 0 1 1.8 1.2l2.2 5V17"/><path d="M3.5 12h17"/>')],
  [/dizimo|oferta|igreja/, null],
  [/fatura|cartao|credito/, SVG_CAT('<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20M6 15h4"/>')],
  [/lazer|social|passeio|divers/, SVG_CAT('<path d="M3 9a2 2 0 0 0 0 6v3a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1v-3a2 2 0 0 0 0-6V6a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1z"/><path d="M14 5v2M14 11v2M14 17v2"/>')],
  [/salario|trabalho|pro-?labore/, SVG_CAT('<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18"/>')],
  [/rendimento|juros|invest/, SVG_CAT('<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>')],
  [/presente|doacao/, SVG_CAT('<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5"/>')],
  [/subsidio|auxilio|bolsa|ajuda/, SVG_CAT('<path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 12 5.3 5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7z"/>')],
  [/saude|farmacia|remedio|medic|consulta|exame/, SVG_CAT('<path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 12 5.3 5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7z"/><path d="M3.5 12h5l1.5-3 3 6 1.5-3h6"/>')],
  [/educa|escola|curso|livro|faculdade/, SVG_CAT('<path d="M22 10L12 5 2 10l10 5 10-5z"/><path d="M6 12v5c3 2 9 2 12 0v-5"/>')],
  [/moradia|casa|aluguel|condominio/, SVG_CAT('<path d="M3 10.5L12 3l9 7.5"/><path d="M5 9v11h14V9"/><path d="M10 20v-6h4v6"/>')],
  [/conta|servico|celular|telefone|internet|luz|energia|agua|assinatura/, SVG_CAT('<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>')],
  [/roupa|vestu|calcado/, SVG_CAT('<path d="M20.4 6.6L16 4a4 4 0 0 1-8 0L3.6 6.6a1 1 0 0 0-.5 1.2l1 3a1 1 0 0 0 1.2.6L7 11v9a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1v-9l1.7.4a1 1 0 0 0 1.2-.6l1-3a1 1 0 0 0-.5-1.2z"/>')],
  [/pet|animal|racao/, SVG_CAT('<circle cx="11" cy="4.5" r="2"/><circle cx="18" cy="8.5" r="2"/><circle cx="4.5" cy="9" r="2"/><path d="M8.5 14.5c1-3 5-3 6 0l1 2.5a2.5 2.5 0 0 1-3 3.3 4 4 0 0 0-2 0 2.5 2.5 0 0 1-3-3.3z"/>')]
];
function icoCat(nome) {
  const n = normalizar(nome);
  const achado = ICONES_CAT.find(([re]) => re.test(n));
  if (achado) return achado[1] || icone.igreja;
  return esc((nome || '?').charAt(0).toUpperCase());
}

/* ---------- armazenamento local ---------- */
function lsGet(k, def) { try { const v = localStorage.getItem(k); return v === null ? def : JSON.parse(v); } catch { return def; } }
function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } }
function lsDel(k) { try { localStorage.removeItem(k); } catch { } }
function ssGet(k) { try { return sessionStorage.getItem(k) || ''; } catch { return ''; } }
function ssSet(k, v) { try { sessionStorage.setItem(k, v); } catch { } }
function ssDel(k) { try { sessionStorage.removeItem(k); } catch { } }

/* ---------- datas ---------- */
const pad = n => String(n).padStart(2, '0');
const maiuscula = s => s.charAt(0).toUpperCase() + s.slice(1);
function isoLocal(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}
const chaveMes = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
function mudaMes(chave, delta) { const [a, m] = chave.split('-').map(Number); return chaveMes(new Date(a, m - 1 + delta, 1)); }
function nomeMes(chave, comAno = true) {
  const [a, m] = chave.split('-').map(Number);
  const nome = new Date(a, m - 1, 1).toLocaleDateString('pt-BR', { month: 'long' });
  return comAno && a !== new Date().getFullYear() ? `${nome} de ${a}` : nome;
}
function paraData(s) { const d = new Date(String(s)); return isNaN(d) ? new Date() : d; }
function rotuloDia(diaIso) {
  const hoje = isoLocal().slice(0, 10);
  const ontem = isoLocal(new Date(Date.now() - 864e5)).slice(0, 10);
  if (diaIso === hoje) return 'Hoje';
  if (diaIso === ontem) return 'Ontem';
  return maiuscula(paraData(diaIso + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }));
}
const hora = s => String(s).slice(11, 16);
function dataCurta(s) { return paraData(s).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', ''); }

function uid() {
  if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
  return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}
const normalizar = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();

/* ---------- estado ---------- */
const S = {
  url: lsGet('hrm_url', ''),
  pedirPin: lsGet('hrm_pedir_pin', false),
  pin: '',
  base: lsGet('hrm_dados', null),   // última cópia vinda da planilha
  fila: lsGet('hrm_fila', []),      // lançamentos ainda não enviados
  dados: null,                      // base + fila
  view: 'painel',
  mes: chaveMes(),
  filtro: 'todos',
  busca: '',
  origem: 'painel',                 // aba de onde se abriu uma subtela
  abaOrc: 'gastos',
  per: 'mes', cmp: 'ant', refAn: chaveMes(),
  tema: lsGet('hrm_tema', 'claro'),
  form: null,
  status: 'ok',
  pinDig: '',
  erroCarga: '',
  urlSugerida: ''
};
S.pin = S.pedirPin ? ssGet('hrm_pin') : lsGet('hrm_pin', '');

function guardarPin() {
  if (S.pedirPin) { ssSet('hrm_pin', S.pin); lsDel('hrm_pin'); }
  else { lsSet('hrm_pin', S.pin); }
}
function esquecerPin() { S.pin = ''; lsDel('hrm_pin'); ssDel('hrm_pin'); }

function normalizarBase(d) {
  if (!d) return null;
  return {
    lancamentos: d.lancamentos || [], categorias: d.categorias || [], cofrinhos: d.cofrinhos || [],
    movimentos: d.movimentos || [], envios: d.envios || [], receber: d.receber || [],
    compromissos: d.compromissos || [], config: d.config || {}, versao: d.versao || 1
  };
}
/* O que ainda está na fila (feito offline ou esperando a vez) já aparece na tela, do mesmo jeito que a planilha vai gravar */
function mesclarFila(base) {
  if (!base) return null;
  const d = { ...base, lancamentos: base.lancamentos.slice(), receber: base.receber.slice(), compromissos: base.compromissos.slice(),
    cofrinhos: base.cofrinhos.slice(), movimentos: base.movimentos.slice(), envios: base.envios.slice(), config: { ...base.config } };
  for (const f of S.fila) {
    const aplicar = PENDENTES[f.acao];
    if (aplicar) aplicar(d, f.dados);
  }
  return d;
}
const mesmoId = (a, b) => String(a) === String(b);
const trocar = (lista, id, campos) => lista.map(x => mesmoId(x.id, id) ? { ...x, ...campos, _pendente: true } : x);
const PENDENTES = {
  addLancamento(d, f) {
    if (d.lancamentos.some(l => mesmoId(l.id, f.id))) return;
    d.lancamentos.push({ ...f, _pendente: true });
    for (const sep of f.separacoes || []) if (!d.lancamentos.some(l => mesmoId(l.id, sep.id))) d.lancamentos.push({ ...sep, _pendente: true });
    for (const r of f.receber || []) if (!d.receber.some(x => mesmoId(x.id, r.id))) d.receber.push({ ...r, dataHora: f.dataHora, lancamentoId: f.id, _pendente: true });
  },
  editLancamento(d, f) {
    const l = d.lancamentos.find(x => mesmoId(x.id, f.id));
    if (!l) return;
    const ent = { ...l, dataHora: f.dataHora, tipo: f.tipo, valor: num(f.valor), categoria: f.categoria, pagamento: f.pagamento || '', descricao: f.descricao || '',
      parcelas: f.parcelas !== undefined ? f.parcelas : l.parcelas, cartaoId: f.cartaoId !== undefined ? f.cartaoId : l.cartaoId };
    d.lancamentos = trocar(d.lancamentos, f.id, ent);
    const seps = d.lancamentos.filter(x => ehSeparacao(x) && mesmoId(x.origemId, f.id));
    if (f.dizimo !== undefined && !seps.some(x => x.envioId)) {
      const valores = { 'Dízimo': f.tipo === 'Entrada' && f.dizimo ? dizimoDe(f.valor) : 0, 'Oferta': f.tipo === 'Entrada' ? num(f.oferta) : 0 };
      for (const parte of Object.keys(valores)) {
        const atual = seps.find(x => x.parte === parte);
        if (valores[parte] <= 0) { if (atual) d.lancamentos = d.lancamentos.filter(x => x !== atual); continue; }
        const nova = { id: atual ? atual.id : f.id + '-' + parte, dataHora: ent.dataHora, tipo: 'Saída', valor: valores[parte], categoria: CAT_DIZIMO,
          pagamento: 'Pix', descricao: parte + ' · ' + (ent.descricao || ent.categoria), registro: ent.registro, origemId: ent.id, parte, _pendente: true };
        d.lancamentos = atual ? d.lancamentos.map(x => x === atual ? nova : x) : d.lancamentos.concat(nova);
      }
    }
    if (f.receber !== undefined) {
      const ligados = d.receber.filter(r => mesmoId(r.lancamentoId, f.id));
      if (!ligados.some(r => r.status === 'Recebido')) {
        d.receber = d.receber.filter(r => !mesmoId(r.lancamentoId, f.id));
        if (f.tipo === 'Saída') for (const r of f.receber || []) {
          if (String(r.devedor || '').trim() && num(r.valor) > 0) d.receber.push({ ...r, status: r.status || 'Pendente', dataHora: f.dataHora, lancamentoId: f.id, registro: ent.registro, _pendente: true });
        }
      }
    }
  },
  delLancamento(d, f) {
    d.lancamentos = d.lancamentos.filter(l => !mesmoId(l.id, f.id) && !(ehSeparacao(l) && mesmoId(l.origemId, f.id) && !l.envioId));
    d.receber = d.receber.filter(r => !mesmoId(r.lancamentoId, f.id))
      .map(r => mesmoId(r.entradaId, f.id) ? { ...r, status: 'Pendente', atualizadoEm: '', entradaId: '', _pendente: true } : r);
  },
  addCompromisso(d, f) {
    if (d.compromissos.some(c => mesmoId(c.id, f.id))) return;
    d.compromissos.push({ id: f.id, descricao: String(f.descricao || '').trim(), valor: num(f.valor), vencimento: f.vencimento, dia: Number(String(f.vencimento).slice(8, 10)),
      categoria: f.categoria || '', repete: f.repete === 'Mensal' ? 'Mensal' : 'Não', status: 'Aberto', pagoEm: '', lancamentoId: '', _pendente: true });
  },
  editCompromisso(d, f) {
    d.compromissos = trocar(d.compromissos, f.id, { descricao: String(f.descricao || '').trim(), valor: num(f.valor), vencimento: f.vencimento,
      dia: Number(String(f.vencimento).slice(8, 10)), categoria: f.categoria || '', repete: f.repete === 'Mensal' ? 'Mensal' : 'Não' });
  },
  delCompromisso(d, f) { d.compromissos = d.compromissos.filter(c => !mesmoId(c.id, f.id)); },
  pagarCompromisso(d, f) { d.compromissos = d.compromissos.map(c => mesmoId(c.id, f.id) ? compromissoPago(c, f) : c); },
  addReceber(d, f) {
    if (d.receber.some(r => mesmoId(r.id, f.id))) return;
    d.receber.push({ id: f.id, dataHora: f.dataHora, lancamentoId: '', registro: '', devedor: String(f.devedor || '').trim(), valor: num(f.valor),
      status: 'Pendente', atualizadoEm: '', obs: f.obs || '', categoria: f.categoria || '', previsto: f.previsto || '', entradaId: '', _pendente: true });
  },
  editReceber(d, f) {
    d.receber = trocar(d.receber, f.id, { devedor: String(f.devedor || '').trim(), valor: num(f.valor), obs: f.obs || '', categoria: f.categoria || '', previsto: f.previsto || '' });
  },
  delReceber(d, f) { d.receber = d.receber.filter(r => !(mesmoId(r.id, f.id) && ehAvulso(r))); },
  receberAvulso(d, f) {
    PENDENTES.addLancamento(d, f.entrada);
    d.receber = trocar(d.receber, f.id, { status: 'Recebido', atualizadoEm: f.entrada.dataHora, entradaId: f.entrada.id });
  },
  statusReceber(d, f) {
    const ids = (f.ids || []).map(String);
    d.receber = d.receber.map(r => ids.includes(String(r.id)) ? { ...r, status: f.status, atualizadoEm: f.dataHora, _pendente: true } : r);
  },
  setConfig(d, f) { d.config[f.chave] = f.valor; },
  editCofrinho(d, f) { d.cofrinhos = trocar(d.cofrinhos, f.id, { nome: String(f.nome || '').trim(), banco: String(f.banco || '').trim(), meta: num(f.meta) }); },
  movCofrinho(d, f) {
    d.movimentos.push({ id: 'pend-' + d.movimentos.length, dataHora: f.dataHora, cofrinhoId: f.cofrinhoId, tipo: f.tipo, valor: num(f.valor), obs: f.obs || '', _pendente: true });
  },
  atualizarSaldo(d, f) {
    const atual = d.movimentos.filter(m => mesmoId(m.cofrinhoId, f.cofrinhoId)).reduce((s, m) => s + (m.tipo === 'Resgatar' ? -num(m.valor) : num(m.valor)), 0);
    const dif = r2(num(f.novoSaldo) - atual);
    if (dif) d.movimentos.push({ id: 'pend-' + d.movimentos.length, dataHora: f.dataHora, cofrinhoId: f.cofrinhoId, tipo: 'Rendimento', valor: dif, obs: 'Atualização de saldo', _pendente: true });
  },
  enviarIgreja(d, f) {
    const pend = d.lancamentos.filter(l => ehSeparacao(l) && !l.envioId);
    if (!pend.length) return;
    const soma = parte => r2(pend.filter(l => l.parte === parte).reduce((s, l) => s + num(l.valor), 0));
    d.envios.push({ id: f.id, dataHora: f.dataHora, dizimo: soma('Dízimo'), oferta: soma('Oferta'), obs: f.obs || '', _pendente: true });
    d.lancamentos = d.lancamentos.map(l => pend.includes(l) ? { ...l, envioId: f.id, _pendente: true } : l);
  },
  desfazerEnvio(d, f) {
    d.lancamentos = d.lancamentos.map(l => mesmoId(l.envioId, f.id) ? { ...l, envioId: '', _pendente: true } : l);
    d.envios = d.envios.filter(e => !mesmoId(e.id, f.id));
  },
  separarAvulso(d, f) {
    const atuais = d.lancamentos.filter(l => ehSeparacao(l) && mesmoId(l.origemId, f.grupo));
    if (atuais.some(l => l.envioId)) return;
    const registro = (atuais[0] || {}).registro || '';
    d.lancamentos = d.lancamentos.filter(l => !atuais.includes(l));
    [['Dízimo', f.dizimo, f.idDizimo], ['Oferta', f.oferta, f.idOferta]].forEach(([parte, valor, id]) => {
      if (num(valor) > 0) d.lancamentos.push({ id, dataHora: f.dataHora, tipo: 'Saída', valor: num(valor), categoria: CAT_DIZIMO, pagamento: '',
        descricao: parte + ' · ' + (String(f.descricao || '').trim() || 'Lançado na Fidelidade'), registro, origemId: f.grupo, parte, _pendente: true });
    });
  }
};
function recalcular() { S.dados = mesclarFila(S.base); }
function receber(d) { S.base = normalizarBase(d); lsSet('hrm_dados', S.base); recalcular(); }
function salvarFila() { lsSet('hrm_fila', S.fila); recalcular(); atualizarSync(); }

/* ---------- comunicação com a planilha ---------- */
async function chamar(acao, dados = {}, pin = S.pin, url = S.url) {
  let r;
  const corpo = JSON.stringify({ pin, acao, dados });
  try {
    r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: corpo,
      // keepalive: o envio termina mesmo se o app for fechado logo depois de salvar
      keepalive: corpo.length < 60000
    });
  } catch {
    const e = new Error('Sem conexão com a internet.'); e.offline = true; throw e;
  }
  let j;
  try { j = await r.json(); }
  catch { throw new Error('A planilha não respondeu como esperado. Confira o link e se a implantação está liberada para "Qualquer pessoa".'); }
  if (!j.ok) { const e = new Error(j.erro || 'Erro desconhecido.'); e.pin = j.erro === 'PIN incorreto.'; e.servidor = true; throw e; }
  return j.dados;
}

let ocupado = false;
function marcarOcupado(v) { ocupado = v; document.body.classList.toggle('ocupado', v); }

/* Alterações que funcionam sem internet: aparecem na hora, ficam guardadas no aparelho e sobem por trás, na ordem em que foram feitas
   (mesmo com internet, para não esperar a planilha responder) */
const NA_FILA = new Set(['addReceber', 'editReceber', 'delReceber', 'editLancamento', 'delLancamento', 'addCompromisso', 'editCompromisso', 'delCompromisso', 'statusReceber',
  'setConfig', 'editCofrinho', 'movCofrinho', 'atualizarSaldo', 'enviarIgreja', 'desfazerEnvio', 'separarAvulso']);

async function executar(acao, dados, msgOk) {
  if (ocupado) return false;
  if (NA_FILA.has(acao)) return guardarNaFila(acao, dados, msgOk);
  marcarOcupado(true);
  try {
    receber(await chamar(acao, dados));
    S.status = 'ok';
    if (msgOk) avisar(msgOk);
    return true;
  } catch (e) {
    tratarErro(e);
    return false;
  } finally {
    marcarOcupado(false);
    atualizarSync();
  }
}

function tratarErro(e) {
  if (e.pin) {
    esquecerPin();
    fecharFolha();
    avisar('PIN incorreto. Digite novamente.', true);
    render();
  } else if (e.offline) {
    S.status = 'offline';
    avisar('Sem conexão. Tente de novo quando estiver online.', true);
  } else {
    avisar(e.message, true);
  }
}

let processando = false;
async function processarFila() {
  if (processando || !S.url || !S.pin) return;
  if (!S.fila.length) { atualizarSync(); return; }
  processando = true;
  atualizarSync();
  try {
    while (S.fila.length) {
      const item = S.fila[0];
      const d = await chamar(item.acao, item.dados);
      S.fila.shift();
      lsSet('hrm_fila', S.fila);
      receber(d);
    }
    S.status = 'ok'; S.ultimaSync = Date.now();
  } catch (e) {
    if (e.pin) { tratarErro(e); }
    else if (e.offline || !e.servidor) { S.status = e.offline ? 'offline' : 'erro'; }
    else {
      S.fila.shift(); lsSet('hrm_fila', S.fila); recalcular();
      S.status = 'erro';
      avisar('Uma alteração não foi salva na planilha: ' + e.message, true);
    }
  } finally {
    processando = false;
    atualizarSync();
    renderSuave();
  }
}

const horaCurta = t => new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
let buscando = false;
async function atualizar(mostrar) {
  if (!S.url || !S.pin) return;
  if (buscando) { if (mostrar) avisar('Já estou atualizando…'); return; }
  buscando = true; atualizarSync();
  try { await atualizarAgora(mostrar); } finally { buscando = false; atualizarSync(); }
}
async function atualizarAgora(mostrar) {
  if (S.fila.length) {
    // Envia primeiro o que está pendente; a resposta já traz tudo da planilha
    await processarFila();
    if (!S.fila.length && S.status === 'ok') { if (mostrar) avisar('Dados atualizados'); return; }
    // Algo ficou preso na fila: busca a planilha mesmo assim, para ver o que veio do outro aparelho
  }
  try {
    receber(await chamar('carregar'));
    S.status = 'ok'; S.erroCarga = ''; S.ultimaSync = Date.now();
    if (mostrar) avisar('Dados atualizados');
  } catch (e) {
    if (e.pin) return tratarErro(e);
    S.status = e.offline ? 'offline' : 'erro';
    if (!S.base) S.erroCarga = e.message;
    if (mostrar) avisar(e.message, true);
  }
  atualizarSync();
  renderSuave();
}

function enfileirar(item) { S.fila.push(item); salvarFila(); }
function guardarNaFila(acao, dados, msgOk) {
  enfileirar({ acao, dados });
  avisar((msgOk || 'Alteração salva') + (navigator.onLine && S.status !== 'offline' ? '' : ' · vai para a planilha quando a internet voltar'));
  processarFila();
  return true;
}

/* ---------- cálculos ---------- */
/* Quanto de cada saída vai voltar (reembolso da igreja ou divisão com outras pessoas) */
function receberPorLanc(d) {
  const m = {};
  for (const r of d.receber) if (!ehAvulso(r)) m[String(r.lancamentoId)] = (m[String(r.lancamentoId)] || 0) + num(r.valor);
  return m;
}
/* Gasto de verdade: o que foi pago menos o que vai voltar */
const gastoLiquido = (l, rec) => ehFatura(l) ? 0 : r2(num(l.valor) - (l.tipo === 'Entrada' ? 0 : (rec[String(l.id)] || 0)));

function calcular(d, mes) {
  const ini = num(d.config.saldoInicial);
  const rec = receberPorLanc(d);
  let ent = 0, sai = 0, entMes = 0, saiMes = 0;
  const porCat = {};
  for (const l of d.lancamentos) {
    const v = num(l.valor);
    const noMes = String(l.dataHora).slice(0, 7) === mes;
    if (l.tipo === 'Entrada') { ent += v; if (noMes) entMes += v; }
    else {
      if (!ehCredito(l)) sai += v;
      const liq = gastoLiquido(l, rec);
      if (noMes && liq > 0) { saiMes += liq; porCat[l.categoria] = (porCat[l.categoria] || 0) + liq; }
    }
  }
  // A receber: sai da carteira quando se paga, volta quando a pessoa ou a igreja devolve
  let recebido = 0, aReceber = 0;
  // Os avulsos não saíram da carteira: só contam quando viram entrada
  let aReceberAvulso = 0;
  for (const r of d.receber) {
    if (ehAvulso(r)) { if (r.status !== 'Recebido') aReceberAvulso += num(r.valor); continue; }
    if (r.status === 'Recebido') recebido += num(r.valor); else aReceber += num(r.valor);
  }
  const saldoCofre = {}, rendCofreMes = {};
  let guard = 0, resg = 0, guardMes = 0, resgMes = 0, rendMes = 0;
  for (const m of d.movimentos) {
    const v = num(m.valor), id = String(m.cofrinhoId);
    const noMes = String(m.dataHora).slice(0, 7) === mes;
    saldoCofre[id] = (saldoCofre[id] || 0) + (m.tipo === 'Resgatar' ? -v : v);
    if (m.tipo === 'Guardar') { guard += v; if (noMes) guardMes += v; }
    else if (m.tipo === 'Resgatar') { resg += v; if (noMes) resgMes += v; }
    else if (m.tipo === 'Rendimento' && noMes) { rendMes += v; rendCofreMes[id] = (rendCofreMes[id] || 0) + v; }
  }
  // Dízimos e ofertas separados que ainda não foram enviados à igreja (já contaram como saída)
  const pendIgreja = d.lancamentos.filter(l => ehSeparacao(l) && !l.envioId);
  const reservado = r2(pendIgreja.reduce((s, l) => s + num(l.valor), 0));
  const dizimoRes = r2(pendIgreja.filter(l => l.parte === 'Dízimo').reduce((s, l) => s + num(l.valor), 0));
  const carteira = r2(ini + ent - sai - guard + resg + recebido);
  const totalCofres = r2(d.cofrinhos.reduce((s, c) => s + (saldoCofre[String(c.id)] || 0), 0));
  aReceber = r2(aReceber);
  const devendoCartao = r2(cartoes(d).reduce((s, k) => s + infoCartao(d, k).devendo, 0));
  return {
    carteira, totalCofres, aReceber, aReceberAvulso: r2(aReceberAvulso), devendoCartao, total: r2(carteira + totalCofres + aReceber - devendoCartao),
    entMes: r2(entMes), saiMes: r2(saiMes), saldoMes: r2(entMes - saiMes),
    guardadoMes: r2(guardMes - resgMes), rendMes: r2(rendMes),
    porCat, saldoCofre, rendCofreMes, reservado, pendIgreja, dizimoRes, ofertaRes: r2(reservado - dizimoRes)
  };
}
const saldoDoCofre = id => r2(calcular(S.dados, chaveMes()).saldoCofre[String(id)] || 0);

/* ---------- cartões de crédito ---------- */
function cartoes(d = S.dados) {
  try { const l = JSON.parse(d.config.cartoes || '[]'); return Array.isArray(l) ? l.filter(c => c && c.id) : []; } catch { return []; }
}
const acharCartao = (id, d = S.dados) => { const l = cartoes(d); return l.find(c => mesmoId(c.id, id)) || null; };
/* Compra sem cartão escolhido (feita antes de ter vários) fica no primeiro cartão */
const cartaoDaCompra = (l, d = S.dados) => { const l2 = cartoes(d); return (l.cartaoId && l2.find(c => mesmoId(c.id, l.cartaoId))) || l2[0] || null; };
const diasNoMes = ym => { const [a, m] = ym.split('-').map(Number); return new Date(a, m, 0).getDate(); };
/* Fatura (pelo mês em que fecha) em que cai uma compra: do dia do fechamento em diante, vai para a seguinte */
const cicloDe = (dataHora, k) => (+String(dataHora).slice(8, 10) >= +k.fechamento ? mudaMes(String(dataHora).slice(0, 7), 1) : String(dataHora).slice(0, 7));
const fechaEm = (ciclo, k) => `${ciclo}-${pad(Math.min(+k.fechamento, diasNoMes(ciclo)))}`;
const venceEm = (ciclo, k) => { const ym = +k.vencimento > +k.fechamento ? ciclo : mudaMes(ciclo, 1); return `${ym}-${pad(Math.min(+k.vencimento, diasNoMes(ym)))}`; };
const nParcelas = l => Math.max(1, Math.min(24, parseInt(l.parcelas, 10) || 1));
function parcelasDe(l) {
  const n = nParcelas(l), tot = Math.round(num(l.valor) * 100), base = Math.floor(tot / n);
  return Array.from({ length: n }, (_, i) => ({ i, n, v: (i === n - 1 ? tot - base * (n - 1) : base) / 100 }));
}
const diaMes = iso => `${String(iso).slice(8, 10)}/${String(iso).slice(5, 7)}`;
function infoCartao(d, k, hoje = isoLocal()) {
  const atual = cicloDe(hoje, k);
  const porCiclo = {};
  let compras = 0, pago = 0;
  const primeiro = (cartoes(d)[0] || {}).id, doCartao = l => mesmoId(l.cartaoId && acharCartao(l.cartaoId, d) ? l.cartaoId : primeiro, k.id);
  for (const l of d.lancamentos) {
    if (ehFatura(l)) { if (doCartao(l)) pago += num(l.valor); continue; }
    if (!ehCredito(l) || !doCartao(l)) continue;
    const c0 = cicloDe(l.dataHora, k);
    for (const p of parcelasDe(l)) {
      const ci = mudaMes(c0, p.i);
      (porCiclo[ci] = porCiclo[ci] || []).push({ l, ...p });
      compras += p.v;
    }
  }
  const total = ci => r2((porCiclo[ci] || []).reduce((s, x) => s + x.v, 0));
  // O que foi pago abate as faturas da mais antiga para a mais nova
  let resta = r2(pago);
  const pagoDe = {};
  for (const ci of Object.keys(porCiclo).sort()) { const t = total(ci), u = Math.min(t, resta); pagoDe[ci] = r2(u); resta = r2(resta - u); }
  const fechadas = Object.keys(porCiclo).filter(ci => ci < atual);
  const aPagar = r2(fechadas.reduce((s, ci) => s + total(ci) - (pagoDe[ci] || 0), 0));
  const aberta = r2(total(atual) - (pagoDe[atual] || 0));
  const devendo = r2(Math.max(0, compras - pago));
  const limite = num(k.limite);
  return { k, atual, porCiclo, total, pagoDe, aPagar, aberta, devendo, limite,
    disponivel: limite ? r2(limite - devendo) : null, ultimaFechada: mudaMes(atual, -1) };
}

function categorias(tipo) { return S.dados.categorias.filter(c => c.tipo === tipo); }
function corCat(tipo, nome) {
  const c = S.dados.categorias.find(c => c.tipo === tipo && c.nome === nome)
    || S.dados.categorias.find(c => c.nome === nome);
  return c && /^#[0-9a-f]{6}$/i.test(c.cor) ? c.cor : '#8EA3C7';
}

/* ---------- interface: utilidades ---------- */
let tAviso;
function avisar(msg, erro) {
  const el = $('#aviso');
  el.textContent = msg;
  el.classList.toggle('erro', !!erro);
  el.classList.add('on');
  clearTimeout(tAviso);
  tAviso = setTimeout(() => el.classList.remove('on'), erro ? 4200 : 2200);
}

function atualizarSync() {
  const el = $('#sync');
  if (!el) return;
  el.className = 'sync' + (S.fila.length ? ' pendente' : (S.status === 'offline' || S.status === 'erro') ? ' offline' : '');
  el.title = S.fila.length ? `${S.fila.length} alteração(ões) aguardando envio`
    : S.status === 'offline' ? 'Sem conexão' : S.status === 'erro' ? 'Erro ao sincronizar' : 'Sincronizado' + (S.ultimaSync ? ' às ' + horaCurta(S.ultimaSync) : '');
  el.classList.toggle('girando', !!(processando || buscando));
}

function mostrarMolde(v) {
  $('#nav').hidden = !v;
}

function aplicarTema() {
  document.documentElement.dataset.tema = S.tema === 'escuro' ? 'escuro' : 'claro';
  const m = $('meta[name="theme-color"]');
  if (m) m.content = S.tema === 'escuro' ? '#03111A' : '#EEF3F4';
}

const saudacao = () => { const h = new Date().getHours(); return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'; };

/* Cabeçalho de cada tela: nome da tela, sincronização e menu (ou voltar, nas subtelas) */
function cabecalho(titulo, o = {}) {
  return `
  <header class="cab">
    <div class="cab-titulo">
      ${o.voltar ? `<button class="btn-redondo" data-view="${o.voltar}" aria-label="Voltar">${icone.esq}</button>` : ''}
      <div>${o.sobre ? `<span class="sobre">${esc(o.sobre)}</span>` : ''}<h1>${esc(titulo)}</h1></div>
    </div>
    <div class="cab-acoes">
      <button class="sync" id="sync" data-acao="recarregar" aria-label="Atualizar dados"></button>
      ${o.extra || ''}
      ${o.voltar ? '' : `<button class="btn-redondo" data-acao="menu" aria-label="Mais opções">${icone.menu}</button>`}
    </div>
  </header>`;
}

function abrirFolha(html, aoAbrir, lateral) {
  const f = $('#folha');
  f.innerHTML = html;
  f.classList.toggle('lateral', !!lateral);
  f.hidden = false;
  $('#folhaFundo').hidden = false;
  document.body.style.overflow = 'hidden';
  if (!(history.state && history.state.folha)) history.pushState({ folha: true }, '');
  if (aoAbrir) setTimeout(aoAbrir, 60);
}
function fecharFolha(viaVoltar) {
  const f = $('#folha');
  if (f.hidden) return;
  f.hidden = true;
  $('#folhaFundo').hidden = true;
  f.innerHTML = '';
  document.body.style.overflow = '';
  if (!viaVoltar && history.state && history.state.folha) { voltaProgramada = true; history.back(); }
  setTimeout(renderSePendente, 0);
}
const folhaAberta = () => !$('#folha').hidden;

const icone = {
  sobe: '<svg viewBox="0 0 24 24"><path d="M12 19V5M5 12l7-7 7 7"/></svg>',
  desce: '<svg viewBox="0 0 24 24"><path d="M12 5v14M19 12l-7 7-7-7"/></svg>',
  esq: '<svg viewBox="0 0 24 24"><path d="M15 18l-6-6 6-6"/></svg>',
  dir: '<svg viewBox="0 0 24 24"><path d="M9 18l6-6-6-6"/></svg>',
  x: '<svg viewBox="0 0 24 24"><path d="M18 6 6 18M6 6l12 12"/></svg>',
  mais: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></svg>',
  lista: '<svg viewBox="0 0 24 24"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>',
  lapis: '<svg viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
  lixo: '<svg viewBox="0 0 24 24"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/></svg>',
  dica: '<svg viewBox="0 0 24 24"><path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2Z"/></svg>',
  menu: '<svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
  busca: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  pdf: '<svg viewBox="0 0 24 24"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M12 12v6M9.5 15.5 12 18l2.5-2.5"/></svg>',
  compromisso: '<svg viewBox="0 0 24 24"><path d="M21 7.5V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h3.5"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h5"/><path d="M17.5 17.5 16 16.3V14"/><circle cx="16" cy="16" r="6"/></svg>',
  porco: '<svg viewBox="0 0 24 24"><path d="M19 5c-1.5 0-2.8 1.4-3 2-3.5-1.5-11-.3-11 5 0 1.8 0 3 2 4.5V20h4v-2h3v2h4v-4c1-.5 1.7-1 2-2h2v-4h-2c0-1-.5-1.5-1-2V5z"/><path d="M2 9v1c0 1.1.9 2 2 2h1"/><path d="M16 11h.01"/></svg>',
  igreja: '<svg viewBox="0 0 24 24"><path d="M10 9h4"/><path d="M12 7v5"/><path d="M14 22v-4a2 2 0 0 0-4 0v4"/><path d="M18 22V5.6a1 1 0 0 0-.55-.9l-4.56-2.27a2 2 0 0 0-1.78 0L6.55 4.7a1 1 0 0 0-.55.9V22"/><path d="m18 9 3.45 1.72a1 1 0 0 1 .55.9V20a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-8.38a1 1 0 0 1 .55-.9L6 9"/></svg>',
  dinheiro: '<svg viewBox="0 0 24 24"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/></svg>',
  receber: '<svg viewBox="0 0 24 24"><path d="M11 15h2a2 2 0 1 0 0-4h-3c-.6 0-1.1.2-1.4.6L3 17"/><path d="m7 21 1.6-1.4c.3-.4.8-.6 1.4-.6h4c1.1 0 2.1-.4 2.8-1.2l4.6-4.4a2 2 0 0 0-2.75-2.91l-4.2 3.9"/><path d="m2 16 6 6"/><circle cx="16" cy="9" r="2.9"/><circle cx="6" cy="5" r="3"/></svg>'
};

/* ---------- render principal ---------- */
function render() {
  S.renderPendente = false;
  if (!S.url) return telaConectar();
  if (!S.pin) return telaPin();
  if (!S.dados) return telaCarregando();
  const ini = S.dados.config.saldoInicial;
  if (ini === undefined || ini === null || ini === '') return telaSaldoInicial();

  mostrarMolde(true);
  if (S.view === 'lancar' && !S.form) S.form = novoForm();
  const views = { painel, fluxo, lancar, analise, economias, dizimos, receber: telaReceber,
    orcamento: telaOrcamento, compromissos: telaCompromissos, cartoes: telaCartoes };
  const tela = views[S.view] ? S.view : 'painel', main = $('#tela');
  main.dataset.tela = tela;
  main.innerHTML = (views[S.view] || painel)();
  // Entrada suave só ao trocar de tela (as atualizações automáticas não repetem a animação)
  if (main.dataset.anim !== tela) { main.dataset.anim = tela; main.classList.remove('anima'); void main.offsetWidth; main.classList.add('anima'); }
  $$('#nav [data-view]').forEach(b => b.classList.toggle('ativo', b.dataset.view === S.view));
  atualizarSync();
  garantirVolta();
}

/* Botão voltar do celular: fecha a janela aberta, depois volta para a tela anterior,
   depois para o Início, e só no Início sai do app. Fora do Início fica sempre uma
   entrada extra no histórico do navegador, para o voltar cair dentro do app. */
let voltaProgramada = false;
function telaDeVolta() {
  if (S.view === 'lancar' && S.form && S.form.id) return 'fluxo';
  if (!ABAS.includes(S.view) && S.origem && S.origem !== S.view) return S.origem;
  return 'painel';
}
function garantirVolta() {
  if (voltaProgramada) return;
  const st = history.state || {};
  if (st.folha) return;
  if (S.view !== 'painel' && !st.tela) history.pushState({ tela: true }, '');
  else if (S.view === 'painel' && st.tela && !folhaAberta()) { voltaProgramada = true; history.back(); }
}
function aoVoltar() {
  if (voltaProgramada) { voltaProgramada = false; garantirVolta(); return; }
  if (folhaAberta()) return fecharFolha(true);
  if (!S.dados || !S.url || !S.pin || S.view === 'painel') return;
  S.view = telaDeVolta();
  S.form = null;
  render();
  window.scrollTo(0, 0);
}

/* Atualiza a tela só se o usuário não estiver digitando ou com uma janela aberta */
function renderSuave() {
  const ativo = document.activeElement;
  const digitando = ativo && /INPUT|TEXTAREA|SELECT/.test(ativo.tagName);
  if (S.dados && S.url && S.pin && (folhaAberta() || S.view === 'lancar' || digitando)) { S.renderPendente = true; atualizarSync(); return; }
  render();
}
function renderSePendente() {
  if (!S.renderPendente) return;
  S.renderPendente = false;
  renderSuave();
}

const ABAS = ['painel', 'fluxo', 'analise', 'orcamento'];
function irPara(view) {
  fecharFolha();
  if (ABAS.includes(S.view) && !ABAS.includes(view)) S.origem = S.view;
  S.view = view;
  S.form = view === 'lancar' ? novoForm() : null;
  render();
  window.scrollTo(0, 0);
  if (view === 'lancar') setTimeout(() => { const i = $('#inValor'); if (i) i.focus(); }, 80);
}

/* ---------- telas de entrada ---------- */
function telaConectar() {
  mostrarMolde(false);
  $('#tela').innerHTML = `
  <div class="boasvindas">
    <img class="logo" src="icon-512.png" alt="">
    <h1>HRM Finance</h1>
    <p>Conecte o app à sua planilha para começar.</p>
    <label class="rotulo-campo" for="inUrl">Link do App da Web (Apps Script)</label>
    <input id="inUrl" class="campo" placeholder="https://script.google.com/macros/s/.../exec"
      value="${esc(S.urlSugerida)}" autocomplete="off" autocapitalize="off" spellcheck="false">
    <label class="rotulo-campo" for="inPin">PIN</label>
    <input id="inPin" class="campo" type="password" inputmode="numeric" maxlength="8" placeholder="Seu PIN" autocomplete="off">
    <button class="btn" data-acao="conectar">Conectar</button>
  </div>`;
}

function telaPin() {
  mostrarMolde(false);
  const n = Math.max(4, S.pinDig.length);
  const pontos = Array.from({ length: n }, (_, i) => `<span class="${i < S.pinDig.length ? 'on' : ''}"></span>`).join('');
  const teclas = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(t => `<button data-acao="tecla" data-t="${t}">${t}</button>`).join('');
  $('#tela').innerHTML = `
  <div class="boasvindas">
    <img class="logo" src="icon-512.png" alt="">
    <h1>Digite seu PIN</h1>
    <p>Para abrir o HRM Finance</p>
    <div class="pin-pontos" id="pontos">${pontos}</div>
    <div class="teclado">
      ${teclas}
      <button class="sem-fundo" data-acao="trocarPlanilha">Sair</button>
      <button data-acao="tecla" data-t="0">0</button>
      <button class="sem-fundo" data-acao="tecla" data-t="<" aria-label="Apagar">apagar</button>
    </div>
    <button class="btn" data-acao="entrarPin">Entrar</button>
  </div>`;
}

function telaCarregando() {
  mostrarMolde(false);
  $('#tela').innerHTML = S.erroCarga ? `
  <div class="boasvindas">
    <img class="logo" src="icon-512.png" alt="">
    <h1>Não consegui carregar</h1>
    <p>${esc(S.erroCarga)}</p>
    <button class="btn" data-acao="tentarDeNovo">Tentar de novo</button>
    <button class="btn secundario" data-acao="trocarPlanilha">Trocar planilha</button>
  </div>` : `
  <div class="carregando"><div><div class="girando"></div>Carregando seus dados…</div></div>`;
}

function telaSaldoInicial() {
  mostrarMolde(false);
  $('#tela').innerHTML = `
  <div class="boasvindas">
    <img class="logo" src="icon-512.png" alt="">
    <h1>Quanto você tem hoje?</h1>
    <p>Informe o valor disponível agora para usar (conta e dinheiro em mãos). Não inclua o que está guardado em cofrinhos: eles você cria depois, em Cofrinhos, na tela inicial.</p>
    <div class="valor-entrada"><input id="inIni" data-dinheiro inputmode="numeric" placeholder="R$ 0,00" autocomplete="off"></div>
    <button class="btn" data-acao="saldoInicialOk">Começar</button>
    <button class="btn secundario" data-acao="saldoInicialZero">Começar do zero</button>
  </div>`;
}

/* ---------- componentes ---------- */
function mesNav() {
  const atual = S.mes >= chaveMes();
  return `
  <div class="mes-nav">
    <button data-acao="mes" data-delta="-1" aria-label="Mês anterior">${icone.esq}</button>
    <strong>${esc(maiuscula(nomeMes(S.mes)))}</strong>
    <button data-acao="mes" data-delta="1" aria-label="Próximo mês" ${atual ? 'disabled' : ''}>${icone.dir}</button>
  </div>`;
}

function itemLanc(l) {
  const cor = corCat(l.tipo, l.categoria);
  const entrada = l.tipo === 'Entrada';
  const t1 = l.descricao ? esc(l.descricao) : esc(l.categoria);
  const volta = l.tipo === 'Entrada' ? 0 : (receberPorLanc(S.dados)[String(l.id)] || 0);
  const pagTxt = ehCredito(l) ? ['Crédito', cartoes().length > 1 ? (cartaoDaCompra(l) || {}).nome : '', nParcelas(l) > 1 ? nParcelas(l) + 'x' : ''].filter(Boolean).join(' ') : l.pagamento;
  const extras = [l.registro ? 'Nº ' + l.registro : '', l.descricao ? l.categoria : '', pagTxt, hora(l.dataHora),
    volta ? fmt(volta) + ' a receber' : ''].filter(Boolean).map(esc).join(' · ');
  return `
  <button class="item" data-acao="verLanc" data-id="${esc(l.id)}">
    <span class="ico" style="background:${cor}26;color:${cor}">${icoCat(l.categoria)}</span>
    <span class="meio">
      <div class="t1">${t1}${l._pendente ? '<span class="tag-pend">enviando</span>' : ''}</div>
      <div class="t2">${extras}</div>
    </span>
    <span class="val num ${entrada ? 'pos' : ''}">${entrada ? '+' : '−'}${fmt(l.valor)}</span>
  </button>`;
}

/* ---------- orçamento ---------- */
function orcamento() {
  try { const o = JSON.parse(S.dados.config.orcamento || '{}'); return o && typeof o === 'object' ? o : {}; } catch { return {}; }
}
const catsOrcaveis = () => categorias('Saída').filter(c => c.nome !== CAT_DIZIMO);
const corBarra = pct => pct > 100 ? 'var(--vermelho)' : pct >= 80 ? 'var(--amarelo)' : 'var(--verde-barra)';
/* Parte do mês já passada (só para o mês atual), para a marca de ritmo */
function ritmoDoMes(mes) {
  if (mes !== chaveMes()) return mes < chaveMes() ? 1 : 0;
  const h = new Date();
  return h.getDate() / new Date(h.getFullYear(), h.getMonth() + 1, 0).getDate();
}
function resumoOrcamento(mes) {
  const lim = orcamento();
  const c = calcular(S.dados, mes);
  const nomes = catsOrcaveis().map(x => x.nome).filter(n => num(lim[n]) > 0);
  const limite = r2(nomes.reduce((s, n) => s + num(lim[n]), 0));
  const gasto = r2(nomes.reduce((s, n) => s + (c.porCat[n] || 0), 0));
  return { lim, nomes, limite, gasto, porCat: c.porCat };
}
function barra(gasto, limite, ritmo) {
  const pct = limite > 0 ? gasto / limite * 100 : 0;
  return `<div class="barra-orc"><div style="width:${Math.min(100, pct).toFixed(1)}%;background:${corBarra(pct)}"></div>
    ${ritmo > 0 && ritmo < 1 ? `<i style="left:${(ritmo * 100).toFixed(1)}%" title="Ritmo do mês"></i>` : ''}</div>`;
}
/* Depois de registrar um gasto: como ficou a categoria no orçamento */
function avisoOrcamento(cat, mes) {
  const lim = num(orcamento()[cat]);
  if (!(lim > 0)) return '';
  const g = calcular(S.dados, mes).porCat[cat] || 0;
  return ` · ${cat}: ${fmt(g)} de ${fmt(lim)} (${Math.round(g / lim * 100)}%)`;
}

/* ---------- compromissos ---------- */
const hojeIso = () => isoLocal().slice(0, 10);
const fimDoMes = () => { const h = new Date(); return isoLocal(new Date(h.getFullYear(), h.getMonth() + 1, 0)).slice(0, 10); };
function proximoVencimento(venc, dia) {
  const [a, m, dd] = String(venc).slice(0, 10).split('-').map(Number);
  const d = +dia || dd;
  const ultimo = new Date(a, m + 1, 0).getDate();
  return isoLocal(new Date(a, m, Math.min(d, ultimo))).slice(0, 10);
}
function compromissoPago(c, p) {
  return c.repete === 'Mensal'
    ? { ...c, vencimento: proximoVencimento(c.vencimento, c.dia), pagoEm: p.dataHora, lancamentoId: p.lancamentoId, _pendente: true }
    : { ...c, status: 'Pago', pagoEm: p.dataHora, lancamentoId: p.lancamentoId, _pendente: true };
}
const diasAte = iso => Math.round((new Date(iso + 'T12:00:00') - new Date(hojeIso() + 'T12:00:00')) / 864e5);
function quandoVence(iso) {
  const n = diasAte(iso);
  if (n < 0) return n === -1 ? 'venceu ontem' : `venceu há ${-n} dias`;
  if (n === 0) return 'vence hoje';
  if (n === 1) return 'vence amanhã';
  return n <= 7 ? `vence em ${n} dias` : 'vence em ' + dataCurta(iso + 'T12:00:00');
}
const abertos = () => S.dados.compromissos.filter(c => c.status !== 'Pago');

/* ---------- INÍCIO ---------- */
function painel() {
  const d = S.dados;
  const mes = chaveMes();
  const c = calcular(d, mes);
  const recentes = d.lancamentos.slice().sort((a, b) => String(b.dataHora).localeCompare(String(a.dataHora))).slice(0, 3);
  const primeiraVez = !d.lancamentos.length && !d.cofrinhos.length;

  const ab = d.versao >= 4 ? abertos() : [];
  const atrasados = ab.filter(x => diasAte(x.vencimento) < 0).length;
  const noMes = ab.filter(x => x.vencimento <= fimDoMes());
  const totComp = r2(noMes.reduce((s, x) => s + num(x.valor), 0));
  const detComp = d.versao < 4 ? 'atualize a planilha' : atrasados ? `${atrasados} atrasado${atrasados > 1 ? 's' : ''}`
    : noMes.length ? `${noMes.length} até o fim do mês` : ab.length ? `${ab.length} em aberto` : 'nada pendente';
  const nCof = d.cofrinhos.length;
  const recAb = d.receber.filter(r => r.status !== 'Recebido').length;
  const atalho = (cls, acao, ic, nome, valor, det, neg) => `
    <button class="atalho-b ${cls}" data-acao="${acao}">${ic}<span>
      <span class="nome">${nome}</span><span class="valor num">${fmt(valor)}</span><span class="det ${neg ? 'neg' : ''}">${det}</span></span></button>`;

  return `
  ${cabecalho(`${saudacao()}, ${NOME}`, { sobre: 'Início' })}
  <div class="grade-inicio">
  <section class="heroi">
    <div class="rotulo">Na carteira</div>
    <div class="valor-grande num">${fmt(c.carteira)}</div>
    ${(e => {
      if (!e) return `<button class="especie-vazio" data-acao="editarEspecie">+ Informar quanto está em espécie</button>`;
      const banco = r2(Math.max(0, c.carteira - e)), pct = c.carteira > 0 ? Math.min(100, Math.max(0, e / c.carteira * 100)) : 100;
      return `<button class="divisao" data-acao="editarEspecie" aria-label="Alterar valor em espécie">
        <span class="div-barra"><i style="width:${pct.toFixed(1)}%"></i></span>
        <span class="div-itens">
          <span><em class="ponto ouro"></em>Em espécie <b class="num">${fmt(e)}</b></span>
          <span><em class="ponto"></em>No banco <b class="num">${fmt(banco)}</b></span>
        </span></button>`;
    })(num(d.config.especie))}
    <div class="heroi-linha">
      <div><span>Entrou</span><b class="num">${fmt(c.entMes)}</b></div>
      <div><span>Saiu</span><b class="num">${fmt(c.saiMes)}</b></div>
      <div><span>Saldo total</span><b class="num">${fmt(c.total)}</b></div>
    </div>
  </section>

  <div class="atalhos">
    ${atalho('a1', 'abrirCompromissos', icone.compromisso, 'Compromissos', totComp, detComp, atrasados > 0)}
    ${atalho('a2', 'abrirCofrinhos', icone.porco, 'Cofrinhos', c.totalCofres, nCof ? `${nCof} cofrinho${nCof > 1 ? 's' : ''}` : 'criar o primeiro')}
    ${atalho('a3', 'abrirDizimos', icone.igreja, 'Fidelidade', c.reservado, c.reservado > 0 ? 'a enviar' : 'nada a enviar')}
    ${atalho('a4', 'abrirReceber', icone.receber, 'A receber', r2(c.aReceber + c.aReceberAvulso), recAb ? `${recAb} pendente${recAb > 1 ? 's' : ''}` : 'nada pendente')}
    ${(() => {
      // Cartão de crédito: um botão só, com o total das faturas (aberta e fechada) de todos os cartões
      const ks = cartoes(d), is = ks.map(k => infoCartao(d, k));
      const tot = r2(is.reduce((s, i) => s + i.aPagar + i.aberta, 0));
      const prox = is.flatMap(i => [i.aPagar > 0 ? venceEm(i.ultimaFechada, i.k) : null, i.aberta > 0 ? venceEm(i.atual, i.k) : null]).filter(Boolean).sort()[0];
      const det = !ks.length ? 'criar o primeiro' : `${ks.length} cartõ${ks.length > 1 ? 'es' : 'ão'} · ${prox ? 'próxima vence ' + diaMes(prox) : 'nada a pagar'}`;
      return atalho('a5', 'abrirCartoes', icoCat('cartao'), 'Cartão de Crédito', tot, det);
    })()}
  </div>

  ${cardPosso()}

  ${primeiraVez ? `
  <div class="card dica">${icone.dica}<div><b>Primeiros passos</b><br>Toque no <b>+</b> para registrar um gasto ou uma entrada. Seus cofrinhos você cria tocando em <b>Cofrinhos</b>.</div></div>` : ''}

  <div class="ultimos">
  <div class="h2-linha"><h2>Últimos lançamentos</h2>${recentes.length ? '<button class="link-btn" data-view="fluxo">Ver tudo</button>' : ''}</div>
  ${recentes.length ? `<div class="lista grupo">${recentes.map(itemLanc).join('')}</div>` : '<div class="card vazio">Nenhum lançamento ainda.</div>'}
  </div>
  </div>`;
}

/* "Ainda posso gastar": o que sobra dos limites do mês e as duas categorias mais perto de estourar */
function cardPosso() {
  const mes = chaveMes();
  const o = resumoOrcamento(mes);
  if (!o.nomes.length) return `
  <button class="card linha-btn" style="margin-top:14px" data-view="orcamento">
    <div><b>Ainda posso gastar</b><div class="muted pequeno">Defina quanto quer gastar por categoria na aba Orçamentos</div></div>${icone.dir}</button>`;
  const pct = o.gasto / o.limite * 100;
  const resta = r2(o.limite - o.gasto);
  const h = new Date();
  const faltam = new Date(h.getFullYear(), h.getMonth() + 1, 0).getDate() - h.getDate();
  const cats = o.nomes.map(n => ({ n, g: o.porCat[n] || 0, l: num(o.lim[n]) }))
    .map(x => ({ ...x, p: x.g / x.l * 100 })).sort((a, b) => b.p - a.p).slice(0, 2);
  return `
  <div class="card posso">
    <div class="posso-topo">
      <div class="anel" style="background:conic-gradient(${corBarra(pct)} 0 ${Math.min(100, pct).toFixed(1)}%, var(--trilho) 0 100%)"><div><b>${Math.round(pct)}%</b><span>usado</span></div></div>
      <div>
        <div class="muted" style="font-size:13px">Ainda posso gastar</div>
        <div class="v num ${resta < 0 ? 'neg' : ''}">${resta >= 0 ? fmt(resta) : '−' + fmt(-resta)}</div>
        <div class="muted pequeno">${resta >= 0 ? 'até o fim do mês' : 'acima do limite do mês'} · ${faltam ? `faltam ${faltam} dia${faltam > 1 ? 's' : ''}` : 'último dia'}</div>
      </div>
    </div>
    <div class="linha-mini"><span>Mais perto do limite</span><button class="link-btn" data-view="orcamento">Ver todos</button></div>
    ${cats.map(x => {
      const r = r2(x.l - x.g);
      return `
    <div class="posso-cat">
      <div class="l"><span>${esc(x.n)}</span><span class="${x.p > 100 ? 'neg' : x.p >= 80 ? 'alerta-t' : 'muted'}">${r >= 0 ? `restam <b>${fmtSimples(r)}</b>` : `passou <b>${fmtSimples(-r)}</b>`}</span></div>
      <div class="trilho"><div style="width:${Math.min(100, x.p).toFixed(1)}%;background:${corBarra(x.p)}"></div></div>
    </div>`;
    }).join('')}
  </div>`;
}

/* ---------- ORÇAMENTOS ---------- */
function telaOrcamento() {
  const aba = S.abaOrc;
  const seg = `<div class="segmento">
    <button class="${aba === 'gastos' ? 'on' : ''}" data-acao="abaOrc" data-aba="gastos">Gastos</button>
    <button class="${aba === 'entradas' ? 'on' : ''}" data-acao="abaOrc" data-aba="entradas">Entradas</button></div>`;
  return `${cabecalho('Orçamentos')}${mesNav()}${seg}${aba === 'gastos' ? orcGastos() : orcEntradas()}`;
}

function orcGastos() {
  const o = resumoOrcamento(S.mes);
  const ritmo = ritmoDoMes(S.mes);
  const seta = '<svg class="seta" viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>';
  const linha = c => {
    const n = c.nome, lim = num(o.lim[n]), g = r2(o.porCat[n] || 0);
    const p = lim > 0 ? g / lim * 100 : 0;
    const info = lim > 0 ? `${fmtSimples(g)} de ${fmtSimples(lim)}` : g > 0 ? `${fmtSimples(g)} · definir limite` : 'Sem limite · definir';
    const cls = lim > 0 ? (p > 100 ? 'estouro' : p >= 80 ? 'alerta' : '') : 'definir';
    return `
    <button class="orc-item" data-acao="catOrc" data-nome="${esc(n)}">
      <div class="topo-i"><span class="bolinha" style="background:${c.cor}"></span><b>${esc(n)}</b><span class="info ${cls}">${info}</span>${seta}</div>
      ${lim > 0 ? barra(g, lim, ritmo) : ''}
    </button>`;
  };
  const temDizimo = categorias('Saída').some(c => c.nome === CAT_DIZIMO);
  const dz = r2(o.porCat[CAT_DIZIMO] || 0);
  return `
  ${o.nomes.length ? '' : '<p class="nota" style="margin-top:0">Toque numa categoria para definir quanto quer gastar por mês.</p>'}
  <div class="card orc-lista">
    ${catsOrcaveis().map(linha).join('')}
    ${temDizimo ? `
    <div class="orc-item fora"><div class="topo-i"><span class="bolinha" style="background:${corCat('Saída', CAT_DIZIMO)}"></span><span style="flex:1;font-size:14px">${CAT_DIZIMO}</span><span class="pequeno">${dz ? fmt(dz) + ' · ' : ''}fora do orçamento</span></div></div>` : ''}
  </div>
  <button class="btn tracejado" data-acao="novaCat" data-tipo="Saída">+ Nova categoria de gasto</button>
  ${o.nomes.length ? '<p class="nota">O tracinho na barra mostra o ritmo do mês. Os limites valem para todos os meses até você mudar. O que sobra não passa para o mês seguinte. <button class="link-btn" data-acao="editarOrcamento">Editar todos os limites</button></p>' : ''}`;
}

function orcEntradas() {
  const d = S.dados;
  const somaMes = m => {
    const r = {};
    d.lancamentos.forEach(l => { if (l.tipo === 'Entrada' && String(l.dataHora).slice(0, 7) === m) r[l.categoria] = (r[l.categoria] || 0) + num(l.valor); });
    return r;
  };
  const doMes = somaMes(S.mes);
  const seta = '<svg class="seta" viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>';
  return `
  <div class="card orc-lista">
    ${categorias('Entrada').map(c => `
    <button class="orc-item" data-acao="catEnt" data-nome="${esc(c.nome)}">
      <div class="topo-i"><span class="bolinha" style="background:${c.cor}"></span><b>${esc(c.nome)}</b><span class="info">${fmt(doMes[c.nome] || 0)}</span>${seta}</div>
    </button>`).join('') || '<div class="vazio">Nenhuma categoria de entrada.</div>'}
  </div>
  <button class="btn tracejado verde" data-acao="novaCat" data-tipo="Entrada">+ Nova categoria de entrada</button>`;
}

/* Toque numa categoria de gasto: limite do mês e exclusão */
function folhaCatOrc(nome) {
  const lim = num(orcamento()[nome]);
  const g = calcular(S.dados, S.mes).porCat[nome] || 0;
  const mAnt = mudaMes(S.mes, -1);
  const ant = calcular(S.dados, mAnt).porCat[nome] || 0;
  const v = Math.round(lim * 100);
  abrirFolha(`
    <h3><span class="bolinha" style="background:${corCat('Saída', nome)};margin-right:6px"></span>${esc(nome)}</h3>
    <p class="muted pequeno">Em ${esc(nomeMes(S.mes, false))}: <b>${fmt(g)}</b> · em ${esc(nomeMes(mAnt, false))}: ${fmt(ant)}</p>
    <label class="rotulo-campo" for="inLimCat">Limite por mês</label>
    <input id="inLimCat" class="campo" data-dinheiro inputmode="numeric" placeholder="Sem limite" autocomplete="off" data-centavos="${v}" value="${v ? fmt(v / 100) : ''}">
    <p class="muted pequeno">Vale para todos os meses até você mudar. Deixe em branco para não limitar.</p>
    <button class="btn" data-acao="salvarLimCat" data-nome="${esc(nome)}">Salvar limite</button>
    <button class="btn perigo" data-acao="delCat" data-tipo="Saída" data-nome="${esc(nome)}">Excluir categoria</button>
    <button class="btn secundario" data-acao="fecharFolha">Cancelar</button>`, () => $('#inLimCat').focus());
}

function folhaCatEnt(nome) {
  const tot = S.dados.lancamentos.filter(l => l.tipo === 'Entrada' && l.categoria === nome && String(l.dataHora).slice(0, 7) === S.mes)
    .reduce((s, l) => s + num(l.valor), 0);
  abrirFolha(`
    <h3><span class="bolinha" style="background:${corCat('Entrada', nome)};margin-right:6px"></span>${esc(nome)}</h3>
    <p class="muted pequeno">Em ${esc(nomeMes(S.mes, false))}: <b>${fmt(tot)}</b></p>
    <button class="btn perigo" data-acao="delCat" data-tipo="Entrada" data-nome="${esc(nome)}">Excluir categoria</button>
    <button class="btn secundario" data-acao="fecharFolha">Fechar</button>`);
}

function folhaOrcamento() {
  const lim = orcamento();
  const ant = calcular(S.dados, mudaMes(chaveMes(), -1)).porCat;
  abrirFolha(`
    <h3>Limites por mês</h3>
    <p class="muted pequeno">Valem para todos os meses até você mudar. Deixe em branco a categoria que não quer limitar. Dízimos e ofertas ficam fora do orçamento.</p>
    ${catsOrcaveis().map(c => {
      const v = Math.round(num(lim[c.nome]) * 100);
      return `
    <div class="orc-campo">
      <label for="lim-${esc(c.nome)}"><span class="bolinha" style="background:${c.cor}"></span>${esc(c.nome)}
        ${ant[c.nome] ? `<div class="muted pequeno">mês passado: ${fmt(ant[c.nome])}</div>` : ''}</label>
      <input id="lim-${esc(c.nome)}" class="campo" data-limite="${esc(c.nome)}" data-dinheiro inputmode="numeric" autocomplete="off"
        placeholder="Sem limite" data-centavos="${v}" value="${v ? fmt(v / 100) : ''}">
    </div>`;
    }).join('')}
    <button class="btn" data-acao="salvarOrcamento">Salvar limites</button>
    <button class="btn secundario" data-acao="fecharFolha">Cancelar</button>`);
}

/* ---------- FLUXO DE CAIXA ---------- */
/* Tudo o que entra e sai da carteira, em ordem, com o saldo depois de cada movimento */
function eventosCarteira(d) {
  const ev = [];
  const nomeCofre = id => (d.cofrinhos.find(c => String(c.id) === String(id)) || {}).nome || 'cofrinho';
  for (const l of d.lancamentos) ev.push({ quando: String(l.dataHora), tipo: 'lanc', l, v: l.tipo === 'Entrada' ? num(l.valor) : ehCredito(l) ? 0 : -num(l.valor) });
  for (const m of d.movimentos) {
    if (m.tipo === 'Guardar' || m.tipo === 'Resgatar') ev.push({ quando: String(m.dataHora), tipo: 'mov', m, nome: nomeCofre(m.cofrinhoId), v: m.tipo === 'Guardar' ? -num(m.valor) : num(m.valor) });
  }
  for (const r of d.receber) if (r.status === 'Recebido' && !ehAvulso(r)) ev.push({ quando: String(r.atualizadoEm || r.dataHora), tipo: 'rec', r, v: num(r.valor) });
  ev.sort((a, b) => a.quando.localeCompare(b.quando));
  let s = num(d.config.saldoInicial);
  for (const e of ev) { s = r2(s + e.v); e.saldo = s; }
  return ev;
}
/* Saldo da carteira antes de um mês começar */
function saldoAntes(ev, mes, ini) {
  let s = ini;
  for (const e of ev) { if (e.quando.slice(0, 7) >= mes) break; s = e.saldo; }
  return s;
}

const textoEvento = e => normalizar(e.tipo === 'lanc' ? `${e.l.descricao} ${e.l.categoria} ${e.l.registro || ''}`
  : e.tipo === 'mov' ? `${e.nome} cofrinho ${e.m.tipo === 'Guardar' ? 'guardado' : 'resgatado'}` : `${e.r.devedor} recebido`);

function itemEvento(e) {
  if (e.tipo === 'lanc') return itemLanc(e.l);
  if (e.tipo === 'mov') return `
  <button class="item cinza" data-acao="abrirCofrinhos">
    <span class="ico ico-cinza">${icone.porco}</span>
    <span class="meio"><div class="t1">${e.m.tipo === 'Guardar' ? 'Guardado em' : 'Resgatado de'} ${esc(e.nome)}</div><div class="t2">Cofrinho · ${hora(e.quando)}</div></span>
    <span class="val num">${e.v < 0 ? '−' : '+'}${fmt(Math.abs(e.v))}</span></button>`;
  const l = S.dados.lancamentos.find(x => String(x.id) === String(e.r.lancamentoId));
  return `
  <button class="item cinza" data-acao="itemReceber" data-id="${esc(e.r.id)}">
    <span class="ico ico-cinza">${icone.receber}</span>
    <span class="meio"><div class="t1">Recebido ${e.r.devedor === 'Igreja' ? 'da igreja' : 'de ' + esc(e.r.devedor)}</div><div class="t2">${l ? esc(l.descricao || l.categoria) + ' · ' : ''}${hora(e.quando)}</div></span>
    <span class="val num">+${fmt(e.v)}</span></button>`;
}

function listaFluxo() {
  const ev = eventosCarteira(S.dados);
  const doMes = ev.filter(e => e.quando.slice(0, 7) === S.mes);
  const fimDia = {};
  doMes.forEach(e => { fimDia[e.quando.slice(0, 10)] = e.saldo; });
  const f = S.filtro, q = normalizar(S.busca);
  let lista = doMes;
  if (f === 'tipo:Entrada' || f === 'tipo:Saída') lista = lista.filter(e => e.tipo === 'lanc' && e.l.tipo === f.slice(5));
  else if (f === 'cofre') lista = lista.filter(e => e.tipo === 'mov');
  else if (f.startsWith('cat:')) lista = lista.filter(e => e.tipo === 'lanc' && e.l.tipo + '|' + e.l.categoria === f.slice(4));
  if (q) lista = lista.filter(e => textoEvento(e).includes(q));
  lista = lista.slice().reverse();
  if (!lista.length) return `<div class="card vazio" style="margin-top:14px">${q || f !== 'todos' ? 'Nada encontrado com esse filtro.' : 'Nada por aqui neste mês.'}</div>`;
  let html = '', dia = '';
  for (const e of lista) {
    const d = e.quando.slice(0, 10);
    if (d !== dia) {
      if (dia) html += '</div>';
      html += `<div class="dia"><span>${esc(rotuloDia(d))}</span><span>saldo ${fmt(fimDia[d])}</span></div><div class="lista grupo">`;
      dia = d;
    }
    html += itemEvento(e);
  }
  return html + '</div>';
}

function fluxo() {
  const d = S.dados;
  const rec = receberPorLanc(d);
  let ent = 0, sai = 0;
  const doMes = d.lancamentos.filter(l => String(l.dataHora).slice(0, 7) === S.mes);
  doMes.forEach(l => { if (l.tipo === 'Entrada') ent += num(l.valor); else sai += Math.max(gastoLiquido(l, rec), 0); });
  ent = r2(ent); sai = r2(sai);
  const catsDoMes = [...new Set(doMes.map(l => l.tipo + '|' + l.categoria))];
  const temMov = d.movimentos.some(m => (m.tipo === 'Guardar' || m.tipo === 'Resgatar') && String(m.dataHora).slice(0, 7) === S.mes);
  const chip = (val, rotulo, cor) =>
    `<button class="chip pequeno ${S.filtro === val ? 'on' : ''}" data-acao="filtro" data-f="${esc(val)}">${cor ? `<span class="bolinha" style="background:${cor}"></span>` : ''}${esc(rotulo)}</button>`;

  let previsto = '';
  if (S.mes === chaveMes() && d.versao >= 4) {
    const ab = abertos().filter(c => c.vencimento <= fimDoMes()).sort((a, b) => a.vencimento.localeCompare(b.vencimento));
    const tot = r2(ab.reduce((s, c) => s + num(c.valor), 0));
    const cart = calcular(d, S.mes).carteira;
    previsto = `
  <h2>Previsto até o fim do mês</h2>
  <div class="card bancos previsto">
    <div class="banco"><span>Na carteira hoje</span><b class="num">${fmt(cart)}</b></div>
    ${ab.slice(0, 4).map(c => `<div class="banco"><span class="muted">${esc(c.descricao)} · ${quandoVence(c.vencimento)}</span><b class="num ${c.valor ? 'neg' : 'muted'}">${c.valor ? '−' + fmt(c.valor) : '—'}</b></div>`).join('')}
    ${ab.length > 4 ? `<div class="banco muted pequeno"><span>e mais ${ab.length - 4} compromisso${ab.length - 4 > 1 ? 's' : ''}</span></div>` : ''}
    ${!ab.length ? '<div class="banco muted pequeno"><span>Nenhum compromisso até o fim do mês</span></div>' : ''}
    <div class="banco total-linha"><span><b>Depois de pagar tudo</b></span><b class="num ${cart - tot < 0 ? 'neg' : ''}">${fmt(r2(cart - tot))}</b></div>
    <button class="link-btn" data-acao="abrirCompromissos" style="text-align:left;padding-top:4px">Ver compromissos ›</button>
  </div>`;
  }

  return `
  ${cabecalho('Fluxo de caixa')}
  ${mesNav()}
  <div class="grade-fluxo">
  <aside class="lado">
  <div class="card trio">
    <div><span>Entrou</span><b class="num pos">${fmt(ent)}</b></div>
    <div><span>Saiu</span><b class="num">${fmt(sai)}</b></div>
    <div><span>Sobrou</span><b class="num ${ent - sai < 0 ? 'neg' : ''}">${sinal(r2(ent - sai))}</b></div>
  </div>
  ${previsto}
  </aside>
  <div class="principal">
  <h2>Extrato</h2>
  <div class="filtros">
    ${chip('todos', 'Todos')}${chip('tipo:Saída', 'Saídas')}${chip('tipo:Entrada', 'Entradas')}${temMov ? chip('cofre', 'Cofrinhos') : ''}
    ${catsDoMes.map(k => { const [t, n] = k.split('|'); return chip('cat:' + k, n, corCat(t, n)); }).join('')}
  </div>
  <div class="busca">${icone.busca}<input id="inBusca" class="campo" type="search" placeholder="Buscar no mês" value="${esc(S.busca)}" autocomplete="off"></div>
  <div id="fluxoLista">${listaFluxo()}</div>
  </div>
  </div>`;
}

/* ---------- ANÁLISE ---------- */
const PERIODOS = { mes: ['Mês', 1], tri: ['Trimestre', 3], sem: ['Semestre', 6], ano: ['Ano', 12] };
const mesesEntre = (a, b) => { const [ya, ma] = a.split('-').map(Number), [yb, mb] = b.split('-').map(Number); return (yb - ya) * 12 + (mb - ma) + 1; };
function rotuloPeriodo(ini, fim) {
  const curto = k => nomeMes(k, false).slice(0, 3);
  if (ini === fim) return `${maiuscula(nomeMes(ini, false))} de ${ini.slice(0, 4)}`;
  if (ini.slice(5) === '01' && fim.slice(5) === '12' && ini.slice(0, 4) === fim.slice(0, 4)) return ini.slice(0, 4);
  return ini.slice(0, 4) === fim.slice(0, 4) ? `${maiuscula(curto(ini))} a ${curto(fim)} de ${fim.slice(0, 4)}`
    : `${maiuscula(curto(ini))}/${ini.slice(0, 4)} a ${curto(fim)}/${fim.slice(0, 4)}`;
}
function periodo(per, ref) {
  if (per === 'ano') {
    const a = ref.slice(0, 4), atual = a === chaveMes().slice(0, 4);
    return { ini: `${a}-01`, fim: atual ? chaveMes() : `${a}-12`, rotulo: atual ? `${a} até agora` : a };
  }
  const ini = mudaMes(ref, -(PERIODOS[per][1] - 1));
  return { ini, fim: ref, rotulo: rotuloPeriodo(ini, ref) };
}
function periodoComparar(p, per, cmp) {
  const q = cmp === 'ano' || per === 'ano' ? { ini: mudaMes(p.ini, -12), fim: mudaMes(p.fim, -12) }
    : { ini: mudaMes(p.ini, -mesesEntre(p.ini, p.fim)), fim: mudaMes(p.ini, -1) };
  q.rotulo = per === 'mes' && cmp !== 'ano' ? nomeMes(q.ini, false) : rotuloPeriodo(q.ini, q.fim);
  q.frase = /^\d/.test(q.rotulo) ? q.rotulo : q.rotulo.charAt(0).toLowerCase() + q.rotulo.slice(1);
  return q;
}

/* Números de um período (meses "AAAA-MM", inclusive) */
function analisar(d, ini, fim) {
  const rec = receberPorLanc(d);
  const dentro = s => { const k = String(s).slice(0, 7); return k >= ini && k <= fim; };
  let ent = 0, gastei = 0, igreja = 0;
  const porCat = {}, porCatEnt = {}, gastos = [];
  for (const l of d.lancamentos) {
    if (!dentro(l.dataHora)) continue;
    if (l.tipo === 'Entrada') { ent += num(l.valor); porCatEnt[l.categoria] = (porCatEnt[l.categoria] || 0) + num(l.valor); continue; }
    const v = gastoLiquido(l, rec);
    if (v <= 0) continue;
    if (l.categoria === CAT_DIZIMO) { igreja += v; continue; }
    gastei += v; porCat[l.categoria] = (porCat[l.categoria] || 0) + v; gastos.push({ l, v });
  }
  // Conta só os meses em que o app já era usado, até o mês atual
  const primeiro = d.lancamentos.reduce((m, l) => { const k = String(l.dataHora).slice(0, 7); return !m || k < m ? k : m; }, '');
  const iniEf = primeiro && primeiro > ini ? primeiro : ini;
  const fimEf = fim > chaveMes() ? chaveMes() : fim;
  const meses = iniEf <= fimEf ? mesesEntre(iniEf, fimEf) : 1;
  ent = r2(ent); gastei = r2(gastei); igreja = r2(igreja);
  return { ini, fim, ent, gastei, igreja, sobrou: r2(ent - gastei - igreja), porCat, porCatEnt,
    top: gastos.sort((a, b) => b.v - a.v).slice(0, 5), meses, iniEf, cortado: iniEf > ini,
    temDados: d.lancamentos.some(l => dentro(l.dataHora)) };
}
const taxaPoupanca = a => a.ent > 0 ? Math.round(a.sobrou / a.ent * 100) : null;

/* Diferença em R$ (com % só quando ajuda) entre o período e o de comparação */
function variacao(v, a, temDados) {
  if (!temDados) return { t: '—', c: '' };
  if (!a) return { t: 'novo gasto', c: 'neg' };
  if (Math.abs(v - a) < 1) return { t: 'igual', c: '' };
  return v > a ? { t: '+' + fmtSimples(v - a), c: 'neg' } : { t: '−' + fmtSimples(a - v), c: 'pos' };
}
function frasesComparacao(a, b) {
  const dif = (x, y, mais, menos) => Math.abs(x - y) < 1 ? 'o mesmo' : `${fmtSimples(Math.abs(x - y))} ${x > y ? mais : menos}`;
  return `gastou ${dif(a.gastei, b.gastei, 'a mais', 'a menos')} (${fmtSimples(b.gastei)} antes), entrou ${dif(a.ent, b.ent, 'a mais', 'a menos')} e sobrou ${dif(a.sobrou, b.sobrou, 'a mais', 'a menos')}.`;
}

/* Gasto médio dos últimos três meses fechados (ou do mês atual, se ainda não houver) */
function gastoMedio(d) {
  const a = analisar(d, mudaMes(chaveMes(), -3), mudaMes(chaveMes(), -1));
  if (a.temDados && a.gastei > 0) return { v: r2(a.gastei / a.meses), base: 'dos últimos meses' };
  const b = analisar(d, chaveMes(), chaveMes());
  return { v: b.gastei, base: 'deste mês' };
}
function reserva(d) {
  const cofres = calcular(d, chaveMes()).totalCofres;
  const g = gastoMedio(d);
  return { cofres, medio: g.v, base: g.base, meses: g.v > 0 ? cofres / g.v : null };
}
const fixosMensais = d => r2(d.compromissos.filter(c => c.repete === 'Mensal').reduce((s, c) => s + num(c.valor), 0));

function svgRosca(lista, total, tam = 112) {
  const R = 44, C = 2 * Math.PI * R, gap = lista.length > 1 ? 1.6 : 0;
  let acc = 0;
  const segs = lista.map(i => {
    const fat = i.v / total * C, len = Math.max(fat - gap, 0.6);
    const s = `<circle cx="56" cy="56" r="${R}" stroke="${i.cor}" stroke-width="16" stroke-dasharray="${len.toFixed(2)} ${(C - len).toFixed(2)}" stroke-dashoffset="${(-acc).toFixed(2)}" transform="rotate(-90 56 56)"/>`;
    acc += fat;
    return s;
  }).join('');
  return `<svg class="rosca" viewBox="0 0 112 112" style="width:${tam}px;height:${tam}px" aria-hidden="true">
    <circle cx="56" cy="56" r="${R}" style="stroke:var(--trilho)" stroke-width="16"/>${segs}
    <text x="56" y="52" text-anchor="middle" style="fill:var(--suave)" stroke="none" font-size="9" font-weight="600">Gastei</text>
    <text x="56" y="67" text-anchor="middle" style="fill:var(--texto)" stroke="none" font-size="${fmtCurto(total).length > 11 ? 10 : 12}" font-weight="800">${esc(fmtCurto(total))}</text></svg>`;
}
function fatias(porCat) {
  const itens = Object.entries(porCat).map(([nome, v]) => ({ nome, v, cor: corCat('Saída', nome) })).sort((a, b) => b.v - a.v);
  if (itens.length <= 6) return itens;
  return [...itens.slice(0, 5), { nome: 'Outras', v: itens.slice(5).reduce((s, i) => s + i.v, 0), cor: '#8A95A8', outras: itens.slice(5).map(i => i.nome) }];
}

function analise() {
  const d = S.dados;
  const per = S.per, cmp = per === 'ano' ? 'ano' : S.cmp;
  const p = periodo(per, S.refAn);
  const q = periodoComparar(p, per, cmp);
  const a = analisar(d, p.ini, p.fim), b = analisar(d, q.ini, q.fim);
  const passo = PERIODOS[per][1];
  const noFim = mudaMes(S.refAn, passo) > chaveMes() || (per === 'ano' && S.refAn.slice(0, 4) === chaveMes().slice(0, 4));
  const taxa = taxaPoupanca(a);
  const emAndamento = p.fim >= chaveMes();

  // 1 · Resumo
  const cmpTxt = !b.temDados ? `Comparado com ${q.frase}: sem lançamentos nesse período para comparar.`
    : `Comparado com ${q.frase}: ${frasesComparacao(a, b)}${emAndamento ? ' O período atual ainda não terminou.' : ''}`;
  const resumo = `
  <div class="bloco-t">Resumo</div>
  <div class="card">
    <div class="trio">
      <div><span>Entrou</span><b class="num pos">${fmtSimples(a.ent)}</b></div>
      <div><span>Gastei</span><b class="num">${fmtSimples(a.gastei)}</b></div>
      <div><span>Sobrou</span><b class="num ${a.sobrou < 0 ? 'neg' : ''}">${a.sobrou < 0 ? '−' : ''}${fmtSimples(Math.abs(a.sobrou))}</b></div>
    </div>
    ${taxa !== null ? `
    <div class="taxa ${taxa < 0 ? 'ruim' : ''}"><b>${taxa}%</b><span>${taxa < 0 ? 'Gastou mais do que entrou neste período.' : 'do que entrou ficou com você. Acima de 20% já é considerado bom.'}</span></div>` : ''}
    <p class="nota">${a.igreja ? `Dízimos e ofertas (${fmtSimples(a.igreja)}) já estão descontados do que sobrou. ` : ''}${cmpTxt}${a.cortado ? ` O app tem lançamentos desde ${nomeMes(a.iniEf)}; o período conta a partir daí.` : ''}</p>
  </div>`;

  // 2 · Para onde foi o dinheiro
  const lista = fatias(a.porCat);
  const bPorCat = b.porCat;
  const para = `
  <div class="bloco-t">Para onde foi o dinheiro</div>
  <div class="card">
    ${a.gastei > 0 ? `
    <div class="grafico">
      ${svgRosca(lista, a.gastei)}
      <div class="legenda">${lista.map(i => {
        const ant = i.outras ? i.outras.reduce((s, n) => s + (bPorCat[n] || 0), 0) : (bPorCat[i.nome] || 0);
        const va = variacao(i.v, ant, b.temDados);
        return `<div><span class="bolinha" style="background:${i.cor}"></span><span class="nome">${esc(i.nome)}</span>
          <span class="dir"><b class="num">${fmtSimples(i.v)}</b><span>${Math.round(i.v / a.gastei * 100)}% · <b class="${va.c}">${va.t}</b></span></span></div>`;
      }).join('')}</div>
    </div>
    <div class="secao" style="margin-top:16px">Maiores gastos</div>
    ${a.top.map((g, i) => `<div class="top-g"><span class="n">${i + 1}</span><span class="d">${esc(g.l.descricao || g.l.categoria)} <span>· ${esc(g.l.descricao ? g.l.categoria : dataCurta(g.l.dataHora))}</span></span><b class="num">${fmtSimples(g.v)}</b></div>`).join('')}
    ${b.temDados ? `<p class="nota">A variação é em relação a ${esc(q.frase)}. Em vermelho, gastou mais; em verde, gastou menos.</p>` : ''}`
    : '<div class="vazio">Nenhum gasto neste período.</div>'}
  </div>`;

  // 3 · Fixos x variáveis
  const fixos = fixosMensais(d);
  const medioPer = a.gastei / a.meses;
  let fixVar;
  if (!fixos) fixVar = `<div class="card dica" style="margin-top:0">${icone.dica}<div>Marque suas contas fixas (aluguel, luz, internet) como <b>Repete todo mês</b> em <button class="link-btn" data-acao="abrirCompromissos">Compromissos</button> para ver seu <b>custo de vida mínimo</b>.</div></div>`;
  else {
    const vari = Math.max(0, r2(medioPer - fixos));
    const tot = fixos + vari, pf = Math.round(fixos / tot * 100);
    fixVar = `
  <div class="card">
    <div class="divide"><span style="width:${pf}%;background:var(--fixos)"></span><span style="width:${100 - pf}%;background:var(--variaveis)"></span></div>
    <div class="duas">
      <div><span class="r"><i style="background:var(--fixos)"></i>Fixos · ${pf}%</span><b class="num">${fmtSimples(fixos)}/mês</b><span class="s">contas que repetem todo mês</span></div>
      <div><span class="r"><i style="background:var(--variaveis)"></i>Variáveis · ${100 - pf}%</span><b class="num">${fmtSimples(vari)}/mês</b><span class="s">o resto dos gastos, em média</span></div>
    </div>
    <p class="nota">Seu <b>custo de vida mínimo</b> é ${fmtSimples(fixos)} por mês. É nos variáveis que dá para economizar.</p>
  </div>`;
  }

  // 4 · Reserva de emergência
  const rs = reserva(d);
  let res;
  if (rs.meses === null) res = '<div class="card vazio">Ainda não há gastos para calcular.</div>';
  else {
    const m = rs.meses, cor = m < 1 ? 'var(--vermelho)' : m < 3 ? 'var(--amarelo)' : 'var(--verde-barra)';
    const falta = m < 3 ? `Faltam <b>${fmtSimples(r2(rs.medio * 3 - rs.cofres))}</b> para chegar a 3 meses.`
      : m < 6 ? `Já passou de 3 meses. Para chegar ao ideal de 6, faltam <b>${fmtSimples(r2(rs.medio * 6 - rs.cofres))}</b>.` : 'Você já tem mais de 6 meses guardados. Ótimo!';
    res = `
  <div class="card">
    <div style="display:flex;align-items:baseline;gap:8px"><b style="font-size:24px">${m.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} ${m >= 0.95 && m < 1.05 ? 'mês' : 'meses'}</b><span class="muted pequeno">de segurança</span></div>
    <div class="reserva-barra"><div style="width:${Math.min(100, m / 6 * 100).toFixed(1)}%;background:${cor}"></div><i style="left:50%"></i><i style="left:calc(100% - 2px)"></i></div>
    <div class="reserva-escala"><span style="left:0">0</span><span style="left:50%">3 meses</span><span style="left:100%">6 meses</span></div>
    <p class="nota">${fmtSimples(rs.cofres)} nos cofrinhos ÷ ${fmtSimples(rs.medio)} de gasto médio por mês (${rs.base}). ${falta}</p>
  </div>`;
  }

  return `
  ${cabecalho('Análise', { extra: `<button class="btn-pilula" data-acao="pdf" aria-label="Gerar relatório em PDF">${icone.pdf}PDF</button>` })}
  <div class="segmento">${Object.entries(PERIODOS).map(([k, [nome]]) => `<button class="${per === k ? 'on' : ''}" data-acao="per" data-per="${k}">${nome}</button>`).join('')}</div>
  <div class="periodo-linha">
    <div class="mes-nav">
      <button data-acao="refAn" data-delta="-1" aria-label="Período anterior">${icone.esq}</button>
      <strong>${esc(p.rotulo)}</strong>
      <button data-acao="refAn" data-delta="1" aria-label="Próximo período" ${noFim ? 'disabled' : ''}>${icone.dir}</button>
    </div>
  </div>
  <div class="cmp">${per === 'ano' ? '<button class="on">vs ano passado</button>' : `
    <button class="${cmp === 'ant' ? 'on' : ''}" data-acao="cmp" data-cmp="ant">vs anterior</button>
    <button class="${cmp === 'ano' ? 'on' : ''}" data-acao="cmp" data-cmp="ano">vs ano passado</button>`}</div>
  <div class="grade-analise">
  <div>
  ${resumo}
  ${para}
  </div>
  <div>
  <div class="bloco-t">Fixos x variáveis</div>
  ${fixVar}
  <div class="bloco-t">Reserva de emergência</div>
  ${res}
  </div>
  </div>`;
}

/* ---------- RELATÓRIO EM PDF ---------- */
function relatorio() {
  const d = S.dados;
  const per = S.per, cmp = per === 'ano' ? 'ano' : S.cmp;
  const p = periodo(per, S.refAn), q = periodoComparar(p, per, cmp);
  const a = analisar(d, p.ini, p.fim), b = analisar(d, q.ini, q.fim);
  const hoje = calcular(d, chaveMes());
  const agora = new Date();
  const gerado = `${agora.toLocaleDateString('pt-BR')} às ${pad(agora.getHours())}:${pad(agora.getMinutes())}`;
  const rec = receberPorLanc(d);
  const dentro = s => { const k = String(s).slice(0, 7); return k >= p.ini && k <= p.fim; };
  const cls = v => v < -0.004 ? 'rel-neg' : '';
  const cab = titulo => `
    <div class="rel-cab">
      <div class="marca"><img src="icon-192.png" alt="">HRM Finance</div>
      <div class="dir"><b>${titulo}</b>${esc(p.rotulo)} · gerado em ${gerado}</div>
    </div>`;
  const kpi = (r, v, forte) => `<div class="${forte ? 'forte' : ''}"><span>${r}</span><b class="${forte ? '' : cls(v)}">${fmt(v)}</b></div>`;
  const taxa = taxaPoupanca(a), taxaB = taxaPoupanca(b);

  // Página 1: quanto tenho, resumo, comparação e como a carteira mudou
  const ev = eventosCarteira(d);
  const ini = num(d.config.saldoInicial);
  const saldoIni = saldoAntes(ev, p.ini, ini);
  const doPer = ev.filter(e => dentro(e.quando));
  const saldoFim = doPer.length ? doPer[doPer.length - 1].saldo : saldoIni;
  let entradas = 0, sua = 0, igreja = 0, aRec = 0, guard = 0, resg = 0, recebido = 0, noCartao = 0, faturas = 0;
  for (const e of doPer) {
    if (e.tipo === 'lanc') {
      if (e.l.tipo === 'Entrada') entradas += num(e.l.valor);
      else if (ehFatura(e.l)) faturas += num(e.l.valor);
      else {
        if (ehCredito(e.l)) noCartao += num(e.l.valor);
        const liq = gastoLiquido(e.l, rec);
        if (e.l.categoria === CAT_DIZIMO) igreja += liq; else sua += liq;
        aRec += r2(num(e.l.valor) - liq);
      }
    } else if (e.tipo === 'mov') { if (e.v < 0) guard -= e.v; else resg += e.v; }
    else recebido += e.v;
  }
  const linhaRec = (txt, v, sinalTxt) => `<tr><td>${sinalTxt} ${txt}</td><td class="n ${sinalTxt === '−' && v ? 'rel-neg' : ''}">${sinalTxt === '−' && v ? '−' : ''}${fmt(v)}</td></tr>`;
  const cmpLinha = (txt, x, y, pct) => {
    const df = x - y;
    return `<tr><td>${txt}</td><td class="n">${pct ? (x === null ? '—' : x + '%') : fmt(x)}</td><td class="n">${!b.temDados ? '—' : pct ? (y === null ? '—' : y + '%') : fmt(y)}</td>
      <td class="n">${!b.temDados || (pct && (x === null || y === null)) ? '—' : pct ? (df > 0 ? '+' : '') + df + ' p.p.' : (df > 0.004 ? '+' : df < -0.004 ? '−' : '') + fmt(Math.abs(df))}</td></tr>`;
  };
  const fimRotulo = p.fim >= chaveMes() ? 'hoje' : `no fim de ${nomeMes(p.fim)}`;
  const pag1 = `
  <section class="rel-pag">
    ${cab('Relatório financeiro')}
    <h2>Quanto eu tenho hoje</h2>
    <div class="rel-kpis">${kpi('Na carteira', hoje.carteira)}${kpi('Cofrinhos', hoje.totalCofres)}${kpi('A receber', hoje.aReceber)}${kpi('Saldo total', hoje.total, true)}</div>
    ${hoje.reservado > 0 ? `<p class="rel-nota">Fora do saldo total: ${fmt(hoje.reservado)} separado para a igreja (dízimo ${fmt(hoje.dizimoRes)} e oferta ${fmt(hoje.ofertaRes)}), ainda não enviado.</p>` : ''}

    <h2>Resumo do período · ${esc(p.rotulo)}</h2>
    <div class="rel-kpis">${kpi('Entrou', a.ent)}${kpi('Gastei', a.gastei)}${kpi('Dízimos e ofertas', a.igreja)}${kpi('Sobrou', a.sobrou, true)}</div>
    <p class="rel-nota">${taxa !== null ? `Taxa de poupança: <b>${taxa}%</b> do que entrou ficou com você (acima de 20% já é considerado bom). ` : ''}Gastos já descontam o que vai voltar (reembolsos e valores divididos).</p>

    <h3>Comparação com ${esc(q.rotulo)}</h3>
    <table class="rel-tab">
      <thead><tr><th>Item</th><th class="n">${esc(p.rotulo)}</th><th class="n">${esc(q.rotulo)}</th><th class="n">Diferença</th></tr></thead>
      <tbody>${cmpLinha('Entrou', a.ent, b.ent)}${cmpLinha('Gastei', a.gastei, b.gastei)}${cmpLinha('Dízimos e ofertas', a.igreja, b.igreja)}${cmpLinha('Sobrou', a.sobrou, b.sobrou)}${cmpLinha('Taxa de poupança', taxa, taxaB, true)}</tbody>
    </table>
    ${!b.temDados ? '<p class="rel-nota">Sem lançamentos no período de comparação.</p>' : ''}

    <h2>Como a carteira mudou</h2>
    <table class="rel-tab">
      <tbody>
        <tr class="sub"><td>Saldo da carteira no início do período</td><td class="n">${fmt(saldoIni)}</td></tr>
        ${linhaRec('Entradas', r2(entradas), '+')}
        ${linhaRec('Gastos (sua parte)', r2(sua), '−')}
        ${linhaRec('Dízimos e ofertas separados', r2(igreja), '−')}
        ${linhaRec('Pago por você e a receber de volta', r2(aRec), '−')}
        ${linhaRec('Guardado nos cofrinhos', r2(guard), '−')}
        ${linhaRec('Resgatado dos cofrinhos', r2(resg), '+')}
        ${linhaRec('Recebido de volta', r2(recebido), '+')}
        ${noCartao ? linhaRec('Compras no cartão (saem quando paga a fatura)', r2(noCartao), '+') : ''}
        ${faturas ? linhaRec('Faturas do cartão pagas', r2(faturas), '−') : ''}
      </tbody>
      <tfoot><tr><td>= Saldo da carteira ${fimRotulo}</td><td class="n">${fmt(saldoFim)}</td></tr></tfoot>
    </table>
  </section>`;

  // Página 2: análise
  const lim = orcamento();
  const cats = Object.entries(a.porCat).sort((x, y) => y[1] - x[1]);
  const limiteDe = n => num(lim[n]) > 0 ? num(lim[n]) * mesesEntre(a.iniEf, p.fim > chaveMes() ? chaveMes() : p.fim) : 0;
  const fixos = fixosMensais(d);
  const rs = reserva(d);
  const cofres = d.cofrinhos.map(cf => ({ cf, s: r2(hoje.saldoCofre[String(cf.id)] || 0) }));
  const entCats = Object.entries(a.porCatEnt).sort((x, y) => y[1] - x[1]);
  const pag2 = `
  <section class="rel-pag">
    ${cab('Análise')}
    <h2>Gastos por categoria</h2>
    ${cats.length ? `<table class="rel-tab">
      <thead><tr><th>Categoria</th><th class="n">Valor</th><th class="n">% do total</th><th class="n">Limite</th><th class="n">Uso</th><th class="n">vs ${esc(q.rotulo)}</th></tr></thead>
      <tbody>${cats.map(([n, v]) => {
        const l = limiteDe(n), va = variacao(v, b.porCat[n] || 0, b.temDados);
        return `<tr><td><span class="bolinha" style="background:${corCat('Saída', n)};margin-right:6px"></span>${esc(n)}</td><td class="n">${fmt(v)}</td><td class="n">${Math.round(v / a.gastei * 100)}%</td>
          <td class="n">${l ? fmt(l) : '—'}</td><td class="n ${l && v > l ? 'rel-neg' : ''}">${l ? Math.round(v / l * 100) + '%' : '—'}</td><td class="n ${va.c === 'neg' ? 'rel-neg' : va.c === 'pos' ? 'rel-pos' : ''}">${va.t}</td></tr>`;
      }).join('')}</tbody>
      <tfoot><tr><td>Total</td><td class="n">${fmt(a.gastei)}</td><td class="n">100%</td><td></td><td></td><td class="n">${b.temDados ? variacao(a.gastei, b.gastei, true).t : '—'}</td></tr></tfoot>
    </table>
    <p class="rel-nota">Dízimos e ofertas (${fmt(a.igreja)}) ficam fora desta tabela. O limite é o do orçamento mensal multiplicado pelos meses do período.</p>` : '<p class="rel-nota">Nenhum gasto no período.</p>'}

    <h2>Maiores gastos</h2>
    ${a.top.length ? `<table class="rel-tab">
      <thead><tr><th>#</th><th>Data</th><th>Descrição</th><th>Categoria</th><th class="n">Valor</th></tr></thead>
      <tbody>${a.top.map((g, i) => `<tr><td>${i + 1}</td><td>${paraData(g.l.dataHora).toLocaleDateString('pt-BR')}</td><td>${esc(g.l.descricao || '—')}</td><td>${esc(g.l.categoria)}</td><td class="n">${fmt(g.v)}</td></tr>`).join('')}</tbody>
    </table>` : '<p class="rel-nota">Nenhum gasto no período.</p>'}

    <div class="rel-duas">
      <div>
        <h2>Fixos x variáveis</h2>
        ${fixos ? `<table class="rel-tab"><tbody>
          <tr><td>Fixos (contas que repetem todo mês)</td><td class="n">${fmt(fixos)}/mês</td></tr>
          <tr><td>Variáveis (média do período)</td><td class="n">${fmt(Math.max(0, r2(a.gastei / a.meses - fixos)))}/mês</td></tr>
        </tbody></table>
        <p class="rel-nota">Custo de vida mínimo: ${fmt(fixos)} por mês.</p>` : '<p class="rel-nota">Nenhum compromisso marcado como "Repete todo mês".</p>'}
      </div>
      <div>
        <h2>Reserva de emergência</h2>
        ${rs.meses === null ? '<p class="rel-nota">Ainda não há gastos para calcular.</p>' : `<table class="rel-tab"><tbody>
          <tr><td>Nos cofrinhos</td><td class="n">${fmt(rs.cofres)}</td></tr>
          <tr><td>Gasto médio por mês</td><td class="n">${fmt(rs.medio)}</td></tr>
        </tbody><tfoot><tr><td>Meses de segurança</td><td class="n">${rs.meses.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}</td></tr></tfoot></table>
        <p class="rel-nota">O recomendado é ter de 3 a 6 meses de gastos guardados.</p>`}
      </div>
    </div>

    ${entCats.length ? `<h2>Entradas por categoria</h2>
    <table class="rel-tab"><tbody>${entCats.map(([n, v]) => `<tr><td>${esc(n)}</td><td class="n">${fmt(v)}</td><td class="n">${Math.round(v / a.ent * 100)}%</td></tr>`).join('')}</tbody>
      <tfoot><tr><td>Total</td><td class="n">${fmt(a.ent)}</td><td class="n">100%</td></tr></tfoot></table>` : ''}

    ${cofres.length ? `<h2>Cofrinhos</h2>
    <table class="rel-tab">
      <thead><tr><th>Cofrinho</th><th>Banco</th><th class="n">Saldo</th><th class="n">Meta</th><th class="n">Da meta</th></tr></thead>
      <tbody>${cofres.map(({ cf, s }) => `<tr><td>${esc(cf.nome)}</td><td>${esc(cf.banco || '—')}</td><td class="n">${fmt(s)}</td><td class="n">${num(cf.meta) ? fmt(cf.meta) : '—'}</td><td class="n">${num(cf.meta) ? Math.round(s / num(cf.meta) * 100) + '%' : '—'}</td></tr>`).join('')}</tbody>
      <tfoot><tr><td colspan="2">Total</td><td class="n">${fmt(hoje.totalCofres)}</td><td></td><td></td></tr></tfoot>
    </table>` : ''}
  </section>`;

  // Página 3: extrato e pendências
  let extrato = '', dia = '';
  for (const e of doPer) {
    const dd = e.quando.slice(0, 10);
    if (dd !== dia) { extrato += `<tr class="rel-dia"><td colspan="5">${esc(maiuscula(paraData(dd + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })))}</td></tr>`; dia = dd; }
    let desc, cat;
    if (e.tipo === 'lanc') { desc = e.l.descricao || e.l.categoria; cat = e.l.categoria + (e.l.registro ? ' · Nº ' + e.l.registro : ''); }
    else if (e.tipo === 'mov') { desc = (e.m.tipo === 'Guardar' ? 'Guardado em ' : 'Resgatado de ') + e.nome; cat = 'Cofrinho'; }
    else { desc = 'Recebido ' + (e.r.devedor === 'Igreja' ? 'da igreja' : 'de ' + e.r.devedor); cat = 'A receber'; }
    extrato += `<tr class="${e.tipo === 'lanc' ? '' : 'cinza'}"><td>${hora(e.quando)}</td><td>${esc(desc)}</td><td>${esc(cat)}</td>
      <td class="n ${e.v < 0 ? '' : 'rel-pos'}">${e.v < 0 ? '−' : '+'}${fmt(Math.abs(e.v))}</td><td class="n">${fmt(e.saldo)}</td></tr>`;
  }
  const pendRec = d.receber.filter(r => r.status !== 'Recebido');
  const lancDe = id => d.lancamentos.find(l => String(l.id) === String(id));
  const comp = d.versao >= 4 ? abertos().sort((x, y) => x.vencimento.localeCompare(y.vencimento)) : [];
  const pag3 = `
  <section class="rel-pag">
    ${cab('Extrato e pendências')}
    <h2>Extrato da carteira</h2>
    <table class="rel-tab">
      <thead><tr><th>Hora</th><th>Descrição</th><th>Categoria</th><th class="n">Valor</th><th class="n">Saldo</th></tr></thead>
      <tbody><tr class="sub"><td colspan="4">Saldo no início do período</td><td class="n">${fmt(saldoIni)}</td></tr>${extrato || '<tr><td colspan="5">Nenhum movimento no período.</td></tr>'}</tbody>
      <tfoot><tr><td colspan="4">Saldo ${fimRotulo}</td><td class="n">${fmt(saldoFim)}</td></tr></tfoot>
    </table>
    <p class="rel-nota">Em cinza, o que mexe na carteira sem ser gasto ou entrada: dinheiro guardado ou resgatado dos cofrinhos e valores recebidos de volta.</p>

    <h2>Pendências</h2>
    <h3>A receber · ${fmt(r2(hoje.aReceber + hoje.aReceberAvulso))}</h3>
    ${pendRec.length ? `<table class="rel-tab">
      <thead><tr><th>De quem</th><th>Referente a</th><th>Data</th><th>Situação</th><th class="n">Valor</th></tr></thead>
      <tbody>${pendRec.map(r => { const l = lancDe(r.lancamentoId); return `<tr><td>${r.devedor === 'Igreja' ? 'Igreja (reembolso)' : esc(r.devedor)}</td><td>${esc(l ? l.descricao || l.categoria : r.obs || 'Valor a receber')}${r.registro ? ' · Nº ' + esc(r.registro) : ''}</td><td>${paraData(r.dataHora).toLocaleDateString('pt-BR')}</td><td>${esc(r.status || 'Pendente')}</td><td class="n">${fmt(r.valor)}</td></tr>`; }).join('')}</tbody>
    </table>` : '<p class="rel-nota">Nada a receber.</p>'}

    <h3>Dízimos e ofertas a enviar · ${fmt(hoje.reservado)}</h3>
    ${hoje.reservado > 0 ? `<table class="rel-tab"><tbody>
      <tr><td>Dízimo</td><td class="n">${fmt(hoje.dizimoRes)}</td></tr><tr><td>Oferta</td><td class="n">${fmt(hoje.ofertaRes)}</td></tr>
    </tbody></table>` : '<p class="rel-nota">Nada separado no momento.</p>'}

    <h3>Próximos compromissos</h3>
    ${comp.length ? `<table class="rel-tab">
      <thead><tr><th>Vencimento</th><th>Descrição</th><th>Categoria</th><th>Repete</th><th class="n">Valor</th></tr></thead>
      <tbody>${comp.map(c => `<tr><td class="${diasAte(c.vencimento) < 0 ? 'rel-neg' : ''}">${paraData(c.vencimento + 'T12:00:00').toLocaleDateString('pt-BR')}${diasAte(c.vencimento) < 0 ? ' (atrasado)' : ''}</td><td>${esc(c.descricao)}</td><td>${esc(c.categoria || '—')}</td><td>${c.repete === 'Mensal' ? 'todo mês' : '—'}</td><td class="n">${c.valor ? fmt(c.valor) : '—'}</td></tr>`).join('')}</tbody>
      <tfoot><tr><td colspan="4">Total</td><td class="n">${fmt(r2(comp.reduce((s, c) => s + num(c.valor), 0)))}</td></tr></tfoot>
    </table>` : '<p class="rel-nota">Nenhum compromisso em aberto.</p>'}
  </section>`;

  return pag1 + pag2 + pag3;
}

function gerarPdf() {
  const el = $('#relatorio');
  el.innerHTML = relatorio();
  const tituloAntes = document.title;
  document.title = `HRM Finance - ${periodo(S.per, S.refAn).rotulo}`;
  const limpar = () => { document.title = tituloAntes; window.removeEventListener('afterprint', limpar); };
  window.addEventListener('afterprint', limpar);
  avisar('Escolha "Salvar como PDF" na janela de impressão.');
  setTimeout(() => window.print(), 300);
}

/* ---------- COMPROMISSOS ---------- */
function telaCompromissos() {
  const d = S.dados;
  if (d.versao < 4) return `
  ${cabecalho('Compromissos', { voltar: S.origem })}
  <div class="card dica">${icone.dica}<div><b>Atualize o código da planilha</b><br>Para usar esta parte, cole o novo <b>apps-script/Codigo.gs</b> no Apps Script e publique uma nova versão (veja "Manutenção" no README).</div></div>`;
  const ab = abertos().sort((a, b) => a.vencimento.localeCompare(b.vencimento));
  const atrasados = ab.filter(c => diasAte(c.vencimento) < 0);
  const semana = ab.filter(c => diasAte(c.vencimento) >= 0 && diasAte(c.vencimento) <= 7);
  const depois = ab.filter(c => diasAte(c.vencimento) > 7);
  const noMes = ab.filter(c => c.vencimento <= fimDoMes());
  const totMes = r2(noMes.reduce((s, c) => s + num(c.valor), 0));
  const carteira = calcular(d, chaveMes()).carteira;
  const pagos = d.compromissos.filter(c => c.pagoEm).sort((a, b) => String(b.pagoEm).localeCompare(String(a.pagoEm))).slice(0, 10);
  const item = c => `
    <button class="item" data-acao="menuCompromisso" data-id="${esc(c.id)}">
      <span class="ico" style="background:${corCat('Saída', c.categoria)}26;color:${corCat('Saída', c.categoria)}">${esc(dataCurta(c.vencimento + 'T12:00:00').slice(0, 2))}</span>
      <span class="meio">
        <div class="t1">${esc(c.descricao)}${c._pendente ? '<span class="tag-pend">enviando</span>' : ''}</div>
        <div class="t2">${[quandoVence(c.vencimento), c.categoria, c.repete === 'Mensal' ? 'todo mês' : ''].filter(Boolean).map(esc).join(' · ')}</div>
      </span>
      <span class="val num ${diasAte(c.vencimento) < 0 ? 'neg' : ''}">${c.valor ? fmt(c.valor) : '—'}</span></button>`;
  const bloco = (titulo, l) => l.length ? `<h2>${titulo}</h2><div class="lista">${l.map(item).join('')}</div>` : '';
  return `
  ${cabecalho('Compromissos', { voltar: S.origem })}
  <section class="heroi">
    <div class="rotulo">A pagar até o fim de ${esc(nomeMes(chaveMes(), false))}</div>
    <div class="valor-grande num">${fmt(totMes)}</div>
    <div class="rodape">
      <div class="mes-saldo"><span>Na carteira</span><b class="num">${fmt(carteira)}</b></div>
      <div class="mes-saldo" style="text-align:right"><span>Depois de pagar</span><b class="num ${carteira - totMes < 0 ? 'neg' : ''}">${fmt(r2(carteira - totMes))}</b></div>
    </div>
  </section>
  <button class="btn" data-acao="novoCompromisso">+ Novo compromisso</button>
  ${bloco('<span class="neg">Atrasados</span>', atrasados)}
  ${bloco('Próximos 7 dias', semana)}
  ${bloco('Mais adiante', depois)}
  ${!ab.length ? '<div class="card vazio" style="margin-top:14px">Nenhum compromisso. Registre contas e pagamentos que você precisa lembrar de fazer.</div>' : ''}
  ${pagos.length ? `<h2>Pagos recentemente</h2><div class="lista">${pagos.map(c => `
    <div class="item"><span class="meio"><div class="t1">${esc(c.descricao)}</div><div class="t2">pago em ${dataCurta(c.pagoEm)}${c.repete === 'Mensal' ? ' · próximo ' + dataCurta(c.vencimento + 'T12:00:00') : ''}</div></span></div>`).join('')}</div>` : ''}`;
}

function folhaCompromisso(id) {
  const c = id ? S.dados.compromissos.find(x => String(x.id) === String(id)) : null;
  const v = c ? Math.round(num(c.valor) * 100) : 0;
  const cat = c ? c.categoria : '';
  abrirFolha(`
    <h3>${c ? 'Editar compromisso' : 'Novo compromisso'}</h3>
    <label class="rotulo-campo" for="inCompDesc">O que é</label>
    <input id="inCompDesc" class="campo" placeholder="Ex.: inscrição do congresso, conta de luz" value="${esc(c ? c.descricao : '')}" autocomplete="off">
    <label class="rotulo-campo" for="inCompValor">Valor <span class="muted">(opcional)</span></label>
    <input id="inCompValor" class="campo" data-dinheiro inputmode="numeric" placeholder="R$ 0,00" autocomplete="off" data-centavos="${v}" value="${v ? fmt(v / 100) : ''}">
    <label class="rotulo-campo" for="inCompData">Vencimento</label>
    <input id="inCompData" class="campo" type="date" value="${c ? c.vencimento : ''}">
    <span class="rotulo-campo">Categoria <span class="muted">(opcional)</span></span>
    <div class="chips" id="compCats">${categorias('Saída').map(x => `<button class="chip pequeno ${cat === x.nome ? 'on' : ''}" data-acao="compCat" data-nome="${esc(x.nome)}"><span class="bolinha" style="background:${x.cor}"></span>${esc(x.nome)}</button>`).join('')}</div>
    <div class="ajuste-item" style="border:0">
      <div><b>Repete todo mês</b><div class="muted pequeno">Depois de pago, volta no mesmo dia do mês seguinte</div></div>
      <button class="interruptor ${c && c.repete === 'Mensal' ? 'on' : ''}" id="compMensal" data-acao="compMensal" aria-label="Repete todo mês"></button>
    </div>
    <button class="btn" data-acao="salvarCompromisso" data-id="${esc(c ? c.id : '')}">${c ? 'Salvar' : 'Criar compromisso'}</button>
    <button class="btn secundario" data-acao="fecharFolha">Cancelar</button>`, () => { if (!c) $('#inCompDesc').focus(); });
}

function folhaMenuCompromisso(id) {
  const c = S.dados.compromissos.find(x => String(x.id) === String(id)); if (!c) return;
  abrirFolha(`
    <h3>${esc(c.descricao)}</h3>
    <p class="muted pequeno" style="margin:0 0 6px">${[c.valor ? fmt(c.valor) : '', quandoVence(c.vencimento), c.repete === 'Mensal' ? 'todo mês' : ''].filter(Boolean).join(' · ')}</p>
    <button class="menu-op" data-acao="pagarCompromisso" data-id="${esc(id)}">${icone.desce} Paguei: registrar a saída</button>
    <button class="menu-op" data-acao="editarCompromisso" data-id="${esc(id)}">${icone.lapis} Editar</button>
    <button class="menu-op perigo" data-acao="excluirCompromisso" data-id="${esc(id)}">${icone.lixo} Excluir</button>
    <button class="btn secundario" data-acao="fecharFolha">Fechar</button>`);
}

/* Cartão e parcelas, quando a forma de pagamento é Crédito */
function caixaCredito(f) {
  if (f.pagamento !== 'Crédito') return '';
  const lista = cartoes();
  if (!lista.length) return `<div class="card dica" style="margin-top:10px">${icoCat('cartao')}<div>Crie seu cartão para lançar no crédito.<br><button class="chip pequeno" style="margin-top:8px" data-acao="novoCartao">Criar cartão</button></div></div>`;
  if (!lista.some(k => mesmoId(k.id, f.cartaoId))) f.cartaoId = lista[0].id;
  const k = acharCartao(f.cartaoId);
  const podeParcelar = S.dados.versao >= 7;
  const opcoes = Array.from({ length: 12 }, (_, i) => i + 1);
  const v = f.centavos / 100;
  const ci = cicloDe(f.dataHora || isoLocal(), k);
  return `
  ${lista.length > 1 ? `<span class="rotulo-campo">Cartão</span>
  <div class="chips">${lista.map(c => `<button class="chip ${mesmoId(c.id, f.cartaoId) ? 'on' : ''}" data-acao="escolherCartao" data-id="${esc(c.id)}">${esc(c.nome)}</button>`).join('')}</div>` : ''}
  ${podeParcelar ? `<span class="rotulo-campo">Parcelas</span>
  <div class="chips parcelas">${opcoes.map(n => `<button class="chip ${f.parcelas === n ? 'on' : ''}" data-acao="parcelas" data-n="${n}">${n === 1 ? 'À vista' : n + 'x'}</button>`).join('')}</div>` : ''}
  <p class="muted pequeno" style="margin:8px 2px 0">${f.parcelas > 1 && v ? `${f.parcelas}x de ${fmt(parcelasDe({ valor: v, parcelas: f.parcelas })[0].v)} · ` : ''}Entra na fatura que vence em ${diaMes(venceEm(ci, k))}. Não sai da carteira agora.</p>`;
}
function atualizarCaixaCredito() { const c = $('#caixaCredito'); if (c && S.form) c.innerHTML = caixaCredito(S.form); }

/* ---------- LANÇAR ---------- */
function novoForm() {
  return { id: null, tipo: 'Saída', centavos: 0, categoria: null, catManual: false,
    pagamento: lsGet('hrm_ultimo_pag', 'Pix'), descricao: '', dataHora: null, parcelas: 1, cartaoId: lsGet('hrm_ultimo_cartao', ''),
    dizimo: null, oferta: null, temSep: false, sepEnviada: false, ofertaCentavos: 0, ofertaManual: false,
    receber: { modo: 'nao', pessoas: [], manual: false, travado: false } };
}

function lancar() {
  const f = S.form;
  const edit = !!f.id;
  const cats = categorias(f.tipo);
  const descricoes = [...new Set(S.dados.lancamentos
    .filter(l => l.tipo === f.tipo && l.descricao)
    .sort((a, b) => String(b.dataHora).localeCompare(String(a.dataHora)))
    .map(l => l.descricao))].slice(0, 60);
  const classeTipo = f.tipo === 'Saída' ? 'saida' : 'entrada';

  return `
  ${cabecalho(edit ? 'Editar lançamento' : 'Novo lançamento', { voltar: edit ? 'fluxo' : S.origem })}
  ${f.receberAvulsoId ? (r => r ? `<div class="card dica" style="margin:0 0 12px">${icone.receber}<div>Recebimento de <b>${esc(r.devedor)}</b>${r.obs ? ' · ' + esc(r.obs) : ''}. Confira a categoria, a data e o dízimo, e registre a entrada.</div></div>` : '')(S.dados.receber.find(x => mesmoId(x.id, f.receberAvulsoId))) : ''}
  <div class="alterna">
    <button class="saida ${f.tipo === 'Saída' ? 'on' : ''}" data-acao="tipo" data-tipo="Saída">Saída</button>
    <button class="entrada ${f.tipo === 'Entrada' ? 'on' : ''}" data-acao="tipo" data-tipo="Entrada">Entrada</button>
  </div>

  <div class="valor-entrada">
    <label for="inValor">Valor</label>
    <input id="inValor" class="${classeTipo}" data-dinheiro data-campo="centavos" data-centavos="${f.centavos}"
      inputmode="numeric" autocomplete="off" placeholder="R$ 0,00" value="${f.centavos ? fmt(f.centavos / 100) : ''}">
  </div>

  <span class="rotulo-campo">Categoria</span>
  <div class="chips">
    ${cats.map(c => `<button class="chip ${f.categoria === c.nome ? 'on' : ''}" data-acao="cat" data-nome="${esc(c.nome)}"><span class="bolinha" style="background:${c.cor}"></span>${esc(c.nome)}</button>`).join('')}
    <button class="chip" data-acao="novaCat" data-tipo="${esc(f.tipo)}">+ Nova</button>
  </div>

  ${f.tipo === 'Saída' ? `
  <span class="rotulo-campo">Forma de pagamento</span>
  <div class="chips">
    ${PAGAMENTOS.map(p => `<button class="chip ${f.pagamento === p ? 'on' : ''}" data-acao="pag" data-nome="${p}">${p}</button>`).join('')}
  </div>
  <div id="caixaCredito">${caixaCredito(f)}</div>` : ''}

  <label class="rotulo-campo" for="inDesc">Descrição <span class="muted">(opcional)</span></label>
  <input id="inDesc" class="campo" data-campo="descricao" list="sugDesc" autocomplete="off"
    placeholder="${f.tipo === 'Saída' ? 'Ex.: mercado, almoço, uber' : 'Ex.: salário de outubro'}" value="${esc(f.descricao)}">
  <datalist id="sugDesc">${descricoes.map(x => `<option value="${esc(x)}">`).join('')}</datalist>

  ${f.tipo === 'Entrada' && S.dados.versao >= 2 ? caixaDizimar(f) : ''}
  ${f.tipo === 'Saída' && S.dados.versao >= 3 ? caixaReceber(f) : ''}

  <label class="rotulo-campo" for="inData">Data e hora</label>
  <input id="inData" type="datetime-local" class="campo" data-campo="dataHora" value="${(f.dataHora || isoLocal()).slice(0, 16)}">

  <button class="btn" data-acao="salvarLanc">${edit ? 'Salvar alterações' : 'Registrar ' + f.tipo.toLowerCase()}</button>
  ${edit ? `
  <button class="btn perigo" data-acao="excluirLanc">Excluir lançamento</button>
  <button class="btn secundario" data-acao="cancelarEdicao">Cancelar</button>` : ''}`;
}

/* Dízimo e oferta ligados? O que o usuário escolheu, senão a última escolha para esta categoria */
function liga(f, parte) {
  if (f[parte] !== null) return f[parte];
  const pref = lsGet('hrm_separar', {})[f.categoria] || {};
  return pref[parte] !== false;
}

/* A oferta sugerida acompanha o dízimo até o usuário digitar outro valor */
const ofertaDe = f => f.ofertaManual ? f.ofertaCentavos / 100 : dizimoDe(f.centavos / 100);

function caixaDizimar(f) {
  if (f.sepEnviada) return `
  <div class="card dizimar"><div class="linha"><div><b>Dízimo e oferta</b><div class="muted pequeno">Os desta entrada já foram enviados à igreja.</div></div></div></div>`;
  const dz = liga(f, 'dizimo'), of = liga(f, 'oferta');
  const ofC = Math.round(ofertaDe(f) * 100);
  return `
  <div class="card dizimar">
    <div class="linha">
      <div><b>Dízimo</b><div class="muted pequeno">10% da entrada</div></div>
      <button class="interruptor ${dz ? 'on' : ''}" data-acao="alternarSep" data-parte="dizimo" aria-label="Dízimo"></button>
    </div>
    ${dz ? `
    <div class="linha valor-sep">
      <span>Valor do dízimo</span>
      <b class="num" id="valDizimo">${fmt(dizimoDe(f.centavos / 100))}</b>
    </div>` : ''}
    <div class="linha separa">
      <div><b>Oferta</b><div class="muted pequeno">Sugestão: igual ao dízimo</div></div>
      <button class="interruptor ${of ? 'on' : ''}" data-acao="alternarSep" data-parte="oferta" aria-label="Oferta"></button>
    </div>
    ${of ? `
    <div class="linha valor-sep">
      <label for="inOferta">Valor da oferta</label>
      <input id="inOferta" class="campo" data-dinheiro inputmode="numeric" autocomplete="off" placeholder="R$ 0,00"
        data-centavos="${ofC}" value="${ofC ? fmt(ofC / 100) : ''}">
    </div>` : ''}
  </div>`;
}

function atualizarCaixaDizimar() {
  const el = $('.dizimar');
  if (el && S.form) el.outerHTML = caixaDizimar(S.form);
}

/* Valor digitado mudou: atualiza o dízimo e a oferta sugerida */
function atualizarPrevDizimo() {
  const f = S.form;
  if (!f) return;
  const vd = $('#valDizimo');
  if (vd) vd.textContent = fmt(dizimoDe(f.centavos / 100));
  const i = $('#inOferta');
  if (i && !f.ofertaManual && document.activeElement !== i) {
    const c = Math.round(ofertaDe(f) * 100);
    i.dataset.centavos = c; i.value = c ? fmt(c / 100) : '';
  }
}

/* ---------- a receber, no formulário de saída ---------- */
function receberDoForm(l) {
  const rs = S.dados.receber.filter(r => String(r.lancamentoId) === String(l.id));
  const base = { modo: 'nao', pessoas: [], manual: true, travado: rs.some(r => r.status === 'Recebido') };
  if (!rs.length) return { ...base, manual: false };
  if (rs.length === 1 && rs[0].devedor === 'Igreja') return { ...base, modo: 'igreja' };
  return { ...base, modo: 'dividir', pessoas: rs.map(r => ({ nome: r.devedor, centavos: Math.round(num(r.valor) * 100) })) };
}

const devedoresConhecidos = () => [...new Set(S.dados.receber.map(r => r.devedor).filter(n => n && n !== 'Igreja'))];

/* Divide igualmente entre você e as pessoas; a sobra de centavos fica com você */
function dividirIgual(f) {
  const rc = f.receber, n = rc.pessoas.length;
  if (!n || rc.manual) return;
  const parte = Math.floor(f.centavos / (n + 1));
  rc.pessoas.forEach(p => { p.centavos = parte; });
}

function caixaReceber(f) {
  const rc = f.receber;
  if (rc.travado) return `
  <div class="card receber-caixa"><b>Receber de volta</b><div class="muted pequeno">Parte deste valor já foi recebida. Veja em <b>A receber</b>.</div></div>`;
  const ligado = rc.modo !== 'nao';
  const chip = (m, t) => `<button class="chip pequeno ${rc.modo === m ? 'on' : ''}" data-acao="modoReceber" data-modo="${m}">${t}</button>`;
  const totalP = rc.pessoas.reduce((s, p) => s + (p.centavos || 0), 0);
  let corpo = '';
  if (rc.modo === 'igreja') corpo = `
    <p class="muted pequeno" id="txtIgreja">${f.centavos ? `<b>${fmt(f.centavos / 100)}</b> a receber da igreja. Não conta como seu gasto.` : 'O valor todo volta como reembolso da igreja.'}</p>`;
  else if (rc.modo === 'dividir') corpo = `
    <div class="pessoas">
      ${rc.pessoas.map((p, i) => `
      <div class="pessoa">
        <input class="campo" data-rec-nome="${i}" list="sugPessoas" placeholder="Nome" value="${esc(p.nome)}" autocomplete="off">
        <input class="campo valor" data-rec-valor="${i}" data-dinheiro inputmode="numeric" placeholder="R$ 0,00" autocomplete="off"
          data-centavos="${p.centavos || 0}" value="${p.centavos ? fmt(p.centavos / 100) : ''}">
        <button class="x-btn" data-acao="tirarPessoa" data-i="${i}" aria-label="Remover pessoa">${icone.x}</button>
      </div>`).join('')}
    </div>
    <datalist id="sugPessoas">${devedoresConhecidos().map(n => `<option value="${esc(n)}">`).join('')}</datalist>
    <button class="chip pequeno" data-acao="maisPessoa">+ Pessoa</button>
    <p class="muted pequeno" id="txtParte">Sua parte: <b>${fmt((f.centavos - totalP) / 100)}</b> · a receber: <b>${fmt(totalP / 100)}</b></p>`;
  return `
  <div class="card receber-caixa">
    <div class="linha">
      <div><b>Receber de volta</b><div class="muted pequeno">Reembolso da igreja ou valor dividido com outras pessoas</div></div>
      <button class="interruptor ${ligado ? 'on' : ''}" data-acao="ligarReceber" aria-label="Receber de volta"></button>
    </div>
    ${ligado ? `<div class="chips" style="margin-top:10px">${chip('igreja', 'Reembolso')}${chip('dividir', 'Valor dividido')}</div>` : ''}
    ${corpo}
  </div>`;
}

function atualizarCaixaReceber() {
  const el = $('.receber-caixa');
  if (el && S.form) el.outerHTML = caixaReceber(S.form);
}

/* Valor mudou: refaz a divisão e os textos sem redesenhar os campos em uso */
function atualizarTextosReceber() {
  const f = S.form;
  if (!f || f.tipo !== 'Saída') return;
  const rc = f.receber;
  const ti = $('#txtIgreja');
  if (ti && f.centavos) ti.innerHTML = `<b>${fmt(f.centavos / 100)}</b> a receber da igreja. Não conta como seu gasto.`;
  if (rc.modo !== 'dividir') return;
  dividirIgual(f);
  rc.pessoas.forEach((p, i) => {
    const inp = $(`[data-rec-valor="${i}"]`);
    if (inp && document.activeElement !== inp) { inp.dataset.centavos = p.centavos || 0; inp.value = p.centavos ? fmt(p.centavos / 100) : ''; }
  });
  const totalP = rc.pessoas.reduce((s, p) => s + (p.centavos || 0), 0);
  const tp = $('#txtParte');
  if (tp) tp.innerHTML = `Sua parte: <b>${fmt((f.centavos - totalP) / 100)}</b> · a receber: <b>${fmt(totalP / 100)}</b>`;
}

/* Linhas a receber de uma saída, mantendo id e situação das que já existiam */
function montarReceber(f, antes) {
  const rc = f.receber, valor = f.centavos / 100;
  const lista = rc.modo === 'igreja' ? [{ devedor: 'Igreja', valor }]
    : rc.modo === 'dividir' ? rc.pessoas.map(p => ({ devedor: p.nome.trim(), valor: (p.centavos || 0) / 100 })) : [];
  const usados = new Set();
  return lista.map(r => {
    const velho = (antes || []).find(a => a.devedor === r.devedor && !usados.has(a.id));
    if (velho) usados.add(velho.id);
    return { id: velho ? velho.id : uid(), devedor: r.devedor, valor: r2(r.valor), status: velho ? velho.status : 'Pendente' };
  });
}

function marcarChips() {
  $$('[data-acao="cat"]').forEach(b => b.classList.toggle('on', b.dataset.nome === S.form.categoria));
  $$('[data-acao="pag"]').forEach(b => b.classList.toggle('on', b.dataset.nome === S.form.pagamento));
}

function sugerirCategoria(txt) {
  const f = S.form;
  if (!f || f.catManual) return;
  const k = normalizar(txt);
  if (!k) return;
  const anterior = S.dados.lancamentos
    .filter(l => l.tipo === f.tipo && normalizar(l.descricao) === k)
    .sort((a, b) => String(b.dataHora).localeCompare(String(a.dataHora)))[0];
  let cat = anterior ? anterior.categoria : null;
  if (anterior && anterior.pagamento && f.tipo === 'Saída') f.pagamento = anterior.pagamento;
  if (!cat) {
    const nomes = categorias(f.tipo).map(c => c.nome);
    for (const nome of nomes) {
      const lista = PALAVRAS[nome] || [];
      if (lista.some(p => k.split(/\s+/).includes(p) || (p.length > 4 && k.includes(p)))) { cat = nome; break; }
    }
  }
  if (cat && categorias(f.tipo).some(c => c.nome === cat)) {
    const mudou = f.categoria !== cat;
    f.categoria = cat; marcarChips();
    if (mudou && f.tipo === 'Entrada') atualizarCaixaDizimar();
  }
}

/* ---------- ECONOMIAS ---------- */
function folhaCartao(id) {
  const k = id ? acharCartao(id) : null;
  abrirFolha(`
    <h3>${k ? 'Editar cartão' : 'Novo cartão de crédito'}</h3>
    <label class="rotulo-campo" for="inCartaoNome">Nome do cartão</label>
    <input id="inCartaoNome" class="campo" placeholder="Ex.: Nubank, Inter, Itaú" autocomplete="off" value="${k ? esc(k.nome) : ''}">
    <div class="duas-col">
      <div><label class="rotulo-campo" for="inCartaoFecha">Fatura fecha dia</label>
      <input id="inCartaoFecha" class="campo" inputmode="numeric" placeholder="Ex.: 25" value="${k ? k.fechamento : ''}"></div>
      <div><label class="rotulo-campo" for="inCartaoVence">Vence dia</label>
      <input id="inCartaoVence" class="campo" inputmode="numeric" placeholder="Ex.: 5" value="${k ? k.vencimento : ''}"></div>
    </div>
    <label class="rotulo-campo" for="inCartaoLimite">Limite <span class="muted">(opcional)</span></label>
    <div class="valor-entrada"><input id="inCartaoLimite" data-dinheiro inputmode="numeric" placeholder="R$ 0,00" autocomplete="off"
      data-centavos="${k ? Math.round(num(k.limite) * 100) : 0}" value="${k && num(k.limite) ? fmt(num(k.limite)) : ''}"></div>
    <p class="muted pequeno">Compras feitas a partir do dia do fechamento vão para a fatura seguinte.</p>
    <button class="btn" data-acao="salvarCartao" data-id="${k ? esc(k.id) : ''}">${k ? 'Salvar' : 'Criar cartão'}</button>
    ${k ? `<button class="btn secundario" data-acao="excluirCartao" data-id="${esc(k.id)}" style="color:var(--vermelho)">Excluir cartão</button>` : ''}
    <button class="btn secundario" data-acao="fecharFolha">Cancelar</button>`, () => { if (!k) $('#inCartaoNome').focus(); });
}

function folhaPagarFatura(id) {
  const k = acharCartao(id);
  if (!k) return;
  const i = infoCartao(S.dados, k);
  const sugerido = i.aPagar > 0 ? i.aPagar : i.aberta;
  abrirFolha(`
    <h3>Pagar fatura · ${esc(k.nome)}</h3>
    <p class="muted pequeno">${i.aPagar > 0 ? `Fatura fechada: <b>${fmt(i.aPagar)}</b>, vence em ${diaMes(venceEm(i.ultimaFechada, k))}.` : `Fatura aberta: <b>${fmt(i.aberta)}</b>, fecha em ${diaMes(fechaEm(i.atual, k))}.`}
      O valor sai da carteira. Não conta como gasto de novo: as compras já contaram.</p>
    <div class="valor-entrada"><input id="inPagFat" data-dinheiro inputmode="numeric" placeholder="R$ 0,00" autocomplete="off"
      data-centavos="${Math.round(sugerido * 100)}" value="${sugerido ? fmt(sugerido) : ''}"></div>
    <span class="rotulo-campo">Pago com</span>
    <div class="chips">${['Pix', 'Débito', 'Dinheiro'].map((p, n) => `<button class="chip ${n === 0 ? 'on' : ''}" data-acao="pagFat" data-nome="${p}">${p}</button>`).join('')}</div>
    <button class="btn" style="margin-top:18px" data-acao="salvarPagFatura" data-id="${esc(k.id)}">Registrar pagamento</button>
    <button class="btn secundario" data-acao="fecharFolha">Cancelar</button>`);
}

/* Resumo de um cartão (Início e tela do cartão) */
function blocoCartao(k, i, naHome) {
  const usado = i.limite ? Math.min(100, Math.max(0, i.devendo / i.limite * 100)) : 0;
  return `
  <${naHome ? 'button' : 'div'} class="cartao-cc" ${naHome ? `data-acao="abrirCartoes" data-id="${esc(k.id)}"` : ''}>
    <div class="cc-topo"><span class="cc-nome">${icoCat('cartao')}${esc(k.nome)}</span><span class="cc-dias">fecha dia ${k.fechamento} · vence dia ${k.vencimento}</span></div>
    <div class="cc-linhas">
      <div><span>Fatura aberta</span><b class="num">${fmt(i.aberta)}</b><small>vence ${diaMes(venceEm(i.atual, k))}</small></div>
      ${i.aPagar > 0 ? `<div class="cc-fechada"><span>Fatura fechada</span><b class="num">${fmt(i.aPagar)}</b><small>vence ${diaMes(venceEm(i.ultimaFechada, k))}</small></div>` : ''}
    </div>
    ${i.limite ? `<div class="cc-barra"><i style="width:${usado.toFixed(1)}%"></i></div>
    <div class="cc-limite"><span>Disponível <b class="num">${fmt(i.disponivel)}</b></span><span>Limite ${fmt(i.limite)}</span></div>` : ''}
  </${naHome ? 'button' : 'div'}>`;
}

function telaCartoes() {
  const lista = cartoes();
  if (!lista.length) return `
  ${cabecalho('Cartões', { voltar: S.origem })}
  <div class="card vazio">Nenhum cartão ainda. Crie um para lançar compras no crédito, com parcelas, e acompanhar a fatura.</div>
  <button class="btn" style="margin-top:14px" data-acao="novoCartao">+ Novo cartão</button>`;
  const k = acharCartao(S.cartaoVer) || lista[0];
  const i = infoCartao(S.dados, k);
  if (!S.faturaVer) S.faturaVer = i.aPagar > 0 ? i.ultimaFechada : i.atual;
  const ci = S.faturaVer;
  const itens = (i.porCiclo[ci] || []).slice().sort((a, b) => String(b.l.dataHora).localeCompare(String(a.l.dataHora)));
  const tot = i.total(ci), pago = i.pagoDe[ci] || 0;
  const situacao = ci >= i.atual ? (ci === i.atual ? 'Aberta' : 'Futura') : pago >= tot - 0.004 ? 'Paga' : pago > 0 ? 'Paga em parte' : 'Fechada';
  const maiorCiclo = Object.keys(i.porCiclo).sort().pop() || i.atual;
  const menorCiclo = Object.keys(i.porCiclo).sort()[0] || i.atual;
  const linhaItem = x => {
    const cor = corCat('Saída', x.l.categoria);
    return `
    <button class="item" data-acao="verLanc" data-id="${esc(x.l.id)}">
      <span class="ico" style="background:${cor}26;color:${cor}">${icoCat(x.l.categoria)}</span>
      <span class="meio"><div class="t1">${esc(x.l.descricao || x.l.categoria)}${x.l._pendente ? '<span class="tag-pend">enviando</span>' : ''}</div>
      <div class="t2">${esc([dataCurta(x.l.dataHora), x.l.descricao ? x.l.categoria : '', x.n > 1 ? `parcela ${x.i + 1} de ${x.n}` : ''].filter(Boolean).join(' · '))}</div></span>
      <span class="val num">−${fmt(x.v)}</span>
    </button>`;
  };
  return `
  ${cabecalho('Cartões', { voltar: S.origem })}
  ${lista.length > 1 ? `<div class="chips" style="margin-bottom:12px">${lista.map(c => `<button class="chip ${mesmoId(c.id, k.id) ? 'on' : ''}" data-acao="verCartao" data-id="${esc(c.id)}">${esc(c.nome)}</button>`).join('')}</div>` : ''}
  ${blocoCartao(k, i, false)}
  <div class="cc-acoes">
    <button class="btn" data-acao="pagarFatura" data-id="${esc(k.id)}">Pagar fatura</button>
    <button class="btn secundario" data-acao="editarCartao" data-id="${esc(k.id)}">Editar cartão</button>
  </div>
  ${S.dados.versao < 7 ? '<div class="card dica" style="margin-top:12px">' + icone.dica + '<div>Para parcelar compras, atualize o código da planilha (te mando o passo a passo).</div></div>' : ''}

  <div class="mes-nav" style="margin-top:18px">
    <button data-acao="fatura" data-delta="-1" aria-label="Fatura anterior" ${ci <= menorCiclo ? 'disabled' : ''}>${icone.esq}</button>
    <strong>Fatura de ${esc(nomeMes(venceEm(ci, k).slice(0, 7)))}</strong>
    <button data-acao="fatura" data-delta="1" aria-label="Próxima fatura" ${ci >= maiorCiclo && ci >= i.atual ? 'disabled' : ''}>${icone.dir}</button>
  </div>
  <div class="card cc-fatura">
    <div><span class="muted pequeno">${situacao} · fecha ${diaMes(fechaEm(ci, k))} · vence ${diaMes(venceEm(ci, k))}</span><b class="num">${fmt(tot)}</b></div>
    ${pago > 0 && pago < tot - 0.004 ? `<div class="muted pequeno">Pago ${fmt(pago)} · falta ${fmt(r2(tot - pago))}</div>` : ''}
  </div>
  ${itens.length ? `<div class="card lista" style="margin-top:10px;padding:4px 0">${itens.map(linhaItem).join('')}</div>` : '<div class="card vazio" style="margin-top:10px">Nenhuma compra nesta fatura.</div>'}
  <button class="btn secundario" style="margin-top:16px" data-acao="novoCartao">+ Novo cartão</button>`;
}

function economias() {
  const d = S.dados;
  const c = calcular(d, chaveMes());
  const porBanco = {};
  d.cofrinhos.forEach(cf => {
    const b = cf.banco || 'Sem banco';
    porBanco[b] = (porBanco[b] || 0) + (c.saldoCofre[String(cf.id)] || 0);
  });
  const bancos = Object.entries(porBanco).sort((a, b) => b[1] - a[1]);

  return `
  ${cabecalho('Cofrinhos', { voltar: S.origem })}
  <div class="resumo-eco">
    <div class="card"><div class="muted pequeno">Guardado</div><div class="v num">${fmt(c.totalCofres)}</div></div>
    <div class="card"><div class="muted pequeno">Rendeu este mês</div><div class="v num ${c.rendMes < 0 ? 'neg' : 'pos'}">${sinal(c.rendMes)}</div></div>
  </div>

  ${bancos.length ? `
  <h2>Por banco</h2>
  <div class="card bancos">
    ${bancos.map(([b, v]) => `<div class="banco"><span><span class="tag">${esc(b.slice(0, 2).toUpperCase())}</span>${esc(b)}</span><b class="num">${fmt(v)}</b></div>`).join('')}
  </div>` : ''}

  <h2>Dízimos e ofertas</h2>
  <button class="card linha-btn" data-acao="abrirDizimos">
    <div><b>Reservado para a igreja</b><div class="muted pequeno">Fora do saldo total. Toque para ver e enviar.</div></div>
    <b class="num">${fmt(c.reservado)}</b>
  </button>

  <h2>Cofrinhos</h2>
  ${d.cofrinhos.length ? d.cofrinhos.map(cf => cardCofre(cf, c)).join('')
    : `<div class="card vazio">Você ainda não tem cofrinhos.<br>Crie o primeiro para começar a guardar.</div>`}
  <button class="btn" data-acao="novoCofre">+ Novo cofrinho</button>`;
}

function cardCofre(cf, c) {
  const id = String(cf.id);
  const saldo = r2(c.saldoCofre[id] || 0);
  const meta = num(cf.meta);
  const pct = meta > 0 ? Math.min(100, Math.round(saldo / meta * 100)) : 0;
  const rend = r2(c.rendCofreMes[id] || 0);
  return `
  <div class="card cofre">
    <div class="cab-c">
      <div><div class="nome">${esc(cf.nome)}</div><div class="banco-nome">${esc(cf.banco || 'Sem banco')}</div></div>
      <button class="mais-btn" data-acao="menuCofre" data-id="${esc(id)}" aria-label="Opções">${icone.mais}</button>
    </div>
    <div class="saldo num">${fmt(saldo)}</div>
    ${rend ? `<div class="rendeu">${sinal(rend)} de rendimento este mês</div>` : ''}
    ${meta > 0 ? `
    <div class="barra"><div style="width:${pct}%"></div></div>
    <div class="meta-txt"><span>Meta ${fmt(meta)}</span><span>${pct}%${saldo < meta ? ` · faltam ${fmt(meta - saldo)}` : ' · alcançada!'}</span></div>` : ''}
    <div class="acoes-cofre">
      <button data-acao="movCofre" data-tipo="Guardar" data-id="${esc(id)}">Guardar</button>
      <button data-acao="movCofre" data-tipo="Resgatar" data-id="${esc(id)}">Resgatar</button>
      <button data-acao="atualizarCofre" data-id="${esc(id)}">Atualizar saldo</button>
    </div>
  </div>`;
}

const acharCofre = id => S.dados.cofrinhos.find(c => String(c.id) === String(id));

function folhaMov(id, tipo) {
  const cf = acharCofre(id); if (!cf) return;
  const c = calcular(S.dados, chaveMes());
  const saldo = saldoDoCofre(id);
  abrirFolha(`
    <h3>${tipo === 'Guardar' ? 'Guardar em' : 'Resgatar de'} ${esc(cf.nome)}</h3>
    <p class="muted pequeno">${tipo === 'Guardar'
      ? `O valor sai da carteira. Disponível: <b>${fmt(c.carteira)}</b>`
      : `O valor volta para a carteira. No cofrinho: <b>${fmt(saldo)}</b>`}</p>
    <div class="valor-entrada"><input id="inMov" data-dinheiro inputmode="numeric" placeholder="R$ 0,00" autocomplete="off"></div>
    ${tipo === 'Resgatar' && saldo > 0 ? `<div style="text-align:center"><button class="chip pequeno" data-acao="resgatarTudo" data-valor="${saldo}">Resgatar tudo</button></div>` : ''}
    <button class="btn" data-acao="confirmarMov" data-id="${esc(id)}" data-tipo="${tipo}">${tipo}</button>
    <button class="btn secundario" data-acao="fecharFolha">Cancelar</button>`, () => $('#inMov').focus());
}

function folhaAtualizar(id) {
  const cf = acharCofre(id); if (!cf) return;
  const saldo = saldoDoCofre(id);
  abrirFolha(`
    <h3>Atualizar saldo</h3>
    <p class="muted pequeno">Abra o app do ${esc(cf.banco || 'banco')}, veja quanto tem hoje em <b>${esc(cf.nome)}</b> e digite abaixo. A diferença entra como rendimento.</p>
    <div class="valor-entrada">
      <label for="inSaldoNovo">Saldo atual no banco</label>
      <input id="inSaldoNovo" data-dinheiro inputmode="numeric" autocomplete="off" placeholder="R$ 0,00"
        data-centavos="${Math.round(saldo * 100)}" data-anterior="${saldo}" value="${saldo > 0 ? fmt(saldo) : ''}">
    </div>
    <div class="dif" id="dif">No app: ${fmt(saldo)}</div>
    <button class="btn" data-acao="confirmarAtualizar" data-id="${esc(id)}">Atualizar</button>
    <button class="btn secundario" data-acao="fecharFolha">Cancelar</button>`, () => { const i = $('#inSaldoNovo'); i.focus(); i.select(); });
}

function atualizarDif() {
  const i = $('#inSaldoNovo'), el = $('#dif');
  if (!i || !el) return;
  const dif = r2((+i.dataset.centavos || 0) / 100 - num(i.dataset.anterior));
  el.innerHTML = dif === 0 ? 'Sem mudança' : `Rendimento: <b class="${dif > 0 ? 'pos' : 'neg'}">${sinal(dif)}</b>`;
}

function folhaCofre(id) {
  const cf = id ? acharCofre(id) : null;
  const bancos = [...new Set(S.dados.cofrinhos.map(c => c.banco).filter(Boolean))];
  const meta = cf ? num(cf.meta) : 0;
  abrirFolha(`
    <h3>${cf ? 'Editar cofrinho' : 'Novo cofrinho'}</h3>
    <label class="rotulo-campo" for="inNomeCofre">Nome</label>
    <input id="inNomeCofre" class="campo" placeholder="Ex.: Reserva de emergência" value="${esc(cf ? cf.nome : '')}" autocomplete="off">
    <label class="rotulo-campo" for="inBanco">Banco</label>
    <input id="inBanco" class="campo" list="sugBancos" placeholder="Ex.: Nubank, Inter, Caixa" value="${esc(cf ? cf.banco : '')}" autocomplete="off">
    <datalist id="sugBancos">${bancos.map(b => `<option value="${esc(b)}">`).join('')}</datalist>
    ${bancos.length ? `<div class="chips" style="margin-top:8px">${bancos.map(b => `<button class="chip pequeno" data-acao="bancoChip" data-nome="${esc(b)}">${esc(b)}</button>`).join('')}</div>` : ''}
    <label class="rotulo-campo" for="inMeta">Meta <span class="muted">(opcional)</span></label>
    <input id="inMeta" class="campo" data-dinheiro inputmode="numeric" placeholder="R$ 0,00" autocomplete="off"
      data-centavos="${Math.round(meta * 100)}" value="${meta ? fmt(meta) : ''}">
    ${cf ? '' : `
    <label class="rotulo-campo" for="inSaldoCofre">Quanto já tem nele? <span class="muted">(não sai da carteira)</span></label>
    <input id="inSaldoCofre" class="campo" data-dinheiro inputmode="numeric" placeholder="R$ 0,00" autocomplete="off">`}
    <button class="btn" data-acao="salvarCofre" data-id="${esc(cf ? cf.id : '')}">${cf ? 'Salvar' : 'Criar cofrinho'}</button>
    <button class="btn secundario" data-acao="fecharFolha">Cancelar</button>`, () => { if (!cf) $('#inNomeCofre').focus(); });
}

function folhaMenuCofre(id) {
  const cf = acharCofre(id); if (!cf) return;
  abrirFolha(`
    <h3>${esc(cf.nome)}</h3>
    <p class="muted pequeno" style="margin:0 0 6px">${esc(cf.banco || 'Sem banco')}</p>
    <button class="menu-op" data-acao="verMovs" data-id="${esc(id)}">${icone.lista} Ver movimentos</button>
    <button class="menu-op" data-acao="editarCofre" data-id="${esc(id)}">${icone.lapis} Editar nome, banco e meta</button>
    <button class="menu-op perigo" data-acao="excluirCofre" data-id="${esc(id)}">${icone.lixo} Excluir cofrinho</button>`);
}

function folhaMovimentos(id) {
  const cf = acharCofre(id); if (!cf) return;
  const movs = S.dados.movimentos.filter(m => String(m.cofrinhoId) === String(id))
    .sort((a, b) => String(b.dataHora).localeCompare(String(a.dataHora)));
  const rot = { Inicial: 'Saldo inicial', Guardar: 'Guardado', Resgatar: 'Resgatado', Rendimento: 'Rendimento' };
  abrirFolha(`
    <h3>${esc(cf.nome)}</h3>
    <p class="muted pequeno" style="margin:0 0 12px">Saldo: <b>${fmt(saldoDoCofre(id))}</b></p>
    <div class="lista">
    ${movs.length ? movs.map(m => {
      const v = m.tipo === 'Resgatar' ? -num(m.valor) : num(m.valor);
      return `<div class="item">
        <span class="ico" style="background:var(--bg2);color:var(--ic2)">${v >= 0 ? icone.sobe : icone.desce}</span>
        <span class="meio"><div class="t1">${rot[m.tipo] || esc(m.tipo)}</div><div class="t2">${dataCurta(m.dataHora)} · ${hora(m.dataHora)}</div></span>
        <span class="val num ${v >= 0 ? 'pos' : 'neg'}">${sinal(v)}</span></div>`;
    }).join('') : '<div class="vazio">Nenhum movimento ainda.</div>'}
    </div>
    <button class="btn secundario" data-acao="fecharFolha">Fechar</button>`);
}

/* ---------- DÍZIMOS E OFERTAS ---------- */
function dizimos() {
  const d = S.dados;
  const c = calcular(d, chaveMes());
  const acharOrigem = id => d.lancamentos.find(l => String(l.id) === String(id));
  // Agrupa dízimo e oferta pela entrada de origem (mesmo registro)
  const grupos = {};
  for (const l of c.pendIgreja) {
    const g = grupos[l.origemId] || (grupos[l.origemId] = { origemId: l.origemId, dataHora: l.dataHora, dizimo: 0, oferta: 0, idItem: l.id, pendente: false });
    g[l.parte === 'Oferta' ? 'oferta' : 'dizimo'] += num(l.valor);
    g.pendente = g.pendente || !!l._pendente;
    if (l.parte === 'Dízimo') g.idItem = l.id;
  }
  const pend = Object.values(grupos).sort((a, b) => String(b.dataHora).localeCompare(String(a.dataHora)));
  const envios = d.envios.slice().sort((a, b) => String(b.dataHora).localeCompare(String(a.dataHora)));

  if (d.versao < 2) return `
  ${cabecalho('Fidelidade', { voltar: S.origem })}
  <div class="card dica">${icone.dica}<div><b>Atualize o código da planilha</b><br>Para usar esta parte, cole o novo <b>apps-script/Codigo.gs</b> no Apps Script e publique uma nova versão (veja "Manutenção" no README).</div></div>`;

  return `
  ${cabecalho('Fidelidade', { voltar: S.origem })}
  <section class="heroi">
    <div class="rotulo">Total separado</div>
    <div class="valor-grande num">${fmt(c.reservado)}</div>
    <div class="rodape">
      <div class="mes-saldo"><span>Dízimo</span><b class="num">${fmt(c.dizimoRes)}</b></div>
      <div class="mes-saldo" style="text-align:right"><span>Oferta</span><b class="num">${fmt(c.ofertaRes)}</b></div>
    </div>
  </section>
  <p class="muted pequeno" style="margin:10px 2px 0">Esse valor já saiu da carteira e não entra no saldo total.</p>
  ${c.reservado > 0 ? `<button class="btn" data-acao="enviarIgreja">Enviei para a igreja</button>` : ''}
  ${d.versao >= 6 ? `<button class="btn ${c.reservado > 0 ? 'secundario' : ''}" data-acao="novoSepAvulso">+ Lançar dízimo ou oferta</button>` : ''}

  <h2>A enviar</h2>
  <div class="lista">${pend.length ? pend.map(g => {
    const o = acharOrigem(g.origemId);
    const it = c.pendIgreja.find(l => mesmoId(l.id, g.idItem)) || {};
    const nome = o ? (o.descricao || o.categoria) : String(it.descricao || '').replace(/^(Dízimo|Oferta) · /, '') || 'Lançado na Fidelidade';
    const reg = (o || it).registro ? `Nº ${esc((o || it).registro)} · ` : '';
    return `<button class="item" data-acao="verLanc" data-id="${esc(g.idItem)}">
      <span class="ico" style="background:${corCat('Saída', CAT_DIZIMO)}26;color:${corCat('Saída', CAT_DIZIMO)}">${icone.igreja}</span>
      <span class="meio">
        <div class="t1">${esc(nome)}${g.pendente ? '<span class="tag-pend">enviando</span>' : ''}</div>
        <div class="t2">${reg}${dataCurta(g.dataHora)}${o ? ' · entrada de ' + fmt(o.valor) : ' · lançado aqui'}</div>
        <div class="t2">Dízimo ${fmt(g.dizimo)} + oferta ${fmt(g.oferta)}</div>
      </span>
      <span class="val num">${fmt(g.dizimo + g.oferta)}</span></button>`;
  }).join('') : '<div class="card vazio">Nada separado agora. Ao registrar uma entrada, ligue o dízimo ou a oferta, ou lance um valor aqui.</div>'}</div>

  ${envios.length ? `
  <h2>Enviados à igreja</h2>
  <div class="lista">${envios.map(e => `
    <button class="item" data-acao="menuEnvio" data-id="${esc(e.id)}">
      <span class="ico" style="background:var(--verde-fundo);color:var(--verde)">${icone.sobe}</span>
      <span class="meio"><div class="t1">Enviado em ${dataCurta(e.dataHora)}</div><div class="t2">Dízimo ${fmt(e.dizimo)} · oferta ${fmt(e.oferta)}</div></span>
      <span class="val num">${fmt(num(e.dizimo) + num(e.oferta))}</span></button>`).join('')}
  </div>` : ''}`;
}

function folhaEnviar() {
  const c = calcular(S.dados, chaveMes());
  abrirFolha(`
    <h3>Enviar para a igreja</h3>
    <p class="muted pequeno">Confirme depois de fazer a transferência. Tudo o que está separado passa para "Enviados à igreja" e o total separado volta a zero.</p>
    <div class="card bancos">
      <div class="banco"><span>Dízimo</span><b class="num">${fmt(c.dizimoRes)}</b></div>
      <div class="banco"><span>Oferta</span><b class="num">${fmt(c.ofertaRes)}</b></div>
      <div class="banco"><span><b>Total</b></span><b class="num">${fmt(c.reservado)}</b></div>
    </div>
    <button class="btn" data-acao="confirmarEnvio">Confirmar envio</button>
    <button class="btn secundario" data-acao="fecharFolha">Cancelar</button>`);
}

/* Dízimo e oferta lançados direto aqui (ex.: de um rendimento esquecido). Saem da carteira e ficam a enviar. */
function folhaSepAvulso(grupo) {
  const seps = grupo ? S.dados.lancamentos.filter(l => ehSeparacao(l) && mesmoId(l.origemId, grupo)) : [];
  const parte = p => seps.find(l => l.parte === p);
  const cent = p => parte(p) ? Math.round(num(parte(p).valor) * 100) : 0;
  const campoValor = (id, c) => `<input id="${id}" class="campo" data-dinheiro inputmode="numeric" placeholder="R$ 0,00" autocomplete="off" data-centavos="${c}" value="${c ? fmt(c / 100) : ''}">`;
  const desc = seps.length ? String(seps[0].descricao || '').replace(/^(Dízimo|Oferta) · /, '') : '';
  const dia = (seps.length ? String(seps[0].dataHora) : isoLocal()).slice(0, 10);
  abrirFolha(`
    <h3>${seps.length ? 'Editar dízimo e oferta' : 'Lançar dízimo ou oferta'}</h3>
    <p class="muted pequeno" style="margin:0 0 4px">O valor sai da carteira agora e fica em "A enviar", junto com o resto, até você enviar para a igreja.</p>
    ${seps.length ? '' : `<label class="rotulo-campo" for="inSepBase">Calcular pelo valor recebido <span class="muted">(opcional)</span></label>
    <input id="inSepBase" class="campo" data-dinheiro inputmode="numeric" placeholder="Ex.: o rendimento do mês" autocomplete="off">`}
    <div class="linha-dupla">
      <div><label class="rotulo-campo" for="inSepDizimo">Dízimo</label>${campoValor('inSepDizimo', cent('Dízimo'))}</div>
      <div><label class="rotulo-campo" for="inSepOferta">Oferta</label>${campoValor('inSepOferta', cent('Oferta'))}</div>
    </div>
    <label class="rotulo-campo" for="inSepDesc">Referente a <span class="muted">(opcional)</span></label>
    <input id="inSepDesc" class="campo" placeholder="Ex.: rendimento de setembro" value="${esc(desc === 'Lançado na Fidelidade' ? '' : desc)}" autocomplete="off">
    <label class="rotulo-campo" for="inSepData">Data</label>
    <input id="inSepData" class="campo" type="date" value="${esc(dia)}">
    <button class="btn" data-acao="salvarSepAvulso" data-grupo="${esc(grupo || '')}">${seps.length ? 'Salvar' : 'Lançar'}</button>
    ${seps.length ? `<button class="menu-op perigo" data-acao="excluirSepAvulso" data-grupo="${esc(grupo)}">${icone.lixo} Excluir</button>` : ''}
    <button class="btn secundario" data-acao="fecharFolha">Cancelar</button>`, () => { const i = $(seps.length ? '#inSepDizimo' : '#inSepBase'); if (i) i.focus(); });
}

function folhaMenuEnvio(id) {
  const e = S.dados.envios.find(x => String(x.id) === String(id)); if (!e) return;
  abrirFolha(`
    <h3>Enviado em ${dataCurta(e.dataHora)}</h3>
    <p class="muted pequeno">Dízimo ${fmt(e.dizimo)} · oferta ${fmt(e.oferta)}</p>
    <button class="menu-op perigo" data-acao="desfazerEnvio" data-id="${esc(id)}">${icone.lixo} Desfazer envio (os valores voltam a ficar reservados)</button>
    <button class="btn secundario" data-acao="fecharFolha">Fechar</button>`);
}

/* ---------- A RECEBER ---------- */
function telaReceber() {
  const d = S.dados;
  const c = calcular(d, chaveMes());
  const lanc = id => d.lancamentos.find(l => String(l.id) === String(id));
  const abertos = d.receber.filter(r => r.status !== 'Recebido');
  const porDevedor = {};
  abertos.forEach(r => (porDevedor[r.devedor] = porDevedor[r.devedor] || []).push(r));
  const nomes = Object.keys(porDevedor).sort((a, b) => (a === 'Igreja' ? -1 : b === 'Igreja' ? 1 : a.localeCompare(b)));
  const recebidos = d.receber.filter(r => r.status === 'Recebido')
    .sort((a, b) => String(b.atualizadoEm).localeCompare(String(a.atualizadoEm))).slice(0, 20);
  const totIgreja = r2((porDevedor.Igreja || []).reduce((s, r) => s + num(r.valor), 0));
  const totGeral = r2(c.aReceber + c.aReceberAvulso);

  const item = (r, comQuem) => {
    const l = lanc(r.lancamentoId);
    const nome = (comQuem ? (r.devedor === 'Igreja' ? 'Igreja' : r.devedor) + ' · ' : '') + (l ? (l.descricao || l.categoria) : ehAvulso(r) ? (r.obs || 'Valor a receber') : 'Saída');
    if (ehAvulso(r)) {
      const prev = r.previsto && r.status !== 'Recebido' ? String(r.previsto).slice(0, 10) : '';
      const extra = [r.categoria, prev ? 'previsto ' + dataCurta(prev + 'T12:00:00') : dataCurta(r.dataHora)].filter(Boolean).map(esc).join(' · ');
      const tag = r.status === 'Recebido' ? `<span class="tag-st ok">recebido ${dataCurta(r.atualizadoEm || r.dataHora)}</span>`
        : prev && prev < hojeIso() ? '<span class="tag-st">atrasado</span>' : '';
      return `<button class="item" data-acao="itemReceber" data-id="${esc(r.id)}">
      <span class="meio">
        <div class="t1">${esc(nome)}${r._pendente ? '<span class="tag-pend">enviando</span>' : ''}</div>
        <div class="t2">${extra} ${tag}</div>
      </span>
      <span class="val num">${fmt(r.valor)}</span></button>`;
    }
    const igreja = r.devedor === 'Igreja';
    const tag = r.status === 'Recebido' ? `<span class="tag-st ok">recebido ${dataCurta(r.atualizadoEm || r.dataHora)}</span>`
      : igreja ? `<span class="tag-st ${r.status === 'Nota enviada' ? 'env' : ''}">${r.status === 'Nota enviada' ? 'nota enviada' : 'nota pendente'}</span>` : '';
    return `<button class="item" data-acao="itemReceber" data-id="${esc(r.id)}">
      <span class="meio">
        <div class="t1">${esc(nome)}${r._pendente ? '<span class="tag-pend">enviando</span>' : ''}</div>
        <div class="t2">${[r.registro ? 'Nº ' + r.registro : '', dataCurta(r.dataHora), l ? 'pago ' + fmt(l.valor) : ''].filter(Boolean).map(esc).join(' · ')} ${tag}</div>
      </span>
      <span class="val num">${fmt(r.valor)}</span></button>`;
  };

  if (d.versao < 3) return `
  ${cabecalho('A receber', { voltar: S.origem })}
  <div class="card dica">${icone.dica}<div><b>Atualize o código da planilha</b><br>Para usar esta parte, cole o novo <b>apps-script/Codigo.gs</b> no Apps Script e publique uma nova versão (veja "Manutenção" no README).</div></div>`;

  return `
  ${cabecalho('A receber', { voltar: S.origem })}
  <section class="heroi">
    <div class="rotulo">Total a receber</div>
    <div class="valor-grande num">${fmt(totGeral)}</div>
    <div class="rodape">
      <div class="mes-saldo"><span>Reembolsos e divisões</span><b class="num">${fmt(c.aReceber)}</b></div>
      <div class="mes-saldo" style="text-align:right"><span>Outros valores</span><b class="num">${fmt(c.aReceberAvulso)}</b></div>
    </div>
  </section>
  <p class="muted pequeno" style="margin:10px 2px 0">Reembolsos e divisões já saíram da carteira e entram no saldo total; quando receber, voltam para a carteira. Outros valores (como um serviço) só contam quando você recebe, como uma entrada.</p>
  ${d.versao >= 5 ? '<button class="btn tracejado" data-acao="novoReceber">+ Novo valor a receber</button>'
    : `<div class="card dica">${icone.dica}<div>Para cadastrar outros valores a receber, cole o novo <b>apps-script/Codigo.gs</b> no Apps Script e publique uma nova versão.</div></div>`}

  ${nomes.length ? nomes.map(n => {
    const rs = porDevedor[n].sort((a, b) => String(b.dataHora).localeCompare(String(a.dataHora)));
    const tot = r2(rs.reduce((s, r) => s + num(r.valor), 0));
    // "Recebi tudo" vale só para reembolsos e divisões; os outros valores viram entrada um por um
    const deSaidas = rs.filter(r => !ehAvulso(r));
    return `
  <div class="h2-linha"><h2>${n === 'Igreja' ? 'Reembolsos da igreja' : esc(n)} · ${fmt(tot)}</h2>
    ${deSaidas.length > 1 || (deSaidas.length && deSaidas.length === rs.length) ? `<button class="link-btn" data-acao="mudarReceber" data-status="Recebido" data-ids="${esc(deSaidas.map(r => r.id).join(','))}">${deSaidas.length === rs.length ? 'Recebi tudo' : 'Recebi os reembolsos'}</button>` : ''}</div>
  <div class="lista">${rs.map(r => item(r)).join('')}</div>`;
  }).join('') : `<div class="card vazio" style="margin-top:14px">Nada a receber. Cadastre um valor acima, ou ligue "Receber de volta" ao registrar uma saída.</div>`}

  ${recebidos.length ? `
  <h2>Recebidos</h2>
  <div class="lista">${recebidos.map(r => item(r, true)).join('')}</div>` : ''}`;
}

function folhaItemReceber(id) {
  const r = S.dados.receber.find(x => String(x.id) === String(id)); if (!r) return;
  if (ehAvulso(r)) return folhaAvulso(r);
  const l = S.dados.lancamentos.find(x => String(x.id) === String(r.lancamentoId));
  const igreja = r.devedor === 'Igreja';
  const op = (st, txt, cls = '') => `<button class="menu-op ${cls}" data-acao="mudarReceber" data-status="${st}" data-ids="${esc(r.id)}">${txt}</button>`;
  let acoes = '';
  if (r.status === 'Recebido') acoes = op(igreja ? 'Nota enviada' : 'Pendente', `${icone.esq} Desfazer: ainda não recebi`, 'perigo');
  else {
    acoes = op('Recebido', `${icone.sobe} Recebi ${fmt(r.valor)}`);
    if (igreja) acoes += r.status === 'Nota enviada' ? op('Pendente', `${icone.esq} Voltar para nota pendente`) : op('Nota enviada', `${icone.lista} Enviei a nota para a igreja`);
  }
  abrirFolha(`
    <h3>${igreja ? 'Reembolso da igreja' : esc(r.devedor)} · ${fmt(r.valor)}</h3>
    <p class="muted pequeno" style="margin:0 0 6px">${l ? esc(l.descricao || l.categoria) + ' · pago ' + fmt(l.valor) + ' em ' + dataCurta(l.dataHora) : ''}${r.registro ? ' · Nº ' + esc(r.registro) : ''}</p>
    ${acoes}
    ${l ? `<button class="menu-op" data-acao="editarLanc" data-id="${esc(l.id)}">${icone.lapis} Editar a saída</button>` : ''}
    <button class="btn secundario" data-acao="fecharFolha">Fechar</button>`);
}

/* Valor a receber avulso: receber (vira entrada), editar ou excluir */
function folhaAvulso(r) {
  const prev = r.previsto ? String(r.previsto).slice(0, 10) : '';
  const info = [r.obs, r.categoria, prev && r.status !== 'Recebido' ? 'previsto para ' + dataCurta(prev + 'T12:00:00') : '', 'cadastrado em ' + dataCurta(r.dataHora)].filter(Boolean).map(esc).join(' · ');
  abrirFolha(`
    <h3>${esc(r.devedor)} · ${fmt(r.valor)}</h3>
    <p class="muted pequeno" style="margin:0 0 6px">${info}</p>
    ${r.status === 'Recebido' ? `
    <p class="pequeno" style="margin:10px 2px">Recebido em ${dataCurta(r.atualizadoEm || r.dataHora)}. Para desfazer, exclua a entrada: o valor volta a ficar a receber.</p>
    ${r.entradaId ? `<button class="menu-op" data-acao="verLanc" data-id="${esc(r.entradaId)}">${icone.sobe} Ver a entrada</button>` : ''}` : `
    <button class="menu-op" data-acao="receberAvulso" data-id="${esc(r.id)}">${icone.sobe} Recebi: registrar a entrada</button>
    <button class="menu-op" data-acao="editarReceber" data-id="${esc(r.id)}">${icone.lapis} Editar</button>
    <button class="menu-op perigo" data-acao="excluirReceber" data-id="${esc(r.id)}">${icone.lixo} Excluir</button>`}
    <button class="btn secundario" data-acao="fecharFolha">Fechar</button>`);
}

function folhaNovoReceber(id) {
  const r = id ? S.dados.receber.find(x => mesmoId(x.id, id)) : null;
  const v = r ? Math.round(num(r.valor) * 100) : 0;
  const cat = r ? r.categoria : '';
  abrirFolha(`
    <h3>${r ? 'Editar valor a receber' : 'Novo valor a receber'}</h3>
    <p class="muted pequeno" style="margin:0 0 4px">Quando a pessoa pagar, você registra como uma entrada.</p>
    <label class="rotulo-campo" for="inRecQuem">Quem vai pagar</label>
    <input id="inRecQuem" class="campo" list="recPessoas" placeholder="Nome da pessoa ou empresa" value="${esc(r ? r.devedor : '')}" autocomplete="off">
    <datalist id="recPessoas">${devedoresConhecidos().map(n => `<option value="${esc(n)}">`).join('')}</datalist>
    <label class="rotulo-campo" for="inRecValor">Valor</label>
    <input id="inRecValor" class="campo" data-dinheiro inputmode="numeric" placeholder="R$ 0,00" autocomplete="off" data-centavos="${v}" value="${v ? fmt(v / 100) : ''}">
    <label class="rotulo-campo" for="inRecObs">Referente a <span class="muted">(opcional)</span></label>
    <input id="inRecObs" class="campo" placeholder="Ex.: conserto do computador, aula de violão" value="${esc(r ? r.obs : '')}" autocomplete="off">
    <span class="rotulo-campo">Categoria da entrada <span class="muted">(opcional)</span></span>
    <div class="chips" id="recCats">${categorias('Entrada').map(x => `<button class="chip pequeno ${cat === x.nome ? 'on' : ''}" data-acao="recCat" data-nome="${esc(x.nome)}"><span class="bolinha" style="background:${x.cor}"></span>${esc(x.nome)}</button>`).join('')}</div>
    <label class="rotulo-campo" for="inRecPrev">Previsão de pagamento <span class="muted">(opcional)</span></label>
    <input id="inRecPrev" class="campo" type="date" value="${r && r.previsto ? String(r.previsto).slice(0, 10) : ''}">
    <button class="btn" data-acao="salvarReceber" data-id="${esc(r ? r.id : '')}">${r ? 'Salvar' : 'Cadastrar'}</button>
    <button class="btn secundario" data-acao="fecharFolha">Cancelar</button>`, () => { if (!r) $('#inRecQuem').focus(); });
}

/* Toque num lançamento: abre só para ver; editar fica no botão do lápis */
function folhaVerLanc(id) {
  const d = S.dados;
  const l = d.lancamentos.find(x => mesmoId(x.id, id));
  if (!l) return;
  const ent = l.tipo === 'Entrada', sep = ehSeparacao(l);
  const origem = sep ? d.lancamentos.find(x => mesmoId(x.id, l.origemId)) : null;
  const seps = ent ? d.lancamentos.filter(x => ehSeparacao(x) && mesmoId(x.origemId, l.id)) : [];
  const recs = ent ? [] : d.receber.filter(r => mesmoId(r.lancamentoId, l.id));
  const quando = paraData(l.dataHora).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const linha = (rot, val) => `<div class="ver-linha"><span>${rot}</span><b>${val}</b></div>`;
  const cor = corCat(l.tipo, l.categoria);
  const st = r => r.status === 'Recebido' ? '<span class="tag-st ok">recebido</span>' : r.status === 'Nota enviada' ? '<span class="tag-st env">nota enviada</span>' : '<span class="tag-st">pendente</span>';
  abrirFolha(`
    <div class="ver-topo">
      <span class="ver-tipo ${ent ? 'pos' : 'neg'}">${sep ? esc(l.parte || 'Dízimo') : ent ? 'Entrada' : 'Saída'}${l._pendente ? '<span class="tag-pend">enviando</span>' : ''}</span>
      <div class="ver-valor num ${ent ? 'pos' : ''}">${ent ? '+' : '−'}${fmt(l.valor)}</div>
      <div class="ver-desc">${esc(l.descricao || l.categoria)}</div>
    </div>
    <div class="card ver-dados">
      ${linha('Categoria', `<span class="bolinha" style="background:${cor}"></span>${esc(l.categoria)}`)}
      ${l.pagamento ? linha('Forma de pagamento', esc(ehCredito(l) || ehFatura(l) ? [l.pagamento, (cartaoDaCompra(l) || {}).nome].filter(Boolean).join(' · ') : l.pagamento)) : ''}
      ${ehCredito(l) && nParcelas(l) > 1 ? linha('Parcelas', `${nParcelas(l)}x de ${fmt(parcelasDe(l)[0].v)}`) : ''}
      ${linha('Data', `${esc(maiuscula(quando))} · ${hora(l.dataHora)}`)}
      ${l.registro ? linha('Registro', 'Nº ' + esc(l.registro)) : ''}
      ${sep && origem ? linha('Separado da entrada', `${esc(origem.descricao || origem.categoria)} · ${fmt(origem.valor)}`) : ''}
      ${sep && !origem ? linha('Origem', 'Lançado na Fidelidade') : ''}
      ${sep ? linha('Situação', l.envioId ? 'Já enviado à igreja' : 'Reservado, a enviar') : ''}
      ${(r => r ? linha('Veio de', `A receber · ${esc(r.devedor)}`) : '')(ent && d.receber.find(r => mesmoId(r.entradaId, l.id)))}
    </div>
    ${seps.length ? `<div class="secao">Separado para a igreja</div>
    <div class="card ver-dados">${seps.map(x => linha(esc(x.parte), `${fmt(x.valor)}${x.envioId ? ' · enviado' : ''}`)).join('')}</div>` : ''}
    ${recs.length ? `<div class="secao">A receber de volta</div>
    <div class="card ver-dados">${recs.map(r => linha(esc(r.devedor), `${fmt(r.valor)} ${st(r)}`)).join('')}</div>` : ''}
    <button class="btn" data-acao="editarLanc" data-id="${esc(l.id)}">${icone.lapis} Editar</button>
    <button class="btn secundario" data-acao="fecharFolha">Fechar</button>`);
}

/* ---------- MAIS OPÇÕES (menu ☰) ---------- */
function menuHtml() {
  const d = S.dados;
  const item = (titulo, sub, direita) => `
    <div class="ajuste-item"><div><b>${titulo}</b><div class="muted pequeno">${sub}</div></div>${direita}</div>`;
  return `
  <div class="menu-cab"><b>Mais opções</b><button class="btn-redondo" style="border:0;background:none" data-acao="fecharFolha" aria-label="Fechar">${icone.x}</button></div>

  <div class="secao">Aparência</div>
  <div class="card secao-card">
    ${item('Tema escuro', 'Troca as cores do app', `<button class="interruptor ${S.tema === 'escuro' ? 'on' : ''}" data-acao="tema" aria-label="Tema escuro"></button>`)}
  </div>

  <div class="secao">Carteira</div>
  <div class="card secao-card">
    ${item('Saldo inicial', 'O que você tinha ao começar', `<button class="chip pequeno" data-acao="editarSaldoInicial">${fmt(num(d.config.saldoInicial))}</button>`)}
  </div>

  <div class="secao">Cartões de crédito</div>
  <div class="card secao-card">
    ${item('Cartões', cartoes(d).length ? cartoes(d).map(k => esc(k.nome)).join(', ') : 'Crie um cartão para lançar no crédito', `<button class="chip pequeno" data-acao="abrirCartoes">${cartoes(d).length ? 'Ver' : 'Criar'}</button>`)}
  </div>

  <div class="secao">Segurança</div>
  <div class="card secao-card">
    ${item('Pedir PIN ao abrir', 'Se desligado, este aparelho lembra o PIN', `<button class="interruptor ${S.pedirPin ? 'on' : ''}" data-acao="pedirPin" aria-label="Pedir PIN ao abrir"></button>`)}
    ${item('Bloquear agora', 'Pede o PIN para abrir de novo', '<button class="chip pequeno" data-acao="bloquear">Bloquear</button>')}
  </div>

  <div class="secao">Este aparelho</div>
  <div class="card secao-card">
    ${item('Link para o celular', 'Abre o app já ligado à planilha (o PIN continua sendo pedido)', '<button class="chip pequeno" data-acao="copiarLink">Copiar</button>')}
    ${item('Atualizar dados', 'Busca tudo da planilha de novo' + (S.ultimaSync ? ` · última vez às ${horaCurta(S.ultimaSync)}` : ''), '<button class="chip pequeno" data-acao="recarregar">Atualizar</button>')}
    ${item('Desconectar', 'Remove o link e o PIN deste aparelho. Seus dados continuam na planilha.', '<button class="chip pequeno" data-acao="trocarPlanilha" style="color:var(--vermelho)">Sair</button>')}
  </div>
  <p class="muted pequeno" style="text-align:center;margin-top:20px">HRM Finance · versão ${VERSAO_APP}</p>`;
}
function atualizarMenu() {
  const f = $('#folha');
  if (!f.hidden && f.classList.contains('lateral')) f.innerHTML = menuHtml();
}

function folhaCategoria(tipo) {
  const usadas = new Set(S.dados.categorias.map(c => c.cor));
  const corInicial = CORES.find(c => !usadas.has(c)) || CORES[0];
  abrirFolha(`
    <h3>Nova categoria de ${tipo === 'Saída' ? 'saída' : 'entrada'}</h3>
    <label class="rotulo-campo" for="inNomeCat">Nome</label>
    <input id="inNomeCat" class="campo" placeholder="${tipo === 'Saída' ? 'Ex.: Saúde, Educação, Moradia' : 'Ex.: Freelance'}" autocomplete="off">
    <span class="rotulo-campo">Cor</span>
    <div class="cores" id="cores">${CORES.map(c => `<button class="${c === corInicial ? 'on' : ''}" style="background:${c}" data-acao="corCat" data-cor="${c}" aria-label="Cor ${c}"></button>`).join('')}</div>
    <button class="btn" data-acao="salvarCat" data-tipo="${esc(tipo)}">Criar categoria</button>
    <button class="btn secundario" data-acao="fecharFolha">Cancelar</button>`, () => $('#inNomeCat').focus());
}

function folhaEspecie() {
  const v = num(S.dados.config.especie);
  abrirFolha(`
    <h3>Em espécie</h3>
    <p class="muted pequeno">Quanto do valor que está na carteira você tem em dinheiro vivo. Não muda o total, só mostra a divisão.</p>
    <div class="valor-entrada"><input id="inEspecie" data-dinheiro inputmode="numeric" placeholder="R$ 0,00" autocomplete="off"
      data-centavos="${Math.round(v * 100)}" value="${v ? fmt(v) : ''}"></div>
    <button class="btn" data-acao="salvarEspecie">Salvar</button>
    <button class="btn secundario" data-acao="fecharFolha">Cancelar</button>`, () => $('#inEspecie').focus());
}
function folhaSaldoInicial() {
  const v = num(S.dados.config.saldoInicial);
  abrirFolha(`
    <h3>Saldo inicial</h3>
    <p class="muted pequeno">É o valor que você tinha disponível quando começou a usar o app. Mudar este número ajusta o "Na carteira".</p>
    <div class="valor-entrada"><input id="inIniAj" data-dinheiro inputmode="numeric" placeholder="R$ 0,00" autocomplete="off"
      data-centavos="${Math.round(v * 100)}" value="${v ? fmt(v) : ''}"></div>
    <button class="btn" data-acao="salvarSaldoInicial">Salvar</button>
    <button class="btn secundario" data-acao="fecharFolha">Cancelar</button>`, () => $('#inIniAj').focus());
}

/* ---------- ações (cliques) ---------- */
const centavosDe = el => (el && +el.dataset.centavos) || 0;

const ACOES = {
  /* entrada no app */
  async conectar() {
    let url = $('#inUrl').value.trim();
    const pin = $('#inPin').value.trim();
    if (!/^https:\/\/script\.google\.com\//.test(url)) return avisar('Cole o link do App da Web (começa com https://script.google.com/).', true);
    if (!/\/exec$/.test(url)) return avisar('O link deve terminar em /exec.', true);
    if (!pin) return avisar('Digite o seu PIN.', true);
    marcarOcupado(true);
    try {
      const d = await chamar('carregar', {}, pin, url);
      S.url = url; lsSet('hrm_url', url);
      S.pin = pin; guardarPin();
      receber(d);
      S.view = 'painel';
      render();
      avisar('Conectado à planilha!');
    } catch (e) { avisar(e.message, true); }
    finally { marcarOcupado(false); }
  },
  tecla(el) {
    const t = el.dataset.t;
    if (t === '<') S.pinDig = S.pinDig.slice(0, -1);
    else if (S.pinDig.length < 8) S.pinDig += t;
    telaPin();
  },
  async entrarPin() {
    if (!S.pinDig) return avisar('Digite o PIN.', true);
    marcarOcupado(true);
    try {
      const d = await chamar('carregar', {}, S.pinDig);
      S.pin = S.pinDig; S.pinDig = ''; guardarPin();
      receber(d);
      S.status = 'ok';
      render();
      processarFila();
    } catch (e) {
      S.pinDig = '';
      telaPin();
      const p = $('#pontos'); if (p) p.classList.add('treme');
      avisar(e.pin ? 'PIN incorreto.' : e.message, true);
    } finally { marcarOcupado(false); }
  },
  tentarDeNovo() { S.erroCarga = ''; render(); atualizar(); },
  trocarPlanilha() {
    if (S.fila.length && !confirm('Há alterações ainda não enviadas deste aparelho. Sair mesmo assim? Elas serão perdidas.')) return;
    if (!S.fila.length && S.dados && !confirm('Desconectar este aparelho da planilha?')) return;
    esquecerPin();
    S.url = ''; S.base = null; S.dados = null; S.fila = []; S.pinDig = ''; S.erroCarga = '';
    ['hrm_url', 'hrm_dados', 'hrm_fila'].forEach(lsDel);
    fecharFolha();
    render();
  },
  async saldoInicialOk() {
    const v = centavosDe($('#inIni')) / 100;
    if (await executar('setConfig', { chave: 'saldoInicial', valor: v }, 'Tudo pronto!')) { S.view = 'painel'; render(); }
  },
  async saldoInicialZero() {
    if (await executar('setConfig', { chave: 'saldoInicial', valor: 0 }, 'Tudo pronto!')) { S.view = 'painel'; render(); }
  },

  /* navegação */
  mes(el) {
    S.mes = mudaMes(S.mes, +el.dataset.delta);
    if (S.mes > chaveMes()) S.mes = chaveMes();
    if (S.filtro.startsWith('cat:')) S.filtro = 'todos';
    render();
  },
  filtro(el) { S.filtro = el.dataset.f; const l = $('#fluxoLista'); if (l) { l.innerHTML = listaFluxo(); $$('[data-acao="filtro"]').forEach(b => b.classList.toggle('on', b.dataset.f === S.filtro)); } else render(); },
  fecharFolha() { fecharFolha(); },

  /* lançamentos */
  tipo(el) {
    if (S.form.tipo === el.dataset.tipo) return;
    S.form.tipo = el.dataset.tipo; S.form.categoria = null; S.form.catManual = false;
    render();
    sugerirCategoria(S.form.descricao);
  },
  cat(el) { S.form.categoria = el.dataset.nome; S.form.catManual = true; marcarChips(); if (S.form.tipo === 'Entrada') atualizarCaixaDizimar(); },
  pag(el) { S.form.pagamento = el.dataset.nome; marcarChips(); atualizarCaixaCredito(); },
  parcelas(el) { S.form.parcelas = +el.dataset.n; atualizarCaixaCredito(); },
  escolherCartao(el) { S.form.cartaoId = el.dataset.id; atualizarCaixaCredito(); },
  abrirCartoes(el) { if (el && el.dataset && el.dataset.id) S.cartaoVer = el.dataset.id; S.faturaVer = null; irPara('cartoes'); },
  verCartao(el) { S.cartaoVer = el.dataset.id; S.faturaVer = null; render(); },
  fatura(el) { S.faturaVer = mudaMes(S.faturaVer, +el.dataset.delta); render(); },
  novoCartao() { folhaCartao(null); },
  editarCartao(el) { folhaCartao(el.dataset.id); },
  async salvarCartao(el) {
    const id = el.dataset.id || uid();
    const nome = $('#inCartaoNome').value.trim();
    const fech = parseInt($('#inCartaoFecha').value, 10), venc = parseInt($('#inCartaoVence').value, 10);
    if (!nome) return avisar('Dê um nome ao cartão.', true);
    if (!(fech >= 1 && fech <= 31)) return avisar('Informe o dia em que a fatura fecha (1 a 31).', true);
    if (!(venc >= 1 && venc <= 31)) return avisar('Informe o dia do vencimento (1 a 31).', true);
    const k = { id, nome, fechamento: fech, vencimento: venc, limite: centavosDe($('#inCartaoLimite')) / 100 };
    const lista = cartoes().filter(c => !mesmoId(c.id, id));
    const antes = cartoes().findIndex(c => mesmoId(c.id, id));
    lista.splice(antes < 0 ? lista.length : antes, 0, k);
    if (await executar('setConfig', { chave: 'cartoes', valor: JSON.stringify(lista) }, antes < 0 ? `Cartão ${nome} criado` : 'Cartão atualizado')) {
      fecharFolha();
      S.cartaoVer = id; S.faturaVer = null;
      if (S.form && S.view === 'lancar') { S.form.cartaoId = id; render(); } else if (S.view === 'cartoes') render(); else irPara('cartoes');
    }
  },
  async excluirCartao(el) {
    const k = acharCartao(el.dataset.id);
    if (!k) return;
    const usado = S.dados.lancamentos.some(l => (ehCredito(l) || ehFatura(l)) && mesmoId((cartaoDaCompra(l) || {}).id, k.id));
    if (usado) return avisar('Este cartão já tem compras. Para tirá-lo, exclua antes as compras dele.', true);
    if (!confirm(`Excluir o cartão ${k.nome}?`)) return;
    if (await executar('setConfig', { chave: 'cartoes', valor: JSON.stringify(cartoes().filter(c => !mesmoId(c.id, k.id))) }, 'Cartão excluído')) { fecharFolha(); S.cartaoVer = null; render(); }
  },
  pagarFatura(el) { folhaPagarFatura(el.dataset.id); },
  pagFat(el) { $$('#folha [data-acao="pagFat"]').forEach(b => b.classList.toggle('on', b === el)); },
  async salvarPagFatura(el) {
    const k = acharCartao(el.dataset.id);
    const v = centavosDe($('#inPagFat')) / 100;
    if (!k) return;
    if (!v) return avisar('Informe o valor pago.', true);
    const pag = ($('#folha [data-acao="pagFat"].on') || {}).dataset;
    const dados = { id: uid(), dataHora: isoLocal(), tipo: 'Saída', valor: v, categoria: CAT_FATURA, pagamento: pag ? pag.nome : 'Pix',
      descricao: 'Fatura ' + k.nome, cartaoId: k.id };
    enfileirar({ acao: 'addLancamento', dados });
    fecharFolha();
    avisar(`Pagamento de ${fmt(v)} da fatura registrado`);
    render(); processarFila();
  },
  async salvarLanc() {
    const f = S.form;
    if (!f.centavos) { avisar('Informe o valor.', true); const i = $('#inValor'); if (i) i.focus(); return; }
    if (!f.categoria) return avisar('Escolha uma categoria.', true);
    const dados = {
      id: f.id || uid(), dataHora: f.dataHora || isoLocal(), tipo: f.tipo, valor: f.centavos / 100,
      categoria: f.categoria, pagamento: f.tipo === 'Saída' ? f.pagamento : '', descricao: f.descricao.trim()
    };
    if (f.tipo === 'Saída') lsSet('hrm_ultimo_pag', f.pagamento);
    if (f.tipo === 'Saída' && f.pagamento === 'Crédito') {
      if (!cartoes().length) return avisar('Crie seu cartão antes de lançar no crédito.', true);
      dados.cartaoId = acharCartao(f.cartaoId) ? f.cartaoId : cartoes()[0].id;
      dados.parcelas = S.dados.versao >= 7 ? f.parcelas || 1 : 1;
      lsSet('hrm_ultimo_cartao', dados.cartaoId);
    } else if (f.id) { dados.parcelas = ''; dados.cartaoId = ''; }
    const comDizimo = f.tipo === 'Entrada' && S.dados.versao >= 2 && !f.sepEnviada;
    const dizimo = comDizimo && liga(f, 'dizimo'), ofertar = comDizimo && liga(f, 'oferta');
    if (comDizimo) { const pref = lsGet('hrm_separar', {}); pref[f.categoria] = { dizimo, oferta: ofertar }; lsSet('hrm_separar', pref); }
    // Dízimo e oferta montados aqui para o lançamento funcionar mesmo sem internet
    const montarSeps = antes => [['Dízimo', dizimo ? dizimoDe(dados.valor) : 0], ['Oferta', ofertar ? r2(ofertaDe(f)) : 0]]
      .filter(([, v]) => v > 0)
      .map(([parte, v]) => ({ id: ((antes || []).find(x => x.parte === parte) || {}).id || uid(), dataHora: dados.dataHora, tipo: 'Saída',
        valor: v, categoria: CAT_DIZIMO, pagamento: 'Pix', descricao: parte + ' · ' + (dados.descricao || dados.categoria),
        origemId: dados.id, parte }));
    if ((dizimo || ofertar) && !f.id) dados.separacoes = montarSeps();

    const comReceber = f.tipo === 'Saída' && S.dados.versao >= 3 && !f.receber.travado;
    if (comReceber && f.receber.modo === 'escolher') return avisar('Escolha Reembolso ou Valor dividido, ou desligue "Receber de volta".', true);
    if (comReceber && f.receber.modo === 'dividir') {
      const ps = f.receber.pessoas;
      if (!ps.length) return avisar('Adicione quem vai te pagar.', true);
      if (ps.some(p => !p.nome.trim())) return avisar('Digite o nome de cada pessoa.', true);
      if (ps.some(p => !p.centavos)) return avisar('Informe quanto cada pessoa vai te pagar.', true);
      if (ps.reduce((s, p) => s + p.centavos, 0) > f.centavos) return avisar('O valor a receber é maior que o valor pago.', true);
    }
    const recAntes = f.id ? S.dados.receber.filter(r => String(r.lancamentoId) === String(f.id)) : [];
    if (comReceber && f.receber.modo !== 'nao' && !f.id) dados.receber = montarReceber(f);

    if (f.receberAvulsoId && f.tipo !== 'Entrada') return avisar('O recebimento de um valor a receber é uma entrada.', true);
    if (!f.id) {
      if (f.receberAvulsoId) enfileirar({ acao: 'receberAvulso', dados: { id: f.receberAvulsoId, entrada: dados } });
      else enfileirar({ acao: 'addLancamento', dados });
      if (f.compromissoId) enfileirar({ acao: 'pagarCompromisso', dados: { id: f.compromissoId, lancamentoId: dados.id, dataHora: dados.dataHora } });
      avisar(f.tipo === 'Saída' ? `Saída de ${fmt(dados.valor)} registrada${dados.receber ? ` · ${fmt(dados.receber.reduce((s, r) => s + r.valor, 0))} a receber` : ''}${avisoOrcamento(dados.categoria, dados.dataHora.slice(0, 7))}`
        : `Entrada de ${fmt(dados.valor)} registrada${dados.separacoes ? ` · ${fmt(dados.separacoes.reduce((s, x) => s + x.valor, 0))} separado para a igreja` : ''}`);
      S.form = null; S.view = 'painel'; S.mes = dados.dataHora.slice(0, 7);
      render(); window.scrollTo(0, 0);
      processarFila();
      return;
    }
    const pend = S.fila.find(x => x.acao === 'addLancamento' && x.dados.id === f.id);
    if (pend) {
      if (dizimo || ofertar) dados.separacoes = montarSeps(pend.dados.separacoes);
      if (comReceber && f.receber.modo !== 'nao') dados.receber = montarReceber(f, pend.dados.receber);
      pend.dados = dados; salvarFila();
      avisar('Lançamento atualizado');
      S.form = null; S.view = 'fluxo'; render(); processarFila();
      return;
    }
    if (comDizimo || f.temSep) { dados.dizimo = dizimo; dados.oferta = ofertar ? r2(ofertaDe(f)) : 0; }
    if (comReceber || (recAntes.length && !f.receber.travado)) dados.receber = f.tipo === 'Saída' ? montarReceber(f, recAntes) : [];
    if (await executar('editLancamento', dados, 'Lançamento atualizado')) { S.form = null; S.view = 'fluxo'; render(); }
  },
  async excluirLanc() {
    const f = S.form;
    if (!confirm('Excluir este lançamento?')) return;
    if (S.fila.some(x => x.acao === 'addLancamento' && x.dados.id === f.id)) {
      // Ainda não subiu: some da fila junto com o que dependia dele
      S.fila = S.fila.filter(x => !(/Lancamento$/.test(x.acao) && mesmoId(x.dados.id, f.id)) && !(x.acao === 'pagarCompromisso' && mesmoId(x.dados.lancamentoId, f.id)));
      salvarFila(); avisar('Lançamento excluído'); S.form = null; S.view = 'fluxo'; render(); return;
    }
    if (await executar('delLancamento', { id: f.id }, 'Lançamento excluído')) { S.form = null; S.view = 'fluxo'; render(); }
  },
  cancelarEdicao() { S.form = null; S.view = 'fluxo'; render(); },
  verLanc(el) { folhaVerLanc(el.dataset.id); },
  editarLanc(el) {
    let l = S.dados.lancamentos.find(x => String(x.id) === el.dataset.id);
    if (!l) return;
    if (ehSepAvulsa(S.dados, l) && !l.envioId) return folhaSepAvulso(l.origemId);  // troca a folha aberta, sem fechar
    fecharFolha();
    if (ehSeparacao(l)) {
      // Dízimo e oferta seguem a entrada: para mudar, edita-se a entrada
      const o = S.dados.lancamentos.find(x => String(x.id) === String(l.origemId));
      if (!o || l.envioId) { S.view = 'dizimos'; render(); window.scrollTo(0, 0); return avisar(l.envioId ? 'Este dízimo já foi enviado à igreja.' : 'A entrada deste dízimo não existe mais.'); }
      avisar('O dízimo e a oferta seguem a entrada: mude-os aqui.');
      l = o;
    }
    const seps = S.dados.lancamentos.filter(x => ehSeparacao(x) && String(x.origemId) === String(l.id));
    const oferta = seps.find(x => x.parte === 'Oferta'), ent = l.tipo === 'Entrada';
    S.form = { id: l.id, tipo: l.tipo, centavos: Math.round(num(l.valor) * 100), categoria: l.categoria, catManual: true,
      pagamento: l.pagamento || 'Pix', descricao: l.descricao || '', dataHora: l.dataHora,
      parcelas: nParcelas(l), cartaoId: ehCredito(l) ? (cartaoDaCompra(l) || {}).id || '' : lsGet('hrm_ultimo_cartao', ''),
      dizimo: ent ? seps.some(x => x.parte === 'Dízimo') : null, oferta: ent ? !!oferta : null,
      temSep: seps.length > 0, sepEnviada: seps.some(x => x.envioId),
      ofertaCentavos: oferta ? Math.round(num(oferta.valor) * 100) : 0, ofertaManual: !!oferta,
      receber: receberDoForm(l) };
    S.view = 'lancar';
    render(); window.scrollTo(0, 0);
  },

  /* dízimos e ofertas */
  alternarSep(el) { const p = el.dataset.parte; S.form[p] = !liga(S.form, p); atualizarCaixaDizimar(); },
  abrirDizimos() { irPara('dizimos'); },
  abrirReceber() { irPara('receber'); },
  abrirCompromissos() { irPara('compromissos'); },
  abrirCofrinhos() { irPara('economias'); },
  editarOrcamento() { folhaOrcamento(); },
  async salvarOrcamento() {
    const lim = {};
    $$('[data-limite]').forEach(i => { const c = +i.dataset.centavos || 0; if (c) lim[i.dataset.limite] = c / 100; });
    if (await executar('setConfig', { chave: 'orcamento', valor: JSON.stringify(lim) }, 'Limites salvos')) { fecharFolha(); render(); }
  },
  novoCompromisso() { folhaCompromisso(null); },
  editarCompromisso(el) { folhaCompromisso(el.dataset.id); },
  menuCompromisso(el) { folhaMenuCompromisso(el.dataset.id); },
  compCat(el) { const on = !el.classList.contains('on'); $$('#compCats .chip').forEach(b => b.classList.remove('on')); el.classList.toggle('on', on); },
  compMensal(el) { el.classList.toggle('on'); },
  async salvarCompromisso(el) {
    const id = el.dataset.id;
    const dados = {
      id: id || uid(), descricao: $('#inCompDesc').value.trim(), valor: centavosDe($('#inCompValor')) / 100,
      vencimento: $('#inCompData').value, categoria: ($('#compCats .chip.on') || { dataset: {} }).dataset.nome || '',
      repete: $('#compMensal').classList.contains('on') ? 'Mensal' : 'Não'
    };
    if (!dados.descricao) return avisar('Descreva o compromisso.', true);
    if (!dados.vencimento) return avisar('Informe a data do vencimento.', true);
    if (await executar(id ? 'editCompromisso' : 'addCompromisso', dados, id ? 'Compromisso atualizado' : 'Compromisso criado')) { fecharFolha(); render(); }
  },
  async excluirCompromisso(el) {
    if (!confirm('Excluir este compromisso?')) return;
    if (await executar('delCompromisso', { id: el.dataset.id }, 'Compromisso excluído')) { fecharFolha(); render(); }
  },
  pagarCompromisso(el) {
    const c = S.dados.compromissos.find(x => String(x.id) === String(el.dataset.id)); if (!c) return;
    fecharFolha();
    S.form = { ...novoForm(), centavos: Math.round(num(c.valor) * 100), descricao: c.descricao,
      categoria: c.categoria || null, catManual: !!c.categoria, compromissoId: c.id };
    S.view = 'lancar'; render(); window.scrollTo(0, 0);
    avisar('Confira o valor e registre a saída.');
  },
  ligarReceber() {
    const rc = S.form.receber;
    rc.modo = rc.modo === 'nao' ? 'escolher' : 'nao';
    atualizarCaixaReceber();
  },
  modoReceber(el) {
    const rc = S.form.receber;
    rc.modo = el.dataset.modo;
    if (rc.modo === 'dividir' && !rc.pessoas.length) { rc.pessoas = [{ nome: '', centavos: 0 }]; rc.manual = false; dividirIgual(S.form); }
    atualizarCaixaReceber();
    const n = $('[data-rec-nome="0"]'); if (n && !n.value) n.focus();
  },
  maisPessoa() {
    const rc = S.form.receber;
    rc.pessoas.push({ nome: '', centavos: 0 }); rc.manual = false; dividirIgual(S.form);
    atualizarCaixaReceber();
    const n = $(`[data-rec-nome="${rc.pessoas.length - 1}"]`); if (n) n.focus();
  },
  tirarPessoa(el) {
    const rc = S.form.receber;
    rc.pessoas.splice(+el.dataset.i, 1);
    if (!rc.pessoas.length) rc.modo = 'escolher';
    rc.manual = false; dividirIgual(S.form);
    atualizarCaixaReceber();
  },
  itemReceber(el) { folhaItemReceber(el.dataset.id); },
  novoReceber() { folhaNovoReceber(null); },
  editarReceber(el) { folhaNovoReceber(el.dataset.id); },
  recCat(el) { const on = !el.classList.contains('on'); $$('#recCats .chip').forEach(b => b.classList.remove('on')); el.classList.toggle('on', on); },
  async salvarReceber(el) {
    const id = el.dataset.id;
    const dados = {
      id: id || uid(), dataHora: isoLocal(), devedor: $('#inRecQuem').value.trim(), valor: centavosDe($('#inRecValor')) / 100,
      obs: $('#inRecObs').value.trim(), categoria: ($('#recCats .chip.on') || { dataset: {} }).dataset.nome || '', previsto: $('#inRecPrev').value
    };
    if (!dados.devedor) return avisar('Informe quem vai pagar.', true);
    if (!dados.valor) return avisar('Informe o valor.', true);
    if (await executar(id ? 'editReceber' : 'addReceber', dados, id ? 'Valor a receber atualizado' : `${fmt(dados.valor)} a receber de ${dados.devedor}`)) { fecharFolha(); render(); }
  },
  async excluirReceber(el) {
    if (!confirm('Excluir este valor a receber?')) return;
    if (await executar('delReceber', { id: el.dataset.id }, 'Valor a receber excluído')) { fecharFolha(); render(); }
  },
  receberAvulso(el) {
    const r = S.dados.receber.find(x => mesmoId(x.id, el.dataset.id)); if (!r) return;
    fecharFolha();
    S.origem = 'receber';
    S.form = { ...novoForm(), tipo: 'Entrada', centavos: Math.round(num(r.valor) * 100), descricao: r.obs || 'Recebido de ' + r.devedor,
      categoria: r.categoria || null, catManual: !!r.categoria, receberAvulsoId: r.id };
    S.view = 'lancar'; render(); window.scrollTo(0, 0);
  },
  async mudarReceber(el) {
    const ids = el.dataset.ids.split(',');
    const st = el.dataset.status;
    const msg = st === 'Recebido' ? 'Recebido! O valor voltou para a carteira' : st === 'Nota enviada' ? 'Nota marcada como enviada' : 'Situação atualizada';
    if (await executar('statusReceber', { ids, status: st, dataHora: isoLocal() }, msg)) { fecharFolha(); render(); }
  },
  enviarIgreja() { folhaEnviar(); },
  async confirmarEnvio() {
    const v = calcular(S.dados, chaveMes()).reservado;
    if (await executar('enviarIgreja', { id: uid(), dataHora: isoLocal() }, `${fmt(v)} enviado para a igreja`)) { fecharFolha(); render(); }
  },
  menuEnvio(el) { folhaMenuEnvio(el.dataset.id); },
  novoSepAvulso() { folhaSepAvulso(null); },
  async salvarSepAvulso(el) {
    const grupo = el.dataset.grupo;
    const seps = grupo ? S.dados.lancamentos.filter(l => ehSeparacao(l) && mesmoId(l.origemId, grupo)) : [];
    const idDe = p => (seps.find(l => l.parte === p) || {}).id || uid();
    const dia = $('#inSepData').value || isoLocal().slice(0, 10);
    const antes = seps.length ? String(seps[0].dataHora) : '';
    const dados = {
      grupo: grupo || uid(), idDizimo: idDe('Dízimo'), idOferta: idDe('Oferta'),
      dizimo: centavosDe($('#inSepDizimo')) / 100, oferta: centavosDe($('#inSepOferta')) / 100, descricao: $('#inSepDesc').value.trim(),
      // Mantém a hora se o dia não mudou; num dia novo, usa a hora de agora
      dataHora: antes.slice(0, 10) === dia ? antes : dia + isoLocal().slice(10)
    };
    if (!(dados.dizimo + dados.oferta > 0)) return avisar('Informe o valor do dízimo ou da oferta.', true);
    if (await executar('separarAvulso', dados, grupo ? 'Dízimo e oferta atualizados' : `${fmt(r2(dados.dizimo + dados.oferta))} separado para a igreja`)) { fecharFolha(); render(); }
  },
  async excluirSepAvulso(el) {
    if (!confirm('Excluir este dízimo e oferta? O valor volta para a carteira.')) return;
    if (await executar('separarAvulso', { grupo: el.dataset.grupo, dizimo: 0, oferta: 0 }, 'Excluído')) { fecharFolha(); render(); }
  },
  async desfazerEnvio(el) {
    if (!confirm('Desfazer este envio? Os valores voltam a ficar reservados.')) return;
    if (await executar('desfazerEnvio', { id: el.dataset.id }, 'Envio desfeito')) { fecharFolha(); render(); }
  },

  /* categorias */
  novaCat(el) { folhaCategoria(el.dataset.tipo); },
  corCat(el) { $$('#cores button').forEach(b => b.classList.toggle('on', b === el)); },
  async salvarCat(el) {
    const nome = $('#inNomeCat').value.trim();
    const corEl = $('#cores button.on');
    if (!nome) return avisar('Digite o nome da categoria.', true);
    const tipo = el.dataset.tipo;
    if (await executar('addCategoria', { tipo, nome, cor: corEl ? corEl.dataset.cor : CORES[0] }, 'Categoria criada')) {
      fecharFolha();
      if (S.view === 'lancar' && S.form && S.form.tipo === tipo) { S.form.categoria = nome; S.form.catManual = true; }
      render();
    }
  },
  async delCat(el) {
    const { tipo, nome } = el.dataset;
    if (!confirm(`Remover a categoria "${nome}"? Os lançamentos antigos continuam com esse nome.`)) return;
    if (await executar('delCategoria', { tipo, nome }, 'Categoria removida')) { fecharFolha(); render(); }
  },

  /* cofrinhos */
  novoCofre() { folhaCofre(null); },
  editarCofre(el) { folhaCofre(el.dataset.id); },
  menuCofre(el) { folhaMenuCofre(el.dataset.id); },
  verMovs(el) { folhaMovimentos(el.dataset.id); },
  bancoChip(el) { $('#inBanco').value = el.dataset.nome; },
  async salvarCofre(el) {
    const id = el.dataset.id;
    const nome = $('#inNomeCofre').value.trim();
    const banco = $('#inBanco').value.trim();
    const meta = centavosDe($('#inMeta')) / 100;
    if (!nome) return avisar('Dê um nome ao cofrinho.', true);
    const ok = id
      ? await executar('editCofrinho', { id, nome, banco, meta }, 'Cofrinho atualizado')
      : await executar('addCofrinho', { id: uid(), nome, banco, meta, saldoInicial: centavosDe($('#inSaldoCofre')) / 100 }, 'Cofrinho criado');
    if (ok) { fecharFolha(); render(); }
  },
  async excluirCofre(el) {
    const id = el.dataset.id, cf = acharCofre(id);
    if (saldoDoCofre(id) > 0.004) return avisar('Resgate o saldo antes de excluir o cofrinho.', true);
    if (!confirm(`Excluir o cofrinho "${cf ? cf.nome : ''}"?`)) return;
    if (await executar('delCofrinho', { id }, 'Cofrinho excluído')) { fecharFolha(); render(); }
  },
  movCofre(el) { folhaMov(el.dataset.id, el.dataset.tipo); },
  resgatarTudo(el) {
    const i = $('#inMov'); const c = Math.round(num(el.dataset.valor) * 100);
    i.dataset.centavos = c; i.value = fmt(c / 100);
  },
  async confirmarMov(el) {
    const { id, tipo } = el.dataset;
    const v = centavosDe($('#inMov')) / 100;
    if (!v) return avisar('Informe o valor.', true);
    if (tipo === 'Resgatar' && v > saldoDoCofre(id) + 0.004) return avisar('O cofrinho não tem esse valor.', true);
    if (tipo === 'Guardar' && v > calcular(S.dados, chaveMes()).carteira + 0.004
      && !confirm('Esse valor é maior que o disponível na carteira. Guardar mesmo assim?')) return;
    if (await executar('movCofrinho', { cofrinhoId: id, tipo, valor: v, dataHora: isoLocal() },
      tipo === 'Guardar' ? `${fmt(v)} guardado` : `${fmt(v)} resgatado`)) { fecharFolha(); render(); }
  },
  atualizarCofre(el) { folhaAtualizar(el.dataset.id); },
  async confirmarAtualizar(el) {
    const id = el.dataset.id;
    const novo = centavosDe($('#inSaldoNovo')) / 100;
    const dif = r2(novo - saldoDoCofre(id));
    if (dif === 0) { fecharFolha(); return avisar('O saldo já estava em dia.'); }
    if (await executar('atualizarSaldo', { cofrinhoId: id, novoSaldo: novo, dataHora: isoLocal() },
      dif > 0 ? `Rendeu ${fmt(dif)}` : 'Saldo atualizado')) { fecharFolha(); render(); }
  },

  /* orçamentos */
  abaOrc(el) { S.abaOrc = el.dataset.aba; render(); },
  catOrc(el) { folhaCatOrc(el.dataset.nome); },
  catEnt(el) { folhaCatEnt(el.dataset.nome); },
  async salvarLimCat(el) {
    const lim = orcamento(), nome = el.dataset.nome, c = centavosDe($('#inLimCat'));
    if (c) lim[nome] = c / 100; else delete lim[nome];
    if (await executar('setConfig', { chave: 'orcamento', valor: JSON.stringify(lim) }, c ? `Limite de ${fmt(c / 100)} salvo` : 'Limite removido')) { fecharFolha(); render(); }
  },

  /* análise */
  per(el) { S.per = el.dataset.per; if (S.per === 'ano' && S.refAn.slice(0, 4) === chaveMes().slice(0, 4)) S.refAn = chaveMes(); render(); },
  cmp(el) { S.cmp = el.dataset.cmp; render(); },
  refAn(el) {
    const passo = PERIODOS[S.per][1] * +el.dataset.delta;
    S.refAn = mudaMes(S.refAn, passo);
    if (S.refAn > chaveMes()) S.refAn = chaveMes();
    render();
  },
  pdf() { gerarPdf(); },

  /* mais opções */
  editarSaldoInicial() { folhaSaldoInicial(); },
  editarEspecie() { folhaEspecie(); },
  async salvarEspecie() {
    const v = centavosDe($('#inEspecie')) / 100;
    if (await executar('setConfig', { chave: 'especie', valor: v }, v ? `${fmt(v)} em espécie` : 'Valor em espécie zerado')) { fecharFolha(); render(); }
  },
  async salvarSaldoInicial() {
    const v = centavosDe($('#inIniAj')) / 100;
    if (await executar('setConfig', { chave: 'saldoInicial', valor: v }, 'Saldo inicial atualizado')) { fecharFolha(); render(); }
  },
  pedirPin() {
    S.pedirPin = !S.pedirPin;
    lsSet('hrm_pedir_pin', S.pedirPin);
    guardarPin();
    atualizarMenu();
    avisar(S.pedirPin ? 'O PIN será pedido ao abrir o app' : 'Este aparelho vai lembrar o PIN');
  },
  bloquear() { fecharFolha(); esquecerPin(); S.pinDig = ''; render(); },
  menu() { abrirFolha(menuHtml(), null, true); },
  tema() { S.tema = S.tema === 'escuro' ? 'claro' : 'escuro'; lsSet('hrm_tema', S.tema); aplicarTema(); atualizarMenu(); },
  async copiarLink() {
    const link = `${location.origin}${location.pathname}#conectar=${encodeURIComponent(S.url)}`;
    try { await navigator.clipboard.writeText(link); avisar('Link copiado! Envie para o seu celular.'); }
    catch { prompt('Copie este link e abra no celular:', link); }
  },
  recarregar() { fecharFolha(); avisar('Atualizando…'); atualizar(true); }
};

/* ---------- eventos ---------- */
document.addEventListener('click', e => {
  const v = e.target.closest('[data-view]');
  if (v && !v.closest('#folha')) {
    if (v.dataset.view === 'lancar' || v.dataset.view !== S.view || S.form) irPara(v.dataset.view);
    return;
  }
  const el = e.target.closest('[data-acao]');
  if (!el || el.disabled) return;
  const fn = ACOES[el.dataset.acao];
  if (fn) { e.preventDefault(); fn(el, e); }
});

$('#folhaFundo').addEventListener('click', () => fecharFolha());
window.addEventListener('popstate', aoVoltar);

document.addEventListener('input', e => {
  const t = e.target;
  if (t.matches('[data-dinheiro]')) {
    const dig = t.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, 11);
    const c = dig ? parseInt(dig, 10) : 0;
    t.dataset.centavos = c;
    t.value = c ? fmt(c / 100) : '';
  }
  const campo = t.dataset.campo;
  if (campo && S.form && S.view === 'lancar') {
    if (campo === 'centavos') { S.form.centavos = +t.dataset.centavos || 0; atualizarPrevDizimo(); atualizarTextosReceber(); }
    else if (campo === 'dataHora') S.form.dataHora = t.value ? t.value + ':00' : null;
    else S.form[campo] = t.value;
  }
  if (t.id === 'inDesc') sugerirCategoria(t.value);
  if (t.id === 'inSaldoNovo') atualizarDif();
  if (t.id === 'inSepBase') {
    // Dízimo = 10% arredondado para cima; oferta sugerida igual ao dízimo
    const c = Math.round(dizimoDe(centavosDe(t) / 100) * 100);
    ['#inSepDizimo', '#inSepOferta'].forEach(s => { const i = $(s); i.dataset.centavos = c; i.value = c ? fmt(c / 100) : ''; });
  }
  if (t.id === 'inBusca') { S.busca = t.value; const l = $('#fluxoLista'); if (l) l.innerHTML = listaFluxo(); }
  if (t.dataset.recNome !== undefined && S.form) S.form.receber.pessoas[+t.dataset.recNome].nome = t.value;
  if (t.dataset.recValor !== undefined && S.form) {
    S.form.receber.pessoas[+t.dataset.recValor].centavos = +t.dataset.centavos || 0;
    S.form.receber.manual = true; atualizarTextosReceber();
  }
  if (t.id === 'inOferta' && S.form) { S.form.ofertaCentavos = +t.dataset.centavos || 0; S.form.ofertaManual = true; atualizarPrevDizimo(); }
});

document.addEventListener('keydown', e => {
  // Teclado físico na tela do PIN (computador)
  if (S.url && !S.pin && !$('#inPin')) {
    if (/^\d$/.test(e.key)) ACOES.tecla({ dataset: { t: e.key } });
    else if (e.key === 'Backspace') ACOES.tecla({ dataset: { t: '<' } });
    else if (e.key === 'Enter') ACOES.entrarPin();
    return;
  }
  // Enter para salvar
  if (e.key === 'Enter' && e.target.matches('input') && !e.target.matches('[list]')) {
    const botao = (folhaAberta() ? $('#folha') : $('#tela')).querySelector('.btn:not(.secundario):not(.perigo)');
    if (botao) { e.preventDefault(); e.target.blur(); botao.click(); }
  }
});

window.addEventListener('online', () => { S.status = 'ok'; processarFila(); atualizar(); });
window.addEventListener('offline', () => { S.status = 'offline'; atualizarSync(); });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') atualizar();
  else if (S.fila.length) processarFila();
});
// Computador: ao voltar para a janela do app (a aba já estava visível)
let ultimoFoco = 0;
window.addEventListener('focus', () => { if (Date.now() - ultimoFoco > 15000) { ultimoFoco = Date.now(); atualizar(); } });
setInterval(() => { if (S.fila.length) processarFila(); }, 15000);
// Com o app aberto (no celular ou no computador), busca a cada minuto o que foi feito no outro aparelho
setInterval(() => { if (document.visibilityState === 'visible' && navigator.onLine) atualizar(); }, 30000);

/* ---------- início ---------- */
(function iniciar() {
  const m = location.hash.match(/conectar=([^&]+)/);
  if (m) {
    try { S.urlSugerida = decodeURIComponent(m[1]); } catch { }
    history.replaceState(null, '', location.pathname + location.search);
  }
  aplicarTema();
  S.base = normalizarBase(S.base);
  recalcular();
  render();
  if (S.url && S.pin) atualizar();
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('sw.js').catch(() => { });
  }
  // Pede ao navegador para não apagar sozinho os dados do app (link, PIN e fila)
  if (navigator.storage && navigator.storage.persist) navigator.storage.persisted().then(p => p || navigator.storage.persist()).catch(() => { });
})();
