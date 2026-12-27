import axios from 'axios';
import { demoAdapter } from './demoAdapter.js';
const demo = import.meta.env.VITE_DEMO_MODE === 'true';
import { store } from '../app/store.js';
import { setAccessToken, logout } from '../features/auth/authSlice.js';
import i18n, { normalizeLanguage } from '../i18n';

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  timeout: 20000,
  withCredentials: !demo,
  ...(demo ? { adapter: demoAdapter } : {}),
});

// Attach the access token and active UI language to every request.
api.interceptors.request.use((config) => {
  const lang = normalizeLanguage(i18n.resolvedLanguage || i18n.language);
  config.headers = config.headers || {};
  config.headers['Accept-Language'] = lang;
  config.headers['X-Lang'] = lang;
  if (demo) return config;
  const { accessToken: token, user } = store.getState().auth;
  config._sessionUserId ??= user?.id ?? null;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// On 401, attempt a single silent refresh then replay the request.
let refreshing = null;
api.interceptors.response.use(
  (res) => res,
  async (error) => {
    if (demo) return Promise.reject(error);
    const original = error.config;
    const status = error.response?.status;

    if (status === 401 && original && !original._retried && !original.url?.includes('/auth/')) {
      const userId = original._sessionUserId;
      const sameUser = () => (store.getState().auth.user?.id ?? null) === userId;
      if (!sameUser() || original.signal?.aborted) return Promise.reject(error);
      original._retried = true;
      if (refreshing?.userId !== userId) {
        const attempt = { userId, promise: null };
        attempt.promise = api.post('/auth/refresh').finally(() => {
          if (refreshing === attempt) refreshing = null;
        });
        refreshing = attempt;
      }
      try {
        const { data } = await refreshing.promise;
        if (!sameUser() || original.signal?.aborted) return Promise.reject(error);
        const accessToken = data?.data?.accessToken;
        store.dispatch(setAccessToken(accessToken));
        original.headers = original.headers || {};
        original.headers.Authorization = `Bearer ${accessToken}`;
        return api(original);
      } catch (e) {
        if (sameUser() && [401, 403].includes(e.response?.status)) store.dispatch(logout());
        return Promise.reject(error);
      }
    }
    return Promise.reject(error);
  },
);

// Normalises the API envelope into the payload (throws the message on failure).
export const unwrap = (promise) =>
  promise.then((r) => r.data.data).catch((e) => {
    const msg = e.response?.data?.error?.message || e.message;
    const error = new Error(msg);
    error.status = e.response?.status;
    error.reason = e.response?.data?.error?.details?.reason;
    throw error;
  });
