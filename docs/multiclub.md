# Clubes — preparación de migración
No desplegar esta rama hasta finalizar la separación de datos. La versión principal permanece sin cambios.

## Inventario de producción (2026-12-07)
Tablas de datos: players, controls, weight_records, objective_periods, hydration_tests, full_anthropometries, exchange_guide, exchange_plans, long_term_anthropometry_goals, player_fine_adjustments, annual_report_notes, annual_report_guest_access, player_nutrition_notes, player_annual_targets, player_sum6_history.
Además: buckets sl-educational-pdfs, sl-workshop-photos, función annual-report-guest, IndexedDB sanlorenzo-antropometria y cola/respaldos localStorage.

## Requisitos antes de habilitar Agregar club
- Crear catálogo clubs por propietario, asignar las filas existentes al club San Lorenzo sin alterar sus IDs; comprobar conteos por tabla.
- RLS por propietario y club, integridad de relaciones entre tablas; garantizar que cambios de club no afecten filas ajenas.
- Adaptar claves únicas para incluir club donde corresponda (objective_periods, annual_report_notes, annual_report_guest_access, exchange_guide).
- Separar IndexedDB, cola de sincronización, backups, preferencias y rutas de archivos por club, preservando la copia local existente.
- Actualizar la función de invitados para que las credenciales y exportaciones sean específicas de un club; los enlaces existentes deben seguir consultando exclusivamente San Lorenzo.
- Retirar o limitar a San Lorenzo los datos históricos estáticos, fechas, objetivos, logos y contenidos de informes precargados.
- Probar crear un club vacío, alta, edición, borrado, sincronización offline, recarga, invitados y regresar a San Lorenzo sin cambios.
- Obtener respaldo verificable antes de toda migración de producción.

## Avance 7 de diciembre
- Implementada pantalla de selección/alta con catálogo por propietario.
- Separación de las 15 tablas mediante club_id (incluida la contraseña de informes), políticas restrictivas y relaciones compuestas; los enlaces históricos sin parámetro club siguen apuntando a San Lorenzo.
- IndexedDB, cola offline, respaldos, cachés de notas y planes, carpetas de materiales separados por club; los identificadores de la base antigua se preservan.
- Pruebas SQL en transacción revertida: nuevo club vacío en 14 tablas accesibles, alta/edición/borrado de jugador sintético, imposibilidad de editarlo desde San Lorenzo; comprobación de conservación del conteo legado. Las credenciales de invitado están protegidas y solo son accesibles al servidor.
- Corregida paginación de sincronización de pesajes y otros registros (500 por página).
- Compilación Vite correcta. Publicación requiere migración de producción y sincronización de función de invitado; comprobar versión final en navegador y respaldos antes de habilitar nuevos clubes.
