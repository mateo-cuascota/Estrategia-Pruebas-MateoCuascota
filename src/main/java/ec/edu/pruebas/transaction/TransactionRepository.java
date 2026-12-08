package ec.edu.pruebas.transaction;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

public interface TransactionRepository extends JpaRepository<Transaction, Long> {

    /**
     * Rango CERRADO: from <= createdAt <= to (Between incluye ambos extremos).
     */
    List<Transaction> findByCreatedAtBetweenOrderByCreatedAtAsc(LocalDateTime from, LocalDateTime to);

    /**
     * Rango cerrado filtrando además por estado.
     */
    List<Transaction> findByStatusAndCreatedAtBetweenOrderByCreatedAtAsc(
            TransactionStatus status, LocalDateTime from, LocalDateTime to);

    /**
     * Rango SEMIABIERTO: from <= createdAt < to.
     * Es la forma correcta de pedir "un día" o "un mes" completo
     * sin depender de 23:59:59.999...
     */
    @Query("""
            select t from Transaction t
            where t.createdAt >= :from and t.createdAt < :to
            order by t.createdAt asc
            """)
    List<Transaction> findInRange(@Param("from") LocalDateTime from, @Param("to") LocalDateTime to);

    /**
     * Suma de montos en un rango cerrado; devuelve 0 si no hay transacciones.
     */
    @Query("""
            select coalesce(sum(t.amount), 0) from Transaction t
            where t.createdAt between :from and :to
            """)
    BigDecimal sumAmountBetween(@Param("from") LocalDateTime from, @Param("to") LocalDateTime to);

    /**
     * Todas las transacciones de un día calendario.
     */
    default List<Transaction> findByDay(LocalDate day) {
        return findInRange(day.atStartOfDay(), day.plusDays(1).atStartOfDay());
    }
}
