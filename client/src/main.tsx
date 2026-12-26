import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { boot } from './lib/store';

const root = createRoot(document.getElementById('root')!);
boot().then(
  () => root.render(<StrictMode><App /></StrictMode>),
  (e) => {
    console.error(e);
    root.render(<p role="alert" className="p-6">Culi.Flow can't save on this browser. Turn off private browsing, or free up storage, then reload.</p>);
  },
);
