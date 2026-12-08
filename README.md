# MVZ · Hospital veterinario

Sistema sin fines de lucro para una clínica veterinaria 24 h: recepción, triage, consulta, hospitalización
(orden terapéutica digital), alta y seguimiento. Sustituye las hojas de papel de `docs/referencia/`.

| Parte | Carpeta | Qué es |
|---|---|---|
| Backoffice web | `apps/web` | Next.js. Tablero, recepción, orden terapéutica, expedientes, seguimiento, reportes, catálogos, personal, auditoría. |
| App de tablet | `apps/tablet` | Expo (Android, horizontal). Pizarrón, tareas de la hora, orden terapéutica con firma por PIN, llegada con firma del tutor, triage, consulta y alta. |
| Lógica compartida | `packages/core` | Horarios (SID/BID/TID…), día clínico 08:00→08:00, mg/kg, triage, validaciones. |
| Acceso a datos | `packages/db` | Cliente Supabase tipado, funciones compartidas, datos de demostración y pruebas de permisos. |
| Base de datos | `supabase/migrations` | Esquema, funciones firmadas con PIN y permisos por rol (RLS). |

## Arrancar en local

Requiere Node 22+, pnpm y Docker.

```bash
pnpm install
pnpm db:start          # Supabase local (la primera vez descarga imágenes)
pnpm db:reset          # aplica migraciones
pnpm db:seed           # datos de demostración (ficticios)
cp apps/web/.env.example apps/web/.env.local        # llenar con `pnpm supabase status`
cp apps/tablet/.env.example apps/tablet/.env.local
pnpm web               # backoffice en http://localhost:3100
pnpm tablet:web        # tablet en el navegador, http://localhost:8090
pnpm tablet            # tablet en emulador o dispositivo Android (Expo)
```

Cuentas de demostración (contraseña `demo-mvz-2026`, solo existen en la base local):
`admin@demo.mvz`, `mvz@demo.mvz`, `recepcion@demo.mvz` para el backoffice y `tablet@demo.mvz` para la tablet.
PIN: Laura (MVZ) 1111 · Diego (MVZ) 2222 · Mariana 3333 · Iván 4444 · Paola 5555.

## Pruebas

```bash
pnpm lint && pnpm typecheck && pnpm test   # estático + lógica
pnpm test:db        # permisos, PIN y orden terapéutica contra Supabase local (reinicia la base)
pnpm e2e            # flujo completo en el backoffice (Playwright)
pnpm e2e:tablet     # flujo de la tablet en su versión web (requiere `pnpm tablet:web`)
```

`test:db` y los e2e modifican la base local: al terminar, `pnpm db:reset && pnpm db:seed`.

## Cómo funciona la seguridad

- **Roles**: administración, MVZ, técnico/enfermería, recepción y la cuenta compartida de la tablet.
- **Firma con PIN**: la tablet inicia sesión una vez; cada acción clínica pide persona + PIN de 4 dígitos, que se
  verifica en el servidor. Cinco intentos fallidos bloquean a esa persona 5 minutos.
- **Solo un MVZ** indica o suspende tratamientos, firma notas de consulta, hospitaliza y da de alta.
- Las tablas clínicas no aceptan escritura directa: todo pasa por funciones del servidor, y cada cambio queda
  en la auditoría con quién y cuándo.
- La app **nunca trae dosis ni rangos precargados**: el catálogo de medicamentos lo captura la clínica. El rango
  mg/kg es opcional y solo advierte.

## Puesta en producción (pendiente, requiere cuentas de la clínica)

1. Crear proyecto en Supabase y aplicar migraciones: `pnpm supabase link` y `pnpm supabase db push`.
2. Crear en el panel de Supabase la primera cuenta de administración e insertar su fila en `staff` con rol `admin`.
   Desde ahí, el resto del personal, sus PIN y la cuenta de la tablet se crean en el backoffice (Personal).
3. Desplegar `apps/web` en Vercel con `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` y
   `SUPABASE_SERVICE_ROLE_KEY` (esta última solo en el servidor).
4. Generar el APK: `cd apps/tablet && npx eas-cli login && pnpm build:apk`, con las variables `EXPO_PUBLIC_*`
   del proyecto en la nube. Se instala directo en la tablet, sin Play Store.
5. Cargar catálogos (medicamentos, jaulas, consentimientos) y programar un respaldo periódico de la base.

## Pendiente de validar con la clínica

- Hoja en blanco legible, para confirmar campos, horario de la cuadrícula, frecuencias y vías que usan.
- Textos reales de consentimientos y aviso de privacidad (los de demostración son borradores).
- Qué les exige su regulación local sobre expediente clínico y recetas.
- Probar la app en la tablet real (hasta ahora se probó en su versión web, no en un dispositivo Android).
