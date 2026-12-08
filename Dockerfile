# Ejecuta TODA la entrega (pruebas A, B, C + PIT) dentro de un contenedor.
# No requiere Java ni Maven instalados, solo Docker.
#
#   docker build -t estrategia-pruebas .
#   docker run --rm -v /var/run/docker.sock:/var/run/docker.sock \
#       -e TESTCONTAINERS_HOST_OVERRIDE=host.docker.internal estrategia-pruebas
#
# El socket de Docker se comparte para que Testcontainers pueda levantar Postgres
# como contenedor "hermano"; TESTCONTAINERS_HOST_OVERRIDE indica cómo llegar a él.

FROM maven:3.9-eclipse-temurin-21

WORKDIR /app

# 1) Descargar dependencias primero (capa en caché mientras el pom.xml no cambie)
COPY pom.xml .
RUN mvn -B -q dependency:go-offline || true

# 2) Código, pruebas y contrato Pact
COPY src ./src
COPY pacts ./pacts

# 3) Un solo comando: todas las pruebas + PIT
CMD ["mvn", "-B", "clean", "verify"]
