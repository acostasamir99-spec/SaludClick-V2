# SaludClick V2

Aplicación de salud digital con módulos de Administrador, Paciente, IPS, Farmacia y Domiciliario.

## Vercel

- Rama de producción `main` y directorio raíz `frontend`.
- Seleccionar Astro y una versión de Node compatible con el lockfile (Node 22.23.4 o superior).
- Instalar con `npm ci`, compilar con `npm run build` y publicar `dist`.
- Configurar `PUBLIC_API_URL` con el origen HTTPS del backend y `PUBLIC_RECAPTCHA_SITE_KEY` con la clave pública del sitio. Ambas variables se incorporan al build.

## Render

- Seleccionar Docker, contexto `backend` y Dockerfile `backend/Dockerfile.render`, relativo a la raíz del repositorio. Si Render toma las rutas desde Root Directory, usar `backend` como raíz y `./Dockerfile.render` como ruta.
- Usar `/healthz` como health check. Comprobar también `/api/health`.
- Configurar `NODE_ENV=production` y definir las variables privadas en el panel del servicio. Ajustar `FRONTEND_URL`, `CORS_ORIGINS` y `RECAPTCHA_ALLOWED_HOSTNAMES` al dominio elegido.
- Configurar `DATABASE_URL`, `EPS_DATABASE_URL`, `EPS_DATABASE_SCHEMA`, `JWT_SECRET`, `REDIS_URL`, las variables privadas de OAuth y reCAPTCHA, y `RESEND_API_KEY` y `RESEND_FROM`.
- Configurar el bucket privado con `PRIVATE_STORAGE_URL`, `PRIVATE_STORAGE_BUCKET` y `PRIVATE_STORAGE_KEY`. El análisis remoto requiere `PRIVATE_SCAN_URL` (HTTPS, ruta `/scan`), `PRIVATE_SCAN_TOKEN` y, si aplica, `CLAMAV_SCAN_TIMEOUT_MS`.
- El arranque Docker ejecuta `server.js`. No agregar un comando de migración antes del despliegue.

El repositorio contiene el código y el esquema de referencia. Las conexiones, datos y archivos privados se administran fuera del repositorio.
