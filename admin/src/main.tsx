import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { signupRedesignEnabled } from "./lib/signupFlag";
import { takeCodeFromAddress } from "./lib/signupCode";
import { installSignupPreviewMock } from "./lib/signupPreviewMock";
import App from './App';
import './index.css';
import '@xyflow/react/dist/style.css';

// Sign-up redesign (D5, D38): a code in the address is secret. Take it out of the address bar NOW, before anything
// renders and before page analytics can record the address. It stays in memory for the sign-up screens.
if (signupRedesignEnabled) takeCodeFromAddress();

// Preview only: a fake server for the new screens. The condition is false in a production build, so the mock is
// dropped from the bundle. Needs VITE_SIGNUP_REDESIGN=true and VITE_SIGNUP_PREVIEW=true.
if (import.meta.env.DEV && signupRedesignEnabled && import.meta.env.VITE_SIGNUP_PREVIEW === 'true') installSignupPreviewMock();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>
);
