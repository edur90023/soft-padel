import React, { createContext, useContext, useState, useCallback, useRef } from 'react';
import { AlertTriangle, CheckCircle2, HelpCircle, X } from 'lucide-react';

type DialogMode = 'alert' | 'confirm' | 'prompt';

interface DialogState {
  isOpen: boolean;
  mode: DialogMode;
  title: string;
  message: string;
  placeholder?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}

interface DialogContextValue {
  showAlert: (message: string, title?: string) => Promise<void>;
  showConfirm: (message: string, options?: { title?: string; confirmLabel?: string; cancelLabel?: string; danger?: boolean }) => Promise<boolean>;
  showPrompt: (message: string, options?: { title?: string; placeholder?: string; confirmLabel?: string; cancelLabel?: string; danger?: boolean }) => Promise<string | null>;
}

const DialogContext = createContext<DialogContextValue | null>(null);

export const useDialog = (): DialogContextValue => {
  const ctx = useContext(DialogContext);
  if (!ctx) {
    throw new Error('useDialog must be used inside DialogProvider');
  }
  return ctx;
};

export const DialogProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [dialog, setDialog] = useState<DialogState>({
    isOpen: false,
    mode: 'alert',
    title: '',
    message: '',
  });
  const [inputValue, setInputValue] = useState('');
  const resolverRef = useRef<((value: any) => void) | null>(null);

  const closeWith = useCallback((result: any) => {
    const resolve = resolverRef.current;
    resolverRef.current = null;
    setDialog((prev) => ({ ...prev, isOpen: false }));
    setInputValue('');
    if (resolve) resolve(result);
  }, []);

  const showAlert = useCallback((message: string, title = 'Aviso') => {
    return new Promise<void>((resolve) => {
      resolverRef.current = () => resolve();
      setDialog({
        isOpen: true,
        mode: 'alert',
        title,
        message,
        confirmLabel: 'Entendido',
      });
    });
  }, []);

  const showConfirm = useCallback(
    (message: string, options?: { title?: string; confirmLabel?: string; cancelLabel?: string; danger?: boolean }) => {
      return new Promise<boolean>((resolve) => {
        resolverRef.current = resolve;
        setDialog({
          isOpen: true,
          mode: 'confirm',
          title: options?.title || 'Confirmar acción',
          message,
          confirmLabel: options?.confirmLabel || 'Confirmar',
          cancelLabel: options?.cancelLabel || 'Cancelar',
          danger: options?.danger,
        });
      });
    },
    []
  );

  const showPrompt = useCallback(
    (message: string, options?: { title?: string; placeholder?: string; confirmLabel?: string; cancelLabel?: string; danger?: boolean }) => {
      return new Promise<string | null>((resolve) => {
        resolverRef.current = resolve;
        setInputValue('');
        setDialog({
          isOpen: true,
          mode: 'prompt',
          title: options?.title || 'Confirmación requerida',
          message,
          placeholder: options?.placeholder || '',
          confirmLabel: options?.confirmLabel || 'Continuar',
          cancelLabel: options?.cancelLabel || 'Cancelar',
          danger: options?.danger,
        });
      });
    },
    []
  );

  const handleConfirm = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (dialog.mode === 'alert') closeWith(undefined);
    else if (dialog.mode === 'confirm') closeWith(true);
    else closeWith(inputValue);
  };

  const handleCancel = () => {
    if (dialog.mode === 'alert') closeWith(undefined);
    else if (dialog.mode === 'confirm') closeWith(false);
    else closeWith(null);
  };

  return (
    <DialogContext.Provider value={{ showAlert, showConfirm, showPrompt }}>
      {children}
      {dialog.isOpen && (
        <div
          className="fixed inset-0 z-[250] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150"
          onClick={handleCancel}
        >
          <form
            onSubmit={handleConfirm}
            onClick={(e) => e.stopPropagation()}
            className="bg-slate-900 border border-white/10 rounded-2xl w-full max-w-md shadow-2xl p-6 relative animate-in zoom-in-95 duration-150"
          >
            <button
              type="button"
              onClick={handleCancel}
              aria-label="Cerrar"
              className="absolute top-4 right-4 text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-white/5 transition-colors"
            >
              <X size={18} />
            </button>

            <div className="flex items-start gap-3 mb-4 pr-6">
              <div
                className={`p-2.5 rounded-xl shrink-0 ${
                  dialog.danger
                    ? 'bg-red-500/15 text-red-400'
                    : dialog.mode === 'alert'
                    ? 'bg-blue-500/15 text-blue-400'
                    : 'bg-yellow-500/15 text-yellow-400'
                }`}
              >
                {dialog.danger ? (
                  <AlertTriangle size={22} />
                ) : dialog.mode === 'alert' ? (
                  <CheckCircle2 size={22} />
                ) : (
                  <HelpCircle size={22} />
                )}
              </div>
              <div>
                <h3 className="text-lg font-bold text-white leading-tight">{dialog.title}</h3>
                <p className="text-sm text-slate-300 mt-1.5 leading-relaxed whitespace-pre-line">{dialog.message}</p>
              </div>
            </div>

            {dialog.mode === 'prompt' && (
              <input
                autoFocus
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder={dialog.placeholder}
                className="w-full bg-slate-800 border border-white/10 rounded-xl p-3 text-white text-sm outline-none focus:ring-2 focus:ring-blue-500 mb-5"
              />
            )}

            <div className="flex gap-3 justify-end pt-2">
              {dialog.mode !== 'alert' && (
                <button
                  type="button"
                  onClick={handleCancel}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-sm font-bold transition-colors"
                >
                  {dialog.cancelLabel}
                </button>
              )}
              <button
                type="submit"
                autoFocus={dialog.mode !== 'prompt'}
                className={`px-5 py-2.5 rounded-xl text-white text-sm font-bold transition-all active:scale-95 ${
                  dialog.danger
                    ? 'bg-red-600 hover:bg-red-500'
                    : 'bg-blue-600 hover:bg-blue-500'
                }`}
              >
                {dialog.confirmLabel}
              </button>
            </div>
          </form>
        </div>
      )}
    </DialogContext.Provider>
  );
};
