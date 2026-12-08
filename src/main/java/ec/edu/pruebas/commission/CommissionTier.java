package ec.edu.pruebas.commission;

import java.math.BigDecimal;

/**
 * Tramo de comisión.
 *
 * @param upperLimit límite superior INCLUSIVO del tramo; {@code null} significa "sin límite"
 * @param rate       tasa como fracción decimal (0.02 = 2 %)
 */
public record CommissionTier(BigDecimal upperLimit, BigDecimal rate) {

    public CommissionTier {
        if (rate == null || rate.signum() < 0) {
            throw new IllegalArgumentException("La tasa no puede ser nula ni negativa");
        }
    }

    /** Indica si el monto pertenece a este tramo (monto <= límite superior). */
    public boolean covers(BigDecimal amount) {
        return upperLimit == null || amount.compareTo(upperLimit) <= 0;
    }
}
