import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import UpdateBanner from './UpdateBanner';
import brandLogo from '../assets/logo.svg';
import { useAuth } from '../context/Auth';
import { initials } from '../lib/format';

const NAV = [
  { to: '/', label: 'مباريات اليوم', icon: '⚽' },
  { to: '/favorites', label: 'المفضلة', icon: '⭐' },
  { to: '/leagues', label: 'الدوريات', icon: '🏆' },
  { to: '/tournaments', label: 'البطولات', icon: '🥇' },
  { to: '/profile', label: 'حسابي', icon: '👤' },
];

export default function Layout() {
  const { profile } = useAuth();
  const [theme, setTheme] = useState(() => localStorage.getItem('rf-theme') ?? 'dark');
  const location = useLocation();

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('rf-theme', theme);
  }, [theme]);

  useEffect(() => { window.scrollTo(0, 0); }, [location.pathname]);

  const items = profile?.role === 'admin' ? [...NAV, { to: '/admin', label: 'الإدارة', icon: '⚙️' }] : NAV;

  return (
    <div className="app">
      <header className="topbar">
        <Link to="/" className="brand">
          <img className="brand-logo" src={brandLogo} alt="Rabe3 Football" />
        </Link>
        <nav className="desktop-nav">
          {items.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.to === '/'} className={({ isActive }) => (isActive ? 'active' : '')}>{n.label}</NavLink>
          ))}
        </nav>
        <div className="spacer" />
        <Link to="/search" className="icon-btn" aria-label="بحث">🔍</Link>
        <button className="icon-btn" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label="تبديل الوضع">
          {theme === 'dark' ? '☀️' : '🌙'}
        </button>
        {profile ? (
          <Link to="/profile" className="avatar" title={profile.full_name}>{initials(profile.full_name)}</Link>
        ) : (
          <Link to="/login" className="btn sm">دخول</Link>
        )}
      </header>
      <UpdateBanner />
      <main className="container"><Outlet /></main>
      <nav className="bottom-nav">
        {items.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.to === '/'} className={({ isActive }) => (isActive ? 'active' : '')}>
            <span className="ico">{n.icon}</span>
            <span>{n.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
