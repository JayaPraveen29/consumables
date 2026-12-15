// App.jsx - routing and role-based access (same pattern as the payroll app).
import { useState } from "react";
import { BrowserRouter, Routes, Route, Navigate, NavLink } from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";
import ProtectedRoute from "./components/ProtectedRoute";
import LoginPage from "./pages/LoginPage/LoginPage";
import AwaitingApproval from "./pages/AwaitingApproval/AwaitingApproval";
import DataEntry from "./pages/DataEntry/DataEntry";
import Bills from "./pages/Bills/Bills";
import Approvals from "./pages/Approvals/Approvals";
import { homePath, canUseEntries, canApprove, roleLabel } from "./lib/permissions";

const Icon = ({ children }) => <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">{children}</svg>;

function Shell({ children }) {
  const { profile, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const initials = String(profile.name || "?").trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  return (
    <div className="app-shell">
      <button className="menu-btn" onClick={() => setOpen(true)} aria-label="Open menu">
        <Icon><path d="M3 6h18M3 12h18M3 18h18" /></Icon>
      </button>
      {open && <div className="scrim" onClick={() => setOpen(false)} />}
      <aside className={`sidebar ${open ? "open" : ""}`}>
        <div className="side-brand">
          <span className="mono-mark">ST</span>
          <div><strong>Consumables</strong></div>
        </div>
        <nav onClick={() => setOpen(false)}>
          <NavLink to="/entry"><Icon><rect x="3" y="3" width="18" height="18" rx="3" /><path d="M12 8v8M8 12h8" /></Icon>Data entry</NavLink>
          <NavLink to="/bills"><Icon><path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01" /></Icon>Entries</NavLink>
        </nav>
        {canApprove(profile) && (
          <div className="side-admin" onClick={() => setOpen(false)}>
            <NavLink to="/approvals"><Icon><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M16 11l2 2 4-4" /></Icon>Approvals</NavLink>
          </div>
        )}
        <div className="side-user">
          <div className="who">
            <span className="avatar">{initials}</span>
            <div style={{ minWidth: 0 }}><strong>{profile.name}</strong><small>{roleLabel(profile.role)}</small></div>
          </div>
          <button className="signout" onClick={logout}>
            <Icon><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" /></Icon>Sign out
          </button>
        </div>
      </aside>
      <main>{children}</main>
    </div>
  );
}

function page(path, Component, allow = null) {
  return (
    <Route path={path} element={<ProtectedRoute allow={allow}><Shell><Component /></Shell></ProtectedRoute>} />
  );
}

function AppRoutes() {
  const { user, profile, loading } = useAuth();
  if (loading) return null;
  if (!user) return <LoginPage />;
  if (!profile || profile.status !== "approved") return <AwaitingApproval />;
  return (
    <Routes>
      <Route path="/" element={<Navigate to={homePath(profile)} replace />} />
      {page("/entry", DataEntry, canUseEntries)}
      {page("/bills", Bills, canUseEntries)}
      {page("/approvals", Approvals, canApprove)}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </AuthProvider>
  );
}
