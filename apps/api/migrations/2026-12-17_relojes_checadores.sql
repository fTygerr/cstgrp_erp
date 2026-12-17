-- Relojes checadores ZKTeco (ADMS/PUSH) -> ERP.  2026-12-17
-- Tablas nuevas, no toca ninguna existente. Idempotente.
BEGIN;

-- Relojes conocidos. enabled=false: el reloj se registró solo pero aún
-- no está autorizado (así aparece el serial del reloj 2 al conectarlo).
CREATE TABLE IF NOT EXISTS iclock_devices (
  sn          text PRIMARY KEY,
  alias       text,
  enabled     boolean NOT NULL DEFAULT false,
  needs_full_sync boolean NOT NULL DEFAULT true,  -- mandarle todos los usuarios al conectar
  last_seen   timestamptz,
  last_ip     text,
  fw          text,
  options     text,
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- Checadas. punched_at es la hora LOCAL del reloj tal cual (sin zona).
CREATE TABLE IF NOT EXISTS iclock_punches (
  id          bigserial PRIMARY KEY,
  sn          text NOT NULL REFERENCES iclock_devices(sn),
  pin         text NOT NULL,              -- = employees."noEmpleado" (se cruza al leer)
  punched_at  timestamp NOT NULL,
  status      int,                         -- 255 = sin estado entrada/salida
  verify      int,                         -- 1 huella, 15 rostro, ...
  raw         text,
  received_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (sn, pin, punched_at)
);
CREATE INDEX IF NOT EXISTS iclock_punches_pin_at ON iclock_punches (pin, punched_at);

-- Usuarios tal como viven en los relojes (fuente para copiar entre relojes).
CREATE TABLE IF NOT EXISTS iclock_users (
  pin         text PRIMARY KEY,
  name        text,
  pri         int,
  passwd      text,
  card        text,
  grp         text,
  tz          text,
  verify      text,
  from_sn     text,
  updated_at  timestamptz NOT NULL DEFAULT now()
);

-- Huellas (FP) y rostros (FACE) por usuario.
CREATE TABLE IF NOT EXISTS iclock_templates (
  pin         text NOT NULL,
  kind        text NOT NULL CHECK (kind IN ('FP','FACE')),
  fid         int  NOT NULL,
  size        int,
  valid       int,
  tmp         text NOT NULL,
  from_sn     text,
  updated_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (pin, kind, fid)
);

-- Cola de comandos para los relojes (se entregan en /iclock/getrequest).
CREATE TABLE IF NOT EXISTS iclock_commands (
  id          bigserial PRIMARY KEY,
  sn          text NOT NULL REFERENCES iclock_devices(sn),
  cmd         text NOT NULL,
  status      text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','ok','error')),
  return_code int,
  created_at  timestamptz NOT NULL DEFAULT now(),
  sent_at     timestamptz,
  acked_at    timestamptz
);
CREATE INDEX IF NOT EXISTS iclock_commands_sn_status ON iclock_commands (sn, status, id);

-- Checadas capturadas a mano por RH (olvidó checar). Las del reloj nunca se
-- borran; las manuales llevan quién y por qué.
ALTER TABLE iclock_punches ADD COLUMN IF NOT EXISTS manual boolean NOT NULL DEFAULT false;
ALTER TABLE iclock_punches ADD COLUMN IF NOT EXISTS reason text;
ALTER TABLE iclock_punches ADD COLUMN IF NOT EXISTS created_by int;
-- INFO que el reloj manda en getrequest: fw,usuarios,huellas,checadas,ip,...,rostros
ALTER TABLE iclock_devices ADD COLUMN IF NOT EXISTS info text;
INSERT INTO iclock_devices (sn, alias, enabled, needs_full_sync)
VALUES ('MANUAL', 'Captura manual (RH)', false, false)
ON CONFLICT (sn) DO NOTHING;

-- Reloj 1 (MB360 Plus). Ya tiene a sus usuarios: no necesita sync completo.
INSERT INTO iclock_devices (sn, alias, enabled, needs_full_sync)
VALUES ('BQC2263000158', 'Reloj 1', true, false)
ON CONFLICT (sn) DO NOTHING;

COMMIT;
