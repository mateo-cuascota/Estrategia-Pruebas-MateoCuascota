package ec.edu.pruebas.commission;

import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class DefaultTierProviderTest {

    private final DefaultTierProvider provider = new DefaultTierProvider();

    @Test
    void defineTresTramosOrdenados() {
        // Ejecutar
        List<CommissionTier> tiers = provider.getTiers();

        // Verificar
        assertThat(tiers).containsExactly(
                new CommissionTier(new BigDecimal("1000.00"), new BigDecimal("0.01")),
                new CommissionTier(new BigDecimal("10000.00"), new BigDecimal("0.02")),
                new CommissionTier(null, new BigDecimal("0.03")));
    }

    @Test
    void funcionaConElServicioReal() {
        // Preparar: servicio con el provider real (sin mocks)
        CommissionService service = new CommissionService(provider);

        // Ejecutar + Verificar
        assertThat(service.calculate(new BigDecimal("1000.00"))).isEqualTo(new BigDecimal("10.00"));
        assertThat(service.calculate(new BigDecimal("1000.01"))).isEqualTo(new BigDecimal("20.00"));
        assertThat(service.calculate(new BigDecimal("10000.01"))).isEqualTo(new BigDecimal("300.00"));
    }
}
