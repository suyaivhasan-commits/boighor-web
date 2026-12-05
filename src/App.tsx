import React, { useEffect } from 'react';
import { signOut } from 'firebase/auth';
import { BookMarked, Loader2 } from 'lucide-react';
import { AuthScreen } from './components/AuthScreen';
import { HomeScreen } from './components/HomeScreen';
import { LibraryScreen } from './components/LibraryScreen';
import { NavigationShell } from './components/NavigationShell';
import { NoticesScreen } from './components/NoticesScreen';
import { PdfReaderModal } from './components/PdfReaderModal';
import { ProfileScreen } from './components/ProfileScreen';
import { StreamSelectionModal } from './components/StreamSelectionModal';
import { SubscriptionModal } from './components/SubscriptionModal';
import { auth } from './config/firebase';
import { AppProvider, useApp } from './context/AppContext';

function AppContent() {
  const { authUser, authLoading, profile, profileLoading, activeTab, t } = useApp();

  const isSuspended =
    profile &&
    profile.accountStatus &&
    profile.accountStatus.toUpperCase() !== 'ACTIVE';

  useEffect(() => {
    if (isSuspended && authUser) {
      void signOut(auth);
    }
  }, [isSuspended, authUser]);

  if (authLoading || (authUser && profileLoading && !profile)) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#091124] flex flex-col items-center justify-center gap-4 text-[#0A192F] dark:text-white">
        <div className="w-14 h-14 rounded-2xl bg-[#0A192F] dark:bg-[#059669] flex items-center justify-center text-white shadow-lg">
          <BookMarked className="w-7 h-7" />
        </div>
        <div className="flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-300">
          <Loader2 className="w-4 h-4 animate-spin text-[#059669]" />
          <span>{t.loading}</span>
        </div>
      </div>
    );
  }

  if (!authUser) {
    return <AuthScreen suspendedMessage={Boolean(isSuspended)} />;
  }

  return (
    <>
      <NavigationShell>
        {activeTab === 'home' && <HomeScreen />}
        {activeTab === 'library' && <LibraryScreen />}
        {activeTab === 'notices' && <NoticesScreen />}
        {activeTab === 'profile' && <ProfileScreen />}
      </NavigationShell>
      <StreamSelectionModal />
      <SubscriptionModal />
      <PdfReaderModal />
    </>
  );
}

export default function App() {
  return (
    <AppProvider>
      <AppContent />
    </AppProvider>
  );
}
