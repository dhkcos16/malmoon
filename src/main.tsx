import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { TDSMobileAITProvider } from '@toss/tds-mobile-ait';
import { App } from './App';
import { ToastProvider } from './components/Toast';
import { TicketProvider } from './components/Tickets';
import { SituationProvider } from './components/Situations';
import { applyDeepLink } from './lib/router';
import './styles.css';

applyDeepLink();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <TDSMobileAITProvider>
      <ToastProvider>
        <TicketProvider>
          <SituationProvider>
            <App />
          </SituationProvider>
        </TicketProvider>
      </ToastProvider>
    </TDSMobileAITProvider>
  </StrictMode>,
);
