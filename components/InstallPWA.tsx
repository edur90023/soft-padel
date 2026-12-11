import React, { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { ClubConfig } from '../types';

interface InstallPWAProps {
  config?: ClubConfig;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const DISMISS_KEY = 'pwa_install_dismissed_v1';

export const InstallPWA: React.FC<InstallPWAProps> = ({ config }) => {
  const [supportsPWA, setSupportsPWA] = useState(false);
  const [promptInstall, setPromptInstall] = useState<BeforeInstallPromptEvent | null>(null);
  const [isIOS, setIsIOS] = useState(false);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isVisible, setIsVisible] = useState(() => {
    try {
      return localStorage.getItem(DISMISS_KEY) !== 'true';
    } catch {
      return true;
    }
  });

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;

    if (isStandalone) {
      setIsInstalled(true);
      return;
    }

    const userAgent = window.navigator.userAgent.toLowerCase();
    const isIosDevice =
      /iphone|ipad|ipod/.test(userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    setIsIOS(isIosDevice);

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setSupportsPWA(true);
      setPromptInstall(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setPromptInstall(null);
      setSupportsPWA(false);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const handleDismiss = () => {
    setIsVisible(false);
    try {
      localStorage.setItem(DISMISS_KEY, 'true');
    } catch {
      /* ignore */
    }
  };

  const onClickInstall = async () => {
    if (!promptInstall) return;
    await promptInstall.prompt();
    const { outcome } = await promptInstall.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setIsVisible(false);
      setPromptInstall(null);
    }
  };

  if (isInstalled || !isVisible) return null;
  if (!isIOS && !supportsPWA) return null;

  const clubName = config?.name || 'Padel Club Manager';
  const logo = config?.logoUrl;

  return (
    <div className="fixed top-[calc(env(safe-area-inset-top)+4.25rem)] md:top-6 left-1/2 -translate-x-1/2 z-[200] w-[92%] max-w-sm animate-in slide-in-from-top-10 fade-in duration-500">
      <div className="bg-slate-900/95 backdrop-blur-xl border-2 border-blue-500/50 shadow-[0_20px_50px_rgba(0,0,0,0.5)] rounded-[2rem] p-4 relative flex items-center gap-3.5">
        <button
          onClick={handleDismiss}
          aria-label="Cerrar aviso de instalación"
          className="absolute top-3.5 right-3.5 text-slate-500 hover:text-white transition-all p-1"
        >
          <X size={18} />
        </button>

        <div className="w-12 h-12 rounded-2xl overflow-hidden border border-white/10 shadow-lg shrink-0 bg-slate-800">
          {logo ? (
            <img src={logo} className="w-full h-full object-cover" alt="App Logo" />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-blue-600 text-white font-black text-xl italic">
              {clubName.charAt(0)}
            </div>
          )}
        </div>

        <div className="flex-1 pr-6 min-w-0">
          <h4 className="text-white font-black text-sm uppercase italic leading-none mb-1">App Oficial</h4>
          <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mb-2 truncate">{clubName}</p>

          {isIOS ? (
            <p className="text-[11px] text-blue-300 font-medium leading-tight">
              Toca <Share size={12} className="inline mx-0.5 -mt-0.5" /> y luego{' '}
              <strong className="text-white">"Añadir a pantalla de inicio"</strong>.
            </p>
          ) : (
            <button
              onClick={onClickInstall}
              className="bg-blue-600 hover:bg-blue-500 text-white text-[10px] font-black py-2 px-4 rounded-full transition-all active:scale-95 shadow-lg uppercase tracking-widest flex items-center gap-2"
            >
              <Download size={12} /> Instalar Ahora
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
