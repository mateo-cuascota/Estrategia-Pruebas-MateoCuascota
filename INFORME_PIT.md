# Informe de Mutation Testing (PIT) – Ejercicio A

**Herramienta:** PIT 1.30.2 + pitest-junit5-plugin 1.2.3
**Clases mutadas:** `ec.edu.pruebas.commission.*` (`CommissionService`, `CommissionTier`, `DefaultTierProvider`)
**Mutadores:** grupo `STRONGER`
**Umbral exigido en el `pom.xml`:** `mutationThreshold = 90` (si baja de 90 %, el build falla)

---

## 1. Resumen

| Iteración | Pruebas | Cobertura de líneas | Mutantes eliminados | Vivos | Sin cobertura |
|---|---|---|---|---|---|
| 1 – Suite mínima (1 caso típico por tramo) | 3 | 22/27 (81 %) | **14/27 (52 %)** | 12 | 1 |
| 2 – Suite final | 31 | 27/27 (100 %) | **27/27 (100 %)** | 0 | 0 |

**Conclusión:** con 3 pruebas "de camino feliz" la cobertura de líneas ya era 81 %, pero PIT mostró que **casi la mitad de los errores posibles no se detectaba**. Las pruebas de límites, redondeo y validaciones eliminaron los 13 mutantes restantes.

---

## 2. Iteración 1: suite mínima

Se ejecutó PIT con solo tres pruebas, una por tramo:

```java
service.calculate(500.00)   → 5.00     // tramo 1
service.calculate(5000.00)  → 100.00   // tramo 2
service.calculate(20000.00) → 600.00   // tramo 3
```

Resultado:
```
>> Line Coverage (for mutated classes only): 22/27 (81%)
>> Generated 27 mutations Killed 14 (52%)
```

---

## 3. Análisis de cada mutante vivo y la prueba que lo elimina

Los números de línea corresponden al código actual. La columna "Prueba que lo elimina" sale de la matriz de mutación de PIT (`-DfullMutationMatrix=true`) en la iteración 2.

### `CommissionService.java`

| # | Línea | Código original | Mutación de PIT | Por qué sobrevivió | Prueba que lo elimina |
|---|---|---|---|---|---|
| 1 | 19 | `if (tierProvider == null)` | condición reemplazada por `false` | ninguna prueba construía el servicio con `null` | `Validaciones.constructorSinProviderLanzaExcepcion` |
| 2 | 26 | `if (amount == null)` | condición reemplazada por `false` | ninguna prueba enviaba monto `null` (sin la validación lanza `NullPointerException` en vez de `IllegalArgumentException`) | `Validaciones.montoNuloLanzaExcepcion` |
| 3 | 29 | `amount.signum() < 0` | `<` cambiado a `<=` (**changed conditional boundary**) | no se probaba el monto **0**; con el mutante, 0 se rechaza como negativo | `Limites.calculaSegunElTramo` (fila `0 → 0.00`) |
| 4 | 29 | `amount.signum() < 0` | comparación reemplazada por `false` | ninguna prueba enviaba un monto negativo | `Validaciones.montoNegativoLanzaExcepcion` |
| 5 | 34 | `tiers == null \|\| …` | chequeo de `null` eliminado | el provider real nunca devuelve `null` | `Validaciones.tramosNulosLanzaExcepcion` (mock que devuelve `null`) |
| 6 | 34 | `… \|\| tiers.isEmpty()` | chequeo de lista vacía eliminado | el provider real nunca devuelve lista vacía | `Validaciones.sinTramosConfiguradosLanzaExcepcion` (mock que devuelve `List.of()`) |
| 7 | 41 | `orElseThrow(() -> new IllegalStateException(...))` | la lambda devuelve `null` (**NO_COVERAGE**) | el caso "ningún tramo cubre el monto" nunca se ejecutaba | `Validaciones.ningunTramoCubreElMontoLanzaExcepcion` |

### `CommissionTier.java`

| # | Línea | Código original | Mutación de PIT | Por qué sobrevivió | Prueba que lo elimina |
|---|---|---|---|---|---|
| 8 | 14 | `rate.signum() < 0` | `<` cambiado a `<=` (**boundary**) | no se probaba la tasa **0** | `CommissionTierTest.tasaCeroEsValida` |
| 9 | 14 | `rate == null` | condición reemplazada por `true` | ver nota ⚠️ | `CommissionTierTest.tasaNulaLanzaExcepcion` |
| 10 | 14 | `rate == null` | condición reemplazada por `false` | ver nota ⚠️ | `CommissionTierTest.tasaNulaLanzaExcepcion` y otras |
| 11 | 14 | `rate.signum() < 0` | comparación reemplazada por `false` | ver nota ⚠️ | `CommissionTierTest.tasaNegativaLanzaExcepcion` |
| 12 | 14 | `rate.signum() < 0` | comparación reemplazada por `true` | ver nota ⚠️ | `CommissionTierTest.cubreMontosHastaElLimiteInclusive` y otras |
| 13 | 21 | `amount.compareTo(upperLimit) <= 0` | `<=` cambiado a `<` (**boundary**) | ningún monto caía **exactamente** en el límite (1000,00 o 10000,00) | `Limites.calculaSegunElTramo` (filas `1000.00 → 10.00` y `10000.00 → 200.00`), `CommissionTierTest.cubreMontosHastaElLimiteInclusive` |

> ⚠️ **Hallazgo sobre los mutantes 9–12:** en la suite mínima los `CommissionTier` solo se creaban dentro del inicializador estático de `DefaultTierProvider` (`private static final List<CommissionTier> TIERS`). PIT **no vuelve a ejecutar los inicializadores estáticos** para cada mutante, así que esas mutaciones nunca se ejecutaron, aunque la línea figuraba como "cubierta". La solución fue probar `CommissionTier` directamente en `CommissionTierTest`, creando instancias dentro de cada prueba.

---

## 4. Iteración 2: suite final

Pruebas agregadas a partir del análisis:

| Grupo | Pruebas agregadas | Mutantes que elimina |
|---|---|---|
| Límites (uno antes, en el límite, uno después) | 9 casos en `calculaSegunElTramo`: `0`, `0.01`, `999.99`, `1000.00`, `1000.01`, `9999.99`, `10000.00`, `10000.01`, `50000` | #3, #13 |
| Redondeo HALF_UP | 6 casos en `redondeaHalfUp` + `siempreDevuelveDosDecimales` | (ninguno de esta lista; protegen la regla de negocio) |
| Validaciones | `montoNulo`, `montoNegativo`, `constructorSinProvider`, `sinTramos`, `tramosNulos`, `ningunTramoCubre` | #1, #2, #4, #5, #6, #7 |
| Mockito | `consultaLosTramosUnaSolaVezPorCalculo`, `usaLosTramosQueDevuelveElProvider` | refuerzan #5 y #6 |
| `CommissionTierTest` | `cubreMontosHastaElLimiteInclusive`, `tramoSinLimite`, `tasaCero`, `tasaNula`, `tasaNegativa` | #8 a #13 |

Resultado:
```
>> Line Coverage (for mutated classes only): 27/27 (100%)
>> Generated 27 mutations Killed 27 (100%)
```

---

## 5. Experimento de control: quitar las pruebas de límite

Para comprobar que las pruebas de límite son las que eliminan el mutante #13, se quitaron de la suite final todas las aserciones con montos exactamente en el límite (`1000.00`, `1000`, `10000.00`):

```
>> Generated 27 mutations Killed 26 (96%)
SURVIVED  CommissionTier.java:21  changed conditional boundary
```

Las pruebas normales seguían pasando y el umbral de 90 % también se cumplía, pero el error `<=` → `<` habría llegado a producción: un monto de 1000,00 pagaría 2 % en lugar de 1 %. **La cobertura de líneas no detecta este error; PIT sí.**

---

## 6. Cómo reproducir

```bash
# Suite final (incluido en mvn clean verify)
mvn test-compile org.pitest:pitest-maven:mutationCoverage

# Con la matriz completa (qué prueba elimina cada mutante)
mvn test-compile org.pitest:pitest-maven:mutationCoverage -DfullMutationMatrix=true
```
Reporte HTML: `target/pit-reports/index.html` · Reporte XML: `target/pit-reports/mutations.xml`
