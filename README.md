# Administrable Portfolio

Portfolio personal administrable con CMS, backend API y frontend responsivo. Esta pensado especialmente para perfiles junior que quieren ahorrar tiempo creando su portfolio desde cero y enfocarse en mostrar proyectos, experiencia, habilidades y CVs de forma profesional.

You can clone the project, update your content from a private admin panel, and publish a professional portfolio without touching code every time you need to update projects, experience, skills, resumes, or visual themes.

Si este proyecto te sirve, deja una estrella. Las mejoras, issues y PRs son bienvenidos.

![Admin dashboard](./docs/screenshots/admin-dashboard.png)

## Que incluye

- **Frontend Angular responsivo** para escritorio, tablet y movil.
- **Panel administrativo protegido** para gestionar todo el contenido del portfolio.
- **Backend Express + MongoDB** con API REST, autenticacion, analiticas, carga de archivos y documentacion Swagger.
- **Contenido bilingue ES/EN** con botones para traducir automaticamente de espanol a ingles y de ingles a espanol.
- **Generador de CV / hojas de vida enfocado en ATS**, pensado para producir documentos claros, legibles y compatibles con filtros de reclutamiento.
- **Generador de templates dinamicos** para reutilizar estructuras de contenido/documentos desde los datos administrables.
- **Gestion de temas** para ajustar colores y apariencia sin recompilar el proyecto.
- **Media manager** para imagenes, archivos y assets publicos.
- **Formulario de contacto** con reCAPTCHA y envio de correos.
- **Analiticas basicas** para vistas, descargas de CV y actividad reciente.
- **Seed starter generico** para levantar una demo limpia.

## Capturas

### Login del administrador

![Admin login](./docs/screenshots/admin-login.png)

### Panel de control

![Panel de control](./docs/screenshots/admin-dashboard.png)

### Editor de perfil con traduccion

![Editor de perfil](./docs/screenshots/profile-editor.png)

### Admin responsivo

![Admin responsivo](./docs/screenshots/responsive-admin.png)

### Portfolio movil

![Portfolio movil](./docs/screenshots/mobile-portfolio.png)

## Estructura

```text
Administrable_Portfolio/
├── back/                         # API Express + MongoDB
│   └── src/
│       ├── modules/              # Casos de uso por dominio
│       ├── repositories/         # Persistencia
│       ├── routes/               # Endpoints públicos y administrativos
│       └── middlewares/          # Seguridad y ciclo HTTP
├── frontend/                     # Angular SSR + CMS
│   └── src/app/
│       ├── core/                 # Servicios y contratos compartidos
│       └── layouts/
│           ├── main-layout/      # Shell general de la aplicación
│           ├── admin/            # Layout, componentes y vistas del CMS
│           └── portfolio/        # Componentes y páginas del sitio público
└── docs/screenshots/             # Capturas usadas en este README
```

El frontend separa explícitamente las dos interfaces mediante los aliases `@admin/*` y `@portfolio/*`. El backend mantiene HTTP, dominio, persistencia y proveedores de archivos en carpetas independientes.

## Guia rapida

Primero configura el backend y luego el frontend.

### 1. Backend

Lee la guia completa: [back/README.MD](./back/README.MD)

```bash
cd back
npm install --legacy-peer-deps
```

Copia el archivo de ejemplo de entorno a `.env`, completa tus variables y luego ejecuta:

```bash
npm run seed:starter
npm run dev
```

El backend necesita, como minimo:

- MongoDB Atlas o MongoDB local.
- JWT secrets.
- API key compartida con el frontend.
- Configuracion de storage S3 compatible si vas a subir archivos.
- Gmail/SMTP y reCAPTCHA si usaras el formulario de contacto.

### 2. Frontend

Lee la guia completa: [frontend/README.md](./frontend/README.md)

```bash
cd frontend
npm install --legacy-peer-deps
```

Copia `src/environments/environment.local.example.ts` como `src/environments/environment.local.ts`, apunta `apiUrl` a tu backend y ejecuta:

```bash
npm run local
```

## Modulos administrables

Desde el CMS puedes mantener:

- Resumen y metricas.
- Proyectos.
- Perfil publico.
- Media y archivos.
- Habilidades tecnicas.
- Experiencia.
- Educacion.
- Certificados.
- Testimonios.
- Informacion de contacto.
- Hojas de vida / CV.
- Redes sociales.
- Usuarios administradores.
- Temas visuales.

## Seed publico

El seed incluido es solamente una base generica:

```bash
cd back
npm run seed:starter
```

No hay datos personales, fotos privadas, credenciales reales ni seed especifico del autor. Antes de publicar tu fork, revisa tus propios `.env`, imagenes y datos de prueba.

## Produccion

Este repositorio se entrega como una sola carpeta para que sea facil descargarlo, estudiarlo y levantarlo en local. Para despliegue real, la recomendacion es publicar **dos repositorios/proyectos separados**:

- `back`: API Express, ideal para Vercel, Railway, Render, Fly.io o VPS.
- `frontend`: Angular con SSR, ideal para Vercel o cualquier hosting compatible.

Es decir: puedes bajar este repo completo, pero si vas a desplegar en Vercel lo mas limpio es subir `back` a un repositorio propio y `frontend` a otro repositorio propio. Cada uno tiene sus variables, su build y su proyecto de Vercel.

Tienes dos caminos:

1. **GitHub Actions CI/CD**
   - Recomendado si quieres aprender un poco de despliegues reales con GitHub Actions.
   - Cada push a `master` o `main` puede construir y publicar automaticamente en Vercel.
   - El backend y el frontend ya incluyen workflows listos como base.
   - En GitHub configuras los secrets necesarios para que Actions hable con Vercel.
   - En el backend, las variables reales de produccion viven en Vercel.
   - En el frontend, las variables de build pueden vivir en GitHub Secrets porque el workflow genera los archivos de entorno antes de compilar.
   - Si tu rama de produccion tiene otro nombre, cambia `branches` en el workflow correspondiente.

2. **Despliegue directo desde Vercel**
   - Recomendado si quieres algo mas simple.
   - Importas cada repositorio desde Vercel, configuras variables de entorno y dejas que Vercel haga el build/deploy.
   - Si usas este camino, puedes ignorar los workflows de GitHub Actions o desactivarlos.

Las guias detalladas de variables, servicios externos y despliegue estan en:

- [Backend setup](./back/README.MD)
- [Frontend setup](./frontend/README.md)

## Contribuir

Si encuentras algo que se pueda mejorar:

1. Haz fork del repositorio.
2. Crea una rama descriptiva.
3. Mantén el cambio pequeno y facil de revisar.
4. Abre un Pull Request explicando el problema y la solucion.

Se agradecen PRs para documentacion, accesibilidad, mejoras del CMS, nuevos templates, integraciones de despliegue y limpieza de bugs.

## Licencia / License

### Español

Este proyecto se comparte para aprendizaje, creacion de portfolios y uso comunitario.

No se permite el uso comercial, reventa, redistribucion pagada, venta como SaaS o venta de versiones modificadas sin permiso escrito del autor.

Codigo: PolyForm Noncommercial License 1.0.0  
Documentacion y media: CC BY-NC 4.0

### English

This project is shared for learning, portfolio building, and community use.

Commercial use, resale, paid redistribution, SaaS resale, or selling modified versions of this project is not allowed without explicit written permission from the author.

Code: PolyForm Noncommercial License 1.0.0  
Documentation and media: CC BY-NC 4.0
