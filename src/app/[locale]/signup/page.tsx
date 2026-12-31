"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import PasswordInput from "@/components/PasswordInput";
import { useAuth } from "@/lib/auth-context";
import { formatTemplate, getMessages, normalizeLocale } from "@/lib/i18n";

type SignupChannel = "mobile" | "email";
type SignupOtpChallenge = {
  code: string;
  devOtp?: string;
  sentAt: number | null;
  verified: boolean;
  error: string | null;
};

const emptyChallenge = (): SignupOtpChallenge => ({
  code: "",
  sentAt: null,
  verified: false,
  error: null,
});

export default function SignupPage() {
  const params = useParams<{ locale: string }>();
  const locale = normalizeLocale(params?.locale);
  const messages = getMessages(locale);
  const { setCustomer, mergeLocalCart } = useAuth();
  const formRef = useRef<HTMLFormElement>(null);
  const otpRequestQueue = useRef<Promise<void>>(Promise.resolve());

  const [form, setForm] = useState({
    name: "",
    mobile: "",
    email: "",
    password: "",
    whatsappOptIn: false,
  });
  const [challenges, setChallenges] = useState({
    mobile: emptyChallenge(),
    email: emptyChallenge(),
  });
  const [sendingOtp, setSendingOtp] = useState({
    mobile: false,
    email: false,
  });
  const [verifyingOtp, setVerifyingOtp] = useState({
    mobile: false,
    email: false,
  });
  const [otpNow, setOtpNow] = useState(Date.now());
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const validMobile = /^[6-9][0-9]{9}$/.test(form.mobile);
  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim());
  const mobileCooldown = challenges.mobile.sentAt
    ? Math.max(0, Math.ceil((challenges.mobile.sentAt + 30_000 - otpNow) / 1000))
    : 0;
  const emailCooldown = challenges.email.sentAt
    ? Math.max(0, Math.ceil((challenges.email.sentAt + 30_000 - otpNow) / 1000))
    : 0;

  useEffect(() => {
    if (mobileCooldown === 0 && emailCooldown === 0) return;
    const timer = window.setInterval(() => setOtpNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [mobileCooldown, emailCooldown]);

  const handleSendOtp = async (channel: SignupChannel) => {
    const contactInput = formRef.current?.querySelector<HTMLInputElement>(
      channel === "mobile" ? "#signup-mobile" : "#signup-email"
    );
    if (
      !contactInput?.reportValidity() ||
      sendingOtp[channel] ||
      challenges[channel].verified
    ) {
      return;
    }

    const remaining = channel === "mobile" ? mobileCooldown : emailCooldown;
    if (remaining > 0) return;

    setSendingOtp((current) => ({ ...current, [channel]: true }));
    setChallenges((current) => ({
      ...current,
      [channel]: { ...current[channel], error: null },
    }));
    setError(null);
    const previousRequest = otpRequestQueue.current;
    let releaseRequest!: () => void;
    otpRequestQueue.current = new Promise<void>((resolve) => {
      releaseRequest = resolve;
    });
    try {
      await previousRequest;
      const response = await fetch("/api/v1/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          channel === "mobile"
            ? { locale, channel, mobile: form.mobile }
            : { locale, channel, email: form.email.trim() }
        ),
      });
      const data = await response.json();
      if (!response.ok) {
        setChallenges((current) => ({
          ...current,
          [channel]: {
            ...current[channel],
            error: data?.error?.message ?? "Could not send verification code.",
          },
        }));
        return;
      }

      setChallenges((current) => ({
        ...current,
        [channel]: {
          ...current[channel],
          code: "",
          devOtp: data.devMockOtp,
          sentAt: Date.now(),
          verified: false,
          error: null,
        },
      }));
      setOtpNow(Date.now());
    } catch {
      setChallenges((current) => ({
        ...current,
        [channel]: {
          ...current[channel],
          error: "Network error. Please try again.",
        },
      }));
    } finally {
      releaseRequest();
      setSendingOtp((current) => ({ ...current, [channel]: false }));
    }
  };

  const handleVerifyOtp = async (channel: SignupChannel) => {
    const challenge = challenges[channel];
    if (!challenge.sentAt || challenge.code.length !== 6 || challenge.verified) {
      return;
    }

    setVerifyingOtp((current) => ({ ...current, [channel]: true }));
    setChallenges((current) => ({
      ...current,
      [channel]: { ...current[channel], error: null },
    }));
    const previousRequest = otpRequestQueue.current;
    let releaseRequest!: () => void;
    otpRequestQueue.current = new Promise<void>((resolve) => {
      releaseRequest = resolve;
    });
    try {
      await previousRequest;
      const response = await fetch("/api/v1/auth/verify-signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mobile: form.mobile,
          email: form.email,
          channel,
          code: challenge.code,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        setChallenges((current) => ({
          ...current,
          [channel]: {
            ...current[channel],
            error: data?.error?.message ?? "Invalid or expired OTP code.",
          },
        }));
        return;
      }

      setChallenges((current) => ({
        ...current,
        [channel]: { ...current[channel], verified: true, error: null },
      }));
    } catch {
      setChallenges((current) => ({
        ...current,
        [channel]: {
          ...current[channel],
          error: "Network error. Please try again.",
        },
      }));
    } finally {
      releaseRequest();
      setVerifyingOtp((current) => ({ ...current, [channel]: false }));
    }
  };

  const handleCompleteSignup = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!challenges.mobile.verified || !challenges.email.verified) {
      setError("Verify both your mobile number and email before continuing.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const response = await fetch("/api/v1/auth/verify-signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "complete",
          name: form.name,
          mobile: form.mobile,
          email: form.email,
          password: form.password,
          whatsappOptIn: form.whatsappOptIn,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data?.error?.message ?? "Signup failed.");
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

  const sendButtonLabel = (channel: SignupChannel) => {
    const challenge = challenges[channel];
    const remaining = channel === "mobile" ? mobileCooldown : emailCooldown;
    if (sendingOtp[channel]) return messages.checkout.processing;
    if (remaining > 0) {
      return formatTemplate(messages.account.resendIn, { seconds: remaining });
    }
    return challenge.sentAt
      ? messages.auth.resendSignupOtp
      : messages.auth.sendSignupOtp;
  };

  return (
    <div className="mx-auto max-w-md rounded-3xl border border-slate-200 bg-white p-6 sm:p-8">
      <h1 className="text-2xl font-bold text-slate-900">
        {messages.auth.signupTitle}
      </h1>
      <p className="mt-1 text-sm text-slate-500">{messages.auth.signupSub}</p>

      {error && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-700"
        >
          {error}
        </div>
      )}

      <form
        ref={formRef}
        onSubmit={handleCompleteSignup}
        className="signup-form mt-5 space-y-4"
      >
        <label className="block text-xs">
          <span className="mb-1 block font-semibold text-slate-700">
            {messages.auth.name} *
          </span>
          <input
            required
            minLength={2}
            value={form.name}
            onChange={(event) => setForm({ ...form, name: event.target.value })}
            className="min-h-[46px] w-full rounded-xl border border-slate-300 px-3 text-sm"
          />
        </label>

        <div>
          <label htmlFor="signup-mobile" className="mb-1 block text-xs font-semibold text-slate-700">
            {messages.auth.mobile} *
          </label>
          <div className="grid grid-cols-[minmax(0,1fr)_112px] gap-2">
            <input
              id="signup-mobile"
              required
              inputMode="numeric"
              pattern="[6-9][0-9]{9}"
              maxLength={10}
              value={form.mobile}
              onChange={(event) => {
                const mobile = event.target.value.replace(/\D/g, "");
                setForm({ ...form, mobile });
                if (mobile !== form.mobile) {
                  setChallenges((current) => ({
                    ...current,
                    mobile: emptyChallenge(),
                  }));
                }
              }}
              placeholder="9876543210"
              className="min-h-[46px] min-w-0 w-full rounded-xl border border-slate-300 px-3 text-sm"
            />
            <button
              type="button"
              disabled={
                !validMobile ||
                submitting ||
                sendingOtp.mobile ||
                challenges.mobile.verified ||
                mobileCooldown > 0
              }
              onClick={() => handleSendOtp("mobile")}
              className="min-h-[46px] w-full rounded-xl border border-slate-300 px-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              {sendButtonLabel("mobile")}
            </button>
          </div>
          {challenges.mobile.sentAt && (
            <>
              <div className="mt-2 grid grid-cols-[minmax(0,1fr)_112px] gap-2">
                <input
                  inputMode="numeric"
                  maxLength={6}
                  value={challenges.mobile.code}
                  onChange={(event) => {
                    const code = event.target.value.replace(/\D/g, "");
                    setChallenges((current) => ({
                      ...current,
                      mobile: { ...current.mobile, code, error: null },
                    }));
                  }}
                  disabled={challenges.mobile.verified}
                  placeholder={messages.account.enterOtp}
                  aria-label={`${messages.auth.mobile} ${messages.account.enterOtp}`}
                  className="min-h-[46px] min-w-0 w-full rounded-xl border border-slate-300 px-3 text-center font-mono text-sm tracking-widest"
                />
                <button
                  type="button"
                  disabled={
                    submitting ||
                    verifyingOtp.mobile ||
                    challenges.mobile.verified ||
                    challenges.mobile.code.length !== 6
                  }
                  onClick={() => handleVerifyOtp("mobile")}
                  className="min-h-[46px] w-full rounded-xl bg-slate-900 px-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {challenges.mobile.verified
                    ? messages.auth.signupOtpVerified
                    : verifyingOtp.mobile
                      ? messages.checkout.processing
                      : messages.auth.verifySignupOtp}
                </button>
              </div>
              {challenges.mobile.verified ? (
                <p role="status" className="mt-2 text-xs font-medium text-emerald-700">
                  {messages.auth.signupOtpVerified}
                </p>
              ) : (
                <p className="mt-2 text-xs text-slate-500">{messages.auth.signupOtpSent}</p>
              )}
              {challenges.mobile.devOtp && (
                <p className="mt-1 text-xs text-amber-800">
                  {messages.account.devOtp}: <strong className="font-mono">{challenges.mobile.devOtp}</strong>
                </p>
              )}
            </>
          )}
          {challenges.mobile.error && (
            <p role="alert" className="mt-2 text-xs text-rose-700">
              {challenges.mobile.error}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="signup-email" className="mb-1 block text-xs font-semibold text-slate-700">
            {messages.auth.email} *
          </label>
          <div className="grid grid-cols-[minmax(0,1fr)_112px] gap-2">
            <input
              id="signup-email"
              required
              type="email"
              value={form.email}
              onChange={(event) => {
                const email = event.target.value;
                setForm({ ...form, email });
                if (email.trim().toLowerCase() !== form.email.trim().toLowerCase()) {
                  setChallenges((current) => ({
                    ...current,
                    email: emptyChallenge(),
                  }));
                }
              }}
              className="min-h-[46px] min-w-0 w-full rounded-xl border border-slate-300 px-3 text-sm"
            />
            <button
              type="button"
              disabled={
                !validEmail ||
                submitting ||
                sendingOtp.email ||
                challenges.email.verified ||
                emailCooldown > 0
              }
              onClick={() => handleSendOtp("email")}
              className="min-h-[46px] w-full rounded-xl border border-slate-300 px-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              {sendButtonLabel("email")}
            </button>
          </div>
          {challenges.email.sentAt && (
            <>
              <div className="mt-2 grid grid-cols-[minmax(0,1fr)_112px] gap-2">
                <input
                  inputMode="numeric"
                  maxLength={6}
                  value={challenges.email.code}
                  onChange={(event) => {
                    const code = event.target.value.replace(/\D/g, "");
                    setChallenges((current) => ({
                      ...current,
                      email: { ...current.email, code, error: null },
                    }));
                  }}
                  disabled={challenges.email.verified}
                  placeholder={messages.account.enterOtp}
                  aria-label={`${messages.auth.email} ${messages.account.enterOtp}`}
                  className="min-h-[46px] min-w-0 w-full rounded-xl border border-slate-300 px-3 text-center font-mono text-sm tracking-widest"
                />
                <button
                  type="button"
                  disabled={
                    submitting ||
                    verifyingOtp.email ||
                    challenges.email.verified ||
                    challenges.email.code.length !== 6
                  }
                  onClick={() => handleVerifyOtp("email")}
                  className="min-h-[46px] w-full rounded-xl bg-slate-900 px-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {challenges.email.verified
                    ? messages.auth.signupOtpVerified
                    : verifyingOtp.email
                      ? messages.checkout.processing
                      : messages.auth.verifySignupOtp}
                </button>
              </div>
              {challenges.email.verified ? (
                <p role="status" className="mt-2 text-xs font-medium text-emerald-700">
                  {messages.auth.signupOtpVerified}
                </p>
              ) : (
                <p className="mt-2 text-xs text-slate-500">{messages.auth.signupOtpSent}</p>
              )}
              {challenges.email.devOtp && (
                <p className="mt-1 text-xs text-amber-800">
                  {messages.account.devOtp}: <strong className="font-mono">{challenges.email.devOtp}</strong>
                </p>
              )}
            </>
          )}
          {challenges.email.error && (
            <p role="alert" className="mt-2 text-xs text-rose-700">
              {challenges.email.error}
            </p>
          )}
        </div>

        <div className="block text-xs">
          <label
            htmlFor="signup-password"
            className="mb-1 block font-semibold text-slate-700"
          >
            {messages.auth.password} (min 8) *
          </label>
          <PasswordInput
            id="signup-password"
            required
            minLength={8}
            value={form.password}
            onChange={(event) => setForm({ ...form, password: event.target.value })}
            showLabel={messages.auth.showPassword}
            hideLabel={messages.auth.hidePassword}
            className="min-h-[46px] w-full rounded-xl border border-slate-300 px-3 text-sm"
          />
        </div>

        <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700">
          <input
            type="checkbox"
            checked={form.whatsappOptIn}
            onChange={(event) =>
              setForm({ ...form, whatsappOptIn: event.target.checked })
            }
            className="h-4 w-4 accent-emerald-600"
          />
          <span>{messages.auth.whatsappOptIn}</span>
        </label>

        <button
          type="submit"
          disabled={
            submitting ||
            !challenges.mobile.verified ||
            !challenges.email.verified
          }
          className="min-h-[48px] w-full rounded-xl bg-amber-400 text-sm font-bold text-slate-950 hover:bg-amber-300 disabled:opacity-50"
        >
          {submitting
            ? messages.checkout.processing
            : messages.auth.signupButton}
        </button>
      </form>

      <p className="mt-5 text-center text-sm text-slate-600">
        {messages.auth.haveAccount}{" "}
        <Link
          href={`/${locale}/login`}
          className="font-semibold text-amber-700 hover:underline"
        >
          {messages.auth.loginButton}
        </Link>
      </p>
    </div>
  );
}
