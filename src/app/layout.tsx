import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import AppProviders from "../components/AppProviders";
import "./globals.css";
import "./controller-theme.css";
import "./silver-theme.css";
import "./dark-theme.css";
import "./theme-contrast.css";
import "./theme-visibility.css";
import "./admin-front.css";

const inter = localFont({
  src: "../fonts/Inter-latin.woff2",
  weight: "400 700",
  variable: "--font-sans-ui",
  display: "swap",
});

const plusJakarta = localFont({
  src: "../fonts/PlusJakartaSans-latin.woff2",
  weight: "500 700",
  variable: "--font-whats-new",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Admin | FinderB",
  description: "FinderB admin dashboard",
  applicationName: "FinderB Admin",
  appleWebApp: {
    capable: true,
    title: "FinderB Admin",
    statusBarStyle: "black-translucent",
    startupImage: [
      { url: "/splash-1290x2796.png?v=6", media: "(device-width: 430px) and (device-height: 932px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" },
      { url: "/splash-1179x2556.png?v=6", media: "(device-width: 393px) and (device-height: 852px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" },
      { url: "/splash-1170x2532.png?v=6", media: "(device-width: 390px) and (device-height: 844px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" },
      { url: "/splash-1284x2778.png?v=6", media: "(device-width: 428px) and (device-height: 926px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" },
      { url: "/splash-1242x2688.png?v=6", media: "(device-width: 414px) and (device-height: 896px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" },
      { url: "/splash-1125x2436.png?v=6", media: "(device-width: 375px) and (device-height: 812px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" },
      { url: "/splash-828x1792.png?v=6", media: "(device-width: 414px) and (device-height: 896px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)" },
      { url: "/splash-750x1334.png?v=6", media: "(device-width: 375px) and (device-height: 667px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)" },
      { url: "/splash-1536x2048.png?v=6", media: "(device-width: 768px) and (device-height: 1024px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)" },
      { url: "/splash-1668x2388.png?v=6", media: "(device-width: 834px) and (device-height: 1194px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)" },
      { url: "/splash-2048x2732.png?v=6", media: "(device-width: 1024px) and (device-height: 1366px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)" },
    ],
  },
  icons: {
    icon: [
      { url: "/icon.png?v=6", type: "image/png", sizes: "any" },
      { url: "/icon-192.png?v=6", type: "image/png", sizes: "192x192" },
    ],
    shortcut: "/icon.png?v=6",
    apple: [{ url: "/icon-192.png?v=6", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#c2410c",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`h-full antialiased ${inter.variable} ${plusJakarta.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col font-sans">
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var root=document.documentElement;function paint(theme){["admin-theme-controller","admin-theme-dark","admin-theme-silver"].forEach(function(name){root.classList.remove(name)});if(!theme){root.removeAttribute("data-admin-theme");return}root.setAttribute("data-admin-theme",theme);root.classList.add("admin-theme-"+theme)}var raw=localStorage.getItem("admin_session");var session=raw?JSON.parse(raw):null;var signedIn=!!(session&&session.id);var mode=localStorage.getItem("admin_color_mode");var role=signedIn?session.role:localStorage.getItem("admin_color_role");var dark=signedIn?(mode==="dark"||(mode!=="light"&&(role==="developer"||role==="controller"))):mode==="dark";if(!dark){paint(null);return}paint(role==="developer"?"controller":role==="controller"?"silver":"dark")}catch(e){}})();`,
          }}
        />
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
