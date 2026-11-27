import { useMemo, useState } from 'react';

/** Client-side sortable table. columns: [{key,label,fmt,align,bar:{max,color}}] */
export default function DataTable({ rows, columns, initialSort, limit, dense }) {
  const [sort, setSort] = useState(initialSort || { key: columns[0].key, dir: -1 });
  const [show, setShow] = useState(limit || rows.length);
  const sorted = useMemo(() => [...rows].sort((a, b) => {
    const x = a[sort.key], y = b[sort.key];
    return sort.dir * (typeof x === 'string' ? x.localeCompare(y) : (x ?? 0) - (y ?? 0));
  }), [rows, sort]);
  const max = useMemo(() => Object.fromEntries(columns.filter((c) => c.bar).map((c) => [c.key, Math.max(...rows.map((r) => Math.abs(r[c.key] || 0)), 1)])), [rows, columns]);
  return (
    <>
      <div className="tbl-wrap" style={{ maxHeight: dense ? 380 : 520 }}>
        <table className="tbl">
          <thead><tr>{columns.map((c) => (
            <th key={c.key} className={`sortable ${c.align === 'r' ? 'r' : ''}`} onClick={() => setSort((s) => ({ key: c.key, dir: s.key === c.key ? -s.dir : (typeof rows[0]?.[c.key] === 'string' ? 1 : -1) }))} aria-sort={sort.key === c.key ? (sort.dir > 0 ? 'ascending' : 'descending') : 'none'}>
              {c.label}{sort.key === c.key ? (sort.dir > 0 ? ' ▲' : ' ▼') : ''}</th>))}</tr></thead>
          <tbody>{sorted.slice(0, show).map((r, i) => (
            <tr key={i}>{columns.map((c) => (
              <td key={c.key} className={c.align === 'r' ? 'r' : ''}>
                {c.bar ? <div className="bar-cell"><i style={{ width: `${(Math.abs(r[c.key]) / max[c.key]) * 100}%`, background: c.bar }} /><span className="num">{c.fmt ? c.fmt(r[c.key], r) : r[c.key]}</span></div> : c.fmt ? c.fmt(r[c.key], r) : r[c.key]}
              </td>))}</tr>))}</tbody>
        </table>
      </div>
      {limit && rows.length > show && <div style={{ textAlign: 'center', paddingTop: 10 }}><button className="btn sm" onClick={() => setShow(rows.length)}>+ {rows.length - show}</button></div>}
    </>
  );
}
