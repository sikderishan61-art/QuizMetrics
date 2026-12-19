import { formatNumber } from "../lib/format";

export interface BarItem {
  label: string;
  value: number;
}

interface BarListProps {
  items: BarItem[];
  /** Describes what the numbers count, e.g. "students". */
  unit: string;
}

/**
 * Horizontal bars drawn with CSS. The numbers are real text, so the chart is fully
 * readable without seeing the bars (which are hidden from assistive technology).
 */
export function BarList({ items, unit }: BarListProps) {
  const max = Math.max(1, ...items.map((item) => item.value));
  return (
    <ul className="bars">
      {items.map((item) => (
        <li key={item.label} className="bars__row">
          <span className="bars__label">{item.label}</span>
          <span className="bars__track" aria-hidden="true">
            <span className="bars__fill" style={{ width: `${(item.value / max) * 100}%` }} />
          </span>
          <span className="bars__value">
            {formatNumber(item.value)} <span className="visually-hidden">{unit}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
