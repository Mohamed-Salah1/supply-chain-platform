const nf = (o) => new Intl.NumberFormat('en-US', o);
export const compact = (n, d = 2) => {
  const a = Math.abs(n);
  if (a >= 1e9) return (n / 1e9).toFixed(d) + 'B';
  if (a >= 1e6) return (n / 1e6).toFixed(d) + 'M';
  if (a >= 1e4) return (n / 1e3).toFixed(1) + 'K';
  return nf({ maximumFractionDigits: a < 100 ? 1 : 0 }).format(n);
};
export const money = (n, d = 2) => '$' + compact(n, d);
export const moneyFull = (n) => '$' + nf({ maximumFractionDigits: 0 }).format(n);
export const int = (n) => nf({ maximumFractionDigits: 0 }).format(n ?? 0);
export const dec = (n, d = 2) => nf({ minimumFractionDigits: d, maximumFractionDigits: d }).format(n ?? 0);
export const pct = (x, d = 1) => ((x ?? 0) * 100).toFixed(d) + '%';
const ACR = { usa: 'USA', us: 'US', usca: 'USCA', latam: 'LATAM', tv: 'TV', uk: 'UK', pr: 'PR', rfid: 'RFID', 'o\'brien': "O'Brien" };
export const titleCase = (s) => String(s).replace(/_/g, ' ').toLowerCase().replace(/(^|[\s&/-])([a-z])/g, (m, a, b) => a + b.toUpperCase()).replace(/\b(Usa|Us|Usca|Latam|Tv|Uk)\b/g, (m) => ACR[m.toLowerCase()]);
export const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const shortYm = (ym) => `${monthNames[+ym.slice(5, 7) - 1]} ${ym.slice(2, 4)}`;
