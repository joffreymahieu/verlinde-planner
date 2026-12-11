"use client";
// Loginscherm voor de demo. Gesimuleerd: er is geen server en geen echte afscherming van de gegevens.
import * as React from "react";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DEMO_ACCOUNT, checkDemoLogin, safeNext, startDemoSession, useDemoSession } from "@/lib/demo-session";
import { cn } from "@/lib/utils";

export function LoginScreen() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("naar"));
  const session = useDemoSession();
  const [email, setEmail] = React.useState<string>(DEMO_ACCOUNT.email);
  const [password, setPassword] = React.useState<string>(DEMO_ACCOUNT.password);
  const [show, setShow] = React.useState(false);
  const [error, setError] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  // Al ingelogd in dit tabblad: meteen door naar de bestemming.
  React.useEffect(() => {
    if (session) router.replace(next);
  }, [session, next, router]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!checkDemoLogin(email, password)) {
      setError(true);
      return;
    }
    setError(false);
    setBusy(true);
    startDemoSession(); // alleen de sessiestatus, nooit het wachtwoord
    router.replace(next);
  }

  return (
    // Desktop: foto links, formulier rechts. De fotokolom is begrensd tot ongeveer de schermhoogte (max. 1,04 × hoogte),
    // zodat de uitsnede nooit zo breed wordt dat camera of klavier buiten beeld valt.
    // Gsm en tablet: eerst logo en formulier, daaronder de foto over de volle breedte. De foto vult de rest van het scherm
    // (dvh volgt de wisselende browserbalken) en is minstens 88vw hoog: dan passen camera en klavier allebei in de uitsnede.
    <div className="flex min-h-dvh flex-col bg-card lg:grid lg:grid-cols-[min(50vw,104dvh)_minmax(0,1fr)]">
      <div aria-hidden className="relative order-last min-h-[88vw] flex-1 lg:order-none lg:min-h-0">
        <Image
          src="/images/login-verlinde-winter.jpg"
          alt=""
          fill
          priority
          sizes="(min-width: 1024px) min(50vw, 104vh), 100vw"
          quality={85}
          // Camera en klavier hangen rechts van het midden (ca. 54% breed); verticaal liggen ze samen rond 52% hoog.
          className="object-cover object-[54%_52%]"
        />
      </div>

      <div className="flex flex-col px-6 pt-6 pb-6 sm:px-10 sm:pt-8 lg:min-h-dvh lg:px-12 lg:py-8">
        <main className="mx-auto flex w-full max-w-[384px] flex-col pt-4 pb-6 sm:pt-6 lg:flex-1 lg:justify-center lg:py-10">
          <Image src="/brand/verlinde-logo.svg" alt="Verlinde Beveiliging" width={158} height={44} priority className="h-auto w-[137px] sm:w-[150px]" />

          <h1 className="mt-8 text-[26px] leading-9 font-semibold tracking-[-0.02em] lg:mt-12">Welkom terug</h1>

          <form onSubmit={submit} noValidate className="mt-6 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="login-email">E-mailadres</Label>
              <Input
                id="login-email"
                type="email"
                autoComplete="username"
                inputMode="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                aria-invalid={error || undefined}
                aria-describedby={error ? "login-fout" : undefined}
                className="h-10"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="login-password">Wachtwoord</Label>
              <div className="relative">
                <Input
                  id="login-password"
                  type={show ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  aria-invalid={error || undefined}
                  aria-describedby={error ? "login-fout" : undefined}
                  className="h-10 pr-11"
                />
                <button
                  type="button"
                  onClick={() => setShow((v) => !v)}
                  aria-label={show ? "Wachtwoord verbergen" : "Wachtwoord tonen"}
                  aria-pressed={show}
                  aria-controls="login-password"
                  className="absolute inset-y-0 right-0 grid w-10 place-items-center rounded-r-md text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-offset-[-2px]"
                >
                  {show ? <EyeOff className="size-[18px]" aria-hidden /> : <Eye className="size-[18px]" aria-hidden />}
                </button>
              </div>
            </div>

            <div id="login-fout" role="alert" aria-live="assertive" className={cn("text-[13px] text-danger", !error && "sr-only")}>
              {error ? "Het e-mailadres of wachtwoord klopt niet. Gebruik het testaccount dat eerst ingevuld stond." : ""}
            </div>

            <Button type="submit" size="lg" className="w-full" disabled={busy}>
              Inloggen
            </Button>
          </form>
        </main>

        <p className="mx-auto w-full max-w-[384px] text-xs text-muted-foreground">Demo met fictieve gegevens. Verlinde Beveiliging BV.</p>
      </div>
    </div>
  );
}
