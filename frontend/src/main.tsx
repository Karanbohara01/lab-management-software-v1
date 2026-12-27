import React from 'react';
import ReactDOM from 'react-dom/client';
import { MotionConfig } from 'framer-motion';
import { Provider } from 'react-redux';
import { store } from '@/store';
import { App } from '@/app/App';
import { ToastProvider } from '@/components/ui/toast';
import { LocaleProvider } from '@/i18n';
import { registerOfflineServiceWorker } from '@/lib/offline/registerSw';
import '@/styles/index.css';

registerOfflineServiceWorker();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {/*
      Honour the operating system's "reduce motion" setting across every framer animation at once
      — spring page entrances, staggered lists, counting KPI numbers, modal scale-ins, the hover
      wobbles on the pathology cards. It was respected only on the marketing site; inside the app,
      where people work all day, it was ignored entirely.

      This has to be the JS switch rather than CSS: framer animates transforms frame by frame, so
      the `transition-duration: 0.01ms` blanket rule in index.css (which covers CSS animations and
      Tailwind's animate-* utilities) does not touch it. "user" means follow the OS, not force off.
    */}
    <MotionConfig reducedMotion="user">
      <Provider store={store}>
        <LocaleProvider>
          <ToastProvider>
            <App />
          </ToastProvider>
        </LocaleProvider>
      </Provider>
    </MotionConfig>
  </React.StrictMode>,
);
