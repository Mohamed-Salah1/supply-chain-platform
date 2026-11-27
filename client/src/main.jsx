import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { AuthProvider } from './lib/auth.jsx';
import { LangProvider } from './i18n/index.jsx';
import './styles/tokens.css';
import './styles/app.css';

createRoot(document.getElementById('root')).render(
  <React.StrictMode><BrowserRouter><LangProvider><AuthProvider><App /></AuthProvider></LangProvider></BrowserRouter></React.StrictMode>,
);
