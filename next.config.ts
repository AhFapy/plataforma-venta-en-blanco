import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Fotos de perfil hasta 3 MB pasan por server action (límite por defecto: 1 MB)
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
  // Las fuentes con las que se pintan las historias de los wins
  outputFileTracingIncludes: { "/seguimiento/testimonios/**": ["./src/assets/*.woff"] },
};

export default nextConfig;
