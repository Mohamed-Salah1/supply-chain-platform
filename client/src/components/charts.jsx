import { Bar, BarChart, CartesianGrid, Cell, ComposedChart, LabelList, Legend as RLegend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis, Area, AreaChart, ReferenceLine } from 'recharts';
import { titleCase } from '../lib/format.js';

export const C = ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s4)', 'var(--s5)', 'var(--s6)'];
const trunc = (s, n = 24) => (String(s).length > n ? String(s).slice(0, n - 1) + '…' : String(s));
const AX = { tick: { fontSize: 11.5 }, tickLine: false, axisLine: { stroke: 'var(--line)' } };

export function Legend({ items }) {
  if (!items || items.length < 2) return null;
  return <div className="legend">{items.map((s) => <span key={s.label}><i style={{ background: s.color }} />{s.label}</span>)}</div>;
}

function Tip({ active, payload, label, series, labelFmt }) {
  if (!active || !payload?.length) return null;
  const find = (p) => series?.find((s) => s.key === p.dataKey) || {};
  return (
    <div className="ctip">
      <b>{labelFmt ? labelFmt(label ?? payload[0]?.payload?.name) : titleCase(label ?? payload[0]?.payload?.name ?? '')}</b>
      {payload.map((p) => { const s = find(p); return <div key={p.dataKey}><span><i style={{ background: s.color || p.color || p.fill }} />{s.label || p.name}</span><b style={{ margin: 0 }} className="num">{(s.fmt || ((v) => v))(p.value)}</b></div>; })}
    </div>
  );
}
const seriesLegend = (series) => series.map((s) => ({ label: s.label, color: s.color }));

/** Horizontal bars. Single series gets value labels; multiple series get a legend. onSelect enables click-to-filter. */
export function HBars({ data, series, nameKey = 'name', onSelect, selected = [], nameFmt = titleCase, rowH = 27, labelW }) {
  const h = Math.max(150, data.length * (series.length > 1 ? rowH + series.length * 9 : rowH) + 36);
  const w = labelW || Math.min(190, Math.max(70, Math.max(...data.map((d) => trunc(nameFmt(d[nameKey])).length), 4) * 6.4));
  const s1 = series[0];
  return (
    <>
      <Legend items={seriesLegend(series)} />
      <ResponsiveContainer width="100%" height={h}>
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: series.length === 1 ? 64 : 12, left: 0, bottom: 0 }} barCategoryGap={series.length > 1 ? '22%' : '28%'}>
          <CartesianGrid horizontal={false} />
          <XAxis type="number" {...AX} tickFormatter={s1.axisFmt || s1.fmt} />
          <YAxis type="category" dataKey={nameKey} width={w} {...AX} axisLine={false} tickFormatter={(v) => trunc(nameFmt(v))} interval={0} />
          <Tooltip content={<Tip series={series} labelFmt={(l) => nameFmt(l)} />} cursor={{ fill: 'color-mix(in srgb, var(--accent) 8%, transparent)' }} />
          {series.map((s) => (
            <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color} radius={[0, 4, 4, 0]} maxBarSize={series.length > 1 ? 10 : 15} onClick={onSelect ? (d) => onSelect(d[nameKey]) : undefined} style={onSelect ? { cursor: 'pointer' } : undefined}>
              {series.length === 1 && data.map((d, i) => <Cell key={i} fill={s.color} fillOpacity={!selected.length || selected.includes(d[nameKey]) ? 1 : 0.35} />)}
              {series.length === 1 && <LabelList dataKey={s.key} position="right" formatter={s.fmt} style={{ fontSize: 11.5, fill: 'var(--text-2)', fontVariantNumeric: 'tabular-nums' }} />}
            </Bar>
          ))}
        </BarChart>
      </ResponsiveContainer>
    </>
  );
}

export function VBars({ data, series, nameKey = 'name', height = 260, nameFmt = (v) => v, onSelect, selected = [], stacked, rotate, labels }) {
  const s1 = series[0];
  return (
    <>
      <Legend items={seriesLegend(series)} />
      <ResponsiveContainer width="100%" height={height}>
        <BarChart data={data} margin={{ top: labels ? 18 : 6, right: 8, left: 0, bottom: rotate ? 28 : 0 }}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey={nameKey} {...AX} interval={0} angle={rotate ? -30 : 0} textAnchor={rotate ? 'end' : 'middle'} height={rotate ? 60 : 30} tickFormatter={(v) => trunc(nameFmt(v), 16)} />
          <YAxis {...AX} axisLine={false} width={52} tickFormatter={s1.axisFmt || s1.fmt} />
          <Tooltip content={<Tip series={series} labelFmt={nameFmt} />} cursor={{ fill: 'color-mix(in srgb, var(--accent) 8%, transparent)' }} />
          {series.map((s) => (
            <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color} stackId={stacked ? 'a' : undefined} radius={stacked ? 0 : [4, 4, 0, 0]} maxBarSize={stacked ? 46 : series.length > 1 ? 18 : 34} onClick={onSelect ? (d) => onSelect(d[nameKey]) : undefined} style={onSelect ? { cursor: 'pointer' } : undefined}>
              {series.length === 1 && data.map((d, i) => <Cell key={i} fillOpacity={!selected.length || selected.includes(d[nameKey]) ? 1 : 0.35} />)}
              {labels && series.length === 1 && <LabelList dataKey={s.key} position="top" formatter={s.fmt} style={{ fontSize: 11, fill: 'var(--text-2)' }} />}
            </Bar>
          ))}
        </BarChart>
      </ResponsiveContainer>
    </>
  );
}

export function Trend({ data, xKey = 'ym', series, height = 260, xFmt = (v) => v, area, refY, xEvery }) {
  const s1 = series[0];
  const Chart = area ? AreaChart : LineChart;
  return (
    <>
      <Legend items={seriesLegend(series)} />
      <ResponsiveContainer width="100%" height={height}>
        <Chart data={data} margin={{ top: 8, right: 14, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey={xKey} {...AX} tickFormatter={xFmt} interval={xEvery ?? 'preserveStartEnd'} minTickGap={28} />
          <YAxis {...AX} axisLine={false} width={52} tickFormatter={s1.axisFmt || s1.fmt} domain={s1.domain} />
          <Tooltip content={<Tip series={series} labelFmt={xFmt} />} cursor={{ stroke: 'var(--text-3)', strokeDasharray: '3 3' }} />
          {refY != null && <ReferenceLine y={refY} stroke="var(--text-3)" strokeDasharray="4 4" />}
          {series.map((s) => area
            ? <Area key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={s.color} fill={s.color} fillOpacity={0.14} strokeWidth={2} dot={false} activeDot={{ r: 4, stroke: 'var(--surface)', strokeWidth: 2 }} />
            : <Line key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={s.color} strokeWidth={2} strokeDasharray={s.dash} dot={false} activeDot={{ r: 4.5, stroke: 'var(--surface)', strokeWidth: 2 }} />)}
        </Chart>
      </ResponsiveContainer>
    </>
  );
}

/** Donut with a clickable legend list. More than 5 slices fold into "Other". */
export function Donut({ data, nameKey = 'name', valueKey, center, centerSub, fmt = (v) => v, onSelect, selected = [], max = 5, nameFmt = titleCase, stack }) {
  const sorted = [...data].sort((a, b) => b[valueKey] - a[valueKey]);
  let slices = sorted;
  if (sorted.length > max + 1) { slices = sorted.slice(0, max); slices.push({ [nameKey]: 'Other', [valueKey]: sorted.slice(max).reduce((s, d) => s + d[valueKey], 0), _other: true }); }
  const total = slices.reduce((s, d) => s + d[valueKey], 0) || 1;
  const col = (i, d) => (d._other ? 'var(--text-3)' : C[i % C.length]);
  return (
    <div className={`donut-wrap ${stack ? 'stack' : ''}`}>
      <div style={{ position: 'relative', height: 200 }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={slices} dataKey={valueKey} nameKey={nameKey} innerRadius="62%" outerRadius="94%" paddingAngle={2} stroke="var(--surface)" strokeWidth={2} onClick={onSelect ? (d) => !d._other && onSelect(d[nameKey]) : undefined}>
              {slices.map((d, i) => <Cell key={i} fill={col(i, d)} fillOpacity={!selected.length || selected.includes(d[nameKey]) ? 1 : 0.35} style={onSelect && !d._other ? { cursor: 'pointer' } : undefined} />)}
            </Pie>
            <Tooltip content={({ active, payload }) => active && payload?.length ? <div className="ctip"><b>{nameFmt(payload[0].payload[nameKey])}</b><div><span>{fmt(payload[0].value)}</span><b style={{ margin: 0 }}>{((payload[0].value / total) * 100).toFixed(1)}%</b></div></div> : null} />
          </PieChart>
        </ResponsiveContainer>
        {center && <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', pointerEvents: 'none', textAlign: 'center' }}><div><div style={{ fontFamily: 'var(--font-display)', fontSize: 21, fontWeight: 700 }}>{center}</div>{centerSub && <div className="hint">{centerSub}</div>}</div></div>}
      </div>
      <div className="donut-list">
        {slices.map((d, i) => (
          <button key={i} onClick={() => onSelect && !d._other && onSelect(d[nameKey])} style={{ cursor: onSelect && !d._other ? 'pointer' : 'default' }}>
            <i style={{ background: col(i, d) }} /><span title={d[nameKey]}>{nameFmt(d[nameKey])}</span><b className="num">{((d[valueKey] / total) * 100).toFixed(1)}%</b>
          </button>
        ))}
      </div>
    </div>
  );
}

/** Generic heat grid. get(row,col) -> {v, label, sub} | null ; scale maps 0..1 to the heat ramp. */
export function HeatGrid({ rows, cols, get, min = 0, max = 1, ramp = 'heat', rowFmt = titleCase, colFmt = titleCase, rowLabelW = 120 }) {
  const lvl = (v) => Math.max(0, Math.min(5, Math.round(((v - min) / (max - min || 1)) * 5)));
  return (
    <div className="heat" style={{ gridTemplateColumns: `${rowLabelW}px repeat(${cols.length}, minmax(70px, 1fr))`, overflowX: 'auto' }}>
      <div />
      {cols.map((c) => <div key={c} className="h-t">{colFmt(c)}</div>)}
      {rows.map((r) => (
        <div key={r} style={{ display: 'contents' }}>
          <div className="h-l">{rowFmt(r)}</div>
          {cols.map((c) => {
            const cell = get(r, c);
            if (!cell) return <div key={c} className="h-c" style={{ background: 'var(--surface-2)', color: 'var(--text-3)' }}>–</div>;
            const l = lvl(cell.v);
            return <div key={c} className="h-c" title={`${titleCase(r)} / ${titleCase(c)}`} style={{ background: `var(--${ramp}-${l})`, color: l >= (ramp === 'heat' ? 3 : 4) ? '#fff' : 'var(--text)' }}>{cell.label}{cell.sub && <small>{cell.sub}</small>}</div>;
          })}
        </div>
      ))}
    </div>
  );
}

export function ScatterXY({ data, xLabel, yLabel, fmt = (v) => v, height = 280, color = 'var(--s1)' }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <ScatterChart margin={{ top: 8, right: 14, left: 0, bottom: 18 }}>
        <CartesianGrid />
        <XAxis type="number" dataKey="actual" name={xLabel} {...AX} tickFormatter={fmt} label={{ value: xLabel, position: 'insideBottom', offset: -10, fill: 'var(--text-2)', fontSize: 11.5 }} />
        <YAxis type="number" dataKey="predicted" name={yLabel} {...AX} axisLine={false} width={52} tickFormatter={fmt} />
        <ZAxis range={[26, 26]} />
        <ReferenceLine segment={[{ x: -400, y: -400 }, { x: 400, y: 400 }]} stroke="var(--text-3)" strokeDasharray="4 4" />
        <Tooltip cursor={{ strokeDasharray: '3 3' }} content={({ active, payload }) => active && payload?.length ? <div className="ctip"><div><span>{xLabel}</span><b style={{ margin: 0 }}>{fmt(payload[0].payload.actual)}</b></div><div><span>{yLabel}</span><b style={{ margin: 0 }}>{fmt(payload[0].payload.predicted)}</b></div></div> : null} />
        <Scatter data={data} fill={color} fillOpacity={0.55} />
      </ScatterChart>
    </ResponsiveContainer>
  );
}
export { ComposedChart, Bar, Line, XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer, RLegend };
