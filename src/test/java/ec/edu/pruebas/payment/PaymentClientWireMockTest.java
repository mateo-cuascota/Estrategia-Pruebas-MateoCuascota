package ec.edu.pruebas.payment;

import com.github.tomakehurst.wiremock.http.Fault;
import com.github.tomakehurst.wiremock.junit5.WireMockExtension;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.RegisterExtension;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import java.math.BigDecimal;
import java.time.Duration;

import static com.github.tomakehurst.wiremock.client.WireMock.aResponse;
import static com.github.tomakehurst.wiremock.client.WireMock.anyRequestedFor;
import static com.github.tomakehurst.wiremock.client.WireMock.anyUrl;
import static com.github.tomakehurst.wiremock.client.WireMock.equalTo;
import static com.github.tomakehurst.wiremock.client.WireMock.equalToJson;
import static com.github.tomakehurst.wiremock.client.WireMock.okJson;
import static com.github.tomakehurst.wiremock.client.WireMock.post;
import static com.github.tomakehurst.wiremock.client.WireMock.postRequestedFor;
import static com.github.tomakehurst.wiremock.client.WireMock.urlEqualTo;
import static com.github.tomakehurst.wiremock.core.WireMockConfiguration.wireMockConfig;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Ejercicio C – WireMock: simula el proveedor para probar lo que el contrato NO cubre:
 * errores 5xx, timeouts, conexiones cortadas y respuestas corruptas.
 */
class PaymentClientWireMockTest {

    private static final String PATH = "/payments/authorize";
    private static final Duration TIMEOUT = Duration.ofMillis(500);

    @RegisterExtension
    static WireMockExtension wm = WireMockExtension.newInstance()
            .options(wireMockConfig().dynamicPort())
            .build();

    private PaymentClient client;
    private final AuthorizeRequest request =
            new AuthorizeRequest(new BigDecimal("150.75"), "USD", "tok_visa_ok");

    @BeforeEach
    void setUp() {
        client = new PaymentClient(wm.baseUrl(), TIMEOUT);
    }

    // ------------------------------------------------------------------ casos felices

    @Test
    void aprobada200DevuelveApprovedYEnviaElJsonCorrecto() {
        wm.stubFor(post(urlEqualTo(PATH))
                .willReturn(okJson("""
                        {"authorizationId": "AUTH-999", "status": "APPROVED"}
                        """)));

        AuthorizeResponse response = client.authorize(request);

        assertThat(response.status()).isEqualTo(AuthorizationStatus.APPROVED);
        assertThat(response.authorizationId()).isEqualTo("AUTH-999");
        wm.verify(1, postRequestedFor(urlEqualTo(PATH))
                .withHeader("Content-Type", equalTo("application/json"))
                .withRequestBody(equalToJson("""
                        {"amount": 150.75, "currency": "USD", "cardToken": "tok_visa_ok"}
                        """)));
    }

    @Test
    void rechazada402DevuelveDeclinedSinLanzarExcepcion() {
        wm.stubFor(post(urlEqualTo(PATH))
                .willReturn(aResponse().withStatus(402)
                        .withHeader("Content-Type", "application/json")
                        .withBody("""
                                {"status": "DECLINED", "reason": "INSUFFICIENT_FUNDS"}
                                """)));

        AuthorizeResponse response = client.authorize(request);

        assertThat(response.status()).isEqualTo(AuthorizationStatus.DECLINED);
        assertThat(response.reason()).isEqualTo("INSUFFICIENT_FUNDS");
    }

    @Test
    void ignoraCamposExtraQueAgregueElProveedor() {
        wm.stubFor(post(urlEqualTo(PATH))
                .willReturn(okJson("""
                        {"authorizationId": "AUTH-1", "status": "APPROVED", "riskScore": 12}
                        """)));

        assertThat(client.authorize(request).status()).isEqualTo(AuthorizationStatus.APPROVED);
    }

    // ------------------------------------------------------------------ errores HTTP

    @ParameterizedTest(name = "HTTP {0} → PaymentGatewayException")
    @ValueSource(ints = {400, 401, 404, 500, 502, 503})
    void codigosInesperadosLanzanPaymentGatewayException(int status) {
        wm.stubFor(post(urlEqualTo(PATH)).willReturn(aResponse().withStatus(status)));

        assertThatThrownBy(() -> client.authorize(request))
                .isInstanceOf(PaymentGatewayException.class)
                .hasMessageContaining(String.valueOf(status))
                .extracting(e -> ((PaymentGatewayException) e).getStatusCode())
                .isEqualTo(status);
    }

    // ------------------------------------------------------------------ fallos de red

    @Test
    void timeoutLanzaPaymentGatewayException() {
        wm.stubFor(post(urlEqualTo(PATH))
                .willReturn(okJson("{\"authorizationId\":\"A\",\"status\":\"APPROVED\"}")
                        .withFixedDelay(2_000)));   // 2 s > timeout de 500 ms

        long inicio = System.nanoTime();
        assertThatThrownBy(() -> client.authorize(request))
                .isInstanceOf(PaymentGatewayException.class)
                .hasMessageContaining("Sin respuesta")
                .extracting(e -> ((PaymentGatewayException) e).getStatusCode())
                .isEqualTo(-1);
        long ms = Duration.ofNanos(System.nanoTime() - inicio).toMillis();

        assertThat(ms).as("debe cortar cerca del timeout, sin esperar los 2 s").isLessThan(1_500);
    }

    @Test
    void conexionCortadaLanzaPaymentGatewayException() {
        wm.stubFor(post(urlEqualTo(PATH))
                .willReturn(aResponse().withFault(Fault.CONNECTION_RESET_BY_PEER)));

        assertThatThrownBy(() -> client.authorize(request))
                .isInstanceOf(PaymentGatewayException.class)
                .hasMessageContaining("Sin respuesta");
    }

    // ------------------------------------------------------------------ respuestas corruptas

    @Test
    void jsonInvalidoLanzaPaymentGatewayException() {
        wm.stubFor(post(urlEqualTo(PATH))
                .willReturn(aResponse().withStatus(200)
                        .withHeader("Content-Type", "application/json")
                        .withBody("{esto no es json")));

        assertThatThrownBy(() -> client.authorize(request))
                .isInstanceOf(PaymentGatewayException.class);
    }

    @Test
    void cuerpoSinEstadoLanzaPaymentGatewayException() {
        wm.stubFor(post(urlEqualTo(PATH)).willReturn(okJson("{}")));

        assertThatThrownBy(() -> client.authorize(request))
                .isInstanceOf(PaymentGatewayException.class)
                .hasMessageContaining("incompleta");
    }

    // ------------------------------------------------------------------ validación local

    @Test
    void solicitudNulaNoLlamaAlProveedor() {
        assertThatThrownBy(() -> client.authorize(null))
                .isInstanceOf(IllegalArgumentException.class);

        wm.verify(0, anyRequestedFor(anyUrl()));
    }
}
