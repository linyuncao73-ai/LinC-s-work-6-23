import { createRoot } from 'react-dom/client';
import '@fortawesome/fontawesome-free/css/all.min.css';
import 'leaflet/dist/leaflet.css';
import './index.css';
import App from './App';

// 发新版后，旧页面引用的代码块可能已经不在了，自动刷新一次
window.addEventListener('vite:preloadError', e => {
  e.preventDefault();
  const KEY = 'nb_chunk_reload_at';
  if (Date.now() - Number(sessionStorage.getItem(KEY) || 0) > 60000) { sessionStorage.setItem(KEY, String(Date.now())); location.reload(); }
});

createRoot(document.getElementById('root')!).render(<App />);
