const express = require('express');
const cors = require('cors');
const app = express();

app.use(cors({ origin: '*', methods: ['GET'] }));

app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.sendStatus(200);
  next();
});

const API_KEY = process.env.TWELVE_KEY;
const TD = 'https://api.twelvedata.com';

// Símbolos sin acceso confirmado en el plan actual de Twelve Data: se responde rápido sin gastar cupo de la API.
const PLAN_RESTRICTED = new Set(['DJI', 'NDX', 'WTI/USD', 'XAG/USD']);

const num = v => (v === null || v === undefined || v === '' || !isFinite(+v)) ? null : +v;

async function tdGet(path) {
  const r = await fetch(`${TD}${path}${path.includes('?') ? '&' : '?'}apikey=${API_KEY}`);
  const d = await r.json();
  if (d && d.status === 'error') throw new Error(d.message || 'twelvedata error');
  return d;
}

app.get('/price/:symbol', async (req, res) => {
  const sym = decodeURIComponent(req.params.symbol);
  if (PLAN_RESTRICTED.has(sym)) return res.json({ price: null, error: 'plan_restricted' });
  try {
    const data = await tdGet(`/price?symbol=${encodeURIComponent(sym)}`);
    res.json({ price: num(data && data.price) });
  } catch (e) {
    res.json({ price: null, error: e.message });
  }
});

// Máximo/mínimo del día y semana anteriores (D y W ya cerrados). Va ANTES de /:interval — si no, esa ruta genérica la tapa.
app.get('/history/:symbol/pdpw', async (req, res) => {
  const sym = decodeURIComponent(req.params.symbol);
  if (PLAN_RESTRICTED.has(sym)) return res.status(200).json({ pdh: null, pdl: null, pwh: null, pwl: null, error: 'plan_restricted' });
  try {
    const [d, w] = await Promise.all([
      tdGet(`/time_series?symbol=${encodeURIComponent(sym)}&interval=1day&outputsize=3`),
      tdGet(`/time_series?symbol=${encodeURIComponent(sym)}&interval=1week&outputsize=3`)
    ]);
    const pd = d && d.values && d.values[1];
    const pw = w && w.values && w.values[1];
    const pdh = num(pd && pd.high), pdl = num(pd && pd.low), pwh = num(pw && pw.high), pwl = num(pw && pw.low);
    // Nunca se manda un 0/null mezclado como si fuera dato completo — o están las 4 cifras, o se marca no_data
    if (pdh === null || pdl === null || pwh === null || pwl === null) {
      return res.status(200).json({ pdh: null, pdl: null, pwh: null, pwl: null, error: 'no_data' });
    }
    res.json({ pdh, pdl, pwh, pwl });
  } catch (e) {
    res.status(200).json({ pdh: null, pdl: null, pwh: null, pwl: null, error: e.message });
  }
});

// Última vela YA CERRADA para un intervalo intradía/diario dado.
app.get('/history/:symbol/:interval', async (req, res) => {
  const sym = decodeURIComponent(req.params.symbol);
  const interval = req.params.interval;
  if (PLAN_RESTRICTED.has(sym)) return res.status(200).json({ h: null, l: null, c: null, error: 'plan_restricted' });
  try {
    const data = await tdGet(`/time_series?symbol=${encodeURIComponent(sym)}&interval=${interval}&outputsize=3`);
    const closed = data && data.values && data.values[1]; // [0] puede seguir formándose; [1] es la última cerrada
    const h = num(closed && closed.high), l = num(closed && closed.low), c = num(closed && closed.close);
    if (h === null || l === null || c === null) return res.status(200).json({ h: null, l: null, c: null, error: 'no_data' });
    res.json({ h, l, c });
  } catch (e) {
    res.status(200).json({ h: null, l: null, c: null, error: e.message });
  }
});

app.get('/health', (req, res) => res.json({ status: 'ok' }));
app.listen(process.env.PORT || 3000);
