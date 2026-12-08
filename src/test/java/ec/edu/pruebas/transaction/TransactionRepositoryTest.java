package ec.edu.pruebas.transaction;

import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;

/**
 * Ejercicio B.1 – @DataJpaTest con H2 en memoria.
 * <p>
 * @DataJpaTest levanta SOLO la capa JPA (entidades + repositorios),
 * reemplaza la BD por H2 embebida y hace rollback después de cada prueba.
 * Todas las pruebas se heredan de {@link AbstractTransactionRepositoryTest}.
 */
@DataJpaTest
class TransactionRepositoryTest extends AbstractTransactionRepositoryTest {
}
