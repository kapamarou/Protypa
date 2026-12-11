"use client";
import { useState, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { el } from "@/lib/i18n/el";
import Image from "next/image";

function SignInForm() {
  const router = useRouter();
  const params = useSearchParams();
  const requestedNext = params.get("next");
  const explicitNext = requestedNext && /^\/(?![\/\\])/.test(requestedNext) && !/[\\\x00-\x20]/.test(requestedNext) ? requestedNext : null;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(
    params.get("error") === "auth" ? "Ο σύνδεσμος επιβεβαίωσης έληξε. Δοκιμάστε ξανά." : null
  );
  const [loading, setLoading] = useState(false);
  const [unverified, setUnverified] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendDone, setResendDone] = useState(false);

  return (
    <form
      className="space-y-7"
      onSubmit={async (e) => {
        e.preventDefault();
        setError(null);
        setLoading(true);
        const supabase = createSupabaseBrowserClient();
        const { data: { user }, error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) {
          if (error.code === "email_not_confirmed" || error.message?.toLowerCase().includes("email not confirmed")) {
            setUnverified(true);
          } else {
            setError(error.message);
          }
          setLoading(false);
          return;
        }

        // Route admins to /admin, customers to /account.
        // If a specific ?next= URL was passed (e.g. deep link), honour it.
        let destination = explicitNext ?? "/account";
        if (!explicitNext && user) {
          const { data: profile } = await supabase
            .from("profiles").select("is_admin").eq("id", user.id).maybeSingle();
          if (profile?.is_admin) destination = "/admin";
        }
        setLoading(false);
        router.push(destination);
        router.refresh();
      }}
    >
      <AuthField label={el.auth.email} type="email" value={email} onChange={setEmail} />
      <AuthField label={el.auth.password} type="password" value={password} onChange={setPassword} />
      {error && (
        <div className="text-sm text-red-600 bg-red-50 border border-red-200 p-3 rounded-xl">{error}</div>
      )}
      {unverified && (
        <div className="text-sm bg-amber-50 border border-amber-200 p-4 rounded-xl space-y-3">
          <p className="text-amber-900 font-medium">Το email σας δεν έχει επιβεβαιωθεί ακόμα.</p>
          <button
            type="button"
            disabled={resending || resendDone}
            onClick={async () => {
              setResending(true);
              const supabase = createSupabaseBrowserClient();
              await supabase.auth.resend({ type: "signup", email });
              setResending(false);
              setResendDone(true);
            }}
            className="w-full px-4 py-2 rounded-full bg-[#7c00d0] text-white font-bold text-xs uppercase tracking-wider hover:bg-[#6a00b3] transition-colors disabled:opacity-50 cursor-pointer"
          >
            {resending ? "Αποστολή…" : resendDone ? "Εστάλη ✓ — ελέγξτε το inbox σας" : "Αποστολή νέου συνδέσμου επιβεβαίωσης"}
          </button>
        </div>
      )}
      <div className="text-right -mt-4">
        <Link href="/forgot-password" className="text-xs text-ink/40 hover:text-[#056ef5] transition-colors">
          Ξεχάσατε τον κωδικό;
        </Link>
      </div>
      <button
        type="submit"
        disabled={loading}
        className="w-full px-6 py-4 rounded-full bg-[#FDFFFC] text-[#056ef5] border-2 border-[#056ef5] font-black uppercase tracking-wider text-sm hover:bg-[#056ef5]/5 hover:-translate-y-0.5 active:translate-y-0 transition-all disabled:opacity-50 cursor-pointer"
      >
        {loading ? el.common.loading : el.auth.signinButton}
      </button>
    </form>
  );
}

export default function SignInPage() {
  return (
    <div className="min-h-[calc(100vh-3.5rem)] grid md:grid-cols-[1fr_1.1fr]">
      {/* Left brand panel */}
      <div className="hidden md:flex flex-col justify-between p-10 relative overflow-hidden">
        <Image
          src="/auth-welcome.jpg"
          alt=""
          aria-hidden="true"
          fill
          unoptimized
          style={{ objectFit: "cover" }}
        />
        <div className="absolute inset-0 bg-gradient-to-br from-[#7c00d0]/85 via-[#7c00d0]/70 to-[#7c00d0]/95 mix-blend-multiply" />
        <div />
        <div className="relative z-10">
          <h2 className="font-display text-5xl text-white leading-tight">
            Καλώς ήρθατε<br />
            <span className="text-[#c8ff00]">ξανά</span>
          </h2>
          <p className="mt-4 text-white/80 text-sm max-w-xs leading-relaxed">
            Συνδεθείτε για να αποκτήσετε πρόσβαση στα διαθέσιμα θέματα και το ιστορικό διορθώσεων σας.
          </p>
        </div>
        <div className="relative z-10 text-white/50 text-xs">© {new Date().getFullYear()} Protupa</div>
      </div>

      {/* Right form panel */}
      <div className="flex items-center justify-center px-6 py-14 bg-white">
        <div className="w-full max-w-sm">
          <div className="mb-10">
            <div className="text-[10px] font-bold tracking-[0.25em] uppercase text-ink/40 mb-2">Σύνδεση</div>
            <h1 className="font-display text-3xl md:text-4xl text-ink">{el.auth.signinTitle}</h1>
          </div>
          <Suspense fallback={null}>
            <SignInForm />
          </Suspense>
          <p className="mt-10 text-sm text-ink/50 text-center">
            {el.auth.noAccount}{" "}
            <Link href="/signup" className="text-[#056ef5] font-bold hover:text-[#7c00d0] transition-colors">
              {el.auth.signupLink}
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

function EyeIcon({ open }: { open: boolean }) {
  return open ? (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
      <circle cx="12" cy="12" r="3"/>
    </svg>
  ) : (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94"/>
      <path d="M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19"/>
      <line x1="1" y1="1" x2="23" y2="23"/>
    </svg>
  );
}

function AuthField({ label, value, onChange, type = "text" }: {
  label: string; value: string; onChange: (v: string) => void; type?: string;
}) {
  const [showPw, setShowPw] = useState(false);
  const isPassword = type === "password";
  return (
    <label className="block">
      <span className="text-[10px] font-bold tracking-[0.2em] uppercase text-ink/40">{label}</span>
      <div className="relative">
        <input
          required
          type={isPassword && showPw ? "text" : type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={`mt-2 w-full bg-transparent border-0 border-b-2 border-ink/20 px-0 py-3 text-lg font-sans text-ink placeholder:text-ink/30 focus:outline-none focus:border-[#056ef5] transition-colors${isPassword ? " pr-8" : ""}`}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShowPw((v) => !v)}
            className="absolute right-0 bottom-3 text-ink/35 hover:text-ink/70 transition-colors cursor-pointer"
            tabIndex={-1}
          >
            <EyeIcon open={showPw} />
          </button>
        )}
      </div>
    </label>
  );
}
