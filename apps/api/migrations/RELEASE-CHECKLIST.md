# Production Release Checklist — dev → master

Living document: every change on `dev` that needs a MANUAL step at prod-release
time gets a line here. Code itself needs nothing (the merge carries it) — this
list is exclusively for database/config steps. Update it in the same commit as
the change that creates the step. Check items off at release, then reset the
file for the next cycle.

Release procedure (proven, used for Phase 1 on 2026-07-23):
1. `pg_dump` backup of prod DB.
2. Run the pending DB steps below against prod (`-d postgres`).
3. Merge `dev` → `master`, `git push --no-verify origin master` (deliberate release).
4. Verify deploy: `/auth/user` 401s, spot-check the new features on app.cstgrp.com.

---

## PENDING for next release

- [ ] **Relojes checadores (/iclock). No liberar sin OK de Hector.**
  1. Migración `2026-12-17_relojes_checadores.sql` en prod (5 tablas nuevas
     `iclock_*`, no toca nada existente; da de alta el Reloj 1
     BQC2263000158 y el dispositivo MANUAL para checadas capturadas por
     RH). Corrida en testing el 2026-12-17.
  2. El reloj ZKTeco no soporta HTTPS: en prod hace falta una ruta HTTP SIN
     redirect en Traefik para `/iclock` de `api.cstgrp.com` (archivo en
     /etc/dokploy/traefik/dynamic/, igual a `erp-iclock-testing.yml` pero
     apuntando a `erp-backend-foso5j:3000`). Sin ella el reloj recibe 301.
  3. Copiar `iclock_users` (los 78 + 99999) e `iclock_templates` de testing
     a prod (`pg_dump --data-only --column-inserts -t ...`). Sin eso el
     reloj 2 no recibe a nadie y Relojes dice "No está en los relojes".
  4. Reloj 2: alta con `INSERT INTO iclock_devices (sn, alias, enabled,
     needs_full_sync) VALUES ('<serial>', 'Reloj 2', true, true)`; al
     conectarse recibe todos los usuarios.

---

## Done in previous releases
- 2026-12-08: ZenPet /etapas con llaves nuevas `ordenado` (OC de materia
  prima sin recibir) y `recibido` (OC recibidas, 180 días, una por llegada
  con waitDays). Aditivas, el resto del payload idéntico. SIN migración.
  Merge ff master 160c5ea..759566b. Verificado en prod contra la base
  (18 renglones ordenados, 124 recibidos). Guía actualizada en
  ZenPet/zenpet-data-guide.md (sección 1b).
- 2026-12-03: Pallets hasta 10 jobs (antes 5) y etiqueta compacta desde 3
  jobs (pedido de Juan; cambio hecho en la sesión ZenPet). SIN migración.
  E2E en testing (10 entran, el 11 se bloquea; etiquetas de 6 y 10 en una
  hoja). Merge ff master 211d042..160c5ea. Verificado en prod con la
  etiqueta real del pallet 608 (5 jobs, una hoja).
- 2026-11-25: obs 20-Nov (Juan) a prod por instrucción de Hector: requisición
  con cantidad por orden, fecha original al volver a dar check, una REQ
  abierta por material por usuario. Migración
  `2026-11-24_obs2011_fecha_original_surtido.sql` corrida en PROD antes del
  deploy. Backup pre-obs2011-20261125-0027.dump. Merge ff master
  a649810..211d042. OJO: se liberó con REQs abiertas repetidas en prod
  (CALIDAD ZEN-Z6-4115; CORTE IN-0104 x6, IN-0105, ZEN-Z2-3103; Efrain
  ZEN-Z3-2102): esos usuarios no pueden abrir otra de esos materiales hasta
  que se surtan o borren.
- 2026-11-03 (2º): Packing List — nivel 3 (hoy sólo Juan) puede "Modificar"
  PLs Cruzado/Recibido, y "Modificar" edita el PO por línea (snapshot del PDF +
  order_destiny.po; encabezado se rearma). SIN migración.
  Merge ff master 6177740..cb0506d (push lo corrió Hector).
- 2026-11-03: Pallets Registrados — un pallet que salió directo en un PL (sin
  orden de exportación, caso CSI-272/273 en el PL 2877) ya cuenta como
  exportado: filtro, badge "PL ####" y bloqueo de combinar/editar/borrar.
  SIN migración. Merge ff master 379f452..5a3fe98 (pedido directo de Hector).
- 2026-10-13: obs 9-Oct a prod (visto bueno de Juan). SIN migración: etiqueta
  codigo-yamaha con el job a 44px y filtro "Todos" + columna Tipo en
  Inventario, abriendo en "Todos". Merge ff master c083241..3fb8c50.
- 2026-10-06 (2º release del día): historial de inventario con un renglón por
  liberación real y su fecha (Juan). SIN migración y SIN backfill: el desglose
  se reconstruye al leer, desde ordermovements y contractormovements.
  Merge ff master 3b9d6e2..f0fbe4d.
- 2026-10-06: permisos de Calidad por submódulo (petición Juan). Migración
  `2026-10-06_permisos_calidad_por_submodulo.sql` corrida en TESTING y PROD
  (25 usuarios; cada quien conservó su nivel de `quality`). Backup
  pre-permisos-calidad-20261006. Merge ff master 5fb3b56..d4d98a6.
- 2026-09-29: fix del caché `jobs."contractorAmount"` (bug que reportó Juan: el
  pase de salida ofrecía 941 de la S-16975 en vez de 144). jobs.update ya no lo
  pone en 0 al editar la orden, y el listado del pase calcula el restante
  contra exitpass_jobs en vez de prodAmount. Script
  `2026-09-29_resync_contractoramount.sql` corrido en TESTING (0 filas, nada
  desfasado) y PROD (5 órdenes: S-16836, S-16838, S-16839, S-16898, S-16899;
  quedaron con restante 0 y completed=true). Backup
  pre-resync-contractor-20260929-2339.dump. El script es idempotente.
- 2026-09-24: **obs 23-Sep a prod** (visto bueno de Juan por WhatsApp). Merge ff
  master e09fa88..119e981. Migración `2026-09-23_obs2309_po_programacion.sql`
  aplicada a prod (clients."poFromProgramation", ZENPET en true). Backup
  pre-release-obs2309-20260924-2050.dump. Entró: candado de existencia en
  Requisiciones, disponible real en pases de salida (planta + contratistas) con
  el detalle en el picker, candado de insumos en Movimientos, PO = programación
  en el PL de ZenPet, y el fix del total de pallets (26.0001 → 26; antes ceil
  daba 27). Ramas iguales. PENDIENTE de decisión: rediseño 3 campos
  Programación/Job/PO (Juan pidió dejarlo para después).
- 2026-09-23: **batch Imp-Exp a prod** (visto bueno de Juan en app2). MERGE real
  dev → master (no cherry-pick): ciclo del Packing List (generado → embarcado →
  cruzado → recibido), Proforma ligada al PL, desglose de embarques por job en
  el feed ZenPet (llave `embarques`) y Reportes → PO Abiertos (`reports_orders`).
  Migración `2026-09-11_impexp_status_openpo.sql` aplicada a prod: backfill de
  los 6 packing lists existentes a 'embarcado' (todos con shipDate ≤ hoy, así
  que los números de Open PO NO se movieron con el cambio de definición).
  Backup: pre-release-impexp-20260923-1526.dump. Los 5 conflictos previstos
  (openpos.ts, zenpet.service.ts, zenpet.controller.ts, datos/+page.svelte y
  este archivo) se resolvieron A FAVOR DE DEV — dev era superconjunto estricto.
  OJO nueva semántica: "embarcado" en Open PO ahora significa PL marcado
  "Salió" (o cruzado/recibido), ya no "existe el PL". Ramas iguales.
- 2026-09-14: paletizado por job (empaqueJobs) + Open POs (openPos/openPoLines,
  GET /zenpet/open-pos) + bloques en Vista ZenPet, a prod como commit PROPIO
  en master (54aa75c) SIN el estatus de PL: utils/openpos.ts en master usa
  SHIPPED = packSlip IS NOT NULL e inPl = 0. Al mergear dev (Imp-Exp) resolver
  openpos.ts, zenpet.service.ts y datos/+page.svelte A FAVOR DE DEV. Sin
  migración. Imp-Exp sigue DEV-ONLY.
- 2026-09-11 (6º cherry-pick): IVA por tasa por contratista (0/8/16, Juan).
  Migración `2026-09-12_contratistas_iva_tasa.sql` aplicada a testing y PROD
  (backfill 16 a CRISTOBAL, NANCY, TONIX). Backup pre-release-ivatasa-20260911-2257.
  Master e405657..f29da80 = commit c8e09af de dev. Imp-Exp sigue DEV-ONLY.
- 2026-09-11 (5º cherry-pick): precio congelado por entrega al generar el pago
  (regla Juan). Migración `2026-09-12_pago_precio_congelado.sql` aplicada a
  testing y PROD (backfill 118/121 entregas pagadas; las 3 sin precio son del
  pago folio 3, entregas de julio sin contratista ni pase — ya sumaban 0 antes).
  Backup: pre-release-pagoprecio-20260911-2220.dump. Master 33f8f94..e405657
  = commit a8fc8ca de dev. Imp-Exp sigue DEV-ONLY.
- 2026-09-11 (4º cherry-pick): pagos de contratistas al precio del pase de salida
  de SU contratista (jobs.contractorPrice era el del último pase, de cualquiera)
  — master e883139..33f8f94 = commit 45a17e8 de dev. Sin migración. Pagos 6 y 11
  salen corregidos (totales en vivo). Imp-Exp sigue DEV-ONLY.
- 2026-09-11 (3er cherry-pick): calidadLib con campos reales (liberado = Z9 en
  existencia, enPallet = ya empacado como Z0, sinPallet = resto) — master
  2bfa27f..e883139 = commit e9d5ba6 de dev. Solo query. Imp-Exp sigue DEV-ONLY.
- 2026-09-11 (2º cherry-pick): finished goods netos de pallets + "Units by SKU"
  en Vista ZenPet (master f8eb486..2bfa27f = commit bd86770 de dev). Solo
  queries. Imp-Exp sigue DEV-ONLY.
- 2026-09-11: reglas v3 ZenPet (Juan por WhatsApp) a prod vía CHERRY-PICK
  (master 678522c..f8eb486 = commit 2b1b224 de dev sin el batch Imp-Exp).
  Solo queries, sin migración. produccion = solo ensamble; empaqueZ0 y
  petInventario nuevos; calidadLib v3. El batch Imp-Exp (f205bdf, migración
  2026-09-11_impexp_status_openpo.sql) sigue DEV-ONLY esperando a Juan.
- 2026-09-07: obs 7-Sept a prod (visto bueno de Juan). Contratistas integrados en
  Historial, cronológico de la orden y módulo Producción; folio real en Capturar
  pallets. Sin migraciones. Merge master: e2b1433..9cd90ee.
- 2026-09-04: obs 3-Sept a prod (visto bueno de Juan). Migración
  `2026-09-04_obs0309_req_parcial.sql` aplicada a prod (only_one_type relajado
  para jobId+reqId; backfill de 9,714 ligas históricas). Requisiciones parciales
  FIFO, folio en PDF de orden exp, filtro por orden exp en Exportaciones.
  Antes en el día (cherry-pick 3f02245): `/zenpet/finished-goods`. Backup:
  pre-release-obs0309-20260904-1801.dump. Merge master: 3f02245..8db3ab7.
- 2026-09-03: obs 2-Sept a prod (visto bueno de Juan). Migración
  `2026-09-02_obs0209_iva_jobs_ref.sql` (contractors.iva + drop unique jobs.ref)
  y seed `2026-09-03_obs0209_seed_iva_cristobal.sql` (IVA a CRISTOBAL ASCOLANI,
  igual que Juan lo marcó en app2) aplicados a prod. Backup previo:
  pre-release-obs0209-20260903-2024.dump. Merge master: b185560..2c21dc4.
- 2026-08-27: obs 26-Ago puntos 1-3 + fix atribución por contratista a prod
  (visto bueno de Juan en app2). Migración `2026-08-27_obs26_insumo_atribucion_contratista.sql`
  aplicada a prod (26 entregas reales backfilled con su contratista). Antes en el
  día: puntos 4-6 ZenPet (PET 4 códigos, producción fusionada, totales por parte)
  a testing y prod. Merge master: 152b408..649b048.
- 2026-08-10: varios pases de salida por job con saldo (petición Juan mismo día).
  Migración `2026-08-10_multi_exitpass.sql` aplicada a testing y prod (aditiva +
  backfill de 12 relaciones reales). E2E en testing; deploy dev y master.
- 2026-08-05 (~00:30 UTC): TODO el backlog de julio-agosto a prod: Phase 2 pallets,
  obs 31/07 (Imp-Exp/PL), obs 03/08 (parser NaN, pre-exportación, comentarios,
  quitar por pallet, folio global de pallets), obs 04/08 (subproductos, PL de
  inventario, Modificar PL) y obs 04/08-02 (parciales almacén, status OCs).
  6 migraciones aplicadas; seeds: packslip_seq=2856 (siguiente 2857),
  pallet_seq desde 1 (Juan pidió arrancar de cero); permisos nivel 3 a JUAN
  MUÑOZ. Backup previo: pre-release-obs0308-20260805-0024.dump. Merge
  master: 37f2821..40b5825.
- 2026-07-23: Phase 1 (part-driven products, prod-only areas, export decrement).
  Migration `2026-07-21_phase1_export_movements.sql` applied to prod; fresh data
  cutover from old server; domains switched to *.cstgrp.com on 2026-07-24.
