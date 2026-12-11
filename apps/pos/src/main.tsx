import { createRoot } from 'react-dom/client';
import { SentryErrorFallback } from '@/src/components/pos/SentryErrorFallback';
import { initSentry, Sentry } from '@/src/lib/sentry';
import App from './App.tsx';
import './index.css';

initSentry();

const container = document.getElementById('root')!;

createRoot(container, {
  onUncaughtError: Sentry.reactErrorHandler(),
  onCaughtError: Sentry.reactErrorHandler(),
  onRecoverableError: Sentry.reactErrorHandler(),
}).render(
  <Sentry.ErrorBoundary
    fallback={({ error, resetError }) => (
      <SentryErrorFallback error={error} resetError={resetError} />
    )}
  >
    <App />
  </Sentry.ErrorBoundary>,
);
