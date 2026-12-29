import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StatusBar, Text, TextInput, View } from 'react-native';
import { analyze, clock, pace, speed, P } from './geo';
import * as db from './db';

const C = { bg: '#090E19', card: '#151D30', lav: '#B8A9D9', blue: '#8299CC', white: '#F2F3FA', mute: '#8994AE' };
const km = (m: number) => (m / 1000).toFixed(2).replace('.', ',');
const pc = (v: number) => v ? clock(v) + ' /km' : '--';

const T = ({ children, s = 16, c = C.white }: any) => <Text style={{ fontSize: s, color: c, fontVariant: ['tabular-nums'] }}>{children}</Text>;
const Grid = ({ items }: { items: [string, string][] }) => (
  <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
    {items.map(([l, v]) => <View key={l} style={{ width: '50%', paddingVertical: 12 }}><T s={26}>{v}</T><T s={13} c={C.mute}>{l}</T></View>)}
  </View>
);
const Btn = ({ label, onPress, ghost }: any) => (
  <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ backgroundColor: ghost ? C.card : C.lav, padding: 20, borderRadius: 40, alignItems: 'center', marginTop: 12, opacity: pressed ? 0.7 : 1 })}>
    <T s={18} c={ghost ? C.white : C.bg}>{label}</T>
  </Pressable>
);
const Big = ({ m, label }: { m: number; label: string }) => (
  <View style={{ marginVertical: 24 }}><Text adjustsFontSizeToFit numberOfLines={1} style={{ fontSize: 108, fontWeight: '200', color: C.white }}>{km(m)}</Text><T c={C.lav}>{label}</T></View>
);

function Route({ pts }: { pts: P[] }) {
  if (pts.length < 2) return <T c={C.mute}>Sem pontos GPS suficientes para o percurso.</T>;
  const xs = pts.map(p => p.lon * Math.cos(p.lat * Math.PI / 180)), ys = pts.map(p => p.lat);
  const x0 = Math.min(...xs), y0 = Math.min(...ys);
  const k = 260 / Math.max(Math.max(...xs) - x0, Math.max(...ys) - y0, 1e-6);
  const step = Math.ceil(pts.length / 600);
  return <View style={{ height: 276, backgroundColor: C.card, borderRadius: 16 }}>
    {pts.map((_, i) => i % step ? null : <View key={i} style={{ position: 'absolute', left: 8 + (xs[i] - x0) * k, bottom: 8 + (ys[i] - y0) * k, width: 4, height: 4, borderRadius: 2, backgroundColor: C.lav }} />)}
  </View>;
}

function Result({ run, close }: { run: db.Run; close: () => void }) {
  const a = analyze(db.points(run.id));
  return <>
    <Big m={run.dist} label={'quilômetros em ' + new Date(run.start).toLocaleDateString('pt-BR')} />
    <Grid items={[['Tempo', clock(run.ms)], ['Pace médio', pc(pace(run.dist, run.ms))], ['Velocidade média', speed(run.dist, run.ms).toFixed(1) + ' km/h'],
      ['Melhor km', a.splits.length ? clock(Math.min(...a.splits)) : '--'], ['Calorias (estimativa)', String(Math.round(run.dist / 1000 * Number(db.get('weight', '70'))))]]} />
    <Route pts={a.track.map(x => x.p)} />
    {a.splits.map((s, i) => <T key={i}>Km {i + 1}: {clock(s)}</T>)}
    <Btn label="Voltar" ghost onPress={close} />
  </>;
}

export default function App() {
  const [tab, setTab] = useState('Início');
  const [open, setOpen] = useState<db.Run | null>(null);
  const [busy, setBusy] = useState(false);
  const [, tick] = useState(0);
  const refresh = () => tick(n => n + 1);
  useEffect(() => {
    if (db.active()) { setTab('Correr'); db.track().catch(e => Alert.alert('GPS', e.message)); }
    const id = setInterval(refresh, 1000);
    return () => clearInterval(id);
  }, []);

  const run = db.active(), runs = db.history();
  const since = (d: Date) => runs.filter(r => r.start >= d.getTime());
  const sum = (l: db.Run[], k: 'dist' | 'ms') => l.reduce((n, r) => n + r[k], 0);
  const now = new Date(), y = now.getFullYear(), mo = now.getMonth();
  const week = sum(since(new Date(y, mo, now.getDate() - (now.getDay() + 6) % 7)), 'dist');
  const total = sum(runs, 'dist'), time = sum(runs, 'ms');
  const paces = runs.filter(r => r.dist >= 1000).map(r => pace(r.dist, r.ms));
  const best = paces.length ? Math.min(...paces) : 0;
  const longest = Math.max(0, ...runs.map(r => r.dist));
  const goal = Number(db.get('goal', '20')) || 20;

  const begin = async () => {
    setBusy(true);
    try { await db.start(); } catch (e: any) { Alert.alert('Não foi possível iniciar', e.message); }
    setBusy(false);
  };
  const end = () => Alert.alert('Finalizar corrida?', 'A atividade será salva no histórico.', [
    { text: 'Continuar correndo', style: 'cancel' },
    { text: 'Finalizar', onPress: async () => { const id = run!.id; await db.finish(run!); setOpen(db.history().find(r => r.id === id)!); } },
  ]);

  let body;
  if (open) body = <Result run={open} close={() => setOpen(null)} />;
  else if (tab === 'Início') body = <>
    <T s={22}>Olá, {db.get('name', 'corredor')} ✦</T>
    <Big m={week} label="quilômetros nesta semana" />
    <View style={{ height: 6, backgroundColor: C.card }}><View style={{ height: 6, backgroundColor: C.blue, width: `${Math.min(100, week / goal / 10)}%` }} /></View>
    <T c={C.mute}>Meta semanal: {goal} km</T>
    <Grid items={[['Corridas', String(runs.length)], ['Tempo total', clock(time)], ['Melhor pace', pc(best)]]} />
    {runs[0] ? <Btn ghost label={`Última corrida: ${km(runs[0].dist)} km`} onPress={() => setOpen(runs[0])} /> : <T c={C.mute}>Sua primeira corrida aparecerá aqui.</T>}
    <Btn label="Iniciar corrida" onPress={() => setTab('Correr')} />
  </>;
  else if (tab === 'Correr') {
    const a = analyze(run ? db.points(run.id) : []), t = run ? db.elapsed(run) : 0;
    const last = a.track[a.track.length - 1];
    const old = last && a.track.find(x => x.p.seg === last.p.seg && x.p.t >= last.p.t - 30000);
    const fresh = last && Date.now() - last.p.t < 15000;
    body = <>
      <T c={C.mute}>{!run ? 'Pronto para correr' : run.pausedAt ? 'Pausado' : fresh ? '● GPS ativo' : '○ Buscando GPS ou parado'}</T>
      <Big m={a.dist} label="quilômetros" />
      <Grid items={[['Tempo', clock(t)], ['Pace médio', pc(pace(a.dist, t))], ['Pace atual', pc(fresh && old ? pace(last.d - old.d, last.ms - old.ms) : 0)], ['Velocidade média', speed(a.dist, t).toFixed(1) + ' km/h']]} />
      {!run ? <Btn label={busy ? 'Iniciando…' : 'Iniciar'} onPress={busy ? undefined : begin} /> : <>
        <Btn label={run.pausedAt ? 'Continuar' : 'Pausar'} onPress={() => { db.toggle(run); refresh(); }} />
        <Btn ghost label="Finalizar" onPress={end} />
      </>}
    </>;
  } else if (tab === 'Dados') {
    const months = [5, 4, 3, 2, 1, 0].map(i => { const d = new Date(y, mo - i, 1), e = new Date(y, mo - i + 1, 1).getTime(); return { l: d.getMonth() + 1, v: sum(since(d).filter(r => r.start < e), 'dist') }; });
    const max = Math.max(1, ...months.map(m => m.v));
    body = <>
      <Big m={total} label="quilômetros no total" />
      <Grid items={[['Semana (km)', km(week)], ['Mês (km)', km(months[5].v)], ['Ano (km)', km(sum(since(new Date(y, 0, 1)), 'dist'))], ['Atividades', String(runs.length)], ['Tempo', clock(time)], ['Pace médio', pc(pace(total, time))], ['Maior distância (km)', km(longest)], ['Melhor pace', pc(best)]]} />
      <View style={{ flexDirection: 'row', height: 150, alignItems: 'flex-end', gap: 8 }}>
        {months.map(m => <View key={m.l} style={{ flex: 1, alignItems: 'center' }}><View style={{ alignSelf: 'stretch', height: m.v / max * 120 + 2, backgroundColor: C.blue }} /><T s={12} c={C.mute}>mês {m.l}</T></View>)}
      </View>
      {runs.map(r => <Btn key={r.id} ghost label={`${new Date(r.start).toLocaleDateString('pt-BR')}: ${km(r.dist)} km`} onPress={() => setOpen(r)} />)}
    </>;
  } else body = <>
    {([['name', 'Seu nome', ''], ['goal', 'Meta semanal (km)', '20'], ['weight', 'Peso (kg)', '70']] as const).map(([k, l, d]) => <View key={k} style={{ marginBottom: 16 }}>
      <T c={C.mute}>{l}</T>
      <TextInput value={db.get(k, d)} keyboardType={k === 'name' ? 'default' : 'number-pad'} onChangeText={v => { db.set(k, v); refresh(); }} style={{ color: C.white, backgroundColor: C.card, padding: 14, borderRadius: 8 }} />
    </View>)}
    <T>{longest >= 5000 ? '★' : '☆'} Étoile: uma corrida de 5 km</T>
    <T>{total >= 100000 ? '★' : '☆'} Camino: 100 km acumulados</T>
    <T c={C.mute}>Seus dados ficam somente neste celular. Desinstalar o app apaga tudo.</T>
  </>;

  return <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: 48, paddingBottom: 48 }}>
    <StatusBar barStyle="light-content" />
    <ScrollView key={tab} contentContainerStyle={{ padding: 24 }}>{body}</ScrollView>
    <View style={{ flexDirection: 'row' }}>
      {['Início', 'Correr', 'Dados', 'Perfil'].map(n => <Pressable key={n} onPress={() => { setOpen(null); setTab(n); }} style={{ flex: 1, alignItems: 'center', padding: 14 }}><T c={tab === n ? C.lav : C.mute}>{n}</T></Pressable>)}
    </View>
  </View>;
}
