import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { StoreProvider } from "@/lib/store";
import { AssessmentsProvider } from "@/lib/use-assessments";
import { AppShell } from "@/components/app-shell";
import { UiProvider } from "@/components/ui-provider";

// Inter voor de hele app: drie gewichten (400 tekst, 500 nadruk, 600 titels en cijfers).
const inter = Inter({ variable: "--font-inter", subsets: ["latin"], weight: ["400", "500", "600"] });

export const metadata: Metadata = {
  title: "Verlinde Beveiliging",
  description: "Onderhoud en planning voor Verlinde Beveiliging.",
};

export const viewport: Viewport = { themeColor: "#0b2340" };

// Vóór de eerste weergave: zonder demo-sessie meteen naar het loginscherm, zodat de app niet kort zichtbaar wordt.
// Gesimuleerde login voor de demo, geen beveiliging (zie README).
const AUTH_GATE = `(function(){try{var d=document.documentElement,p=location.pathname,ok=sessionStorage.getItem("verlinde:demo-sessie")==="1";if(p==="/inloggen"){d.dataset.auth=ok?"ja":"login";return}if(ok){d.dataset.auth="ja";return}d.dataset.auth="nee";var n=p+location.search;location.replace(n==="/"?"/inloggen":"/inloggen?naar="+encodeURIComponent(n))}catch(e){}})();`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="nl" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: AUTH_GATE }} />
      </head>
      <body className={`${inter.variable} font-sans`}>
        <StoreProvider>
          <AssessmentsProvider>
            <UiProvider>
              <AppShell>{children}</AppShell>
            </UiProvider>
          </AssessmentsProvider>
        </StoreProvider>
      </body>
    </html>
  );
}
