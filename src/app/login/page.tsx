"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { Logo } from "@/components/Logo";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"email" | "code" | "password" | "link">("email");
  const [link, setLink] = useState<{ token_hash: string; type: EmailOtpType } | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [resent, setResent] = useState(false);
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const e = q.get("email");
    if (e) setEmail(e);
    const th = q.get("token_hash"), ty = q.get("type");
    if (th && ty) { setLink({ token_hash: th, type: ty as EmailOtpType }); setStep("link"); }
  }, []);
  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  async function requestCode() {
    return createClient().auth.signInWithOtp({
      email: email.trim().toLowerCase(),
      // Solo entran alumnos dados de alta: nadie se registra solo
      options: { shouldCreateUser: false, emailRedirectTo: `${location.origin}/auth/callback` },
    });
  }

  async function resend() {
    setLoading(true); setError(null); setResent(false);
    const { error } = await requestCode();
    setLoading(false);
    if (error) { setError(/rate|seconds|security/i.test(error.message) ? "Espera un minuto antes de pedir otro código." : "No hemos podido reenviar el código. Prueba en un minuto."); return; }
    setCode(""); setResent(true); setCooldown(60);
  }

  async function confirmLink() {
    if (!link) return;
    setLoading(true); setError(null);
    const { error } = await createClient().auth.verifyOtp({ token_hash: link.token_hash, type: link.type });
    setLoading(false);
    if (error) { setError("Este enlace ya no vale. Pide un código nuevo con tu email."); return; }
    router.replace("/");
    router.refresh();
  }

  async function sendCode(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true); setError(null);
    const { error } = await requestCode();
    setLoading(false);
    if (error) {
      setError(
        /signups not allowed|not found|invalid/i.test(error.message)
          ? "Este email no tiene acceso todavía. Usa el mismo con el que te inscribiste o pulsa «¿Primera vez? Accede aquí»."
          : "No hemos podido enviar el código. Prueba en un minuto."
      );
      return;
    }
    setStep("code"); setCode(""); setResent(false); setCooldown(60);
  }

  async function signInPassword(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true); setError(null);
    const { error } = await createClient().auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    setLoading(false);
    if (error) { setError("Email o contraseña incorrectos."); return; }
    router.replace("/");
    router.refresh();
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true); setError(null);
    const supabase = createClient();
    const { error } = await supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token: code.trim(), type: "email" });
    setLoading(false);
    if (error) { setError("Ese código no es válido. Usa el del último email «… es tu código para entrar en Venta en Blanco» (no el de otros emails de bienvenida) o pide uno nuevo."); return; }
    router.replace("/");
    router.refresh();
  }

  return (
    <main className="min-h-dvh grid lg:grid-cols-2">
      <section className="on-dark hidden lg:flex flex-col justify-between bg-bg-dark p-12 text-[#f5f4ef]">
        <Logo dark />
        <div>
          <h1 className="text-7xl font-semibold tracking-[-0.04em] leading-[0.98]">
            Venta en <span className="em">Blanco.</span>
          </h1>
          <p className="mt-7 max-w-md text-[#a4a8a4] text-lg leading-relaxed">
            La formación de Trud Sales para aprender a vender con el método de la antiventa y generar tus primeros ingresos como comercial. Seis meses de método, sesiones en directo y acceso a proyectos reales dentro del ecosistema Trud.
          </p>
        </div>
        <span />
      </section>

      <section className="flex flex-col justify-center px-6 py-12 sm:px-16">
        <div className="lg:hidden mb-12"><Logo /></div>
        <div className="max-w-sm w-full fade-in">
          {step === "link" ? (
            <div className="space-y-5">
              <h2 className="text-4xl font-semibold tracking-[-0.03em]">Entra a tu <span className="em">plataforma</span></h2>
              <p className="text-ink-muted">Pulsa para terminar de entrar.</p>
              {error && <p className="text-sm text-red-700">{error}</p>}
              <button className="btn btn-brand w-full justify-center" disabled={loading} onClick={confirmLink}>
                {loading ? "Entrando…" : "Entrar"} <ArrowRight size={16} />
              </button>
              <button type="button" className="text-sm text-ink-muted underline" onClick={() => { setStep("email"); setLink(null); setError(null); history.replaceState(null, "", "/login"); }}>
                Entrar con código por email
              </button>
            </div>
          ) : step === "password" ? (
            <form onSubmit={signInPassword} className="space-y-5">
                            <h2 className="text-4xl font-semibold tracking-[-0.03em]">Entra a tu <span className="em">plataforma</span></h2>
              <input className="input" type="email" required autoFocus autoComplete="email" placeholder="tu@email.com" value={email} onChange={(e) => setEmail(e.target.value)} />
              <input className="input" type="password" required autoComplete="current-password" placeholder="Contraseña" value={password} onChange={(e) => setPassword(e.target.value)} />
              {error && <p className="text-sm text-red-700">{error}</p>}
              <button className="btn btn-dark w-full justify-center" disabled={loading}>
                {loading ? "Entrando…" : "Entrar"} <ArrowRight size={16} />
              </button>
              <button type="button" className="text-sm text-ink-muted underline" onClick={() => { setStep("email"); setError(null); }}>
                Entrar con código por email
              </button>
            </form>
          ) : step === "email" ? (
            <form onSubmit={sendCode} className="space-y-5">
                            <h2 className="text-4xl font-semibold tracking-[-0.03em]">Entra a tu <span className="em">plataforma</span></h2>
              <p className="text-ink-muted">Te mandamos un código de acceso a tu email. Sin contraseñas.</p>
              <input className="input" type="email" required autoFocus placeholder="tu@email.com" value={email} onChange={(e) => setEmail(e.target.value)} />
              {error && <p className="text-sm text-red-700">{error}</p>}
              <button className="btn btn-dark w-full justify-center" disabled={loading}>
                {loading ? "Enviando…" : "Enviarme el código"} <ArrowRight size={16} />
              </button>
              <div className="flex items-center justify-between gap-4">
                <button type="button" className="text-sm text-ink-muted underline" onClick={() => { setStep("password"); setError(null); }}>
                  Tengo contraseña
                </button>
                <a href="/solicitar-acceso" className="text-sm text-ink-muted underline">¿Primera vez? Accede aquí</a>
              </div>
            </form>
          ) : (
            <form onSubmit={verify} className="space-y-5">
                            <h2 className="text-4xl font-semibold tracking-[-0.03em]">Revisa tu <span className="em">email</span></h2>
              <p className="text-ink-muted">Lo hemos enviado a <b className="text-ink">{email}</b>. Escribe aquí el código del email «… es tu código para entrar en Venta en Blanco». Si no aparece, mira en spam, correo no deseado o promociones. Si pides otro, usa siempre el último.</p>
              <input className="input text-center text-2xl tracking-[.5em] font-mono" inputMode="numeric" autoComplete="one-time-code" maxLength={8} required autoFocus value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
              {error && <p className="text-sm text-red-700">{error}</p>}
              <button className="btn btn-brand w-full justify-center" disabled={loading || code.length < 6}>
                {loading ? "Entrando…" : "Entrar"} <ArrowRight size={16} />
              </button>
              {resent && !error && <p className="text-sm text-brand-deep">Te hemos mandado un código nuevo. Usa ese.</p>}
              <div className="flex items-center justify-between gap-4">
                <button type="button" className="text-sm text-ink-muted underline disabled:no-underline disabled:opacity-60" disabled={loading || cooldown > 0} onClick={resend}>
                  {cooldown > 0 ? `Reenviar código (${cooldown}s)` : "Reenviar código"}
                </button>
                <button type="button" className="text-sm text-ink-muted underline" onClick={() => { setStep("email"); setCode(""); setError(null); }}>
                  Usar otro email
                </button>
              </div>
            </form>
          )}
        </div>
      </section>
    </main>
  );
}
