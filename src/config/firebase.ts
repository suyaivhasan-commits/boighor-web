import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getDatabase } from 'firebase/database';
import { getAnalytics, isSupported, type Analytics } from 'firebase/analytics';

const firebaseConfig = {
  apiKey: 'AIzaSyD1aRjC6oA8cqVU8HdzNy7FbF4KaDCkbXg',
  authDomain: 'boighor-71eb0.firebaseapp.com',
  databaseURL: 'https://boighor-71eb0-default-rtdb.asia-southeast1.firebasedatabase.app',
  projectId: 'boighor-71eb0',
  storageBucket: 'boighor-71eb0.firebasestorage.app',
  messagingSenderId: '236630373895',
  appId: '1:236630373895:web:b11de26a5f72efb7ebdca2',
  measurementId: 'G-ERBVHTB0HG',
};

export const firebaseApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(firebaseApp);
export const db = getFirestore(firebaseApp);
export const rtdb = getDatabase(firebaseApp);

let analyticsInstance: Analytics | null = null;

export function initSafeAnalytics(): void {
  if (typeof window === 'undefined' || analyticsInstance) return;
  isSupported()
    .then((supported) => {
      if (supported) {
        analyticsInstance = getAnalytics(firebaseApp);
      }
    })
    .catch(() => {
      // Analytics is optional in restricted browser contexts
    });
}
