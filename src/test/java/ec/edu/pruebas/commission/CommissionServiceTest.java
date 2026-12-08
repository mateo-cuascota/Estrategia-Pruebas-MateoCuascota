package ec.edu.pruebas.commission;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/**
 * Pruebas unitarias de {@link CommissionService}.
 * El {@link TierProvider} se reemplaza por un mock de Mockito.
 * Cada prueba sigue la estructura Preparar → Ejecutar → Verificar.
 */
@ExtendWith(MockitoExtension.class)
class CommissionServiceTest {

    /** Tramos de prueba: ≤1000 → 1 %, ≤10000 → 2 %, resto → 3 %. */
    private static final List<CommissionTier> TIERS = List.of(
            new CommissionTier(new BigDecimal("1000.00"), new BigDecimal("0.01")),
            new CommissionTier(new BigDecimal("10000.00"), new BigDecimal("0.02")),
            new CommissionTier(null, new BigDecimal("0.03")));

    @Mock
    private TierProvider tierProvider;

    private CommissionService service;

    @BeforeEach
    void setUp() {
        service = new CommissionService(tierProvider);
    }

    private void givenDefaultTiers() {
        when(tierProvider.getTiers()).thenReturn(TIERS);
    }

    // ------------------------------------------------------------------
    @Nested
    @DisplayName("Límites entre tramos")
    class Limites {

        @ParameterizedTest(name = "monto {0} → comisión {1}")
        @CsvSource({
                // primer tramo (1 %)
                "0,          0.00",
                "0.01,       0.00",
                "999.99,     10.00",   // uno ANTES del límite
                "1000.00,    10.00",   // EN el límite (inclusivo) del tramo 1
                // segundo tramo (2 %)
                "1000.01,    20.00",   // uno DESPUÉS del límite: primer centavo del tramo 2
                "9999.99,    200.00",  // uno ANTES del límite
                "10000.00,   200.00",  // EN el límite (inclusivo) del tramo 2
                // tercer tramo (3 %)
                "10000.01,   300.00",  // uno DESPUÉS del límite: primer centavo del tramo 3
                "50000.00,   1500.00"
        })
        void calculaSegunElTramo(String amount, String expected) {
            // Preparar
            givenDefaultTiers();

            // Ejecutar
            BigDecimal result = service.calculate(new BigDecimal(amount));

            // Verificar
            assertThat(result).isEqualTo(new BigDecimal(expected));
        }
    }

    // ------------------------------------------------------------------
    @Nested
    @DisplayName("Redondeo HALF_UP a 2 decimales")
    class Redondeo {

        @ParameterizedTest(name = "monto {0} → exacto {2} → redondeado {1}")
        @CsvSource({
                "0.50,     0.01,   0.005",    // la mitad sube (HALF_EVEN/HALF_DOWN darían 0.00)
                "1.50,     0.02,   0.015",
                "0.49,     0.00,   0.0049",   // por debajo de la mitad baja
                "1000.25,  20.01,  20.005",   // la mitad sube en el tramo 2
                "333.35,   3.33,   3.3335",
                "1234.56,  24.69,  24.6912"
        })
        void redondeaHalfUp(String amount, String expected, String exact) {
            // Preparar
            givenDefaultTiers();

            // Ejecutar
            BigDecimal result = service.calculate(new BigDecimal(amount));

            // Verificar
            assertThat(result).isEqualTo(new BigDecimal(expected));
        }

        @Test
        void siempreDevuelveDosDecimales() {
            // Preparar
            givenDefaultTiers();
            BigDecimal montoSinDecimales = new BigDecimal("100"); // escala 0

            // Ejecutar
            BigDecimal result = service.calculate(montoSinDecimales);

            // Verificar
            assertThat(result.scale()).isEqualTo(2);
            assertThat(result).isEqualTo(new BigDecimal("1.00"));
        }
    }

    // ------------------------------------------------------------------
    @Nested
    @DisplayName("Validaciones")
    class Validaciones {

        @Test
        void montoNuloLanzaExcepcion() {
            // Preparar: no hace falta stub, el servicio debe fallar antes de consultar tramos

            // Ejecutar + Verificar
            assertThatThrownBy(() -> service.calculate(null))
                    .isInstanceOf(IllegalArgumentException.class)
                    .hasMessageContaining("nulo");
            verifyNoInteractions(tierProvider);
        }

        @Test
        void montoNegativoLanzaExcepcion() {
            // Preparar
            BigDecimal negativo = new BigDecimal("-0.01");

            // Ejecutar + Verificar
            assertThatThrownBy(() -> service.calculate(negativo))
                    .isInstanceOf(IllegalArgumentException.class)
                    .hasMessageContaining("negativo");
            verifyNoInteractions(tierProvider);
        }

        @Test
        void constructorSinProviderLanzaExcepcion() {
            // Ejecutar + Verificar
            assertThatThrownBy(() -> new CommissionService(null))
                    .isInstanceOf(IllegalArgumentException.class);
        }

        @Test
        void sinTramosConfiguradosLanzaExcepcion() {
            // Preparar
            when(tierProvider.getTiers()).thenReturn(List.of());

            // Ejecutar + Verificar
            assertThatThrownBy(() -> service.calculate(BigDecimal.TEN))
                    .isInstanceOf(IllegalStateException.class)
                    .hasMessageContaining("No hay tramos");
        }

        @Test
        void tramosNulosLanzaExcepcion() {
            // Preparar
            when(tierProvider.getTiers()).thenReturn(null);

            // Ejecutar + Verificar
            assertThatThrownBy(() -> service.calculate(BigDecimal.TEN))
                    .isInstanceOf(IllegalStateException.class)
                    .hasMessageContaining("No hay tramos");
        }

        @Test
        void ningunTramoCubreElMontoLanzaExcepcion() {
            // Preparar: un único tramo acotado en 100.00
            when(tierProvider.getTiers()).thenReturn(List.of(
                    new CommissionTier(new BigDecimal("100.00"), new BigDecimal("0.01"))));

            // Ejecutar + Verificar
            assertThatThrownBy(() -> service.calculate(new BigDecimal("100.01")))
                    .isInstanceOf(IllegalStateException.class)
                    .hasMessageContaining("100.01");
        }
    }

    // ------------------------------------------------------------------
    @Nested
    @DisplayName("Interacción con el TierProvider (Mockito)")
    class Interaccion {

        @Test
        void consultaLosTramosUnaSolaVezPorCalculo() {
            // Preparar
            givenDefaultTiers();

            // Ejecutar
            service.calculate(new BigDecimal("500"));

            // Verificar
            verify(tierProvider, times(1)).getTiers();
        }

        @Test
        void usaLosTramosQueDevuelveElProvider() {
            // Preparar: el provider devuelve una tasa distinta (10 %)
            when(tierProvider.getTiers()).thenReturn(List.of(
                    new CommissionTier(null, new BigDecimal("0.10"))));

            // Ejecutar
            BigDecimal result = service.calculate(new BigDecimal("50.00"));

            // Verificar
            assertThat(result).isEqualTo(new BigDecimal("5.00"));
        }
    }
}
