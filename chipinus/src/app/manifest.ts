import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ChipIn.us",
    short_name: "ChipIn",
    description: "The Great American Golf Trip",
    start_url: "/",
    display: "standalone",
    background_color: "#f7f4ee",
    theme_color: "#0a1020",
    icons: [
      {
        src: "/logo-chipin.png",
        sizes: "512x512",
        type: "image/png",
      },
      {
        src: "/maskable-icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "maskable",
      },
    ],
  };
}
