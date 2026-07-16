# Lead Scout

React app that turns a Faire orders CSV into a product + geography lead finder.

Your export only contains **existing buyers**. Lead Scout:

1. Groups clients by **product type / theme** and **city / state**
2. Scores nearby **non-client ZIP codes** by proximity to buyer demand
3. Uses the **Google Places API** to pull potential lead **names, addresses, phones, and websites** (LGBTQ-owned / women-owned focused queries), excluding existing clients

## Run

```bash
cd faire-lead-finder
npm install
cp .env.example .env.local
# Edit .env.local and set VITE_GOOGLE_PLACES_API_KEY
npm run dev
```

Open the local URL Vite prints (usually http://localhost:5173).

### Google Places API setup

1. In [Google Cloud Console](https://console.cloud.google.com/), enable **Places API (New)**
2. Create an API key
3. Restrict the key to your HTTP referrers (`http://localhost:5173/*`, etc.)
4. Put the key in `.env.local` as `VITE_GOOGLE_PLACES_API_KEY=...`
5. Restart `npm run dev`

## Refresh Faire data

Replace the source CSV path in `scripts/build_data.py` if needed, then:

```bash
python scripts/build_data.py
```

Requires `pandas`, `numpy`, `pgeocode`, and `scikit-learn`.
