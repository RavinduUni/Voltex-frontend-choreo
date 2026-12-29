import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import '@fontsource-variable/archivo/standard.css';
import '@fontsource-variable/geist';
import '@fontsource-variable/geist-mono';
import './styles/global.css';
import { ThunderIDProvider } from '@thunderid/react';
import { CHOREO_CLIENT_ID, CHOREO_ISSUER } from './config';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ThunderIDProvider clientId={CHOREO_CLIENT_ID} baseUrl={CHOREO_ISSUER} scopes={['openid', 'profile', 'email']}>
      <App />
    </ThunderIDProvider>
  </React.StrictMode>
);
