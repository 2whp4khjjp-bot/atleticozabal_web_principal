# Panel de administración del club

El panel público es `admin-partidos-pin.html`. La función `zabal-partidos-admin` comprueba cada operación y escribe los JSON del repositorio mediante la credencial privada que ya existía en Supabase. Los PIN y las claves de GitHub nunca se publican en el navegador.

## Primer acceso

Un operador autorizado genera 32 bytes aleatorios, guarda únicamente su SHA-256 en `zabal_web_setup` (id 1, caducidad 48 horas) y entrega el enlace de activación en un archivo privado fuera del repositorio. La cuenta principal elige su PIN desde la web. `zabal_web_claim_setup` reclama el enlace atómicamente y rechaza reutilizaciones. No hay autorregistro público ni PIN predeterminado.

El PIN tiene seis cifras y se almacena con PBKDF2-SHA-256 (600000 iteraciones, sal aleatoria de 128 bits). El inicio de sesión permite cinco intentos por cuenta y diez por IP durante 15 minutos. Los identificadores de sesión tienen 256 bits y solo se almacena su hash. Las sesiones duran una hora y se mantienen en `sessionStorage`.

## Permisos

- Cuenta 1: principal, no desactivable. Gestiona las cuentas 2 y 3 y consulta el historial.
- Cuentas 2 y 3: editan partidos; no gestionan usuarios ni PIN.
- Cambiar cualquier administrador exige la sesión de la cuenta 1 y su PIN actual. Invalida las sesiones de la cuenta afectada.
- Una restricción de base de datos impide crear la cuenta 4.
- Las tablas tienen RLS, sin permisos para `anon` ni `authenticated`. Solo el servidor con `service_role` puede acceder a ellas y a sus dos funciones auxiliares. No se usa `SECURITY DEFINER`.
- Las escrituras verifican SHA e identidad del partido. Un conflicto exige recargar antes de guardar. El historial conserva autor, fecha, valores anterior/nuevo y commit, nunca PIN ni tokens.

## Recuperación de la cuenta principal

No se puede generar un enlace de recuperación desde la parte pública. Un operador autorizado debe preparar una recuperación controlada en el servidor: revocar las sesiones, actualizar el hash del nuevo PIN elegido privadamente por el propietario e incrementar su `credential_version`. No borrar al propietario ni su historial y no reutilizar la activación inicial. La pérdida del PIN principal requiere esa intervención privada; los PIN secundarios se cambian desde Administradores.

## Despliegue

`admin-schema.sql` corresponde a la migración `zabal_individual_web_admins`. `index.ts` y `core.ts` se despliegan juntos en la función existente. `verify_jwt=false` es intencionado porque esta API implementa autenticación individual propia y valida cada sesión en servidor. Las credenciales de servicio permanecen como secretos de Supabase.

Pruebas: `node --test tests/*.test.js`. Las pruebas de servidor usan datos ficticios y GitHub simulado, sin alterar partidos reales. Las automatizaciones de extracción siguen pausadas. El flujo ya existente `render-manual-calendars.yml` solo regenera calendarios al editar datos, no consulta federaciones.
