import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './lib/auth.jsx';
import { FiltersProvider } from './lib/filters.jsx';
import { useT } from './i18n/index.jsx';
import Layout from './components/Layout.jsx';
import { Loading } from './components/ui.jsx';
import Login from './pages/Login.jsx';
import Overview from './pages/Overview.jsx';
import Sales from './pages/Sales.jsx';
import Shipping from './pages/Shipping.jsx';
import Customers from './pages/Customers.jsx';
import Predictive from './pages/Predictive.jsx';
import Records from './pages/Records.jsx';
const Landing = lazy(() => import('./pages/Landing.jsx'));
const Admin = lazy(() => import('./pages/admin/Admin.jsx'));

function Protected({ page, admin, children }) {
  const { user, loading, can, isAdmin } = useAuth(); const { t } = useT(); const loc = useLocation();
  if (loading) return <Loading />;
  if (!user) return <Navigate to="/login" state={{ from: loc }} replace />;
  if ((page && !can(page)) || (admin && !isAdmin)) return <div className="state"><h3>{t('state.noaccess')}</h3><p>{t('state.noaccessHint')}</p></div>;
  return children;
}
function Home() { const { user } = useAuth(); return <Navigate to={`/app/${user.pages[0] || 'overview'}`} replace />; }

export default function App() {
  const { user, loading } = useAuth();
  return (
    <FiltersProvider>
      <Suspense fallback={<Loading />}>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={!loading && user ? <Navigate to="/app" replace /> : <Login />} />
          <Route path="/app" element={<Protected><Layout /></Protected>}>
            <Route index element={<Home />} />
            <Route path="overview" element={<Protected page="overview"><Overview /></Protected>} />
            <Route path="sales" element={<Protected page="sales"><Sales /></Protected>} />
            <Route path="shipping" element={<Protected page="shipping"><Shipping /></Protected>} />
            <Route path="customers" element={<Protected page="customers"><Customers /></Protected>} />
            <Route path="predictive" element={<Protected page="predictive"><Predictive /></Protected>} />
            <Route path="records" element={<Protected page="records"><Records /></Protected>} />
            <Route path="admin/*" element={<Protected admin><Admin /></Protected>} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </FiltersProvider>
  );
}
