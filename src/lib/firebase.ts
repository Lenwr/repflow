import { getApp, getApps, initializeApp } from "firebase/app";
import { getAnalytics, isSupported } from "firebase/analytics";
import { Capacitor } from "@capacitor/core";
import { browserLocalPersistence, getAuth, indexedDBLocalPersistence, initializeAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getFunctions } from "firebase/functions";
import { getStorage } from "firebase/storage";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY ?? "AIzaSyBmXFyQT515zcHxQsRa_caq3swE5KY_MyU",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ?? "repflow-5375e.firebaseapp.com",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID ?? "repflow-5375e",
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET ?? "repflow-5375e.firebasestorage.app",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID ?? "691211006569",
  appId: import.meta.env.VITE_FIREBASE_APP_ID ?? "1:691211006569:web:c2a9675b9f75a9fcf168f8",
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID ?? "G-1QCB6HGNZK",
};

export const firebaseApp = getApps().length ? getApp() : initializeApp(firebaseConfig);
// WKWebView uses persisted sessions without the browser popup/redirect resolver.
export const firebaseAuth = Capacitor.getPlatform() === "ios"
  ? initializeAuth(firebaseApp, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] })
  : getAuth(firebaseApp);
export const firestore = getFirestore(firebaseApp);
export const firebaseFunctions = getFunctions(firebaseApp, "europe-west1");
export const firebaseStorage = getStorage(firebaseApp);

// Analytics is optional and must not prevent the app from starting in unsupported browsers.
export const firebaseAnalytics = isSupported().then((supported) =>
  supported ? getAnalytics(firebaseApp) : null,
);
