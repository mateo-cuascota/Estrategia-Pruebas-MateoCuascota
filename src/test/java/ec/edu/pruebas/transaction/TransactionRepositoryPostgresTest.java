package ec.edu.pruebas.transaction;

import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.boot.jdbc.test.autoconfigure.AutoConfigureTestDatabase;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.test.annotation.DirtiesContext;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

/**
 * Ejercicio B.3 – Las MISMAS pruebas, pero contra PostgreSQL real en Docker.
 * <ul>
 *   <li>{@code @AutoConfigureTestDatabase(replace = NONE)}: NO reemplazar la BD por H2.</li>
 *   <li>El contenedor es un {@code @Bean} con {@code @ServiceConnection}: Spring lo arranca,
 *       toma de él la URL, el usuario y la clave, y lo detiene al cerrar el contexto
 *       (después de cerrar Hibernate y el pool de conexiones, en el orden correcto).</li>
 *   <li>{@code @DirtiesContext}: cierra el contexto al terminar esta clase, en vez de
 *       dejarlo en caché hasta el final de toda la ejecución.</li>
 *   <li>{@code disabledWithoutDocker = true}: si Docker no está disponible, la clase se
 *       marca como SKIPPED en vez de fallar.</li>
 * </ul>
 */
@DataJpaTest(properties = "spring.jpa.hibernate.ddl-auto=create-drop")
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Import(TransactionRepositoryPostgresTest.PostgresContainerConfig.class)
@DirtiesContext
@Testcontainers(disabledWithoutDocker = true)
class TransactionRepositoryPostgresTest extends AbstractTransactionRepositoryTest {

    @TestConfiguration(proxyBeanMethods = false)
    static class PostgresContainerConfig {

        @Bean
        @ServiceConnection
        PostgreSQLContainer postgres() {
            return new PostgreSQLContainer("postgres:16-alpine");
        }
    }
}
