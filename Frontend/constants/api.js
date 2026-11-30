import axios from 'axios';
import Constants from 'expo-constants';
import { Platform, NativeModules } from 'react-native';
import { getToken } from './authStore';

const getDevHost = () => {
  // 1. In web browser, always use current browser location
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.hostname) {
    return window.location.hostname;
  }

  // 2. On physical mobile devices running Expo Go, read the exact IP Metro bundle was loaded from
  const scriptURL = NativeModules?.SourceCode?.scriptURL;
  if (scriptURL) {
    const match = scriptURL.match(/^https?:\/\/([^:/]+)/);
    if (match && match[1] && match[1] !== 'localhost' && match[1] !== '127.0.0.1') {
      return match[1];
    }
  }

  // 3. Attempt to read host from Expo dev config
  const hostUri = Constants.expoConfig?.hostUri 
    || Constants.manifest2?.extra?.expoGo?.debuggerHost
    || Constants.manifest?.debuggerHost
    || (Constants.experienceUrl ? Constants.experienceUrl.replace(/^[a-z]+:\/\//, '') : null);

  if (hostUri) {
    const extracted = hostUri.split(':')[0];
    if (extracted && extracted !== 'localhost' && extracted !== '127.0.0.1') {
      return extracted;
    }
  }

  // 4. Current active laptop Wi-Fi IP fallback
  return '192.168.156.161';
};

const PROD_API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://barq-e-insaf-api.vercel.app/api';

const getBaseUrl = () => {
  // 1. In web browser on Vercel or any HTTPS domain, ALWAYS use production Vercel backend
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    if (window.location?.hostname?.includes('vercel.app') || window.location?.protocol === 'https:') {
      return 'https://barq-e-insaf-api.vercel.app/api';
    }
  }

  // 2. If an explicit PROD_API_URL was provided at build time (and not localhost/dev)
  if (PROD_API_URL && !PROD_API_URL.includes('localhost') && !PROD_API_URL.includes('127.0.0.1')) {
    return PROD_API_URL.endsWith('/api') ? PROD_API_URL : `${PROD_API_URL.replace(/\/$/, '')}/api`;
  }

  // 3. Local dev host for Expo Go on Android / iOS / local web
  const host = getDevHost();
  return host ? `http://${host}:5000/api` : 'https://barq-e-insaf-api.vercel.app/api';
};

const BASE_URL = getBaseUrl();

const api = axios.create({
  baseURL: BASE_URL,
  timeout: 45000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Dynamic interceptor to ensure requests always use current active host and auth token
api.interceptors.request.use((config) => {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    if (window.location?.hostname?.includes('vercel.app') || window.location?.protocol === 'https:') {
      config.baseURL = 'https://barq-e-insaf-api.vercel.app/api';
    }
  } else if (!PROD_API_URL) {
    const currentHost = getDevHost();
    if (currentHost && config.baseURL && !config.baseURL.includes(currentHost)) {
      config.baseURL = `http://${currentHost}:5000/api`;
    }
  }
  const token = getToken();
  if (token && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export { BASE_URL, getDevHost };
export default api;
