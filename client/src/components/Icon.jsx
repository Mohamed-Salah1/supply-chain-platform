const P = {
  overview: 'M3 13h7V3H3zM14 21h7v-9h-7zM14 3v6h7V3zM3 21h7v-5H3z',
  sales: 'M3 17l6-6 4 4 8-8M14 7h7v7',
  shipping: 'M2 7h12v9H2zM14 10h4l3 3v3h-7M6 19a1.8 1.8 0 100-.01M17 19a1.8 1.8 0 100-.01',
  customers: 'M16 11a4 4 0 10-8 0 4 4 0 008 0zM4 21c0-4 3.6-6 8-6s8 2 8 6',
  predictive: 'M12 3l2.4 5.3L20 9l-4.2 3.8L17 18.5 12 15.7 7 18.5l1.2-5.7L4 9l5.6-.7z',
  records: 'M4 5h16M4 10h16M4 15h16M4 20h10',
  admin: 'M12 3l8 3v6c0 5-3.4 8-8 9-4.6-1-8-4-8-9V6zM9 12l2 2 4-4',
  menu: 'M4 6h16M4 12h16M4 18h16', sun: 'M12 4v2M12 18v2M4 12h2M18 12h2M6.3 6.3l1.4 1.4M16.3 16.3l1.4 1.4M6.3 17.7l1.4-1.4M16.3 7.7l1.4-1.4M12 9a3 3 0 100 6 3 3 0 000-6z',
  contrast: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 3v18M12 7.5h4M12 12h5M12 16.5h4', moon: 'M20 14.5A8 8 0 019.5 4 8 8 0 1020 14.5z', globe: 'M12 3a9 9 0 100 18 9 9 0 000-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
  truck: 'M2 7h12v9H2zM14 10h4l3 3v3h-7M6 19a1.8 1.8 0 100-.01M17 19a1.8 1.8 0 100-.01', lock: 'M6 11h12v9H6zM8 11V8a4 4 0 018 0v3', shield: 'M12 3l8 3v6c0 5-3.4 8-8 9-4.6-1-8-4-8-9V6z',
  download: 'M12 4v11M7 11l5 5 5-5M5 20h14', filter: 'M3 5h18l-7 8v6l-4 2v-8z',
};
export default function Icon({ name, size = 18, stroke = 1.8 }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={P[name] || P.overview} /></svg>;
}
