# Estrategia de Pruebas – Mateo Cuascota

📄 **La documentación completa está en [LEEME.md](LEEME.md).**
📄 **Análisis de mutation testing: [INFORME_PIT.md](INFORME_PIT.md).**

```bash
mvn clean verify
```
Ejecuta las 79 pruebas (A: unitarias + Mockito, B: JPA con H2 y Postgres/Testcontainers, C: Pact + WireMock) y PIT.
📊 **Dashboard visual:** `docker compose up --build` → http://localhost:8080

Requiere JDK 21, Maven 3.9 o superior y Docker Desktop abierto, o solo Docker (ver *"Ejecutar todo dentro de Docker"* en el LEEME).
