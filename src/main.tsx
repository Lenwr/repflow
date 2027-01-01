import React from 'react'
import ReactDOM from 'react-dom/client'
import { Capacitor } from '@capacitor/core'
import { StatusBar, Style } from '@capacitor/status-bar'
import App from './App'
import { legalPage } from './Legal'
import { MessagingProvider } from './Messaging'
import { ToastContainer } from 'react-toastify'
import 'react-toastify/dist/ReactToastify.css'
import './styles.css'
import './data-styles.css'
import './responsive.css'
import './video-messaging.css'
import './workout-experience.css'
import './live-tracking.css'
import './session-tabs.css'
import './motion.css'
import './session-composer.css'
import './simple-layout.css'
import './network.css'

if (Capacitor.isNativePlatform()) {
  document.documentElement.classList.add('native-app')
  void StatusBar.setOverlaysWebView({ overlay: false }).catch(() => undefined)
  void StatusBar.setBackgroundColor({ color: '#173d34' }).catch(() => undefined)
  void StatusBar.setStyle({ style: Style.Dark }).catch(() => undefined)
}

if (import.meta.env.PROD && !Capacitor.isNativePlatform() && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js').catch(() => undefined)
  })
}

ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode>{legalPage ?? <MessagingProvider><App /></MessagingProvider>}<ToastContainer position="top-right" autoClose={5000} closeOnClick={false} newestOnTop /></React.StrictMode>)
