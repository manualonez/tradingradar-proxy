const express = require('express');
const fetch = require('node-fetch');
const cors = require('cors');
const app = express();
app.use(cors());

const API_KEY = process.env.TWELVE_KEY;

app.get('/price/:symbol', async (req, res) => {
  try {
    const url = `https://api.twelvedata.com/price?symbol=${req.params.symbol}&apikey=${API_KEY}`;
    const data = await fetch(url).then(r => r.json());
    res.json(data);
  } catch(e) {
    res.json({ price: null });
  }
});

app.listen(process.env.PORT || 3000);
