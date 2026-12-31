"use client";

import { useEffect } from "react";
import { X } from "lucide-react";

interface SideDrawerProps {
  open: boolean;
  title: string;
  subtitle?: string;
  dirty?: boolean;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export function SideDrawer({
  open,
  title,
  subtitle,
  dirty = false,
  onClose,
  children,
  footer,
}: SideDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (!dirty || window.confirm("Discard unsaved changes?")) {
          onClose();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, dirty, onClose]);

  if (!open) return null;

  const requestClose = () => {
    if (dirty && !window.confirm("Discard unsaved changes?")) {
      return;
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/50"
      onClick={(event) => {
        if (event.target === event.currentTarget) requestClose();
      }}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="flex h-full w-full max-w-xl flex-col bg-white shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 bg-slate-950 px-5 py-4 text-white">
          <div>
            <h2 className="text-lg font-bold text-amber-400">{title}</h2>
            {subtitle && (
              <p className="mt-0.5 text-xs text-slate-300">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={requestClose}
            aria-label="Close drawer"
            className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">{children}</div>

        {footer && (
          <div className="flex items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
            {footer}
          </div>
        )}
      </aside>
    </div>
  );
}
