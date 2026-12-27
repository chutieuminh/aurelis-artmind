import { useState } from 'react';
import { useDispatch } from 'react-redux';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { authApi } from '../api/endpoints.js';
import { setCredentials } from '../features/auth/authSlice.js';

export default function Login() {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from || '/dashboard';

  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const onChange = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }));

  const onSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const { user, accessToken } = await authApi.login(form);
      dispatch(setCredentials({ user, accessToken }));
      navigate(user.role === 'ADMIN' ? '/admin/dashboard' : redirectTo, { replace: true });
    } catch (err) {
      setError(err?.message || t('auth_login_error'));
    } finally {
      setSubmitting(false);
    }
  };

  const artImage = `${import.meta.env.BASE_URL}scene1.webp`;

  return (
    <section className="auth-page">
      <div className="container auth-shell">
        <motion.div
          className="auth-panel"
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="museum-eyebrow">
            <span>Aurelis</span>
          </div>
          <h1>{t('auth_login_title')}</h1>
          <p className="muted auth-panel__intro">
            {t('auth_login_intro')}
          </p>

          {error && <div className="form-error auth-panel__error">{error}</div>}

          <form onSubmit={onSubmit}>
            <div className="field">
              <label htmlFor="email">{t('email')}</label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                value={form.email}
                onChange={onChange}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="password">{t('password')}</label>
              <input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                value={form.password}
                onChange={onChange}
                required
              />
            </div>
            <button className="btn btn--block" disabled={submitting}>
              {submitting ? t('signing_in') : t('sign_in')}
            </button>
          </form>

          <p className="muted auth-panel__note">
            {t('new_to_aurelis')} <Link to="/register">{t('create_account')}</Link>
          </p>
        </motion.div>

        <motion.aside
          className="auth-art"
          aria-label="Aurelis gallery preview"
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.75, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="auth-art__frame">
            <img className="auth-art__image" src={artImage} alt="Aurelis museum gallery" />
          </div>
          <div className="auth-art__caption">
            <span className="museum-eyebrow" style={{ marginBottom: 6 }}>
              <span>{t('auth_login_art_label')}</span>
            </span>
            <strong>{t('auth_login_art_caption')}</strong>
          </div>
          <div className="auth-art__meta">
            <span>{t('ai_search')}</span>
            <span>{t('virtual_gallery')}</span>
            <span>{t('private_favorites')}</span>
          </div>
        </motion.aside>
      </div>
    </section>
  );
}
