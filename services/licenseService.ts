import { initializeApp, getApps, getApp } from "firebase/app";
import { getFirestore, Firestore } from "firebase/firestore";

// Credenciales de tu Panel SaaS (Centrol-Soft / Panel-Soft)
const licenseConfig = {
  apiKey: import.meta.env.VITE_LICENSE_API_KEY,
  authDomain: import.meta.env.VITE_LICENSE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_LICENSE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_LICENSE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_LICENSE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_LICENSE_APP_ID
};

export const isLicenseConfigured = Boolean(licenseConfig.apiKey && licenseConfig.projectId);

const appName = "LicenseCheckApp";
let licenseDb: Firestore | null = null;

if (isLicenseConfigured) {
  try {
    const licenseApp = !getApps().some(app => app.name === appName)
      ? initializeApp(licenseConfig, appName)
      : getApp(appName);
    licenseDb = getFirestore(licenseApp);
  } catch (error) {
    console.warn("Error inicializando servicio de licencias:", error);
    licenseDb = null;
  }
}

export { licenseDb };
