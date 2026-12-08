package ec.edu.pruebas.commission;

import java.math.BigDecimal;
import java.util.List;

/**
 * Tramos por defecto:
 * <pre>
 *   0,00      – 1 000,00   → 1 %
 *   1 000,01  – 10 000,00  → 2 %
 *   > 10 000,00            → 3 %
 * </pre>
 */
public class DefaultTierProvider implements TierProvider {

    private static final List<CommissionTier> TIERS = List.of(
            new CommissionTier(new BigDecimal("1000.00"), new BigDecimal("0.01")),
            new CommissionTier(new BigDecimal("10000.00"), new BigDecimal("0.02")),
            new CommissionTier(null, new BigDecimal("0.03")));

    @Override
    public List<CommissionTier> getTiers() {
        return TIERS;
    }
}
