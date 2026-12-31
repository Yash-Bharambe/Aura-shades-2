"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import PasswordInput from "@/components/PasswordInput";
import { useAuth } from "@/lib/auth-context";
import { formatTemplate, getMessages, normalizeLocale } from "@/lib/i18n";

type LoginView = "signin" | "request" | "verify" | "set-password";

export default function LoginPage() {
  const params = useParams<{ locale: string }>();
  const locale = normalizeLocale(params?.locale);
  const messages = getMessages(locale);
  const { setCustomer, mergeLocalCart } = useAuth();

  const [view, setView] = useState<LoginView>("signin");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [resetIdentifier, setResetIdentifier] = useState("");
  const [resetCode, setResetCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [resetSentAt, setResetSentAt] = useState<number | null>(null);
  const [resetNow, setResetNow] = useState(Date.now());
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetStatus, setResetStatus] = useState<string | null>(null);
  const [resetBusy, setResetBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const resetCooldown = resetSentAt
    ? Math.max(0, Math.ceil((resetSentAt + 30_000 - resetNow) / 1000))
    : 0;
  const validResetIdentifier =
    /^[6-9][0-9]{9}$/.test(resetIdentifier.trim()) ||
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(resetIdentifier.trim());

  useEffect(() => {
    if (!resetSentAt) return;
    const timer = window.setInterval(() => setResetNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [resetSentAt]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier, password }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data?.error?.message ?? "Login failed.");
        return;
      }
      setCustomer(data.customer);
      await mergeLocalCart();
      window.location.replace("/");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const requestResetOtp = async () => {
    if (!validResetIdentifier || resetCooldown > 0) return;

    setResetBusy(true);
    setResetError(null);
    setResetStatus(null);
    try {
      const response = await fetch("/api/v1/auth/password-reset/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: resetIdentifier.trim(), locale }),
      });
      const data = await response.json();
      if (!response.ok) {
        setResetError(data?.error?.message ?? "Could not request a password reset.");
        return;
      }
      setResetCode("");
      setResetSentAt(Date.now());
      setResetNow(Date.now());
      setResetStatus(data.message ?? messages.auth.forgotPasswordOtpSent);
      setView("verify");
    } catch {
      setResetError("Network error. Please try again.");
    } finally {
      setResetBusy(false);
    }
  };

  const handleRequestResetOtp = (event: React.FormEvent) => {
    event.preventDefault();
    void requestResetOtp();
  };

  const handleVerifyResetOtp = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!/^[0-9]{6}$/.test(resetCode)) return;

    setResetBusy(true);
    setResetError(null);
    setResetStatus(null);
    try {
      const response = await fetch("/api/v1/auth/password-reset/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: resetIdentifier.trim(),
          code: resetCode,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        setResetError(data?.error?.message ?? messages.auth.invalidOrExpiredOtp);
        return;
      }
      setView("set-password");
      setResetStatus(null);
    } catch {
      setResetError("Network error. Please try again.");
    } finally {
      setResetBusy(false);
    }
  };

  const handleSetNewPassword = async (event: React.FormEvent) => {
    event.preventDefault();
    if (newPassword.length < 8) {
      setResetError(messages.auth.passwordTooShort);
      return;
    }
    if (newPassword !== confirmPassword) {
      setResetError(messages.auth.passwordMismatch);
      return;
    }

    setResetBusy(true);
    setResetError(null);
    try {
      const response = await fetch("/api/v1/auth/password-reset/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          password: newPassword,
          confirmPassword,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        setResetError(data?.error?.message ?? "Could not reset the password.");
        if (response.status === 401) setView("verify");
        return;
      }

      setView("signin");
      setPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setResetCode("");
      setNotice(messages.auth.passwordResetSuccess);
      setResetError(null);
      setError(null);
    } catch {
      setResetError("Network error. Please try again.");
    } finally {
      setResetBusy(false);
    }
  };

  const returnToSignIn = () => {
    setView("signin");
    setResetCode("");
    setNewPassword("");
    setConfirmPassword("");
    setResetError(null);
    setResetStatus(null);
    setResetSentAt(null);
  };

  const viewTitle =
    view === "signin"
      ? messages.auth.loginTitle
      : view === "set-password"
        ? messages.auth.setNewPasswordTitle
        : messages.auth.forgotPasswordTitle;

  return (
    <div className="mx-auto max-w-md rounded-3xl border border-slate-200 bg-white p-6 sm:p-8">
      <h1 className="text-2xl font-bold text-slate-900">{viewTitle}</h1>
      <p className="mt-1 text-sm text-slate-500">
        {view === "signin"
          ? messages.auth.loginSub
          : view === "set-password"
            ? messages.auth.setNewPasswordSub
            : messages.auth.forgotPasswordSub}
      </p>

      {view === "signin" ? (
        <>
          {error && (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-700"
            >
              {error}
            </div>
          )}
          {notice && (
            <div
              role="status"
              className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs font-medium text-emerald-700"
            >
              {notice}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <label className="block text-xs">
              <span className="mb-1 block font-semibold text-slate-700">
                {messages.auth.identifier}
              </span>
              <input
                required
                value={identifier}
                onChange={(event) => setIdentifier(event.target.value)}
                placeholder="you@example.com / 9876543210"
                className="min-h-[46px] w-full rounded-xl border border-slate-300 px-3 text-sm"
              />
            </label>

            <div className="block text-xs">
              <div className="mb-1 flex items-center justify-between gap-2">
                <label
                  htmlFor="signin-password"
                  className="font-semibold text-slate-700"
                >
                  {messages.auth.password}
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setView("request");
                    setResetIdentifier(identifier.trim());
                    setResetStatus(null);
                    setResetError(null);
                    setError(null);
                    setNotice(null);
                  }}
                  className="font-semibold text-amber-700 hover:underline"
                >
                  {messages.auth.forgotPasswordAction}
                </button>
              </div>
              <PasswordInput
                id="signin-password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                showLabel={messages.auth.showPassword}
                hideLabel={messages.auth.hidePassword}
                className="min-h-[46px] w-full rounded-xl border border-slate-300 px-3 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="min-h-[48px] w-full rounded-xl bg-slate-900 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {submitting
                ? messages.checkout.processing
                : messages.auth.loginButton}
            </button>
          </form>

          <p className="mt-5 text-center text-sm text-slate-600">
            {messages.auth.noAccount}{" "}
            <Link
              href={`/${locale}/signup`}
              className="font-semibold text-amber-700 hover:underline"
            >
              {messages.auth.createAccount}
            </Link>
          </p>
        </>
      ) : (
        <>
          {resetError && (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-700"
            >
              {resetError}
            </div>
          )}
          {resetStatus && (
            <div
              role="status"
              className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs font-medium text-emerald-700"
            >
              {resetStatus}
            </div>
          )}

          {view === "request" && (
            <form
              onSubmit={handleRequestResetOtp}
              className="mt-5 space-y-4"
            >
              <label className="block text-xs">
                <span className="mb-1 block font-semibold text-slate-700">
                  {messages.auth.identifier}
                </span>
                <input
                  required
                  autoComplete="username"
                  value={resetIdentifier}
                  onChange={(event) => setResetIdentifier(event.target.value)}
                  placeholder="you@example.com / 9876543210"
                  className="min-h-[46px] w-full rounded-xl border border-slate-300 px-3 text-sm"
                />
              </label>
              <button
                type="submit"
                disabled={!validResetIdentifier || resetBusy || resetCooldown > 0}
                className="min-h-[48px] w-full rounded-xl bg-slate-900 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {resetBusy
                  ? messages.checkout.processing
                  : resetCooldown > 0
                    ? formatTemplate(messages.account.resendIn, {
                        seconds: resetCooldown,
                      })
                    : messages.auth.forgotPasswordSendOtp}
              </button>
            </form>
          )}

          {view === "verify" && (
            <form onSubmit={handleVerifyResetOtp} className="mt-5 space-y-4">
              <label className="block text-xs">
                <span className="mb-1 block font-semibold text-slate-700">
                  {messages.account.enterOtp}
                </span>
                <input
                  required
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={resetCode}
                  onChange={(event) =>
                    setResetCode(event.target.value.replace(/\D/g, ""))
                  }
                  className="min-h-[46px] w-full rounded-xl border border-slate-300 px-3 text-center font-mono text-sm tracking-widest"
                />
              </label>
              <button
                type="submit"
                disabled={!/^[0-9]{6}$/.test(resetCode) || resetBusy}
                className="min-h-[48px] w-full rounded-xl bg-slate-900 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {resetBusy
                  ? messages.checkout.processing
                  : messages.auth.forgotPasswordVerifyOtp}
              </button>
              <button
                type="button"
                disabled={resetBusy || resetCooldown > 0}
                onClick={() => void requestResetOtp()}
                className="min-h-[44px] w-full rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                {resetCooldown > 0
                  ? formatTemplate(messages.account.resendIn, {
                      seconds: resetCooldown,
                    })
                  : messages.auth.resendSignupOtp}
              </button>
            </form>
          )}

          {view === "set-password" && (
            <form
              onSubmit={handleSetNewPassword}
              className="mt-5 space-y-4"
            >
              <div className="block text-xs">
                <label
                  htmlFor="reset-new-password"
                  className="mb-1 block font-semibold text-slate-700"
                >
                  {messages.auth.newPassword} (min 8)
                </label>
                <PasswordInput
                  id="reset-new-password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  showLabel={messages.auth.showPassword}
                  hideLabel={messages.auth.hidePassword}
                  className="min-h-[46px] w-full rounded-xl border border-slate-300 px-3 text-sm"
                />
              </div>
              {newPassword.length > 0 && newPassword.length < 8 && (
                <p role="status" className="text-xs text-rose-700">
                  {messages.auth.passwordTooShort}
                </p>
              )}
              <div className="block text-xs">
                <label
                  htmlFor="reset-confirm-password"
                  className="mb-1 block font-semibold text-slate-700"
                >
                  {messages.auth.confirmPassword}
                </label>
                <PasswordInput
                  id="reset-confirm-password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  showLabel={messages.auth.showPassword}
                  hideLabel={messages.auth.hidePassword}
                  className="min-h-[46px] w-full rounded-xl border border-slate-300 px-3 text-sm"
                />
              </div>
              {confirmPassword.length > 0 &&
                newPassword !== confirmPassword && (
                  <p role="status" className="text-xs text-rose-700">
                    {messages.auth.passwordMismatch}
                  </p>
                )}
              <button
                type="submit"
                disabled={
                  resetBusy ||
                  newPassword.length < 8 ||
                  newPassword !== confirmPassword
                }
                className="min-h-[48px] w-full rounded-xl bg-slate-900 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {resetBusy
                  ? messages.checkout.processing
                  : messages.auth.newPassword}
              </button>
            </form>
          )}

          <button
            type="button"
            onClick={returnToSignIn}
            className="mt-4 min-h-[44px] w-full rounded-xl text-sm font-semibold text-amber-700 hover:bg-amber-50"
          >
            {messages.auth.backToSignIn}
          </button>
        </>
      )}
    </div>
  );
}
