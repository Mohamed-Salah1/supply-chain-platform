import { NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { useT } from '../../i18n/index.jsx';
import '../../styles/admin.css';
import AdminOverview from './AdminOverview.jsx';
import Users from './Users.jsx';
import Access from './Access.jsx';
import Audit from './Audit.jsx';
import DataAdmin from './DataAdmin.jsx';

export default function Admin() {
  const { t } = useT();
  const tabs = [['', 'overview'], ['users', 'users'], ['access', 'access'], ['audit', 'audit'], ['data', 'data']];
  return (
    <>
      <nav className="ad-tabs" aria-label="Admin">{tabs.map(([to, k]) => <NavLink key={k} end to={`/app/admin/${to}`.replace(/\/$/, '')}>{t('ad.tab.' + k)}</NavLink>)}</nav>
      <Routes>
        <Route index element={<AdminOverview />} /><Route path="users" element={<Users />} />
        <Route path="access" element={<Access />} /><Route path="audit" element={<Audit />} /><Route path="data" element={<DataAdmin />} />
        <Route path="*" element={<Navigate to="/app/admin" replace />} />
      </Routes>
    </>
  );
}
