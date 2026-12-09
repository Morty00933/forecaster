# Forecaster

[Русский](README.md) · [Open demo](https://morty00933.github.io/forecaster/#lab) · [Replenishment](https://morty00933.github.io/forecaster/#supply)

[15-second overview](docs/tour.mp4) · [Model selection case in Russian](docs/choice.md) · [Local React and FastAPI editor](review/)

Explore 762 synthetic products, compare sales and order forecasts, edit a plan and calculate replenishment. The dashboard is in Russian. Plans stay in the browser. The hosted demo uses a dated snapshot. The local server also computes paired confidence intervals.

1. Choose a product or filter by category, subcategory or the top 100.
2. Open the annual comparison for 33 mathematical and six ML variants per target. The waterfall explains the weekday event model. The 33 lead-time scenarios are gross requirements, not additional estimators.
3. For replenishment choose a sales forecast, enter stock, receipts, lead time, reserve, batch size and daily capacity. The simulation shows shortages, suggested quantities and arrival dates. It does not submit orders.

Run `docker compose up --build -d --wait` and open [localhost](http://127.0.0.1:8787). Stop with `docker compose down`. Run `python check.py` after building the image and `node tests/supply.cjs` to check the stock ledger.

[Mathematics](https://github.com/Morty00933/forecast-math) · [Machine learning](https://github.com/Morty00933/forecast-ml) · [Evaluation](https://github.com/Morty00933/forecast-evaluation) · [Integration](bakery/lab.py)
