#!/usr/bin/env node
// Preparação do projeto Firebase por quem administra o projeto (usa o acesso do gcloud, sem chaves no repositório).
//   node scripts/firebase.mjs admin email@empresa.com "Nome"   cria o acesso, define como administrador e envia o e-mail para criar a senha
//   node scripts/firebase.mjs orders 2026-08 2026-12           envia as OS com prazo nesses meses (ou no ano: orders 2024), um documento por linha de data/ordens.js
//   node scripts/firebase.mjs installations ../instalacoes.json  envia os locais das placas (JSON compactado) e os das OS da base
//   node scripts/firebase.mjs migrate                          copia usuários, regionais e histórico das coleções antigas (nomes em português)
//   node scripts/firebase.mjs cleanup                          APAGA as coleções antigas, depois de conferir as novas
// Com EMULADOR=1, usa o emulador local (projeto demo-npp).
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { randomBytes } from 'node:crypto';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PARTES_INSTALACOES, documentoDe, idsDe, linhasDaBase, mesDaLinha, montarBase, parteDaPlaca } from '../src/app/models/planilha.model.ts';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..'), EMU = process.env.EMULADOR === '1';
const PROJ = EMU ? 'demo-npp' : JSON.parse(readFileSync(join(RAIZ, '.firebaserc'), 'utf8')).projects.default;
const FS = `${EMU ? 'http://127.0.0.1:8085' : 'https://firestore.googleapis.com'}/v1/projects/${PROJ}/databases/(default)/documents`;
const ID = `${EMU ? 'http://127.0.0.1:9099/identitytoolkit.googleapis.com' : 'https://identitytoolkit.googleapis.com'}/v1/projects/${PROJ}`;
const PEDACO = 700 * 1024, COTA = 19000; // o plano gratuito aceita 20 mil gravações por dia
let token;
async function api(metodo, url, corpo) {
  token ??= EMU ? 'owner' : execFileSync('gcloud', ['auth', 'print-access-token'], { encoding: 'utf8' }).trim();
  const r = await fetch(url, { method: metodo, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(EMU ? {} : { 'x-goog-user-project': PROJ }) }, body: corpo && JSON.stringify(corpo) });
  const j = await r.json().catch(() => ({}));
  if (r.status === 404 && metodo === 'GET') return null;
  if (!r.ok) throw new Error(`${r.status} ${j.error?.message || ''}`);
  return j;
}
const val = (v) => (typeof v === 'string' ? { stringValue: v } : typeof v === 'boolean' ? { booleanValue: v } : typeof v === 'number' ? { integerValue: String(v) } : v instanceof Date ? { timestampValue: v.toISOString() }
  : Buffer.isBuffer(v) ? { bytesValue: v.toString('base64') } : { mapValue: { fields: campos(v) } });
const campos = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, val(v)]));
const desval = (v) => v.stringValue ?? (v.integerValue !== undefined ? +v.integerValue : v.bytesValue !== undefined ? Buffer.from(v.bytesValue, 'base64') : v.booleanValue ?? (v.mapValue && descampos(v.mapValue.fields || {})));
const descampos = (f) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, desval(v)]));
const gravar = (doc, o) => api('PATCH', `${FS}/${doc}`, { fields: campos(o) });
const ler = (nome) => { const t = readFileSync(join(RAIZ, 'data', nome), 'utf8'); return JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)); };
async function partes(colecao, obj) {
  const id = randomBytes(10).toString('hex'), z = gzipSync(JSON.stringify(obj), { level: 9 }), n = Math.ceil(z.length / PEDACO);
  for (let i = 0; i < n; i++) await gravar(`${colecao}/${id}/parts/${i}`, { dados: z.subarray(i * PEDACO, (i + 1) * PEDACO) });
  return { id, partes: n };
}
const RECURSO = FS.slice(FS.indexOf('projects/'));
/** Grava ou apaga em lotes de 500, quatro por vez. */
async function lotes(writes) {
  const fila = []; for (let i = 0; i < writes.length; i += 500) fila.push(writes.slice(i, i + 500));
  const trabalhar = async () => { for (let l = fila.shift(); l; l = fila.shift()) await api('POST', `${FS}:commit`, { writes: l }); };
  await Promise.all([1, 2, 3, 4].map(trabalhar));
}
/** Nomes dos documentos de uma coleção (com `todas`, de todas as subcoleções com esse nome). */
async function nomes(colecao, todas = false) {
  const r = await api('POST', `${FS}:runQuery`, { structuredQuery: { from: [{ collectionId: colecao, allDescendants: todas }], select: { fields: [{ fieldPath: '__name__' }] } } });
  return r.filter((x) => x.document).map((x) => x.document.name);
}
async function contar(colecao, mes) {
  const where = mes && { fieldFilter: { field: { fieldPath: 'month' }, op: 'EQUAL', value: { stringValue: mes } } };
  const r = await api('POST', `${FS}:runAggregationQuery`, { structuredAggregationQuery: { aggregations: [{ alias: 'n', count: {} }], structuredQuery: { from: [{ collectionId: colecao }], ...(where ? { where } : {}) } } });
  return +r[0].result.aggregateFields.n.integerValue;
}

const [, , cmd, ...arg] = process.argv;
if (cmd === 'admin') {
  const [email, nome] = arg;
  if (!/^\S+@\S+\.\S+$/.test(email || '') || !nome) throw new Error('Uso: admin email "Nome"');
  let uid = (await api('POST', `${ID}/accounts:lookup`, { email: [email] })).users?.[0]?.localId;
  uid ??= (await api('POST', `${ID}/accounts`, { email, password: process.env.SENHA_TESTE && EMU ? process.env.SENHA_TESTE : randomBytes(24).toString('base64url') })).localId;
  await gravar(`users/${uid}`, { nome, email: email.toLowerCase(), papel: 'admin', ativo: true });
  if (!EMU) await api('POST', `${ID}/accounts:sendOobCode`, { requestType: 'PASSWORD_RESET', email });
  console.log(`Administrador pronto.${EMU ? '' : ' O e-mail para criar a senha foi enviado (confira o spam).'}`);
} else if (cmd === 'orders') {
  const [de, ate = de] = arg.filter((a) => a !== '--force'), certo = (x) => /^20\d\d(-(0[1-9]|1[0-2]))?$/.test(x || '');
  if (!certo(de) || !certo(ate) || de > ate) throw new Error('Uso: orders 2024, orders 2026-08 ou orders 2026-08 2026-12');
  const periodo = de === ate ? de : `${de} a ${ate}`, dentro = (m) => m >= de && m.slice(0, ate.length) <= ate;
  const b = ler('ordens.js'), todas = linhasDaBase(b).filter((r) => dentro(mesDaLinha(r))), meses = [...new Set(todas.map(mesDaLinha))].sort();
  if (!todas.length) throw new Error(`Nenhuma OS com prazo em ${periodo}.`);
  if (todas.length > COTA) throw new Error(`${todas.length} OS passam da cota diária gratuita. Divida em meses: orders 2026-08 2026-12.`);
  const doc = await api('GET', `${FS}/settings/current`), atual = doc ? descampos(doc.fields) : { fonte: b.fonte, modoTeste: !!b.teste, months: {} };
  // um mês que já está no banco pode ter vindo da importação diária: não voltar a dados antigos
  const ja = meses.filter((m) => atual.months[m]);
  if (ja.length && !arg.includes('--force')) throw new Error(`Já estão no banco: ${ja.join(', ')}. Use --force para regravar.`);
  const agora = { timestampValue: new Date().toISOString() }, months = { ...atual.months };
  const ids = idsDe(todas);
  if (new Set(ids).size !== ids.length) throw new Error('Há nomes de documento repetidos.');
  await lotes(todas.map((r, i) => ({ update: { name: `${RECURSO}/workOrders/${ids[i]}`, fields: { ...campos(documentoDe(r)), importedAt: agora } } })));
  for (const m of meses) {
    const l = todas.filter((r) => mesDaLinha(r) === m), n = await contar('workOrders', m);
    if (n !== l.length) throw new Error(`${m}: ${n} documentos no banco, eram esperados ${l.length}.`);
    months[m] = { ...await partes('workOrderSnapshots', montarBase(l, false, { geradoEm: b.geradoEm, fonte: b.fonte })), total: l.length, importadoEm: b.geradoEm };
  }
  await gravar('settings/current', { ...atual, months });
  console.log(`${periodo}: ${todas.length} OS enviadas, um documento cada, em ${meses.length} meses. Total no banco: ${await contar('workOrders')}.`);
} else if (cmd === 'installations') {
  if (!arg[0]) throw new Error('Uso: installations caminho/instalacoes.json');
  const { placas } = JSON.parse(readFileSync(resolve(arg[0]), 'utf8')), por = Array.from({ length: PARTES_INSTALACOES }, () => ({})), sexta = (v) => Math.round(v * 1e6) / 1e6;
  let n = 0, locais = 0;
  for (const [k, p] of Object.entries(placas || {})) {
    const placa = k.replace(/\s+/g, ' ').trim(), t = por[+parteDaPlaca(placa)];
    // um local ([lat, lng]) ou vários ([[lat, lng], …]); os repetidos com coordenadas diferentes ficam todos
    const l = new Map((Array.isArray(p?.[0]) ? p : [p]).filter((x) => x?.[0] >= -34 && x[0] <= 6 && x[1] >= -75 && x[1] <= -28).map((x) => { const y = [sexta(x[0]), sexta(x[1])]; return [y.join(), y]; }));
    if (!placa || !l.size) continue; // sem placa ou fora do Brasil
    t[placa] = l.size === 1 ? [...l.values()][0] : [...l.values()]; n++; locais += l.size;
  }
  if (!n) throw new Error('O arquivo não tem placas com coordenadas.');
  for (const [i, t] of por.entries()) {
    const dados = gzipSync(JSON.stringify(t), { level: 9 });
    if (dados.length > PEDACO) throw new Error('Uma parte passou do limite do Firestore. Aumente PARTES_INSTALACOES aqui e no painel.');
    await gravar(`installations/${String(i).padStart(2, '0')}`, { dados });
  }
  console.log(`Instalações enviadas: ${n} placas e ${locais} locais em ${PARTES_INSTALACOES} documentos.`);
  const doc = await api('GET', `${FS}/settings/current`);
  if (!doc) { console.log('Ainda não há OS no banco. Rode "orders" e depois este comando de novo.'); process.exit(); }
  // locais de todas as OS da planilha, inclusive dos anos que ainda serão enviados
  const b = ler('ordens.js'), c = ler('coordenadas.js'), inst = {};
  for (const placa of new Set(b.cols.placa.map((x) => b.dic[x]))) { const p = placa && por[+parteDaPlaca(placa)][placa]; if (p) inst[placa] = p; }
  await api('PATCH', `${FS}/settings/current?updateMask.fieldPaths=coordinates`, { fields: campos({ coordinates: { ...await partes('coordinates', { fonte: c.fonte, os: c.os, placa: c.placa, inst }), fonte: c.fonte } }) });
  console.log(`OS da planilha: ${Object.keys(inst).length} placas com local.`);
} else if (cmd === 'migrate') {
  for (const [de, para] of [['usuarios', 'users'], ['historico', 'history']]) {
    const l = (await api('GET', `${FS}/${de}?pageSize=300`)).documents || [];
    await lotes(l.map((d) => { const { base, ...fields } = d.fields; return { update: { name: d.name.replace(`/documents/${de}/`, `/documents/${para}/`), fields } }; }));
    console.log(`${de} -> ${para}: ${l.length}`);
  }
  const r = await api('GET', `${FS}/config/regionais`);
  if (r) await api('PATCH', `${FS}/settings/regions`, { fields: r.fields });
  const aj = await nomes('ajustes', true);
  console.log(`config/regionais: ${r ? 'copiado' : 'não existe'}. Documentos de ajustes antigos: ${aj.length}${aj.length ? ' (NÃO copiados; não rode o cleanup)' : ''}.`);
} else if (cmd === 'cleanup') {
  if (!(await contar('users')) || !(await contar('workOrders')) || !(await contar('installations'))) throw new Error('As coleções novas não estão completas.');
  if ((await contar('users')) < (await contar('usuarios'))) throw new Error('Nem todos os usuários foram copiados. Rode "migrate".');
  if ((await nomes('ajustes', true)).length) throw new Error('Há ajustes antigos que não foram copiados.');
  const l = [...await nomes('partes', true), ...await nomes('instalacoes'), ...await nomes('config'), ...await nomes('historico'), ...await nomes('usuarios')];
  await lotes(l.map((name) => ({ delete: name })));
  console.log(`Coleções antigas apagadas: ${l.length} documentos.`);
} else { console.log('Comandos: admin, orders, installations, migrate, cleanup'); process.exitCode = 1; }
