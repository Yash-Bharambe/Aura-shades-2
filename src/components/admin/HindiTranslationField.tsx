"use client";

import { useCallback, useEffect, useRef, useState } from "react";

interface HindiTranslationFieldProps {
  label: string;
  englishText: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  multiline?: boolean;
  rows?: number;
  labelClassName?: string;
  inputClassName?: string;
  error?: string;
}

export function HindiTranslationField({
  label,
  englishText,
  value,
  onChange,
  placeholder,
  multiline = false,
  rows = 3,
  labelClassName = "block text-xs",
  inputClassName = "min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm",
  error,
}: HindiTranslationFieldProps) {
  const [translating, setTranslating] = useState(false);
  const [manualOverride, setManualOverride] = useState(Boolean(value.trim()));
  const manualOverrideRef = useRef(Boolean(value.trim()));
  const onChangeRef = useRef(onChange);
  const latestValueRef = useRef(value);
  const latestEnglishRef = useRef(englishText);
  const generatedValueRef = useRef<string | null>(null);
  const lastTranslatedSourceRef = useRef<string | null>(null);
  const requestIdRef = useRef(0);
  const controllerRef = useRef<AbortController | null>(null);

  onChangeRef.current = onChange;
  latestEnglishRef.current = englishText;

  useEffect(() => {
    latestValueRef.current = value;
    if (generatedValueRef.current === value) {
      return;
    }

    const hasValue = Boolean(value.trim());
    manualOverrideRef.current = hasValue;
    setManualOverride(hasValue);
    if (!hasValue) lastTranslatedSourceRef.current = null;
  }, [value]);

  const translate = useCallback(
    async (source: string, force: boolean) => {
      if (!source.trim()) return;
      const requestId = ++requestIdRef.current;
      controllerRef.current?.abort();
      const controller = new AbortController();
      controllerRef.current = controller;
      setTranslating(true);

      try {
        const response = await fetch("/api/v1/admin/translate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: source }),
          signal: controller.signal,
        });
        if (!response.ok) return;
        const result = (await response.json()) as {
          translatedText?: string | null;
        };
        const translatedText = result.translatedText?.trim();
        if (
          !translatedText ||
          requestId !== requestIdRef.current ||
          latestEnglishRef.current !== source ||
          manualOverrideRef.current
        ) {
          return;
        }

        if (force || !latestValueRef.current.trim() || generatedValueRef.current) {
          latestValueRef.current = translatedText;
          generatedValueRef.current = translatedText;
          lastTranslatedSourceRef.current = source;
          manualOverrideRef.current = false;
          setManualOverride(false);
          onChangeRef.current(translatedText);
        }
      } catch {
        // Translation is best-effort; typing and saving must continue normally.
      } finally {
        if (requestId === requestIdRef.current) setTranslating(false);
      }
    },
    []
  );

  useEffect(() => {
    const hasGeneratedValue =
      Boolean(latestValueRef.current.trim()) &&
      generatedValueRef.current === latestValueRef.current;
    if (
      !englishText.trim() ||
      manualOverrideRef.current ||
      (latestValueRef.current.trim() && !hasGeneratedValue) ||
      lastTranslatedSourceRef.current === englishText
    ) {
      return;
    }

    const timer = setTimeout(() => {
      void translate(englishText, false);
    }, 700);
    return () => clearTimeout(timer);
  }, [englishText, manualOverride, translate, value]);

  useEffect(
    () => () => {
      controllerRef.current?.abort();
      requestIdRef.current++;
    },
    []
  );

  const handleChange = (nextValue: string) => {
    latestValueRef.current = nextValue;
    generatedValueRef.current = null;
    const hasValue = Boolean(nextValue.trim());
    manualOverrideRef.current = hasValue;
    setManualOverride(hasValue);
    if (!hasValue) lastTranslatedSourceRef.current = null;
    onChangeRef.current(nextValue);
  };

  const handleTranslate = () => {
    const source = englishText;
    if (!source.trim()) return;
    controllerRef.current?.abort();
    latestValueRef.current = "";
    generatedValueRef.current = null;
    lastTranslatedSourceRef.current = source;
    manualOverrideRef.current = false;
    setManualOverride(false);
    onChangeRef.current("");
    void translate(source, true);
  };

  const field = multiline ? (
    <textarea
      rows={rows}
      value={value}
      onChange={(event) => handleChange(event.target.value)}
      placeholder={placeholder}
      className={inputClassName}
    />
  ) : (
    <input
      value={value}
      onChange={(event) => handleChange(event.target.value)}
      placeholder={placeholder}
      className={inputClassName}
    />
  );

  return (
    <label className={labelClassName}>
      <span className="mb-1 block font-semibold text-slate-700">{label}</span>
      {field}
      <span className="mt-1 flex min-h-6 items-center justify-between gap-2">
        <button
          type="button"
          onClick={handleTranslate}
          disabled={!englishText.trim() || translating}
          className="text-[11px] font-medium text-slate-500 underline decoration-slate-300 underline-offset-2 hover:text-slate-800 disabled:no-underline disabled:opacity-50"
        >
          {value.trim() ? "Re-translate to Hindi" : "Translate to Hindi"}
        </button>
        <span aria-live="polite" className="text-[11px] text-slate-400">
          {translating ? "Translating…" : ""}
        </span>
      </span>
      {error && <span className="mt-1 block text-[11px] text-rose-600">{error}</span>}
    </label>
  );
}
