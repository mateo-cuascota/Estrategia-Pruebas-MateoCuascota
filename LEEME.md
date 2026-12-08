# Estrategia de Pruebas – Mateo Cuascota

**Curso:** ISWZ2202 – Diseño y Arquitectura de Software · Universidad de Las Américas
**Stack:** Java 21 · Maven 3.10 · Spring Boot 4.1.3 · JUnit 6 · Mockito · AssertJ · PIT 1.30 · H2 · PostgreSQL 16 · Testcontainers 2 · Pact JVM 4.7 · WireMock 3.13

---

## 🧰 Qué se necesita para que funcione

| Requisito | ¿Obligatorio? | Para qué | Cómo comprobarlo |
|---|---|---|---|
| **JDK 21** (Java 21) | ✅ Sí | Compilar y ejecutar el proyecto. Con Java 17 o anterior **no compila** | `java -version` → debe decir `21` |
| **Maven 3.9 o superior** | ✅ Sí | Ejecutar el comando `mvn clean verify` (pruebas + PIT) | `mvn -v` → muestra la versión de Maven y `Java version: 21` |
| **`JAVA_HOME`** apuntando al JDK 21 | ✅ Sí | Maven lo usa para encontrar Java | `mvn -v` debe mostrar Java 21 |
| **Internet** (solo la primera vez) | ✅ Sí | Maven descarga las dependencias; con Docker, también la imagen `postgres:16-alpine` | — |
| **Docker Desktop abierto** | ⚪ Opcional | Ejecutar las 15 pruebas con **PostgreSQL real** (Testcontainers) y el dashboard | `docker version` responde sin error |
| **Git** | ⚪ Opcional | Clonar el repositorio (también se puede descargar como ZIP desde GitHub) | `git --version` |
| **VS Code** + *Extension Pack for Java* | ⚪ Opcional | Abrir el proyecto y ver las pruebas en la vista **Testing** | — |

### Pasos para ejecutarlo
1. Clonar el repositorio y entrar a la carpeta:
   ```bash
   git clone https://github.com/mateo-cuascota/Estrategia-Pruebas-MateoCuascota.git
   cd Estrategia-Pruebas-MateoCuascota
   ```
2. Comprobar Java y Maven: `java -version` y `mvn -v`.
3. *(Opcional)* Abrir **Docker Desktop** y esperar a que diga **Engine running**.
4. Ejecutar desde la terminal (o la terminal de VS Code):
   ```bash
   mvn clean verify
   ```
5. Revisar el resultado:

| Situación | Resultado esperado en la terminal |
|---|---|
| **Con Docker abierto** | `Tests run: 79, Failures: 0, Errors: 0, Skipped: 0` · PIT `Killed 27 (100%)` · `BUILD SUCCESS` |
| **Sin Docker** | `Tests run: 79, Failures: 0, Errors: 0, Skipped: 15` · PIT `Killed 27 (100%)` · `BUILD SUCCESS` |

> **Sin Docker** las 15 pruebas de PostgreSQL se **omiten** (no fallan) y aparece una línea `ERROR ... Could not find a valid Docker environment`. Es un aviso de Testcontainers que explica por qué las omite; el build termina igual con `BUILD SUCCESS`. La evidencia de esas pruebas en PostgreSQL está en las capturas `03-postgres-testcontainers.png` y `06b-docker-en-vivo.png`.

> En esta entrega lo que se ejecuta son **las pruebas** (no hace falta iniciar la aplicación). Los reportes quedan en `target/surefire-reports/` (pruebas) y `target/pit-reports/index.html` (PIT).

---

## ▶ Ejecutar todo con un solo comando

**Requisitos:** ver [Qué se necesita para que funcione](#-qué-se-necesita-para-que-funcione).

```bash
mvn clean verify
```

Este comando compila, ejecuta **todas las pruebas** (A, B y C) y después **PIT**. Resultado esperado:

```
[INFO] Tests run: 79, Failures: 0, Errors: 0, Skipped: 0
...
>> Line Coverage (for mutated classes only): 27/27 (100%)
>> Generated 27 mutations Killed 27 (100%)
...
[INFO] BUILD SUCCESS
```

| Ejercicio | Clase de prueba | Pruebas |
|---|---|---|
| A – Unit + Mockito | `CommissionServiceTest`, `CommissionTierTest`, `DefaultTierProviderTest` | 31 |
| B – JPA con H2 | `TransactionRepositoryTest` | 15 |
| B – JPA con Postgres | `TransactionRepositoryPostgresTest` | 15 |
| C – Contrato Pact | `PaymentClientPactTest` (consumidor) + `PaymentProviderPactTest` (proveedor) | 2 + 2 |
| C – WireMock | `PaymentClientWireMockTest` | 14 |
| **Total** | | **79** |

> Si Docker no está abierto, las 15 pruebas de Postgres se marcan como **Skipped** (`@Testcontainers(disabledWithoutDocker = true)`) y el build no falla.

### Alternativa: ejecutar todo dentro de Docker (sin instalar Java ni Maven)
Solo se necesita **Docker Desktop abierto**. Desde la carpeta del proyecto:

```bash
docker build -t estrategia-pruebas .
```
```bash
docker run --rm -v /var/run/docker.sock:/var/run/docker.sock -e TESTCONTAINERS_HOST_OVERRIDE=host.docker.internal estrategia-pruebas
```
> En **Git Bash** antepón `MSYS_NO_PATHCONV=1` al `docker run` para que no convierta la ruta del socket. En PowerShell funciona tal cual.

El contenedor (`maven:3.9-eclipse-temurin-21`) ejecuta `mvn clean verify` con el mismo resultado: **79 pruebas en verde + PIT 27/27**. El socket de Docker se comparte para que Testcontainers pueda levantar Postgres como contenedor "hermano".

### 📊 Dashboard web de resultados (Docker Compose)
Para ver los resultados de forma visual, con Docker Desktop abierto:

```bash
docker compose up --build
```
Abre **http://localhost:8080**. La primera ejecución empieza sola; después se puede repetir con el botón **"▶ Ejecutar pruebas en Docker"**.

| Servicio | Contenedor | Qué hace |
|---|---|---|
| `pruebas` | `estrategia-pruebas-runner` | Ejecuta `mvn clean verify` (`docker/ejecutar-pruebas.sh`) y deja los reportes en el volumen `resultados` |
| `dashboard` | `estrategia-pruebas-dashboard` | nginx sirve el frontend (`frontend/`), los reportes en `/resultados` y un acceso **restringido** a la API de Docker en `/docker` |

| Pestaña | Contenido |
|---|---|
| **Resumen** | Estado general (¿todo pasa?), indicadores y una tarjeta por ejercicio explicada en lenguaje simple |
| **🐳 Docker** | Conexión con Docker Engine (versión y plataforma), botón para ejecutar las pruebas, **etapas de la ejecución en vivo**, **contenedores en vivo** (runner, PostgreSQL temporal de Testcontainers, Ryuk) y **registro de llamadas a Docker** |
| **A · Unitarias + PIT** | Tramos, casos de límite y redondeo con sus valores, validaciones, puntaje PIT y cada mutante explicado en español con la prueba que lo detectó |
| **B · Base de datos** | H2 vs PostgreSQL lado a lado, línea de tiempo de los bordes, cada prueba en ambos motores y por qué no basta con H2 |
| **C · Pact + WireMock** | Flujo consumidor → contrato → proveedor, las interacciones (éxito 200 y error 402) y los fallos simulados con WireMock |
| **Todas las pruebas** | Cada clase y caso con buscador y enlace al log de Maven |

**Cómo se "llama a Docker":** el contenedor `dashboard` monta `/var/run/docker.sock`, y nginx publica **solo tres operaciones** de la API de Docker:

| Ruta del dashboard | API de Docker | Para qué |
|---|---|---|
| `GET /docker/version` | `GET /version` | Mostrar que hay conexión y la versión |
| `GET /docker/containers/json?all=1` | `GET /containers/json` | Ver los contenedores en vivo |
| `POST /docker/ejecutar` | `POST /containers/estrategia-pruebas-runner/start` | Botón "Ejecutar pruebas en Docker" |

Cualquier otra ruta de `/docker/` devuelve 404, y un método distinto devuelve 403. El puerto se publica solo en `127.0.0.1`, así que el dashboard no es accesible desde otros equipos de la red.

Otros comandos:
```bash
docker compose run --rm pruebas   # volver a ejecutar desde la terminal
docker compose down               # detener todo
```

**Reportes generados:**
- PIT: `target/pit-reports/index.html`
- Pruebas: `target/surefire-reports/`
- Contrato Pact: `pacts/checkout-service-payment-provider.json`

---

## 📸 Capturas

| # | Qué muestra | Archivo |
|---|---|---|
| 1 | `mvn clean verify` en el contenedor: 79 pruebas en verde, PIT 27/27 y `BUILD SUCCESS` | `capturas/01-pruebas-en-verde.png` |
| 2 | Informe HTML de PIT con 100 % | `capturas/02-informe-pit.png` |
| 3 | Ejercicio B: las mismas 15 pruebas en H2 y en PostgreSQL (Testcontainers) | `capturas/03-postgres-testcontainers.png` |
| 4 | Ejercicio C: contrato Pact, verificación del proveedor y WireMock | `capturas/04-pact-proveedor.png` |
| 5 | Dashboard: resumen | `capturas/05-dashboard-resumen.png` |
| 6 | Dashboard: pestaña Docker (al terminar y **en vivo**, con `postgres:16-alpine` corriendo) | `capturas/06-dashboard-docker.png`, `capturas/06b-docker-en-vivo.png` |
| 7 | Ejercicio A: casos de prueba y cada mutante con la prueba que lo detectó | `capturas/07-ejercicio-a-mutantes.png` |
| 8 | Detalle de PIT de `CommissionTier.java` | `capturas/09-pit-commissiontier.png` |

![Pruebas en verde](capturas/01-pruebas-en-verde.png)
![Informe PIT](capturas/02-informe-pit.png)
![Postgres con Testcontainers](capturas/03-postgres-testcontainers.png)
![Verificación Pact](capturas/04-pact-proveedor.png)

---|---|---|
| 1 | `mvn clean verify` con las 79 pruebas en verde y `BUILD SUCCESS` | `capturas/01-pruebas-en-verde.png` |
| 2 | Informe de PIT (`target/pit-reports/index.html`) con 100 % | `capturas/02-informe-pit.png` |
| 3 | Pruebas de Postgres con Testcontainers (log o Docker Desktop) | `capturas/03-postgres-testcontainers.png` |
| 4 | Verificación del contrato Pact del proveedor | `capturas/04-pact-proveedor.png` |

![Pruebas en verde](capturas/01-pruebas-en-verde.png)
![Informe PIT](capturas/02-informe-pit.png)
![Postgres con Testcontainers](capturas/03-postgres-testcontainers.png)
![Verificación Pact](capturas/04-pact-proveedor.png)

---

## Ejercicio A: Pruebas unitarias + Mockito + PIT

### Qué hace
`CommissionService.calculate(monto)` calcula la comisión de una venta según su **tramo (tier)**:

| Monto | Tasa |
|---|---|
| 0,00 – 1 000,00 | 1 % |
| 1 000,01 – 10 000,00 | 2 % |
| > 10 000,00 | 3 % |

- El límite superior de cada tramo es **inclusivo** (1 000,00 sigue en el 1 %).
- El resultado siempre tiene **2 decimales**, redondeado con **HALF_UP** (0,005 → 0,01).
- Un monto `null` o negativo lanza `IllegalArgumentException`.
- Sin tramos, o sin un tramo que cubra el monto, lanza `IllegalStateException`.
- Los tramos vienen de la interfaz `TierProvider`, que en las pruebas se **simula con Mockito**.

### Archivos
```
src/main/java/ec/edu/pruebas/commission/
├── CommissionService.java     ← lógica de cálculo
├── CommissionTier.java        ← record: límite superior + tasa
├── TierProvider.java          ← interfaz (mock en las pruebas)
└── DefaultTierProvider.java   ← tramos reales 1 % / 2 % / 3 %

src/test/java/ec/edu/pruebas/commission/
├── CommissionServiceTest.java    ← límites, redondeo, validaciones, Mockito
├── CommissionTierTest.java       ← pertenencia al tramo y validación de la tasa
└── DefaultTierProviderTest.java  ← tramos reales + servicio real
```

### Estructura de cada prueba
Todas las pruebas siguen **Preparar → Ejecutar → Verificar**, marcado con comentarios, y su nombre dice el comportamiento esperado (`montoNegativoLanzaExcepcion`, `redondeaHalfUp`, `consultaLosTramosUnaSolaVezPorCalculo`…).

### Qué se prueba
| Grupo | Casos |
|---|---|
| **Límites** (uno antes, en el límite, uno después) | 0 · 0,01 · 999,99 · **1000,00** · 1000,01 · 9999,99 · **10000,00** · 10000,01 · 50000 |
| **Redondeo** | 0,005 → 0,01 · 0,015 → 0,02 · 0,0049 → 0,00 · 20,005 → 20,01 · 3,3335 → 3,33 · siempre 2 decimales |
| **Validaciones** | monto nulo · **monto negativo** · provider nulo · sin tramos · tramos nulos · ningún tramo cubre |
| **Mockito** | `when(...).thenReturn(...)` · `verify(..., times(1))` · `verifyNoInteractions` en entradas inválidas |

### Mutation testing
📄 **Análisis completo en [INFORME_PIT.md](INFORME_PIT.md):**

| Iteración | Pruebas | Mutantes eliminados |
|---|---|---|
| 1 – Suite mínima | 3 | 14/27 (**52 %**) · 12 vivos + 1 sin cobertura |
| 2 – Suite final | 31 | 27/27 (**100 %**) |

El informe analiza cada uno de los 13 mutantes que no se eliminaron, explica por qué sobrevivió y qué prueba lo elimina. También incluye un experimento de control: sin las pruebas de límite, sobrevive el mutante `<=` → `<` de `CommissionTier.java:21`.

Comandos por separado:
```bash
mvn test -Dtest="ec.edu.pruebas.commission.**"                 # solo pruebas del ejercicio A
mvn test-compile org.pitest:pitest-maven:mutationCoverage       # solo PIT
```

---

## Ejercicio B: Integración con base de datos

### Qué hace
Entidad `Transaction` (tabla `transactions`): `id`, `amount`, `createdAt`, `status`.
`TransactionRepository` (Spring Data JPA) con consultas por rango de fechas:

| Método | Rango | Uso |
|---|---|---|
| `findByCreatedAtBetweenOrderByCreatedAtAsc(from, to)` | **cerrado** `from ≤ fecha ≤ to` | consulta derivada del nombre |
| `findByStatusAndCreatedAtBetweenOrderByCreatedAtAsc(status, from, to)` | cerrado + estado | filtro combinado |
| `findInRange(from, to)` (`@Query` JPQL) | **semiabierto** `from ≤ fecha < to` | meses o días completos sin usar `23:59:59.999` |
| `findByDay(LocalDate)` | semiabierto `[día 00:00, día+1 00:00)` | método `default` que usa `findInRange` |
| `sumAmountBetween(from, to)` | cerrado | `coalesce(sum(...), 0)` devuelve 0 si no hay datos |

### Archivos
```
src/main/java/ec/edu/pruebas/transaction/
├── Transaction.java                       ← entidad JPA
├── TransactionStatus.java                 ← APPROVED / DECLINED / PENDING
└── TransactionRepository.java             ← consultas por fechas

src/test/java/ec/edu/pruebas/transaction/
├── AbstractTransactionRepositoryTest.java ← las 15 pruebas (comunes a ambas BD)
├── TransactionRepositoryTest.java         ← @DataJpaTest con H2 en memoria
└── TransactionRepositoryPostgresTest.java ← @DataJpaTest con Postgres en Testcontainers
```

**La misma prueba corre en las dos bases de datos.** Las 15 pruebas están en la clase abstracta y cada subclase solo elige la BD.

### Datos de prueba: los bordes de enero 2026
```
2025-12-31 23:59:59   50.00  APPROVED   ← FUERA: 1 segundo antes de enero
2026-01-01 00:00:00  100.00  APPROVED   ← BORDE: primer instante de enero
2026-01-15 12:30:00  200.00  DECLINED   ← DENTRO
2026-01-31 23:59:59  300.00  APPROVED   ← BORDE: último segundo de enero
2026-02-01 00:00:00  400.00  APPROVED   ← FUERA: primer instante de febrero
```

### Qué se prueba
| Grupo | Casos |
|---|---|
| **CRUD** | guardar y leer · contar |
| **Rango cerrado** | incluye ambos **bordes** · excluye lo que queda **fuera** por 1 segundo · orden por fecha · rango de un solo instante · rango sin datos · rango invertido · filtro por estado |
| **Rango semiabierto** | mes completo sin el 01-feb 00:00 · día completo hasta 23:59:59 · día que empieza a medianoche · día sin datos |
| **Agregados** | suma del rango · suma de rango vacío = 0 |

### Migración a Postgres con Testcontainers
```java
@DataJpaTest(properties = "spring.jpa.hibernate.ddl-auto=create-drop")
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE) // no reemplazar por H2
@Import(TransactionRepositoryPostgresTest.PostgresContainerConfig.class)
@DirtiesContext                                   // cerrar el contexto al terminar la clase
@Testcontainers(disabledWithoutDocker = true)     // sin Docker → SKIPPED
class TransactionRepositoryPostgresTest extends AbstractTransactionRepositoryTest {

    @TestConfiguration(proxyBeanMethods = false)
    static class PostgresContainerConfig {
        @Bean
        @ServiceConnection   // Spring toma la URL, usuario y clave del contenedor
        PostgreSQLContainer postgres() {
            return new PostgreSQLContainer("postgres:16-alpine");
        }
    }
}
```

**Por qué el contenedor es un `@Bean` y no un campo `@Container`:** al principio era un campo `static @Container`. Testcontainers detenía el contenedor al terminar la clase, pero el contexto de Spring seguía en caché. Al final de la ejecución, Hibernate (`create-drop`) intentaba borrar las tablas en un Postgres que ya no existía y la JVM de pruebas tardaba 30 s en cerrarse (`Surefire is going to kill self fork JVM`). Como `@Bean`, Spring cierra primero Hibernate y el pool de conexiones y después detiene el contenedor.

Resultados medidos en este equipo:

| | H2 (en memoria) | Postgres 16 (Testcontainers) |
|---|---|---|
| Pruebas | 15 ✅ | 15 ✅ |
| Tiempo de las pruebas | ~5 s | ~3 s + arranque del contenedor (~10–15 s; la primera vez además descarga la imagen) |
| Requiere | nada | Docker Desktop |

### Diferencias entre H2 y Postgres y por qué importan

H2 es una base de datos **en memoria que emula** SQL de otros motores. Es rápida y no necesita instalación, pero **no es el motor que se usa en producción**. Por eso una prueba puede pasar en H2 y fallar en Postgres; es decir, H2 puede dar **falsos positivos**.

| Aspecto | H2 | PostgreSQL | Impacto en este proyecto |
|---|---|---|---|
| **Motor** | Emulación en Java, en memoria | Motor real, igual al de producción | Postgres valida el SQL y el DDL que Hibernate genera de verdad |
| **Precisión de `timestamp`** | hasta nanosegundos según configuración | **microsegundos** (6 decimales) | Un `LocalDateTime` con nanosegundos se trunca en Postgres; comparar con `equals` puede fallar. Los datos de prueba usan segundos exactos para que la prueba sea determinista |
| **Palabras reservadas** | lista propia (`TRANSACTION`, `VALUE`, `USER`…) | lista propia (`USER`, `ORDER`, `GROUP`…) | La tabla se llama `transactions` para evitar `TRANSACTION`, que es reservada |
| **Tipos de datos** | aproxima `NUMERIC`, no tiene `JSONB`, arrays ni rangos nativos | `NUMERIC(19,2)` exacto, `JSONB`, arrays, `tstzrange`… | `amount` es `NUMERIC(19,2)` en ambos; si se usara `JSONB`, solo funcionaría en Postgres |
| **Funciones SQL** | conjunto propio | `date_trunc`, `generate_series`, `ILIKE`, `::cast`… | Las consultas usan JPQL estándar (`between`, `>=`, `<`, `coalesce`, `sum`), que es portable |
| **Orden de `NULL`** | `NULL` primero en `ASC` | `NULL` **al final** en `ASC` | Una consulta `ORDER BY` con columnas nulas daría otro orden |
| **Mayúsculas / collation** | ordena y compara según Java | según la *collation* del servidor (`LIKE` distingue mayúsculas) | Afecta búsquedas de texto y ordenamiento de strings |
| **Identidades** | `IDENTITY` emulado | `IDENTITY` / secuencias reales | `GenerationType.IDENTITY` funciona en ambos, pero los IDs pueden diferir |
| **Concurrencia y bloqueos** | MVCC simplificado | MVCC completo, niveles de aislamiento reales | Los bloqueos (`SELECT … FOR UPDATE`) solo se prueban de verdad en Postgres |
| **Velocidad** | milisegundos | segundos (arranque del contenedor) | H2 sirve para retroalimentación rápida; Postgres para confianza antes de entregar |

**Conclusión:** en este proyecto las 15 pruebas pasan igual en ambos motores porque el repositorio usa **JPQL estándar** y los datos evitan los puntos problemáticos (nanosegundos y palabras reservadas). Aun así, la **prueba con Postgres es la que da confianza**: si mañana alguien agrega una consulta nativa con `date_trunc` o una columna `JSONB`, H2 podría fallar o aceptarla con otro comportamiento, mientras que Postgres la valida igual que producción.

### Nota técnica: `@Transactional` en la clase base
`AbstractTransactionRepositoryTest` lleva `@Transactional` porque Spring 7 decide si abre la transacción (y el rollback) según la clase que **declara** el método de prueba, no según la subclase con `@DataJpaTest`. Sin esa anotación falla con *"No transactional EntityManager found"*.

---

## Ejercicio C: Contratos con Pact y WireMock

### Las piezas
| Rol | Clase | Qué hace |
|---|---|---|
| **Consumidor** | `PaymentClient` | Cliente HTTP (`RestClient`) que llama a `POST /payments/authorize` |
| **Proveedor** | `PaymentController` | API REST que autoriza o rechaza el pago |
| DTOs | `AuthorizeRequest`, `AuthorizeResponse`, `AuthorizationStatus` | Cuerpo de la petición y de la respuesta |
| Error | `PaymentGatewayException` | Error técnico: 5xx, timeout, conexión caída o JSON inválido |

### El contrato `/payments/authorize` (éxito + error)
| Interacción | Estado del proveedor | Request | Response |
|---|---|---|---|
| ✅ Aprobada | *la tarjeta tiene fondos suficientes* | `{"amount": 150.75, "currency": "USD", "cardToken": "tok_visa_ok"}` | **200** `{"authorizationId": <texto>, "status": "APPROVED"}` |
| ❌ Rechazada | *la tarjeta no tiene fondos* | `{"amount": 999.99, "currency": "USD", "cardToken": "tok_declined_insufficient_funds"}` | **402** `{"status": "DECLINED", "reason": <texto>}` |

Matchers: `decimalType` (cualquier decimal), `stringMatcher("[A-Z]{3}")` (moneda), `stringType` (cualquier texto), `stringValue` (valor exacto).
Archivo del contrato: **`pacts/checkout-service-payment-provider.json`**.

### Cómo verifica el contrato el proveedor
```
1. PaymentClientPactTest (CONSUMIDOR)
   Pact levanta un servidor simulado según el contrato
   → el PaymentClient real le hace la petición
   → si coincide, se escribe pacts/checkout-service-payment-provider.json

2. PaymentProviderPactTest (PROVEEDOR)
   @SpringBootTest levanta la app real en un puerto aleatorio
   → @PactFolder("pacts") carga el contrato
   → para cada interacción ejecuta el @State correspondiente (prepara los datos)
   → reproduce el request contra PaymentController y compara status, headers y body
   → falla si el proveedor no cumple
```
- Surefire corre en **orden alfabético** (`runOrder=alphabetical`), así que el consumidor genera el contrato antes de que el proveedor lo verifique.
- En un equipo real, el contrato se publicaría en un **Pact Broker**, y el pipeline del proveedor lo descargaría y verificaría antes de cada despliegue (`can-i-deploy`).

**Demostración:** si en `PaymentController` se cambia `HttpStatus.PAYMENT_REQUIRED` por `HttpStatus.OK`, la verificación falla:
```
1.1) status: expected status of 402 but was 200
```

### WireMock: lo que el contrato no cubre
`PaymentClientWireMockTest` simula el proveedor para probar los fallos con el `PaymentClient` real:

| Caso | Simulación en WireMock | Comportamiento esperado del cliente |
|---|---|---|
| Aprobada | `okJson(...)` + `verify` del JSON enviado | `APPROVED` |
| Rechazada | status 402 | `DECLINED`, **sin** excepción |
| Campos extra | `"riskScore": 12` en la respuesta | se ignoran |
| 400, 401, 404, 500, 502, 503 | `withStatus(n)` | `PaymentGatewayException` con `statusCode = n` |
| Timeout | `withFixedDelay(2000)` con timeout de 500 ms | `PaymentGatewayException` en < 1,5 s |
| Conexión cortada | `Fault.CONNECTION_RESET_BY_PEER` | `PaymentGatewayException` |
| JSON inválido | `"{esto no es json"` | `PaymentGatewayException` |
| Cuerpo sin estado | `{}` | `PaymentGatewayException` |
| Solicitud nula | (ninguna) | `IllegalArgumentException`, 0 llamadas HTTP |

**Notas:**
- El cliente fuerza **HTTP/1.1**. El `HttpClient` de Java intenta pasar a HTTP/2 (h2c) y con WireMock eso producía errores `RST_STREAM`.
- Un **402 es un resultado de negocio** (pago rechazado), no un error técnico: el cliente devuelve `DECLINED` en vez de lanzar una excepción.

---

## 🤖 Declaración del uso de IA

**Herramienta:** Claude Code (aplicación de escritorio de Claude), modelo Claude Opus 5.5, de Anthropic.

**Para qué la utilicé:**
Usé la IA como asistente durante todo el taller. Le pedí que me explicara qué pedía cada ejercicio y me guiara en la configuración del entorno (Maven, `JAVA_HOME`, WSL y Docker Desktop). Con ella generé el proyecto Maven / Spring Boot, el código de producción y las pruebas de los ejercicios A, B y C. También la usé para ejecutar PIT y analizar los mutantes vivos (`INFORME_PIT.md`), para redactar este LEEME y para construir el dashboard web con Docker Compose. Cuando aparecieron errores, la usé para diagnosticarlos:
- pruebas JPA sin transacción, que se resolvieron con `@Transactional` en la clase base;
- errores `RST_STREAM` entre el `HttpClient` de Java y WireMock, que se resolvieron forzando HTTP/1.1;
- la JVM de pruebas tardaba 30 s en cerrarse por el ciclo de vida del contenedor de Postgres.

**Cómo verifiqué el resultado:**
- Ejecuté las pruebas en mi propia terminal de VS Code (`mvn test`, `mvn clean verify`) y comprobé que las 79 pasan y que PIT llega al 100 %.
- Revisé el informe HTML de PIT, el contrato Pact generado y el dashboard en `http://localhost:8080`, incluida una ejecución lanzada desde el botón que llama a Docker.
- Comprobé que la verificación del proveedor falla si se rompe el contrato (402 → 200).
- Comparé el proyecto, criterio por criterio, con la rúbrica de la tarea.

**Qué decidí por criterio propio:**
- Trabajar un ejercicio a la vez (A → B → C) y probar cada uno antes de pasar al siguiente, en lugar de generar todo de una vez.
- Instalar Maven en mi equipo en lugar de trabajar sin herramienta de build, y configurar las variables de entorno.
- Instalar WSL y Docker Desktop yo mismo para que las pruebas de Postgres con Testcontainers se ejecutaran de verdad y no quedaran omitidas. Cuando la instalación de WSL falló con error 403, la resolví con `wsl --install --web-download`.
- Revisar la entrega contra la rúbrica y pedir que se completara lo que faltaba: el análisis de mutantes vivos, la explicación de las diferencias H2 vs Postgres y el comando único.
- Ejecutar toda la entrega también dentro de Docker, agregar un dashboard para visualizar los resultados y publicar el proyecto en GitHub.
