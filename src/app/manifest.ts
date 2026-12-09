import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "FinderB Admin",
    short_name: "FinderB Admin",
    description: "FinderB admin dashboard",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    background_color: "#fb7403",
    theme_color: "#fb7403",
    icons: [
      { src: "/icon-192.png?v=5", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png?v=5", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-192.png?v=5", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icon-512.png?v=5", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
