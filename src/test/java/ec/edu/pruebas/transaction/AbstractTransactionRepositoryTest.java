package ec.edu.pruebas.transaction;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.jpa.test.autoconfigure.TestEntityManager;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

import static ec.edu.pruebas.transaction.TransactionStatus.APPROVED;
import static ec.edu.pruebas.transaction.TransactionStatus.DECLINED;
import static org.assertj.core.api.Assertions.assertThat;

/**
 * Pruebas del repositorio, comunes a todas las bases de datos.
 * Las subclases eligen la BD: H2 en memoria o Postgres con Testcontainers.
 *
 * Datos de prueba (enero 2026 y sus bordes):
 * <pre>
 *   2025-12-31 23:59:59   50.00  APPROVED   ← justo ANTES de enero
 *   2026-01-01 00:00:00  100.00  APPROVED   ← primer instante de enero
 *   2026-01-15 12:30:00  200.00  DECLINED
 *   2026-01-31 23:59:59  300.00  APPROVED   ← último segundo de enero
 *   2026-02-01 00:00:00  400.00  APPROVED   ← justo DESPUÉS de enero
 * </pre>
 *
 * <p><b>Nota:</b> {@code @Transactional} va aquí porque los métodos de prueba se declaran en esta
 * clase. Spring abre la transacción (y hace rollback al final de cada prueba) según la clase
 * que DECLARA el método, no la subclase que tiene {@code @DataJpaTest}.
 */
@Transactional
abstract class AbstractTransactionRepositoryTest {

    static final LocalDateTime DIC_31_FIN   = LocalDateTime.of(2025, 12, 31, 23, 59, 59);
    static final LocalDateTime ENE_01_INICIO = LocalDateTime.of(2026, 1, 1, 0, 0, 0);
    static final LocalDateTime ENE_15       = LocalDateTime.of(2026, 1, 15, 12, 30, 0);
    static final LocalDateTime ENE_31_FIN   = LocalDateTime.of(2026, 1, 31, 23, 59, 59);
    static final LocalDateTime FEB_01_INICIO = LocalDateTime.of(2026, 2, 1, 0, 0, 0);

    @Autowired
    TransactionRepository repository;

    @Autowired
    TestEntityManager em;

    @BeforeEach
    void cargarDatos() {
        em.persist(new Transaction(new BigDecimal("50.00"), DIC_31_FIN, APPROVED));
        em.persist(new Transaction(new BigDecimal("100.00"), ENE_01_INICIO, APPROVED));
        em.persist(new Transaction(new BigDecimal("200.00"), ENE_15, DECLINED));
        em.persist(new Transaction(new BigDecimal("300.00"), ENE_31_FIN, APPROVED));
        em.persist(new Transaction(new BigDecimal("400.00"), FEB_01_INICIO, APPROVED));
        // Forzamos el INSERT y vaciamos la caché para que las consultas vayan a la BD de verdad
        em.flush();
        em.clear();
    }

    /** Extrae los montos para comparar resultados de forma legible. */
    static List<BigDecimal> montos(List<Transaction> txs) {
        return txs.stream().map(Transaction::getAmount).toList();
    }

    static List<BigDecimal> bd(String... values) {
        return java.util.Arrays.stream(values).map(BigDecimal::new).toList();
    }

    // ------------------------------------------------------------------
    // ===== CRUD básico =====

    @Test
    void guardaYRecuperaUnaTransaccion() {
        Transaction saved = repository.save(
                new Transaction(new BigDecimal("123.45"), LocalDateTime.of(2026, 3, 10, 8, 0), APPROVED));
        em.flush();
        em.clear();

        Transaction found = repository.findById(saved.getId()).orElseThrow();

        assertThat(found.getId()).isNotNull();
        assertThat(found.getAmount()).isEqualByComparingTo("123.45");
        assertThat(found.getCreatedAt()).isEqualTo(LocalDateTime.of(2026, 3, 10, 8, 0));
        assertThat(found.getStatus()).isEqualTo(APPROVED);
    }

    @Test
    void cuentaTodasLasTransacciones() {
        assertThat(repository.count()).isEqualTo(5);
    }

    // ------------------------------------------------------------------
    // ===== Rango cerrado (Between) =====

    @Test
    void incluyeAmbosExtremos() {
        List<Transaction> result =
                repository.findByCreatedAtBetweenOrderByCreatedAtAsc(ENE_01_INICIO, ENE_31_FIN);

        assertThat(montos(result)).usingElementComparator(BigDecimal::compareTo)
                .containsExactlyElementsOf(bd("100.00", "200.00", "300.00"));
    }

    @Test
    void excluyeLoQueQuedaFueraPorUnSegundo() {
        List<Transaction> result =
                repository.findByCreatedAtBetweenOrderByCreatedAtAsc(ENE_01_INICIO, ENE_31_FIN);

        assertThat(result).extracting(Transaction::getCreatedAt)
                .doesNotContain(DIC_31_FIN, FEB_01_INICIO);
    }

    @Test
    void devuelveOrdenadoPorFecha() {
        List<Transaction> result =
                repository.findByCreatedAtBetweenOrderByCreatedAtAsc(DIC_31_FIN, FEB_01_INICIO);

        assertThat(result).extracting(Transaction::getCreatedAt)
                .containsExactly(DIC_31_FIN, ENE_01_INICIO, ENE_15, ENE_31_FIN, FEB_01_INICIO);
    }

    @Test
    void rangoDeUnSoloInstanteDevuelveEsaTransaccion() {
        List<Transaction> result = repository.findByCreatedAtBetweenOrderByCreatedAtAsc(ENE_15, ENE_15);

        assertThat(result).extracting(Transaction::getCreatedAt).containsExactly(ENE_15);
    }

    @Test
    void rangoSinDatosDevuelveListaVacia() {
        List<Transaction> result = repository.findByCreatedAtBetweenOrderByCreatedAtAsc(
                LocalDateTime.of(2027, 1, 1, 0, 0), LocalDateTime.of(2027, 12, 31, 23, 59));

        assertThat(result).isEmpty();
    }

    @Test
    void rangoInvertidoDevuelveListaVacia() {
        List<Transaction> result = repository.findByCreatedAtBetweenOrderByCreatedAtAsc(ENE_31_FIN, ENE_01_INICIO);

        assertThat(result).isEmpty();
    }

    @Test
    void filtraPorEstadoDentroDelRango() {
        List<Transaction> result = repository.findByStatusAndCreatedAtBetweenOrderByCreatedAtAsc(
                APPROVED, ENE_01_INICIO, ENE_31_FIN);

        assertThat(result).extracting(Transaction::getCreatedAt).containsExactly(ENE_01_INICIO, ENE_31_FIN);
        assertThat(result).allMatch(t -> t.getStatus() == APPROVED);
    }

    // ------------------------------------------------------------------
    // ===== Rango semiabierto [from, to) =====

    @Test
    void mesCompletoExcluyeElPrimerInstanteDelMesSiguiente() {
        List<Transaction> result = repository.findInRange(ENE_01_INICIO, FEB_01_INICIO);

        assertThat(result).extracting(Transaction::getCreatedAt)
                .containsExactly(ENE_01_INICIO, ENE_15, ENE_31_FIN);
    }

    @Test
    void unDiaCompletoIncluyeHastaElUltimoSegundo() {
        List<Transaction> result = repository.findByDay(LocalDate.of(2026, 1, 31));

        assertThat(result).extracting(Transaction::getCreatedAt).containsExactly(ENE_31_FIN);
    }

    @Test
    void unDiaCompletoIncluyeLaMedianoche() {
        List<Transaction> result = repository.findByDay(LocalDate.of(2026, 2, 1));

        assertThat(result).extracting(Transaction::getCreatedAt).containsExactly(FEB_01_INICIO);
    }

    @Test
    void diaSinTransaccionesDevuelveListaVacia() {
        assertThat(repository.findByDay(LocalDate.of(2026, 1, 10))).isEmpty();
    }

    // ------------------------------------------------------------------
    // ===== Agregados =====

    @Test
    void sumaLosMontosDelRango() {
        BigDecimal total = repository.sumAmountBetween(ENE_01_INICIO, ENE_31_FIN);

        assertThat(total).isEqualByComparingTo("600.00");
    }

    @Test
    void sumaDeRangoVacioEsCero() {
        BigDecimal total = repository.sumAmountBetween(
                LocalDateTime.of(2030, 1, 1, 0, 0), LocalDateTime.of(2030, 1, 2, 0, 0));

        assertThat(total).isEqualByComparingTo("0");
    }
}
