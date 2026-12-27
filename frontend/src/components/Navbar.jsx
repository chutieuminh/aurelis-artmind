import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import { motion } from 'framer-motion';
import {
  ChevronDown,
  Compass,
  Heart,
  Home,
  LayoutGrid,
  LogOut,
  PlusSquare,
  ScanLine,
  Search,
  Shield,
  User,
  X,
} from 'lucide-react';
import { selectUser, selectIsAdmin, logout } from '../features/auth/authSlice.js';
import { authApi } from '../api/endpoints.js';
import { useTranslation } from 'react-i18next';
import { normalizeLanguage } from '../i18n';
import BrandLogo from './BrandLogo.jsx';

export default function Navbar() {
  const { t, i18n } = useTranslation();
  const user = useSelector(selectUser);
  const isAdmin = useSelector(selectIsAdmin);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();

  const [searchText, setSearchText] = useState('');
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    setAvatarFailed(false);
  }, [user?.avatarUrl]);

  useEffect(() => {
    if (location.pathname === '/ai-search') {
      const q = new URLSearchParams(location.search).get('q') || '';
      setSearchText(q);
    }
  }, [location.pathname, location.search]);

  const handleLogout = async () => {
    try {
      await authApi.logout();
    } catch {
      /* ignore: clear local session even if the server request fails */
    } finally {
      dispatch(logout());
      navigate('/', { replace: true });
    }
  };

  const changeLanguage = (lang) => {
    i18n.changeLanguage(normalizeLanguage(lang));
  };

  const onSearchSubmit = (e) => {
    e.preventDefault();
    const q = searchText.trim();
    if (q.length >= 2) {
      navigate(`/ai-search?q=${encodeURIComponent(q)}`);
    } else {
      navigate('/ai-search');
    }
  };

  const currentLang = normalizeLanguage(i18n.resolvedLanguage || i18n.language);
  const initial = (user?.name || user?.email || 'A').charAt(0).toUpperCase();

  const railLinks = [
    { to: '/', label: t('explore'), icon: Home, end: true },
    { to: '/gallery', label: t('gallery'), icon: LayoutGrid },
    { to: '/virtual-gallery', label: t('virtual_gallery', { defaultValue: 'Virtual Museum' }), icon: Compass },
    { to: '/ai-recognition', label: t('recognition'), icon: ScanLine },
    ...(user && !isAdmin
      ? [
          { to: '/profile?tab=upload', label: t('upload'), icon: PlusSquare },
          { to: '/favorites', label: t('favorites'), icon: Heart },
        ]
      : []),
    ...(isAdmin ? [{ to: '/admin/dashboard', label: t('admin'), icon: Shield }] : []),
  ];

  const bottomLinks = [
    { to: '/', label: t('explore'), icon: Home, end: true },
    { to: '/gallery', label: t('gallery'), icon: LayoutGrid },
    { to: '/virtual-gallery', label: '3D', icon: Compass },
    { to: '/ai-recognition', label: 'Lens', icon: ScanLine },
    user
      ? { to: isAdmin ? '/admin/dashboard' : '/profile', label: isAdmin ? t('admin') : t('profile'), icon: User }
      : { to: '/login', label: t('login'), icon: User },
  ];

  return (
    <>
      {/* Desktop Fixed Left Icon Rail (Pinterest-style) */}
      <aside className="pin-rail" aria-label="Primary navigation">
        <div className="pin-rail__top">
          <Link to="/" className="pin-rail__logo" aria-label="Aurelis Home">
            <BrandLogo variant="mark" size={44} />
          </Link>

          {railLinks.map((item) => {
            const Icon = item.icon;
            const isUploadLink = item.to === '/profile?tab=upload';
            const currentTab = new URLSearchParams(location.search).get('tab');
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => {
                  const active = isUploadLink
                    ? location.pathname === '/profile' && currentTab === 'upload'
                    : isActive;
                  return `pin-rail__btn ${active ? 'is-active' : ''}`;
                }}
                aria-label={item.label}
              >
                {({ isActive }) => {
                  const active = isUploadLink
                    ? location.pathname === '/profile' && currentTab === 'upload'
                    : isActive;
                  return (
                    <>
                      {active && (
                        <motion.span
                          layoutId="pinRailActivePill"
                          className="pin-rail__active-bg"
                          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        />
                      )}
                      <Icon size={21} strokeWidth={1.9} className="pin-rail__icon" />
                      <span className="pin-rail__tooltip">{item.label}</span>
                    </>
                  );
                }}
              </NavLink>
            );
          })}
        </div>

        <div className="pin-rail__bottom">
          {user && !isAdmin && (
            <NavLink
              to="/profile"
              className={() => {
                const currentTab = new URLSearchParams(location.search).get('tab');
                const active = location.pathname === '/profile' && currentTab !== 'upload';
                return `pin-rail__btn ${active ? 'is-active' : ''}`;
              }}
              aria-label={t('profile')}
            >
              {() => {
                const currentTab = new URLSearchParams(location.search).get('tab');
                const active = location.pathname === '/profile' && currentTab !== 'upload';
                return (
                  <>
                    {active && (
                      <motion.span
                        layoutId="pinRailActivePill"
                        className="pin-rail__active-bg"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      />
                    )}
                    <User size={21} strokeWidth={1.9} className="pin-rail__icon" />
                    <span className="pin-rail__tooltip">{t('profile')}</span>
                  </>
                );
              }}
            </NavLink>
          )}
          {user && (
            <button
              type="button"
              className="pin-rail__btn"
              onClick={handleLogout}
              aria-label={t('logout')}
            >
              <LogOut size={20} strokeWidth={1.9} />
              <span className="pin-rail__tooltip">{t('logout')}</span>
            </button>
          )}
        </div>
      </aside>

      {/* Sticky Top Global AI Search & Quick Actions Bar */}
      <header className="pin-topbar">
        <Link to="/" className="pin-topbar__mobile-logo" aria-label="Aurelis Home">
          <BrandLogo variant="mark" size={36} />
        </Link>

        <form className="pin-search-bar" onSubmit={onSearchSubmit} role="search">
          <Search size={18} className="pin-search-bar__icon" />
          <input
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder={t('ai_search_placeholder')}
            aria-label={t('ai_search')}
          />
          {searchText && (
            <button
              type="button"
              className="pin-search-bar__clear"
              onClick={() => setSearchText('')}
              aria-label={t('clear')}
            >
              <X size={16} />
            </button>
          )}
          <Link
            to="/ai-recognition"
            className="pin-search-bar__lens"
            aria-label={t('recognition')}
            title={t('recognition')}
          >
            <ScanLine size={18} />
          </Link>
        </form>

        <div className="pin-topbar__actions">
          <label className="pin-lang-pill" title="Language">
            <span>{currentLang.toUpperCase()}</span>
            <ChevronDown size={14} />
            <select
              value={currentLang}
              onChange={(e) => changeLanguage(e.target.value)}
              aria-label="Language"
            >
              <option value="vi">VI</option>
              <option value="en">EN</option>
              <option value="fr">FR</option>
              <option value="ja">JA</option>
              <option value="ko">KO</option>
            </select>
          </label>

          {user ? (
            <Link to={isAdmin ? '/admin/dashboard' : '/profile'} className="pin-avatar-pill">
              <span className="pin-avatar-pill__dot">
                {user.avatarUrl && !avatarFailed ? (
                  <img src={user.avatarUrl} alt="" onError={() => setAvatarFailed(true)} />
                ) : (
                  initial
                )}
              </span>
              <span className="pin-avatar-pill__name">{user.name?.split(' ')[0] || t('profile')}</span>
            </Link>
          ) : (
            <Link to="/login" className="pin-login-pill">
              {t('login')}
            </Link>
          )}
        </div>
      </header>

      {/* Mobile Fixed Bottom Navigation Bar */}
      <nav className="pin-bottom-nav" aria-label="Mobile navigation">
        {bottomLinks.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => `pin-bottom-nav__item ${isActive ? 'is-active' : ''}`}
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <motion.span
                      layoutId="pinBottomActiveLine"
                      className="pin-bottom-nav__indicator"
                      transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                    />
                  )}
                  <Icon size={20} strokeWidth={1.9} />
                  <span>{item.label}</span>
                </>
              )}
            </NavLink>
          );
        })}
      </nav>
    </>
  );
}
