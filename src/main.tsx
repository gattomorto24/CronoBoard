import './styles/index.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { registerServiceWorker } from './app/serviceWorker';
import { StartupError } from './app/StartupError';
import { startup } from './app/startup';

const root = createRoot(document.getElementById('root')!);

startup().then(
  () => {
    root.render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
    registerServiceWorker();
  },
  (error: unknown) => {
    console.error('CronoBoard could not start', error);
    root.render(<StartupError error={error} />);
  },
);
