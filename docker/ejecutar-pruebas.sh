#!/usr/bin/env bash
# Ejecuta todas las pruebas + PIT y deja los resultados en /resultados
# para que el dashboard (nginx) los muestre.
set -o pipefail

OUT=/resultados
mkdir -p "$OUT"
rm -rf "$OUT/surefire-reports" "$OUT/pit-reports" "$OUT/pacts" "$OUT/build.log"

INICIO=$(date -u +%Y-%m-%dT%H:%M:%SZ)
T0=$(date +%s)
echo "{\"estado\":\"ejecutando\",\"inicio\":\"$INICIO\"}" > "$OUT/estado.json"

cd /app
mvn -B clean verify 2>&1 | tee "$OUT/build.log"
CODIGO=$?

cp -r target/surefire-reports "$OUT/" 2>/dev/null
cp -r target/pit-reports "$OUT/" 2>/dev/null
cp -r pacts "$OUT/" 2>/dev/null

FIN=$(date -u +%Y-%m-%dT%H:%M:%SZ)
DURACION=$(( $(date +%s) - T0 ))
if [ "$CODIGO" -eq 0 ]; then ESTADO=ok; else ESTADO=fallo; fi
echo "{\"estado\":\"$ESTADO\",\"codigo\":$CODIGO,\"inicio\":\"$INICIO\",\"fin\":\"$FIN\",\"duracionSeg\":$DURACION}" > "$OUT/estado.json"

echo ">> Resultados listos en http://localhost:8080 (estado: $ESTADO)"
exit "$CODIGO"
