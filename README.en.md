# Forecaster

[Русский](README.md) · [Open demo](https://morty00933.github.io/forecaster/#lab) · [Replenishment](https://morty00933.github.io/forecaster/#supply)

[24-second overview](docs/tour.mp4) · [Model selection case in Russian](docs/choice.md) · [Local React and FastAPI editor](review/)

Open **Model Lab → Эксперименты** to shift a promotion, estimate holding costs and lost margin, inspect weekly SHAP contributions for CatBoost and LightGBM, or compare four rolling forecasts with the original 52-week plan.

Explore 762 synthetic products, compare sales and order forecasts, edit a plan and calculate replenishment. The dashboard is in Russian. Plans stay in the browser. The hosted demo uses a dated snapshot. The local server also computes paired confidence intervals.

1. Choose a product or filter by category, subcategory or the top 100.
2. Open [Model Lab](https://morty00933.github.io/forecaster/#lab) to compare 33 mathematical and six ML variants per target. Inspect feature importance and the calendar waterfall, blend forecasts, or select a model per SKU using 13, 26 or 39 weeks and score it on the remaining weeks. The 33 lead-time scenarios are gross requirements derived from sales.
3. For replenishment choose a sales forecast, enter stock, receipts, lead time, reserve, batch size and daily capacity. The simulation shows shortages, suggested quantities and arrival dates. It does not submit orders.

Run `docker compose up --build -d --wait` and open [localhost](http://127.0.0.1:8787). Stop with `docker compose down`. Run `python check.py` after building the image and `node tests/supply.cjs` to check the stock ledger.

[Mathematics](https://github.com/Morty00933/forecast-math) · [Machine learning](https://github.com/Morty00933/forecast-ml) · [Evaluation](https://github.com/Morty00933/forecast-evaluation) · [Integration](bakery/lab.py)
