import { useState, useEffect, useMemo, lazy, Suspense } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { categoryApi, userApi } from '../api/endpoints.js';
import { selectUser, setCredentials } from '../features/auth/authSlice.js';
import PageHero from '../components/PageHero.jsx';

const Dashboard = lazy(() => import('./Dashboard.jsx'));
const Upload = lazy(() => import('./Upload.jsx'));

const emptyPassword = { currentPassword: '', newPassword: '', confirmPassword: '' };
const VALID_TABS = ['profile', 'dashboard', 'upload'];

export default function Profile() {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab') || 'profile';
  const activeTab = VALID_TABS.includes(rawTab) ? rawTab : 'profile';

  const setTab = (tab) => {
    setSearchParams(tab === 'profile' ? {} : { tab }, { replace: true });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const dispatch = useDispatch();
  const qc = useQueryClient();
  const cachedUser = useSelector(selectUser);
  const accessToken = useSelector((s) => s.auth.accessToken);

  const { data: me } = useQuery({ queryKey: ['me'], queryFn: userApi.me });
  const categories = useQuery({ queryKey: ['profile-categories'], queryFn: categoryApi.list });
  const styles = useQuery({ queryKey: ['profile-styles'], queryFn: categoryApi.styles });
  const profile = me || cachedUser || {};

  const preferenceKey = useMemo(() => `aurelis_preferences_${profile.id || 'guest'}`, [profile.id]);
  const [form, setForm] = useState({ name: '', email: '', avatarUrl: '', bio: '' });
  const [password, setPassword] = useState(emptyPassword);
  const [preferences, setPreferences] = useState({ categories: [], styles: [] });
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    setAvatarFailed(false);
  }, [form.avatarUrl]);

  useEffect(() => {
    setForm({
      name: profile.name || '',
      email: profile.email || '',
      avatarUrl: profile.avatarUrl || '',
      bio: profile.bio || '',
    });
  }, [profile.name, profile.email, profile.avatarUrl, profile.bio]);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(preferenceKey));
      if (saved) setPreferences({ categories: saved.categories || [], styles: saved.styles || [] });
    } catch {
      setPreferences({ categories: [], styles: [] });
    }
  }, [preferenceKey]);

  const flash = (message) => {
    setNote(message);
    setError('');
    setTimeout(() => setNote(''), 2600);
  };

  const updateProfile = useMutation({
    mutationFn: () => userApi.update({
      name: form.name,
      avatarUrl: form.avatarUrl || undefined,
      bio: form.bio || undefined,
    }),
    onSuccess: (updated) => {
      dispatch(setCredentials({ user: updated, accessToken }));
      qc.invalidateQueries({ queryKey: ['me'] });
      flash(t('profile_updated'));
    },
    onError: (err) => setError(err.message || t('profile_update_error')),
  });

  const uploadAvatar = useMutation({
    mutationFn: (file) => {
      const formData = new FormData();
      formData.append('avatar', file);
      return userApi.uploadAvatar(formData);
    },
    onSuccess: (updated) => {
      dispatch(setCredentials({ user: updated, accessToken }));
      qc.invalidateQueries({ queryKey: ['me'] });
      flash(t('profile_avatar_uploaded'));
    },
    onError: (err) => setError(err.message || t('profile_avatar_error')),
  });

  const changePassword = useMutation({
    mutationFn: () => userApi.changePassword({
      currentPassword: password.currentPassword,
      newPassword: password.newPassword,
    }),
    onSuccess: () => {
      setPassword(emptyPassword);
      flash(t('profile_password_changed'));
    },
    onError: (err) => setError(err.message || t('profile_password_error')),
  });

  const savePreferences = () => {
    localStorage.setItem(preferenceKey, JSON.stringify(preferences));
    flash(t('profile_preferences_saved'));
  };

  const avatarInitial = (profile.name || profile.email || '?').charAt(0).toUpperCase();

  const heroMeta = {
    profile: { eyebrow: t('account'), title: t('profile') },
    dashboard: {
      eyebrow: t('your_space'),
      title: t('welcome_back_user', { name: profile?.name?.split(' ')[0] || t('collector') }),
    },
    upload: {
      eyebrow: t('contribute'),
      title: t('upload_title'),
      description: t('upload_intro'),
    },
  }[activeTab];

  const tabs = [
    { id: 'profile', label: t('profile') },
    { id: 'dashboard', label: t('dashboard') },
    { id: 'upload', label: t('upload') },
  ];

  return (
    <>
      <PageHero
        eyebrow={heroMeta.eyebrow}
        title={heroMeta.title}
        description={heroMeta.description}
      />

      <div className="profile-tabs-bar">
        <div className="container">
          <div className="profile-tabs" role="tablist" aria-label={t('account')}>
            {tabs.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  className={`profile-tab ${isActive ? 'is-active' : ''}`}
                  onClick={() => setTab(tab.id)}
                >
                  <span>{tab.label}</span>
                  {isActive && (
                    <motion.span
                      layoutId="profileTabLine"
                      className="profile-tab__line"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {activeTab === 'profile' && (
        <section className="section container profile-layout">
          <motion.aside
            className="profile-summary"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65 }}
          >
            {form.avatarUrl && !avatarFailed ? (
              <img src={form.avatarUrl} alt="" className="profile-avatar" onError={() => setAvatarFailed(true)} />
            ) : (
              <div className="profile-avatar profile-avatar--initial">{avatarInitial}</div>
            )}
            <h2>{profile.name}</h2>
            <p className="muted">{profile.email}</p>
            {profile.role === 'ADMIN' && <span className="tag">{t('profile_administrator')}</span>}
          </motion.aside>

          <div className="profile-stack">
            {(note || error) && (
              <div className={error ? 'profile-alert profile-alert--error' : 'profile-alert'}>
                {error || note}
              </div>
            )}

            <ProfileCard title={t('profile_edit_title')}>
              <form className="profile-form" onSubmit={(e) => { e.preventDefault(); updateProfile.mutate(); }}>
                <div className="field">
                  <label htmlFor="name">{t('full_name')}</label>
                  <input id="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required minLength={2} />
                </div>
                <div className="field">
                  <label htmlFor="email">{t('email')}</label>
                  <input id="email" value={form.email} disabled />
                </div>
                <div className="field profile-form__wide">
                  <label htmlFor="avatarFile">{t('profile_upload_avatar')}</label>
                  <input
                    id="avatarFile"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) uploadAvatar.mutate(file);
                    }}
                  />
                </div>
                <div className="field profile-form__wide">
                  <label htmlFor="avatarUrl">{t('profile_avatar_url')}</label>
                  <input id="avatarUrl" value={form.avatarUrl} onChange={(e) => setForm({ ...form, avatarUrl: e.target.value })} placeholder="https://..." />
                  {uploadAvatar.isPending && <p className="muted profile-help">{t('profile_uploading_avatar')}</p>}
                </div>
                <div className="field profile-form__wide">
                  <label htmlFor="bio">{t('profile_bio')}</label>
                  <textarea id="bio" value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} rows={4} />
                </div>
                <button className="btn" disabled={updateProfile.isPending}>
                  {updateProfile.isPending ? t('profile_saving') : t('profile_save')}
                </button>
              </form>
            </ProfileCard>

            <ProfileCard title={t('profile_change_password')}>
              <form className="profile-form" onSubmit={(e) => {
                e.preventDefault();
                if (password.newPassword !== password.confirmPassword) {
                  setError(t('password_match_error'));
                  return;
                }
                changePassword.mutate();
              }}>
                <div className="field">
                  <label htmlFor="currentPassword">{t('profile_current_password')}</label>
                  <input id="currentPassword" type="password" value={password.currentPassword} onChange={(e) => setPassword({ ...password, currentPassword: e.target.value })} required />
                </div>
                <div className="field">
                  <label htmlFor="newPassword">{t('profile_new_password')}</label>
                  <input id="newPassword" type="password" value={password.newPassword} onChange={(e) => setPassword({ ...password, newPassword: e.target.value })} required minLength={8} />
                </div>
                <div className="field">
                  <label htmlFor="confirmPassword">{t('confirm_password')}</label>
                  <input id="confirmPassword" type="password" value={password.confirmPassword} onChange={(e) => setPassword({ ...password, confirmPassword: e.target.value })} required minLength={8} />
                </div>
                <button className="btn btn--ghost" disabled={changePassword.isPending}>
                  {changePassword.isPending ? t('profile_updating') : t('profile_change_password')}
                </button>
              </form>
            </ProfileCard>

            <ProfileCard title={t('profile_preferences_title')}>
              <PreferenceGroup
                title={t('profile_favorite_categories')}
                items={categories.data || []}
                selected={preferences.categories}
                onToggle={(id) => togglePreference('categories', id, preferences, setPreferences)}
              />
              <PreferenceGroup
                title={t('profile_favorite_styles')}
                items={styles.data || []}
                selected={preferences.styles}
                onToggle={(id) => togglePreference('styles', id, preferences, setPreferences)}
              />
              <button className="btn" onClick={savePreferences}>{t('profile_save_preferences')}</button>
            </ProfileCard>
          </div>
        </section>
      )}

      {activeTab === 'dashboard' && (
        <Suspense fallback={<div className="spinner" />}>
          <Dashboard embedded />
        </Suspense>
      )}

      {activeTab === 'upload' && (
        <Suspense fallback={<div className="spinner" />}>
          <Upload embedded />
        </Suspense>
      )}
    </>
  );
}

function ProfileCard({ title, children }) {
  return (
    <motion.section
      className="profile-card"
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.55 }}
    >
      <h2>{title}</h2>
      {children}
    </motion.section>
  );
}

function PreferenceGroup({ title, items, selected, onToggle }) {
  return (
    <div className="profile-preferences">
      <h3>{title}</h3>
      <div className="profile-chips">
        {items.map((item) => (
          <label key={item.id} className={`profile-chip ${selected.includes(item.id) ? 'is-selected' : ''}`}>
            <input type="checkbox" checked={selected.includes(item.id)} onChange={() => onToggle(item.id)} />
            <span>{item.name}</span>
          </label>
        ))}
      </div>
    </div>
  );
}

function togglePreference(key, id, preferences, setPreferences) {
  const current = preferences[key];
  const next = current.includes(id) ? current.filter((item) => item !== id) : [...current, id];
  setPreferences({ ...preferences, [key]: next });
}
