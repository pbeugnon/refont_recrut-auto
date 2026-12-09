import type { CSSProperties } from "react";
import type { Need } from "../../../domaine/data/need";

// Speedway 01e « Conditions »: the client's daily budget against the market of the target profiles.
// A market above the budget is hatched (the assistant's warning, as in the mockup); the legend
// says everything in words, the bar itself is decoration.

type Budget = NonNullable<Need["budget"]>;

const NUMBER = new Intl.NumberFormat("fr-FR");
const euros = (n: number) => `${NUMBER.format(n)} €`;

/** Rounded bounds of the axis (600 € … 1 100 € in the mockup), at least 500 € wide. */
function scaleOf(b: Budget): { lo: number; hi: number } {
  const all = [b.min, b.max, ...b.market.flatMap((m) => [m.min, m.max])];
  const lo = Math.max(0, Math.floor((Math.min(...all) - 50) / 100) * 100);
  const hi = Math.max(lo + 500, Math.ceil((Math.max(...all) + 50) / 100) * 100);
  return { lo, hi };
}

/** A market the budget does not cover. */
export function aboveBudget(b: Budget, market: Budget["market"][number]): boolean {
  return market.max > b.max;
}

export function BudgetBar({ budget, city }: { budget: Budget; city?: string }) {
  const { lo, hi } = scaleOf(budget);
  const span = hi - lo;
  const place = (min: number, max: number): CSSProperties => ({
    left: `${((min - lo) / span) * 100}%`,
    width: `${(Math.max(0, max - min) / span) * 100}%`,
  });
  const where = city ? ` à ${city}` : "";
  // Hatched markets first, the others over them (multiply, as in the mockup).
  const markets = [...budget.market].sort((a, b) => Number(aboveBudget(budget, b)) - Number(aboveBudget(budget, a)));

  return (
    <div className="rc-budget">
      <div className="rc-budget__bar" aria-hidden="true">
        <span className="rc-budget__track" />
        <span className="rc-budget__client" style={place(budget.min, budget.max)} title={`Budget client : ${NUMBER.format(budget.min)} à ${euros(budget.max)}`} />
        {markets.map((m) => (
          <span
            key={m.label}
            className={aboveBudget(budget, m) ? "rc-budget__market is-above" : "rc-budget__market"}
            style={place(m.min, m.max)}
            title={`Marché ${m.label}${where} : ${NUMBER.format(m.min)} à ${euros(m.max)}`}
          />
        ))}
      </div>
      <div className="rc-budget__axis" aria-hidden="true">
        <span>{euros(lo)}</span>
        <span>{euros((lo + hi) / 2)}</span>
        <span>{euros(hi)}</span>
      </div>
      <ul role="list" className="rc-budget__legend">
        <li>
          <i className="rc-swatch rc-swatch--client" aria-hidden="true" />
          Budget client {NUMBER.format(budget.min)}–{euros(budget.max)}
        </li>
        {budget.market.map((m) => (
          <li key={m.label}>
            <i className={aboveBudget(budget, m) ? "rc-swatch rc-swatch--above" : "rc-swatch rc-swatch--market"} aria-hidden="true" />
            Marché {m.label} {NUMBER.format(m.min)}–{euros(m.max)}
            {aboveBudget(budget, m) && <span className="sr-only"> (au-dessus du budget)</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}
