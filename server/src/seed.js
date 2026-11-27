import bcrypt from 'bcryptjs';
import { config } from './config.js';
import { store } from './store/index.js';
import { sanitizeScope } from './query.js';
import { D } from './dataset.js';

const ALL = ['overview', 'sales', 'shipping', 'customers', 'predictive', 'records'];
const mk = (name, email, password, role, pages, canExport, scope = {}, title = '') => ({
  name, email: email.toLowerCase(), role, title, active: true,
  passwordHash: bcrypt.hashSync(password, 10), pages, canExport, scope: sanitizeScope(scope),
});

export async function seed() {
  if ((await store.listUsers()).length) return;
  const addUser = (u) => store.createUser(u);
  await addUser(mk('System Admin', config.adminEmail, config.adminPassword, 'admin', ALL, true, {}, 'Platform administrator'));
  if (!config.demoMode) return;
  const pw = 'Demo@123';
  const region = (...r) => r.filter((x) => D.dicts.region.includes(x));
  await addUser(mk('Ahmed Mostafa', 'europe@supplychain.com', pw, 'manager', ALL, true, { markets: ['EUROPE'] }, 'Europe market manager'));
  await addUser(mk('Sara Hassan', 'latam@supplychain.com', pw, 'analyst', ['overview', 'sales', 'shipping', 'customers', 'predictive'], false, { markets: ['LATAM'] }, 'LATAM analyst'));
  await addUser(mk('Omar Khaled', 'logistics@supplychain.com', pw, 'analyst', ['overview', 'shipping', 'predictive', 'records'], true, {}, 'Logistics analyst (all markets, shipping only)'));
  await addUser(mk('Nour Adel', 'golf@supplychain.com', pw, 'viewer', ['overview', 'sales'], false, { departments: ['GOLF', 'FOOTWEAR', 'APPAREL'] }, 'Product line viewer'));
  await addUser(mk('Youssef Ali', 'corporate@supplychain.com', pw, 'manager', ALL, true, { markets: ['USCA', 'AFRICA'], segments: ['CORPORATE'] }, 'Corporate accounts, USCA + Africa'));
  await addUser(mk('Maya Samir', 'asia@supplychain.com', pw, 'viewer', ['overview', 'sales', 'shipping'], false,
    { markets: ['PACIFIC ASIA'], regions: region('SOUTHEAST ASIA', 'SOUTH ASIA'), years: [2017, 2018] }, 'Asia viewer, 2017-2018 only'));
  console.log('[seed] admin + demo users created');
}
