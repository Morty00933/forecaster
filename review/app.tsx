import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";

type Product = { sku: string; label: string; base: number };
type Entry = {
  version: number;
  units: number;
  recorded: string;
  reason: string;
};
type Plan = Product & {
  week: string;
  units: number;
  version: number;
  history: Entry[];
};

class StalePlan extends Error {}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const data = await response.json();
  if (response.status === 409) throw new StalePlan();
  if (!response.ok)
    throw Error(
      typeof data.detail === "string"
        ? data.detail
        : "Проверьте объём и причину правки",
    );
  return data;
}

function App() {
  const [products, setProducts] = useState<Product[]>([]);
  const [plan, setPlan] = useState<Plan>();
  const [units, setUnits] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState(false);
  const [busy, setBusy] = useState(false);
  function accept(p: Plan) {
    setConflict(false);
    setPlan(p);
    setUnits(String(p.units));
    setReason("");
  }
  async function load(sku?: string) {
    setBusy(true);
    setError("");
    try {
      if (!sku) {
        const list = await request<Product[]>("/api/products");
        setProducts(list);
        sku = list[0].sku;
      }
      accept(await request<Plan>("/api/plans/" + sku));
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void load();
  }, []);
  async function older(current: Plan) {
    setBusy(true);
    setError("");
    try {
      const before = current.history[current.history.length - 1].version;
      const rows = await request<Entry[]>(
        "/api/plans/" + current.sku + "/history?before=" + before,
      );
      setPlan({ ...current, history: [...current.history, ...rows] });
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }
  const n = Number(units);
  const valid = units !== "" && Number.isInteger(n) && n >= 0 && n <= 1000000;
  const delta = plan && valid ? n - plan.base : null;
  const dirty = !!plan && (units !== String(plan.units) || reason !== "");
  function reset(sku?: string) {
    if (!dirty || window.confirm("Сбросить несохранённую правку?"))
      void load(sku);
  }
  async function save() {
    if (!plan || busy || conflict) return;
    setBusy(true);
    setError("");
    try {
      accept(
        await request<Plan>("/api/plans/" + plan.sku, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ version: plan.version, units: n, reason }),
        }),
      );
    } catch (e) {
      if (e instanceof StalePlan) {
        setConflict(true);
      } else {
        setError(String(e));
      }
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <header>
        Forecaster / Учебный пример · <a href="/docs">Описание API</a>
      </header>
      <h1>Проверка недельного плана</h1>
      {conflict && plan && (
        <div role="alert">
          План изменился. Ваша правка пока в форме. Сверьте её с новой версией.
          <button
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setError("");
              try {
                setPlan(await request<Plan>("/api/plans/" + plan.sku));
                setConflict(false);
              } catch (e) {
                setError(String(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            Обновить план, сохранив черновик
          </button>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      {!plan && (
        <button disabled={busy} onClick={() => reset()}>
          Загрузить план
        </button>
      )}
      {plan && (
        <>
          <section>
            <label>
              Товар
              <select
                disabled={busy}
                value={plan.sku}
                onChange={(e) => reset(e.target.value)}
              >
                {products.map((p) => (
                  <option key={p.sku} value={p.sku}>
                    {p.sku} · {p.label}
                  </option>
                ))}
              </select>
            </label>
            <small>
              Неделя с {plan.week.split("-").reverse().join(".")} · Объём в
              упаковках
            </small>
            <div className="stats">
              <div>
                Модель<strong>{plan.base}</strong>
              </div>
              <div>
                Сохранено<strong>{plan.units}</strong>
              </div>
              <div>
                Разница с моделью
                <strong>
                  {delta === null ? "—" : (delta > 0 ? "+" : "") + delta}
                </strong>
              </div>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void save();
              }}
            >
              <label>
                Новый план
                <input
                  type="number"
                  min={0}
                  max={1000000}
                  step={1}
                  required
                  disabled={busy}
                  value={units}
                  onChange={(e) => setUnits(e.target.value)}
                />
              </label>
              <label>
                Причина изменения
                <input
                  maxLength={180}
                  required
                  disabled={busy}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </label>
              <button
                type="submit"
                disabled={busy || conflict || !valid || !reason.trim() || n === plan.units}
              >
                Сохранить правку
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => reset(plan.sku)}
              >
                Обновить данные
              </button>
            </form>
          </section>
          <section aria-live="polite">
            <h2>История правок · версия {plan.version}</h2>
            {!plan.history.length && "Пока используется прогноз модели."}
            {plan.history.map((v) => (
              <article key={v.version}>
                <small>
                  №{v.version} · {new Date(v.recorded).toLocaleString("ru-RU")}
                </small>
                <div>
                  <b>{v.units} уп.</b> — {v.reason}
                </div>
              </article>
            ))}
            {plan.version > plan.history.length && (
              <button disabled={busy} onClick={() => older(plan)}>
                Показать предыдущие правки
              </button>
            )}
          </section>
        </>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
