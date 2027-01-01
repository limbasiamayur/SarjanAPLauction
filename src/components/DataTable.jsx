import { useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';

/**
 * A table whose every column can be sorted by clicking its heading.
 * columns: { label, value(row) used for sorting, cell?(row) what is shown }.
 */
export default function DataTable({ label, columns, rows, rowKey, empty = 'Nothing to show yet.' }) {
  const [sort, setSort] = useState(null); // { col, dir: 1 ascending | -1 descending }
  if (!rows.length) return <p className="text-muted">{empty}</p>;
  const sorted = sort
    ? [...rows].sort((a, b) => {
        const x = columns[sort.col].value(a);
        const y = columns[sort.col].value(b);
        const blank = (v) => v === null || v === undefined || v === '';
        if (blank(x) || blank(y)) return blank(x) - blank(y); // empty cells stay at the bottom
        return sort.dir * (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true }));
      })
    : rows;
  const toggle = (col) => setSort(sort?.col === col ? { col, dir: -sort.dir } : { col, dir: typeof columns[col].value(rows[0]) === 'number' ? -1 : 1 });
  return (
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={label}>
      <table className="w-full text-left">
        <thead className="text-sm text-muted">
          <tr>
            {columns.map((c, i) => {
              const Icon = sort?.col !== i ? ArrowUpDown : sort.dir === 1 ? ArrowUp : ArrowDown;
              return (
                <th key={c.label} scope="col" aria-sort={sort?.col === i ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'} className="font-semibold">
                  <button onClick={() => toggle(i)} className="flex min-h-10 items-center gap-1 rounded-lg px-2 text-left hover:bg-paper hover:text-navy">
                    {c.label} <Icon size={14} className="shrink-0" aria-hidden />
                  </button>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className="num">
          {sorted.map((row) => (
            <tr key={rowKey(row)} className="border-t border-line align-top hover:bg-paper">
              {columns.map((c, i) => {
                const content = c.cell ? c.cell(row) : c.value(row);
                return i === 0 ? (
                  <th key={c.label} scope="row" className="px-2 py-2.5 font-bold text-navy2">{content}</th>
                ) : (
                  <td key={c.label} className="px-2 py-2.5">{content}</td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
