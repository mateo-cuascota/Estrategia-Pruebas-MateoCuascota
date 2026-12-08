package ec.edu.pruebas.commission;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;

/**
 * Calcula la comisión de una venta según el tramo en el que cae el monto.
 * El resultado siempre tiene 2 decimales, redondeado con HALF_UP.
 */
public class CommissionService {

    static final int SCALE = 2;
    static final RoundingMode ROUNDING = RoundingMode.HALF_UP;

    private final TierProvider tierProvider;

    public CommissionService(TierProvider tierProvider) {
        if (tierProvider == null) {
            throw new IllegalArgumentException("tierProvider es obligatorio");
        }
        this.tierProvider = tierProvider;
    }

    public BigDecimal calculate(BigDecimal amount) {
        if (amount == null) {
            throw new IllegalArgumentException("El monto no puede ser nulo");
        }
        if (amount.signum() < 0) {
            throw new IllegalArgumentException("El monto no puede ser negativo: " + amount);
        }

        List<CommissionTier> tiers = tierProvider.getTiers();
        if (tiers == null || tiers.isEmpty()) {
            throw new IllegalStateException("No hay tramos de comisión configurados");
        }

        CommissionTier tier = tiers.stream()
                .filter(t -> t.covers(amount))
                .findFirst()
                .orElseThrow(() -> new IllegalStateException("Ningún tramo cubre el monto " + amount));

        return amount.multiply(tier.rate()).setScale(SCALE, ROUNDING);
    }
}
