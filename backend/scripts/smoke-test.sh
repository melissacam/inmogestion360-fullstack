#!/usr/bin/env bash
# Pruebas de humo de la API NestJS con curl (reglas de la Fase 1 + paginación, Swagger y formato de error de la Fase 2).
# Requiere la API en marcha y la semilla cargada. Inicia sesión como admin de la semilla (contraseña leída
# de backend/.env, nunca impresa) y envía el Bearer en todas las peticiones.
#   bash scripts/smoke-test.sh            (al terminar: npm run seed para restaurar los datos)
API="${API:-http://localhost:3000/api/v1}"
RAIZ="${API%/api/v1}"
PASS=0; FAIL=0

# json <expr> : evalúa una expresión JS sobre el JSON de stdin (o = objeto)
json() { node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const o=JSON.parse(s);const r=(${1});console.log(typeof r==='object'?JSON.stringify(r):r)})"; }
# jmod <json> <sentencias JS sobre o> : devuelve el JSON modificado
jmod() { printf '%s' "$1" | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const o=JSON.parse(s);${2};console.log(JSON.stringify(o))})"; }

# req METHOD PATH [BODY]  → deja el código en $CODE y el cuerpo en $BODY
req() {
  local m=$1 p=$2 d=${3:-}
  if [ -n "$d" ]; then
    # por stdin: en Windows los argumentos de línea de comandos pierden el UTF-8 (acentos)
    BODY=$(printf '%s' "$d" | curl -s -X "$m" "$API$p" -H 'Content-Type: application/json; charset=utf-8' --data-binary @- -w $'\n%{http_code}')
  else
    BODY=$(curl -s -X "$m" "$API$p" -w $'\n%{http_code}')
  fi
  CODE=${BODY##*$'\n'}; BODY=${BODY%$'\n'*}
}

# check "descripción" esperado [expr-resumen]
check() {
  local desc=$1 esperado=$2 resumen=${3:-}
  local extra=""
  [ -n "$resumen" ] && extra=$(echo "$BODY" | json "$resumen" 2>/dev/null)
  if [ "$CODE" = "$esperado" ]; then PASS=$((PASS+1)); echo "  ✔ [$CODE] $desc ${extra:+→ $extra}";
  else FAIL=$((FAIL+1)); echo "  ✘ [$CODE≠$esperado] $desc → $(echo "$BODY" | head -c 400)"; fi
}

ERR='(o.code ? o.code + ": " + o.message : "")'

# ── Sesión (Fase B) ──
ENV_FILE="$(cd "$(dirname "$0")/.." && pwd)/.env"
TOKEN=$(ENV_FILE="$ENV_FILE" API="$API" node -e "
process.loadEnvFile(process.env.ENV_FILE);
fetch(process.env.API + '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email: 'admin@inmogestion360.ec', password: process.env.SEED_PASSWORD_ADMIN }) })
  .then((r) => r.json()).then((o) => console.log(o.data?.accessToken ?? ''));")
if [ -z "$TOKEN" ]; then echo "✘ No se pudo iniciar sesión como admin (¿semilla cargada y SEED_PASSWORD_ADMIN en .env?)"; exit 1; fi
# Toda llamada a curl lleva el token; `command curl` la hace sin él.
curl() { command curl -H "Authorization: Bearer $TOKEN" "$@"; }

echo "== Fase B: autenticación y roles =="
# anon PATH → petición SIN token (deja $CODE y $BODY como req)
anon() { BODY=$(command curl -s "$API$1" -w $'\n%{http_code}'); CODE=${BODY##*$'\n'}; BODY=${BODY%$'\n'*}; }
anon /clientes
check "sin token → 401" 401 "$ERR"
req POST /auth/login '{"email":"admin@inmogestion360.ec","password":"Incorrecta#2026"}'
check "contraseña incorrecta → 401 genérico" 401 "$ERR"
req GET /auth/me;        check "GET /auth/me (admin)" 200 'o.data.email+" · "+o.data.rol'
anon "/inmuebles?limit=1"
check "catálogo público sin token (sin propietario)" 200 '"propietarioId" in o.data[0] ? "EXPONE propietario" : "sin propietario"'
req GET /usuarios;       check "GET /usuarios (admin)" 200 'o.meta.total+" usuarios · "+o.data.map(u=>u.rol).join(",")'

echo "== Listados =="
req GET /health;        check "health" 200 'o.data.db'
req GET /oficinas;      check "oficinas" 200 'o.meta.total + " · " + o.data.map(x=>x.codigo).join(",")'
req GET /propietarios;  check "propietarios" 200 'o.meta.total'
req GET /clientes;      check "clientes" 200 'o.meta.total'
req GET /inmuebles;     check "inmuebles" 200 'o.meta.total + " · tipos: " + [...new Set(o.data.map(x=>x.tipo))].join(",")'
req GET /visitas;       check "visitas" 200 'o.meta.total'

echo "== Consultas (RF-07) =="
req GET "/inmuebles?ciudad=machala&tipo=casa&modalidad=venta&estado=disponible&operacion=venta&precioMin=60000&precioMax=180000&sort=precioVenta:asc"
check "casas disponibles en venta en Machala 60k–180k (asc)" 200 'o.data.map(x=>x.referencia+"="+x.precio.venta).join(", ")'
req GET "/inmuebles?ciudad=Guayaquil&tipo=villa&supMin=200&equipamiento=piscina,bbq"
check "villas Guayaquil ≥200 m² con piscina+BBQ" 200 'o.data.map(x=>x.referencia+" "+x.superficie+"m²").join(", ")'
req GET "/inmuebles?modalidad=alquiler&estado=disponible&sort=precioAlquiler:asc"
check "disponibles en alquiler por canon ascendente" 200 'o.data.map(x=>x.precio.alquilerMensual).join(" < ")'
req GET "/inmuebles?q=puerto"
check "búsqueda textual q=puerto" 200 'o.data.map(x=>x.referencia).join(", ")'
req GET "/inmuebles?sort=foo"
check "sort inválido → 400" 400 "$ERR"

INM_ID=$(curl -s "$API/inmuebles?q=INM-MCH-003" | json 'o.data[0]._id')
PROP_ID=$(curl -s "$API/inmuebles?q=INM-MCH-003" | json 'o.data[0].propietarioId')
OF_MCH=$(curl -s "$API/oficinas" | json 'o.data.find(x=>x.codigo==="OF-MCH")._id')
OF_GYE=$(curl -s "$API/oficinas" | json 'o.data.find(x=>x.codigo==="OF-GYE")._id')
VENDIDO_ID=$(curl -s "$API/inmuebles?estado=vendido" | json 'o.data[0]._id')
CLI_ID=$(curl -s "$API/clientes" | json 'o.data[0]._id')

echo "== Detalle / ficha =="
req GET "/inmuebles/$INM_ID"
check "detalle con populate (propietario, oficina resp., llaves)" 200 'o.data.referencia+" · prop: "+o.data.propietario.apellidos+" · resp: "+o.data.oficinaResponsable.codigo+" · llaves: "+o.data.oficinaLlaves.codigo'
req GET "/inmuebles/$INM_ID/ficha"
check "ficha (inmueble + visitas + resumen)" 200 '"visitas: "+o.data.resumen.total+" · cliente: "+o.data.visitas[0].cliente.apellidos'
req GET /inmuebles/referencia/INM-MCH-001/disponible; check "referencia existente → disponible=false" 200 'o.data.disponible'
req GET /inmuebles/referencia/inm-mch-099/disponible; check "referencia libre (normaliza mayúsculas) → true" 200 'o.data.referencia+" "+o.data.disponible'
req GET /inmuebles/no-es-un-id;                       check "id malformado → 400" 400 "$ERR"
req GET /inmuebles/000000000000000000000000;           check "id inexistente → 404" 404 "$ERR"
req GET /no-existe;                                   check "ruta inexistente → 404" 404 "$ERR"

echo "== Reglas de inmuebles =="
NUEVO='{"referencia":"INM-MCH-001","tipo":"casa","superficie":100,"direccion":"Calle 1","ciudad":"Machala","canton":"Machala","zona":"Centro","modalidad":"venta","precio":{"venta":90000},"imagenPrincipal":"https://images.unsplash.com/photo-1568605114967-8130f3a36994?w=1200&q=80","propietarioId":"'$PROP_ID'","oficinaResponsableId":"'$OF_MCH'","habitaciones":3,"banos":2,"plantas":1}'
req POST /inmuebles "$NUEVO"; check "referencia duplicada → 409" 409 "$ERR"
req POST /inmuebles "${NUEVO/INM-MCH-001/INM-MCH-090}"
INCOMPAT=${NUEVO/INM-MCH-001/INM-MCH-091}; INCOMPAT=${INCOMPAT/\"venta\":90000/\"venta\":90000,\"alquilerMensual\":500}
CREADO_ID=$(echo "$BODY" | json 'o.data._id'); check "alta válida → 201" 201 'o.data.referencia+" ("+o.data.tipo+")"'
req POST /inmuebles "$INCOMPAT"; check "precio incompatible con modalidad venta → 400" 400 "$ERR"' + " · " + o.details.map(d=>d.campo+": "+d.mensaje).join(" | ")'
SINPRECIO=${NUEVO/INM-MCH-001/INM-MCH-092}; SINPRECIO=${SINPRECIO/\"modalidad\":\"venta\"/\"modalidad\":\"ambas\"}
req POST /inmuebles "$SINPRECIO"; check "modalidad ambas sin canon → 400" 400 'o.details.map(d=>d.campo).join(",")'
NEG=${NUEVO/INM-MCH-001/INM-MCH-093}; NEG=${NEG/\"superficie\":100/\"superficie\":-5}
req POST /inmuebles "$NEG"; check "superficie negativa → 400" 400 'o.details.map(d=>d.campo+": "+d.mensaje).join(" | ")'
VILLA='{"referencia":"INM-GYE-090","tipo":"villa","superficie":200,"direccion":"x","ciudad":"Guayaquil","canton":"Guayaquil","zona":"x","modalidad":"venta","precio":{"venta":200000},"imagenPrincipal":"https://images.unsplash.com/photo-1568605114967-8130f3a36994?w=1200&q=80","propietarioId":"'$PROP_ID'","oficinaResponsableId":"'$OF_GYE'"}'
req POST /inmuebles "$VILLA"; check "villa sin campos propios → 400" 400 'o.details.map(d=>d.campo).join(",")'
LOCAL=$(jmod "$VILLA" 'o.tipo="local";o.referencia="INM-GYE-091";o.numeroAccesos=0;o.acondicionamiento="lujo";o.banos=1')
req POST /inmuebles "$LOCAL"; check "local con accesos 0 y acondicionamiento inválido → 400" 400 'o.details.map(d=>d.campo+": "+d.mensaje).join(" | ")'
REFMALA=${NUEVO/INM-MCH-001/INM-MCH-094}; REFMALA=${REFMALA/$OF_MCH/000000000000000000000000}
req POST /inmuebles "$REFMALA"; check "oficina inexistente → 400" 400 "$ERR"
COMO_VILLA=$(jmod "$VILLA" 'o.referencia="INM-MCH-090";Object.assign(o,{superficieParcela:300,urbanizacion:"Las Brisas",habitaciones:3,banos:2,cocinas:1})')
req PUT "/inmuebles/$CREADO_ID" "$COMO_VILLA"; check "cambiar el tipo en PUT (cuerpo de villa válido) → 400" 400 "$ERR"
EDIT=${NUEVO/INM-MCH-001/INM-MCH-090}; EDIT=${EDIT/90000/95000}
req PUT "/inmuebles/$CREADO_ID" "$EDIT"; check "PUT válido" 200 '"precio.venta="+o.data.precio.venta'
req POST /inmuebles '{bad json'; check "JSON malformado → 400" 400 "$ERR"

echo "== Visitas (reglas 4 y 5) =="
HOY=$(node -e "console.log(new Intl.DateTimeFormat('en-CA',{timeZone:'America/Guayaquil'}).format(new Date()))")
MANANA=$(node -e "const d=new Date('$HOY'+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+1);console.log(d.toISOString().slice(0,10))")
V1=$(curl -s "$API/visitas?estado=programada&desde=$MANANA" | json 'o.data[0]')
V1_INM=$(echo "$V1" | json 'o.inmuebleId'); V1_F=$(echo "$V1" | json 'o.fecha'); V1_H=$(echo "$V1" | json 'o.hora')
req POST /visitas '{"inmuebleId":"'$V1_INM'","clienteId":"'$CLI_ID'","fecha":"'$V1_F'","hora":"'$V1_H'"}'
check "misma franja que una visita activa → 409" 409 "$ERR"
req GET "/visitas/disponibilidad?inmuebleId=$V1_INM&fecha=$V1_F&hora=$V1_H"
check "disponibilidad de franja ocupada" 200 '"disponible="+o.data.disponible+" · "+o.data.motivos.map(m=>m.code).join(",")'
req GET "/visitas/disponibilidad?inmuebleId=$V1_INM&fecha=$V1_F"
check "franjas del día (sin hora)" 200 'o.data.franjas.length+" franjas · "+o.data.libres+" libres · ocupadas: "+o.data.franjas.filter(f=>f.estado==="ocupada").map(f=>f.hora).join(",")'
FUT=$(node -e "const d=new Date(Date.now()+20*864e5);console.log(d.toISOString().slice(0,10))")
req POST /visitas '{"inmuebleId":"'$INM_ID'","clienteId":"'$CLI_ID'","fecha":"2020-01-10","hora":"10:00"}'; check "visita en el pasado → 400" 400 "$ERR"
req POST /visitas '{"inmuebleId":"'$INM_ID'","clienteId":"'$CLI_ID'","fecha":"'$FUT'","hora":"19:00"}'; check "fuera de horario → 400" 400 "$ERR"
req POST /visitas '{"inmuebleId":"'$INM_ID'","clienteId":"'$CLI_ID'","fecha":"'$FUT'","hora":"10:15"}'; check "hora fuera de franja de 30 min → 400" 400 "$ERR"
req POST /visitas '{"inmuebleId":"'$INM_ID'","clienteId":"'$CLI_ID'","fecha":"2026-02-30","hora":"10:00"}'; check "fecha inexistente → 400" 400 'o.details[0].mensaje'
req POST /visitas '{"inmuebleId":"'$VENDIDO_ID'","clienteId":"'$CLI_ID'","fecha":"'$FUT'","hora":"10:00"}'; check "inmueble vendido → 409" 409 "$ERR"
req POST /visitas '{"inmuebleId":"'$INM_ID'","clienteId":"000000000000000000000000","fecha":"'$FUT'","hora":"10:00"}'; check "cliente inexistente → 400" 400 "$ERR"

# Carrera: dos altas simultáneas a la misma franja → una 201 y otra 409 (índice único parcial)
F2=$(node -e "const d=new Date(Date.now()+21*864e5);console.log(d.toISOString().slice(0,10))")
CL2=$(curl -s "$API/clientes" | json 'o.data[1]._id')
B1='{"inmuebleId":"'$INM_ID'","clienteId":"'$CLI_ID'","fecha":"'$F2'","hora":"11:00"}'; B2='{"inmuebleId":"'$INM_ID'","clienteId":"'$CL2'","fecha":"'$F2'","hora":"11:00"}'
R=$( (curl -s -o /dev/null -w "%{http_code}\n" -X POST "$API/visitas" -H 'Content-Type: application/json' -d "$B1" & curl -s -o /dev/null -w "%{http_code}\n" -X POST "$API/visitas" -H 'Content-Type: application/json' -d "$B2" & wait) | tr -d '\r' | sort | tr '\n' ' ')
CODE=$([ "$R" = "201 409 " ] && echo ok || echo "$R"); BODY='{}'; check "2 altas simultáneas misma franja → [$R]" ok

req POST /visitas '{"inmuebleId":"'$INM_ID'","clienteId":"'$CLI_ID'","fecha":"'$FUT'","hora":"10:00","comentario":"Primera visita"}'
VID=$(echo "$BODY" | json 'o.data._id'); check "alta de visita válida → 201" 201 'o.data.estado+" · "+o.data.inmueble.referencia+" · "+o.data.cliente.apellidos'
req PATCH "/visitas/$VID/reprogramar" '{"fecha":"'$FUT'","hora":"10:00"}'; check "reprogramar a la misma franja → 400" 400 "$ERR"
req PATCH "/visitas/$VID/reprogramar" '{"fecha":"'$FUT'","hora":"15:30","motivo":"Cliente pidió la tarde"}'
check "reprogramar" 200 'o.data.estado+" "+o.data.hora+" · historial: "+o.data.historialCambios.map(h=>h.accion).join(">")'
req PATCH "/visitas/$VID/estado" '{"estado":"realizada","comentario":"Le encantó la vista","calificacion":5}'
check "marcar realizada una visita futura → 409" 409 "$ERR"
# Mismo día pero hora aún no alcanzada → 409 (sólo si quedan franjas hoy; la regla compara fecha + hora)
HORA_FUT=$(node -e "const h=new Intl.DateTimeFormat('en-GB',{timeZone:'America/Guayaquil',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date());const m=+h.slice(0,2)*60+ +h.slice(3)+60;const r=Math.ceil(m/30)*30;console.log(r<=17*60+30?String(Math.floor(r/60)).padStart(2,'0')+':'+String(r%60).padStart(2,'0'):'')")
if [ -n "$HORA_FUT" ]; then
  req POST /visitas '{"inmuebleId":"'$INM_ID'","clienteId":"'$CLI_ID'","fecha":"'$HOY'","hora":"'$HORA_FUT'"}'
  HOYID=$(echo "$BODY" | json 'o.data._id')
  req PATCH "/visitas/$HOYID/estado" '{"estado":"realizada","comentario":"Aún no ocurre"}'
  check "realizada hoy antes de su hora ($HORA_FUT) → 409" 409 "$ERR"
  req PATCH "/visitas/$HOYID/cancelar" '{"motivo":"limpieza de la prueba"}' >/dev/null
else
  echo "  · (omitido) realizada hoy antes de su hora: ya no quedan franjas hoy"
fi
AYER=$(node -e "const d=new Date('$HOY'+'T12:00:00Z');d.setUTCDate(d.getUTCDate()-1);console.log(d.toISOString().slice(0,10))")
PEND=$(curl -s "$API/visitas?estado=programada&hasta=$AYER" | json 'o.data[0]._id')
req PATCH "/visitas/$PEND/estado" '{"estado":"realizada","calificacion":4}'; check "realizada sin impresión → 400" 400 "$ERR"
req PATCH "/visitas/$PEND/estado" '{"estado":"realizada","comentario":"Le encantó la vista","calificacion":5}'
check "marcar realizada (su fecha y hora ya llegaron) con impresión" 200 'o.data.estado+" · "+o.data.calificacion+"★ · "+o.data.comentario'
req PATCH "/visitas/$PEND/cancelar" '{"motivo":"x"}'; check "cancelar una realizada → 409" 409 "$ERR"
req PATCH "/visitas/$VID/cancelar" '{"motivo":"El cliente desistió"}'
check "cancelar con motivo" 200 'o.data.estado+" · "+o.data.motivoCancelacion+" · historial: "+o.data.historialCambios.map(h=>h.accion).join(">")'
req GET "/visitas?clienteId=$CLI_ID"; check "historial por cliente" 200 'o.meta.total+" visitas: "+o.data.map(v=>v.fecha+" "+v.estado).join(" | ")'
req GET "/visitas?desde=2026-12-01&hasta=2026-11-01"; check "rango de fechas invertido → 400" 400 "$ERR"

echo "== Integridad (regla 6) =="
req DELETE "/propietarios/$PROP_ID"; check "borrar propietario con inmuebles → 409" 409 'o.message'
req DELETE "/oficinas/$OF_MCH";      check "borrar oficina con inmuebles → 409" 409 'o.details.total+" inmuebles · "+o.details.inmuebles.slice(0,3).map(i=>i.referencia+"["+i.relacion+"]").join(", ")+"…"'
req DELETE "/clientes/$CLI_ID";      check "borrar cliente con visitas → 409" 409 'o.message'
req DELETE "/inmuebles/$V1_INM";     check "borrar inmueble con visitas activas → 409" 409 'o.message'
req PUT "/inmuebles/$V1_INM" "$(curl -s "$API/inmuebles/$V1_INM" | json '(()=>{const d=o.data;for(const k of ["_id","createdAt","updatedAt","propietario","oficinaResponsable","oficinaLlaves"])delete d[k];d.estado="vendido";return d})()')"
check "marcar vendido con visitas activas → 409" 409 'o.message'
req DELETE "/inmuebles/$CREADO_ID";  check "borrar inmueble sin visitas activas (regla 7)" 200 'o.data.referencia+" · históricas conservadas: "+o.data.visitasHistoricasConservadas'
req DELETE "/inmuebles/$INM_ID";     check "borrar inmueble con visitas activas → 409" 409 'o.details.total+" activas"'
HIST_ID=$(curl -s "$API/inmuebles?q=INM-MCH-001" | json 'o.data[0]._id')
req DELETE "/inmuebles/$HIST_ID";    check "regla 7: borrar inmueble con sólo visitas históricas" 200 'o.data.referencia+" · históricas conservadas: "+o.data.visitasHistoricasConservadas'
req GET "/visitas?inmuebleId=$HIST_ID"; check "regla 7: visita histórica conservada con snapshot" 200 'o.data.map(v=>v.estado+" eliminado="+v.inmuebleEliminado+" snapshot="+v.inmuebleSnapshot.referencia+" historial="+v.historialCambios.map(h=>h.accion).join(">")).join(" | ")'
req POST "/propietarios/$PROP_ID/reasignar" '{"nuevoPropietarioId":"'$PROP_ID'"}'; check "reasignar al mismo propietario → 400" 400 "$ERR"
req POST /propietarios '{"cedula":"123","nombres":"","apellidos":"X","telefono":"abc","email":"no-mail","direccion":"x"}'
check "propietario inválido → 400" 400 'o.details.map(d=>d.campo).join(",")'
req POST /oficinas '{"codigo":"OF-MCH","nombre":"Dup","ciudad":"Machala","canton":"Machala","direccion":"x","telefono":"072930450","email":"a@b.ec","responsable":"x"}'
check "código de oficina duplicado → 409" 409 "$ERR"

echo "== Fase 2: paginación, Swagger y formato de error =="
req GET "/inmuebles?page=2&limit=5&sort=referencia:asc"
check "página 2 de 5 en 5 (meta del servidor)" 200 'JSON.stringify(o.meta)+" · "+o.data.map(x=>x.referencia).join(",")'
req GET "/inmuebles?limit=500";  check "limit > 100 → 400" 400 "$ERR"
req GET "/inmuebles?page=0";     check "page 0 → 400" 400 "$ERR"
req GET "/inmuebles?foo=1";      check "parámetro no permitido (forbidNonWhitelisted) → 400" 400 'o.details[0].mensaje'
req GET "/oficinas/no-es-id"
check "error con forma { statusCode, error, code, message, path, timestamp }" 400 '["statusCode","error","code","message","path","timestamp"].every(k=>k in o)+" · "+o.statusCode+" "+o.error+" · "+o.path'
BODY=$(curl -s "$RAIZ/api/docs/json" -w $'\n%{http_code}'); CODE=${BODY##*$'\n'}; BODY=${BODY%$'\n'*}
check "Swagger JSON en /api/docs/json" 200 'Object.keys(o.paths).length+" rutas · "+o.info.title'

echo "== Estadísticas =="
req GET /estadisticas
check "estadísticas (\$facet)" 200 '"total="+o.data.inmuebles.total+" disp="+o.data.inmuebles.disponibles+" venta="+o.data.inmuebles.enVenta+" alquiler="+o.data.inmuebles.enAlquiler+" · visitas="+o.data.visitas.total+" próximas="+o.data.visitas.proximas+" · ciudades="+o.data.inmuebles.porCiudad.map(c=>c.clave+":"+c.total).join(",")+" · oficinas="+o.data.porOficina.map(x=>x.codigo+":"+x.inmuebles+"/"+x.llavesCustodiadas+"🔑").join(",")'

echo; echo "Resultado: $PASS OK · $FAIL fallidas"
[ "$FAIL" -eq 0 ]
