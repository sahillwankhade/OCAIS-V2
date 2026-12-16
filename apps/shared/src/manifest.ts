import type { MetadataRoute } from "next";
const portals = {
  patient: "Patient",
  hospital: "Hospital",
  admin: "Super Admin",
  scan: "Scan",
  display: "Display",
};
export function portalManifest(
  portal: keyof typeof portals,
): MetadataRoute.Manifest {
  const scope = "/" + portal;
  return {
    id: scope,
    name: "OCAIS " + portals[portal],
    short_name: portals[portal],
    start_url: scope,
    scope,
    display: "standalone",
    theme_color: "#164a38",
    background_color: "#f7f7f2",
    icons: [192, 512].map((size) => ({
      src: "/ocais-" + size + ".png",
      sizes: size + "x" + size,
      type: "image/png",
      purpose: "any",
    })),
  };
}
