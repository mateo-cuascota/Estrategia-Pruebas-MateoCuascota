package ec.edu.pruebas.commission;

import org.junit.jupiter.api.Test;

import java.math.BigDecimal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class CommissionTierTest {

    private final CommissionTier tier =
            new CommissionTier(new BigDecimal("1000.00"), new BigDecimal("0.01"));

    @Test
    void cubreMontosHastaElLimiteInclusive() {
        // Preparar: tramo con límite 1000.00 (campo "tier")

        // Ejecutar + Verificar
        assertThat(tier.covers(new BigDecimal("999.99"))).isTrue();   // uno antes
        assertThat(tier.covers(new BigDecimal("1000.00"))).isTrue();  // en el límite
        assertThat(tier.covers(new BigDecimal("1000"))).isTrue();     // distinta escala, mismo valor
        assertThat(tier.covers(new BigDecimal("1000.01"))).isFalse(); // uno después
    }

    @Test
    void tramoSinLimiteCubreCualquierMonto() {
        // Preparar
        CommissionTier open = new CommissionTier(null, new BigDecimal("0.03"));

        // Ejecutar
        boolean cubre = open.covers(new BigDecimal("999999999.99"));

        // Verificar
        assertThat(cubre).isTrue();
    }

    @Test
    void tasaCeroEsValida() {
        // Ejecutar
        CommissionTier zero = new CommissionTier(null, BigDecimal.ZERO);

        // Verificar
        assertThat(zero.rate()).isEqualByComparingTo("0");
    }

    @Test
    void tasaNulaLanzaExcepcion() {
        // Ejecutar + Verificar
        assertThatThrownBy(() -> new CommissionTier(null, null))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void tasaNegativaLanzaExcepcion() {
        // Ejecutar + Verificar
        assertThatThrownBy(() -> new CommissionTier(null, new BigDecimal("-0.01")))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
