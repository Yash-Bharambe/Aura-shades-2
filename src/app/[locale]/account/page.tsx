"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Heart, LogOut, MapPin, Package, Pencil } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { formatTemplate, getMessages, normalizeLocale } from "@/lib/i18n";

type ProfileOtpChallenge = {
  target: string;
  code: string;
  devCode?: string;
  verified: boolean;
  resendAt: number;
  error: string | null;
};

export default function AccountPage() {
  const params = useParams<{ locale: string }>();
  const locale = normalizeLocale(params?.locale);
  const messages = getMessages(locale);
  const router = useRouter();
  const { customer, loading, logout, setCustomer } = useAuth();
  const [editing, setEditing] = useState(false);
  const [profileForm, setProfileForm] = useState({
    name: "",
    email: "",
    mobile: "",
  });
  const [emailChallenge, setEmailChallenge] = useState<ProfileOtpChallenge | null>(null);
  const [mobileChallenge, setMobileChallenge] = useState<ProfileOtpChallenge | null>(null);
  const [sendingOtp, setSendingOtp] = useState<"email" | "mobile" | null>(null);
  const [verifyingOtp, setVerifyingOtp] = useState<"email" | "mobile" | null>(null);
  const [otpNow, setOtpNow] = useState(Date.now());
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSaved, setProfileSaved] = useState(false);

  useEffect(() => {
    if (!customer || editing) return;
    setProfileForm({
      name: customer.name,
      email: customer.email,
      mobile: customer.mobile,
    });
  }, [customer, editing]);

  useEffect(() => {
    const hasCooldown = (
      challenge: ProfileOtpChallenge | null,
      now = Date.now()
    ) => challenge !== null && !challenge.verified && challenge.resendAt > now;
    if (!hasCooldown(emailChallenge) && !hasCooldown(mobileChallenge)) return;

    const timer = window.setInterval(() => {
      const now = Date.now();
      setOtpNow(now);
      if (!hasCooldown(emailChallenge, now) && !hasCooldown(mobileChallenge, now)) {
        window.clearInterval(timer);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [
    emailChallenge?.resendAt,
    emailChallenge?.verified,
    mobileChallenge?.resendAt,
    mobileChallenge?.verified,
  ]);

  if (loading) {
    return <p className="text-sm text-slate-500">Loading...</p>;
  }

  if (!customer) {
    return (
      <div className="mx-auto max-w-md rounded-3xl border border-slate-200 bg-white p-10 text-center">
        <p className="text-base font-semibold text-slate-900">
          {messages.account.loginRequired}
        </p>
        <Link
          href={`/${locale}/login`}
          className="mt-5 inline-flex min-h-[46px] items-center rounded-full bg-slate-900 px-6 text-sm font-bold text-white"
        >
          {messages.auth.loginButton}
        </Link>
      </div>
    );
  }

  const handleLogout = async () => {
    await logout();
    router.push("/");
  };

  const emailChanged =
    profileForm.email.trim().toLowerCase() !== customer.email.toLowerCase();
  const mobileChanged = profileForm.mobile.trim() !== customer.mobile;
  const emailTarget = profileForm.email.trim().toLowerCase();
  const mobileTarget = profileForm.mobile.trim();
  const emailOtpVerified =
    emailChanged && emailChallenge?.target === emailTarget && emailChallenge.verified;
  const mobileOtpVerified =
    mobileChanged && mobileChallenge?.target === mobileTarget && mobileChallenge.verified;

  const handleSendOtp = async (channel: "email" | "mobile") => {
    const value =
      channel === "email"
        ? profileForm.email.trim().toLowerCase()
        : profileForm.mobile.trim();
    setSendingOtp(channel);
    setProfileError(null);
    setProfileSaved(false);
    try {
      const response = await fetch("/api/v1/account/profile/otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel, value, locale }),
      });
      const data = await response.json();
      if (!response.ok) {
        const error = data?.error?.message ?? messages.account.profileSaveFailed;
        if (channel === "email" && emailChallenge?.target === value) {
          setEmailChallenge({ ...emailChallenge, error });
        } else if (channel === "mobile" && mobileChallenge?.target === value) {
          setMobileChallenge({ ...mobileChallenge, error });
        } else {
          setProfileError(error);
        }
        return;
      }
      const challenge: ProfileOtpChallenge = {
        target: value,
        code: "",
        devCode: data.devMockOtp,
        verified: false,
        resendAt: Date.now() + 30_000,
        error: null,
      };
      if (channel === "email") setEmailChallenge(challenge);
      else setMobileChallenge(challenge);
      setOtpNow(Date.now());
    } catch {
      const error = messages.account.profileSaveFailed;
      if (channel === "email" && emailChallenge) {
        setEmailChallenge({ ...emailChallenge, error });
      } else if (channel === "mobile" && mobileChallenge) {
        setMobileChallenge({ ...mobileChallenge, error });
      } else {
        setProfileError(error);
      }
    } finally {
      setSendingOtp(null);
    }
  };

  const handleVerifyOtp = async (channel: "email" | "mobile") => {
    const challenge = channel === "email" ? emailChallenge : mobileChallenge;
    if (!challenge || challenge.code.length !== 6) return;

    setVerifyingOtp(channel);
    setProfileError(null);
    try {
      const response = await fetch("/api/v1/account/profile/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel,
          value: challenge.target,
          code: challenge.code,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        const error = data?.error?.message ?? messages.account.profileSaveFailed;
        if (channel === "email") setEmailChallenge({ ...challenge, error });
        else setMobileChallenge({ ...challenge, error });
        return;
      }

      const verifiedChallenge = { ...challenge, verified: true, error: null };
      if (channel === "email") setEmailChallenge(verifiedChallenge);
      else setMobileChallenge(verifiedChallenge);
    } catch {
      const error = messages.account.profileSaveFailed;
      if (channel === "email") setEmailChallenge({ ...challenge, error });
      else setMobileChallenge({ ...challenge, error });
    } finally {
      setVerifyingOtp(null);
    }
  };

  const handleSaveProfile = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (emailChanged && !emailOtpVerified) {
      setProfileError(messages.account.emailOtpRequired);
      return;
    }
    if (mobileChanged && !mobileOtpVerified) {
      setProfileError(messages.account.mobileOtpRequired);
      return;
    }

    setSavingProfile(true);
    setProfileError(null);
    try {
      const response = await fetch("/api/v1/account/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...profileForm,
          emailCode: emailChanged ? emailChallenge?.code : undefined,
          mobileCode: mobileChanged ? mobileChallenge?.code : undefined,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        const error = data?.error?.message ?? messages.account.profileSaveFailed;
        if (data?.error?.code === "OTP_INVALID") {
          if (emailChanged && emailChallenge) {
            setEmailChallenge({ ...emailChallenge, code: "", verified: false, error });
          }
          if (mobileChanged && mobileChallenge) {
            setMobileChallenge({ ...mobileChallenge, code: "", verified: false, error });
          }
        }
        setProfileError(error);
        return;
      }
      setCustomer(data.customer);
      setProfileForm({
        name: data.customer.name,
        email: data.customer.email,
        mobile: data.customer.mobile,
      });
      setEditing(false);
      setEmailChallenge(null);
      setMobileChallenge(null);
      setProfileSaved(true);
    } catch {
      setProfileError(messages.account.profileSaveFailed);
    } finally {
      setSavingProfile(false);
    }
  };

  const cancelProfileEdit = () => {
    setProfileForm({
      name: customer.name,
      email: customer.email,
      mobile: customer.mobile,
    });
    setEmailChallenge(null);
    setMobileChallenge(null);
    setProfileError(null);
    setEditing(false);
  };

  return (
    <div className="space-y-6">
      <div className="rounded-3xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col items-start gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              {formatTemplate(messages.account.welcome, { name: customer.name })}
            </h1>
            <p className="mt-0.5 text-sm text-slate-500">
              {customer.email} • +91 {customer.mobile}
            </p>
          </div>
          <div className="flex gap-2">
            {!editing && (
              <button
                type="button"
                onClick={() => {
                  setProfileError(null);
                  setProfileSaved(false);
                  setEditing(true);
                }}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Pencil className="h-4 w-4" />
                <span>{messages.account.editProfile}</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <LogOut className="h-4 w-4" />
              <span>{messages.auth.logout}</span>
            </button>
          </div>
        </div>

        {profileSaved && (
          <p role="status" className="mt-4 text-sm font-medium text-emerald-700">
            {messages.account.profileSaved}
          </p>
        )}
        {editing && (
          <form onSubmit={handleSaveProfile} className="mt-5 space-y-4 border-t border-slate-100 pt-5">
            {profileError && (
              <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">
                {profileError}
              </p>
            )}
            <label className="block text-xs">
              <span className="mb-1 block font-semibold text-slate-700">{messages.auth.name}</span>
              <input
                required
                minLength={2}
                value={profileForm.name}
                onChange={(event) => setProfileForm({ ...profileForm, name: event.target.value })}
                className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm"
              />
            </label>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="profile-email" className="mb-1 block text-xs font-semibold text-slate-700">
                  {messages.auth.email}
                </label>
                <div className={emailChanged ? "grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2" : ""}>
                  <input
                    id="profile-email"
                    required
                    type="email"
                    value={profileForm.email}
                    onChange={(event) => {
                      const email = event.target.value;
                      setProfileForm({ ...profileForm, email });
                      setProfileError(null);
                      if (emailChallenge?.target !== email.trim().toLowerCase()) {
                        setEmailChallenge(null);
                      }
                    }}
                    className="min-h-[44px] min-w-0 w-full rounded-xl border border-slate-300 px-3 text-sm font-normal"
                  />
                  {emailChanged && (
                    emailOtpVerified ? (
                      <span className="inline-flex min-h-[40px] items-center rounded-full bg-emerald-50 px-3 text-xs font-semibold text-emerald-700">
                        {messages.account.verified}
                      </span>
                    ) : emailChallenge?.target === emailTarget ? (
                      <span className="inline-flex min-h-[40px] items-center rounded-full bg-amber-50 px-3 text-xs font-semibold text-amber-800">
                        {messages.account.pendingVerification}
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={sendingOtp !== null}
                        onClick={() => handleSendOtp("email")}
                        className="min-h-[44px] whitespace-nowrap rounded-xl border border-slate-300 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                      >
                        {sendingOtp === "email" ? messages.checkout.processing : messages.account.sendEmailOtp}
                      </button>
                    )
                  )}
                </div>
                {emailChanged && emailChallenge?.target === emailTarget && !emailChallenge.verified && (
                  <div className="mt-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-600">
                        {messages.account.pendingVerification}
                      </span>
                      <button
                        type="button"
                        disabled={sendingOtp !== null || Math.ceil((emailChallenge.resendAt - otpNow) / 1000) > 0}
                        onClick={() => handleSendOtp("email")}
                        className="text-xs font-semibold text-slate-700 underline decoration-slate-300 underline-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {Math.ceil((emailChallenge.resendAt - otpNow) / 1000) > 0
                          ? formatTemplate(messages.account.resendIn, {
                              seconds: Math.ceil((emailChallenge.resendAt - otpNow) / 1000),
                            })
                          : messages.account.resendProfileOtp}
                      </button>
                    </div>
                    <div className="mt-2 grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                      <input
                        inputMode="numeric"
                        maxLength={6}
                        value={emailChallenge.code}
                        onChange={(event) => {
                          const code = event.target.value.replace(/\D/g, "");
                          setEmailChallenge({ ...emailChallenge, code, error: null });
                        }}
                        placeholder={messages.account.enterOtp}
                        aria-label={`${messages.auth.email} ${messages.account.enterOtp}`}
                        className="min-h-[42px] min-w-0 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                      />
                      <button
                        type="button"
                        disabled={verifyingOtp !== null || emailChallenge.code.length !== 6}
                        onClick={() => handleVerifyOtp("email")}
                        className="min-h-[42px] whitespace-nowrap rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                      >
                        {verifyingOtp === "email"
                          ? messages.checkout.processing
                          : messages.account.verifyProfileOtp}
                      </button>
                    </div>
                    {emailChallenge.error && (
                      <p role="alert" className="mt-2 text-xs text-rose-700">{emailChallenge.error}</p>
                    )}
                    {emailChallenge.devCode && (
                      <p className="mt-2 text-xs text-amber-800">
                        {messages.account.devOtp}: <strong className="font-mono">{emailChallenge.devCode}</strong>
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div>
                <label htmlFor="profile-mobile" className="mb-1 block text-xs font-semibold text-slate-700">
                  {messages.auth.mobile}
                </label>
                <div className={mobileChanged ? "grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2" : ""}>
                  <input
                    id="profile-mobile"
                    required
                    inputMode="numeric"
                    maxLength={10}
                    value={profileForm.mobile}
                    onChange={(event) => {
                      const mobile = event.target.value.replace(/\D/g, "");
                      setProfileForm({ ...profileForm, mobile });
                      setProfileError(null);
                      if (mobileChallenge?.target !== mobile) {
                        setMobileChallenge(null);
                      }
                    }}
                    className="min-h-[44px] min-w-0 w-full rounded-xl border border-slate-300 px-3 text-sm"
                  />
                  {mobileChanged && (
                    mobileOtpVerified ? (
                      <span className="inline-flex min-h-[40px] items-center rounded-full bg-emerald-50 px-3 text-xs font-semibold text-emerald-700">
                        {messages.account.verified}
                      </span>
                    ) : mobileChallenge?.target === mobileTarget ? (
                      <span className="inline-flex min-h-[40px] items-center rounded-full bg-amber-50 px-3 text-xs font-semibold text-amber-800">
                        {messages.account.pendingVerification}
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={sendingOtp !== null}
                        onClick={() => handleSendOtp("mobile")}
                        className="min-h-[44px] whitespace-nowrap rounded-xl border border-slate-300 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                      >
                        {sendingOtp === "mobile" ? messages.checkout.processing : messages.account.sendMobileOtp}
                      </button>
                    )
                  )}
                </div>
                {mobileChanged && mobileChallenge?.target === mobileTarget && !mobileChallenge.verified && (
                  <div className="mt-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-600">
                        {messages.account.pendingVerification}
                      </span>
                      <button
                        type="button"
                        disabled={sendingOtp !== null || Math.ceil((mobileChallenge.resendAt - otpNow) / 1000) > 0}
                        onClick={() => handleSendOtp("mobile")}
                        className="text-xs font-semibold text-slate-700 underline decoration-slate-300 underline-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {Math.ceil((mobileChallenge.resendAt - otpNow) / 1000) > 0
                          ? formatTemplate(messages.account.resendIn, {
                              seconds: Math.ceil((mobileChallenge.resendAt - otpNow) / 1000),
                            })
                          : messages.account.resendProfileOtp}
                      </button>
                    </div>
                    <div className="mt-2 grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                      <input
                        inputMode="numeric"
                        maxLength={6}
                        value={mobileChallenge.code}
                        onChange={(event) => {
                          const code = event.target.value.replace(/\D/g, "");
                          setMobileChallenge({ ...mobileChallenge, code, error: null });
                        }}
                        placeholder={messages.account.enterOtp}
                        aria-label={`${messages.auth.mobile} ${messages.account.enterOtp}`}
                        className="min-h-[42px] min-w-0 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                      />
                      <button
                        type="button"
                        disabled={verifyingOtp !== null || mobileChallenge.code.length !== 6}
                        onClick={() => handleVerifyOtp("mobile")}
                        className="min-h-[42px] whitespace-nowrap rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                      >
                        {verifyingOtp === "mobile"
                          ? messages.checkout.processing
                          : messages.account.verifyProfileOtp}
                      </button>
                    </div>
                    {mobileChallenge.error && (
                      <p role="alert" className="mt-2 text-xs text-rose-700">{mobileChallenge.error}</p>
                    )}
                    {mobileChallenge.devCode && (
                      <p className="mt-2 text-xs text-amber-800">
                        {messages.account.devOtp}: <strong className="font-mono">{mobileChallenge.devCode}</strong>
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="submit"
                disabled={savingProfile || sendingOtp !== null || verifyingOtp !== null}
                className="min-h-[44px] rounded-xl bg-slate-900 px-5 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {savingProfile ? messages.checkout.processing : messages.account.saveProfile}
              </button>
              <button
                type="button"
                onClick={cancelProfileEdit}
                disabled={savingProfile || sendingOtp !== null || verifyingOtp !== null}
                className="min-h-[44px] rounded-xl border border-slate-300 px-5 text-sm font-semibold text-slate-700 disabled:opacity-50"
              >
                {messages.account.cancelEdit}
              </button>
            </div>
          </form>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Link
          href={`/${locale}/account/orders`}
          className="rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-slate-900"
        >
          <Package className="h-7 w-7 text-amber-600" />
          <h2 className="mt-3 text-base font-bold text-slate-900">
            {messages.account.orders}
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            {messages.account.ordersSub}
          </p>
        </Link>

        <Link
          href={`/${locale}/account/addresses`}
          className="rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-slate-900"
        >
          <MapPin className="h-7 w-7 text-sky-600" />
          <h2 className="mt-3 text-base font-bold text-slate-900">
            {messages.account.addresses}
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            {messages.account.addressesSub}
          </p>
        </Link>

        <Link
          href={`/${locale}/account/wishlist`}
          className="rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-slate-900"
        >
          <Heart className="h-7 w-7 text-rose-600" />
          <h2 className="mt-3 text-base font-bold text-slate-900">
            {messages.account.wishlist}
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            {messages.account.wishlistSub}
          </p>
        </Link>
      </div>
    </div>
  );
}
