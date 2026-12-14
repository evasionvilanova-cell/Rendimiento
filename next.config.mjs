/** @type {import('next').NextConfig} */
const nextConfig = {
  // El Excel del entrenador tiene que ir dentro de la función que genera la hoja
  outputFileTracingIncludes: { '/api/hoja/xlsx': ['./templates/**'] },
};
export default nextConfig;
