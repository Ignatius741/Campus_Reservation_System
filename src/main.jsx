import React from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { AuthProvider } from './Auth'
import { UIProvider } from './components/UI'
import App from './App'
import './index.css'
import { applyTheme } from './lib/theme'
applyTheme()
createRoot(document.getElementById('root')).render(<BrowserRouter><AuthProvider><UIProvider><App /></UIProvider></AuthProvider></BrowserRouter>)
