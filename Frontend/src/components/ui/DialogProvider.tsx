'use client';

import React, { createContext, useContext, useState, useCallback, useRef } from 'react';
import { AlertTriangle, CheckCircle2, Info, XCircle, X } from 'lucide-react';
import { Button } from './Button';

type DialogVariant = 'info' | 'success' | 'warning' | 'danger';

interface DialogOptions {
  title?: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  variant?: DialogVariant;
}

interface DialogContextType {
  showAlert: (options: DialogOptions | string) => Promise<void>;
  showConfirm: (options: DialogOptions | string) => Promise<boolean>;
}

const DialogContext = createContext<DialogContextType>({
  showAlert: async () => {},
  showConfirm: async () => false,
});

export function DialogProvider({ children }: { children: React.ReactNode }) {
  const [dialog, setDialog] = useState<{
    mode: 'alert' | 'confirm';
    title: string;
    message: string;
    confirmText: string;
    cancelText: string;
    variant: DialogVariant;
  } | null>(null);

  const resolverRef = useRef<((val: any) => void) | null>(null);

  const closeWith = (result: any) => {
    const resolve = resolverRef.current;
    resolverRef.current = null;
    setDialog(null);
    resolve?.(result);
  };

  const showAlert = useCallback((input: DialogOptions | string) => {
    const opts: DialogOptions = typeof input === 'string' ? { message: input } : input;
    return new Promise<void>((resolve) => {
      resolverRef.current = resolve;
      setDialog({
        mode: 'alert',
        title: opts.title || 'Thông báo',
        message: opts.message,
        confirmText: opts.confirmText || 'Đóng',
        cancelText: 'Hủy',
        variant: opts.variant || 'info',
      });
    });
  }, []);

  const showConfirm = useCallback((input: DialogOptions | string) => {
    const opts: DialogOptions = typeof input === 'string' ? { message: input } : input;
    return new Promise<boolean>((resolve) => {
      resolverRef.current = resolve;
      setDialog({
        mode: 'confirm',
        title: opts.title || 'Xác nhận thao tác',
        message: opts.message,
        confirmText: opts.confirmText || 'Xác nhận',
        cancelText: opts.cancelText || 'Hủy bỏ',
        variant: opts.variant || 'warning',
      });
    });
  }, []);

  const getIcon = (variant: DialogVariant) => {
    switch (variant) {
      case 'success':
        return (
          <div className="w-11 h-11 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600 shrink-0">
            <CheckCircle2 className="w-6 h-6" />
          </div>
        );
      case 'danger':
        return (
          <div className="w-11 h-11 rounded-full bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600 shrink-0">
            <XCircle className="w-6 h-6" />
          </div>
        );
      case 'warning':
        return (
          <div className="w-11 h-11 rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600 shrink-0">
            <AlertTriangle className="w-6 h-6" />
          </div>
        );
      default:
        return (
          <div className="w-11 h-11 rounded-full bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600 shrink-0">
            <Info className="w-6 h-6" />
          </div>
        );
    }
  };

  return (
    <DialogContext.Provider value={{ showAlert, showConfirm }}>
      {children}

      {dialog && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-xs animate-in fade-in duration-150"
          onClick={() => closeWith(dialog.mode === 'confirm' ? false : undefined)}
        >
          <div
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-sm shadow-2xl p-6 relative animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => closeWith(dialog.mode === 'confirm' ? false : undefined)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-start gap-3.5">
              {getIcon(dialog.variant)}
              <div className="min-w-0 flex-1 pt-0.5">
                <h3 className="text-sm sm:text-base font-bold text-slate-900">
                  {dialog.title}
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 mt-1.5 leading-relaxed whitespace-pre-line">
                  {dialog.message}
                </p>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-2">
              {dialog.mode === 'confirm' && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => closeWith(false)}
                  className="text-xs font-semibold text-slate-600"
                >
                  {dialog.cancelText}
                </Button>
              )}
              <Button
                variant={dialog.variant === 'danger' ? 'danger' : 'primary'}
                size="sm"
                onClick={() => closeWith(dialog.mode === 'confirm' ? true : undefined)}
                className="text-xs font-semibold px-4"
              >
                {dialog.confirmText}
              </Button>
            </div>
          </div>
        </div>
      )}
    </DialogContext.Provider>
  );
}

export function useDialog() {
  return useContext(DialogContext);
}
