# Forecaster

[Русский](README.md) · [Open demo](https://morty00933.github.io/forecaster/#lab) · [Replenishment](https://morty00933.github.io/forecaster/#supply)

[24-second overview with English subtitles](https://morty00933.github.io/Morty00933/cases/forecaster-en.html) · [Model selection case in Russian](docs/choice.md) · [Local React and FastAPI editor](review/)

Open **Model Lab → Эксперименты** to shift a promotion, estimate holding costs and lost margin, inspect weekly SHAP contributions for CatBoost and LightGBM, or compare four rolling forecasts with the original 52-week plan.

Explore 762 synthetic products, compare sales and order forecasts, edit a plan and calculate replenishment. The dashboard is in Russian. Plans stay in the browser. The hosted demo uses a dated snapshot. The local server also computes paired confidence intervals.

1. Choose a product or filter by category, subcategory or the top 100.
2. Open [Model Lab](https://morty00933.github.io/forecaster/#lab) to compare 33 mathematical and six ML variants per target. Inspect feature importance and the calendar waterfall, blend forecasts, or select a model per SKU using 13, 26 or 39 weeks and score it on the remaining weeks. The 33 lead-time scenarios are gross requirements derived from sales.
3. For replenishment choose a sales forecast, enter stock, receipts, lead time, reserve, batch size and daily capacity. The simulation shows shortages, suggested quantities and arrival dates. It does not submit orders.

Run `docker compose up --build -d --wait` and open [localhost](http://127.0.0.1:8787). Stop with `docker compose down`. Run `python check.py` after building the image and `node tests/supply.cjs` to check the stock ledger.

[Mathematics](https://github.com/Morty00933/forecast-math) · [Machine learning](https://github.com/Morty00933/forecast-ml) · [Evaluation](https://github.com/Morty00933/forecast-evaluation) · [Integration](bakery/lab.py)

## Reproduce the historical comparison

Use Python 3.11 and Node.js 24. Run these commands from the repository root.

```sh
python -m pip install -r requirements.txt
python pages.py
python results.py
python -m unittest discover -s tests -p release.py
node tests/snapshot.cjs
node tests/results.cjs
```

The [historical report](https://morty00933.github.io/forecaster/results.json) comes from the same 24 blocks per target used by the demo. The portfolio imports that report without retraining. CI checks the release, dates, SKU order, duplicate rows and numerical agreement between Python and JavaScript for a single item, the top 100 and all 762 items. The comparison covers 30 December 2024 through 28 December 2025. All results are descriptive and use synthetic data.
