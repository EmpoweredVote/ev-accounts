import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { signupRedesignEnabled } from "./lib/signupFlag";
import { takeCodeFromAddress } from "./lib/signupCode";
import App from './App';
import './index.css';
import '@xyflow/react/dist/style.css';

// Sign-up redesign (D5, D38): a code in the address is secret. Take it out of the address bar NOW, before anything
// renders and before page analytics can record the address. It stays in memory for the sign-up screens.
if (signupRedesignEnabled) takeCodeFromAddress();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>
);
