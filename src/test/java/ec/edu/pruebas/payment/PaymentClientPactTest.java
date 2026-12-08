package ec.edu.pruebas.payment;

import au.com.dius.pact.consumer.MockServer;
import au.com.dius.pact.consumer.dsl.PactDslJsonBody;
import au.com.dius.pact.consumer.dsl.PactDslWithProvider;
import au.com.dius.pact.consumer.junit5.PactConsumerTestExt;
import au.com.dius.pact.consumer.junit5.PactTestFor;
import au.com.dius.pact.core.model.PactSpecVersion;
import au.com.dius.pact.core.model.RequestResponsePact;
import au.com.dius.pact.core.model.annotations.Pact;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

import java.math.BigDecimal;
import java.time.Duration;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Ejercicio C – CONTRATO Pact del lado CONSUMIDOR para POST /payments/authorize.
 * <p>
 * Cada método @Pact define una interacción (request esperado → response prometido).
 * Pact levanta un servidor simulado que responde según el contrato; el PaymentClient real
 * le hace la petición. Si todo cuadra, Pact escribe el contrato en:
 * <pre>  pacts/checkout-service-payment-provider.json</pre>
 * Ese archivo es el que luego verifica el proveedor (PaymentProviderPactTest).
 */
@ExtendWith(PactConsumerTestExt.class)
@PactTestFor(providerName = PaymentClientPactTest.PROVIDER, pactVersion = PactSpecVersion.V3)
class PaymentClientPactTest {

    static final String CONSUMER = "checkout-service";
    static final String PROVIDER = "payment-provider";

    static final String ESTADO_CON_FONDOS = "la tarjeta tiene fondos suficientes";
    static final String ESTADO_SIN_FONDOS = "la tarjeta no tiene fondos";

    // ------------------------------------------------------------------
    // Interacción 1: autorización APROBADA (200)
    // ------------------------------------------------------------------
    @Pact(consumer = CONSUMER)
    RequestResponsePact autorizacionAprobada(PactDslWithProvider builder) {
        return builder
                .given(ESTADO_CON_FONDOS)
                .uponReceiving("una solicitud de autorización con tarjeta válida")
                    .path("/payments/authorize")
                    .method("POST")
                    .matchHeader("Content-Type", "application/json.*", "application/json")
                    .body(new PactDslJsonBody()
                            .decimalType("amount", new BigDecimal("150.75"))
                            .stringMatcher("currency", "[A-Z]{3}", "USD")
                            .stringType("cardToken", "tok_visa_ok"))
                .willRespondWith()
                    .status(200)
                    .matchHeader("Content-Type", "application/json.*", "application/json")
                    .body(new PactDslJsonBody()
                            .stringType("authorizationId", "AUTH-123")   // cualquier texto
                            .stringValue("status", "APPROVED"))          // exactamente APPROVED
                .toPact();
    }

    @Test
    @PactTestFor(pactMethod = "autorizacionAprobada")
    void clienteInterpretaLaAprobacion(MockServer mockServer) {
        PaymentClient client = new PaymentClient(mockServer.getUrl(), Duration.ofSeconds(5));

        AuthorizeResponse response = client.authorize(
                new AuthorizeRequest(new BigDecimal("150.75"), "USD", "tok_visa_ok"));

        assertThat(response.status()).isEqualTo(AuthorizationStatus.APPROVED);
        assertThat(response.authorizationId()).isEqualTo("AUTH-123");
    }

    // ------------------------------------------------------------------
    // Interacción 2: autorización RECHAZADA (402)
    // ------------------------------------------------------------------
    @Pact(consumer = CONSUMER)
    RequestResponsePact autorizacionRechazada(PactDslWithProvider builder) {
        return builder
                .given(ESTADO_SIN_FONDOS)
                .uponReceiving("una solicitud de autorización con tarjeta sin fondos")
                    .path("/payments/authorize")
                    .method("POST")
                    .matchHeader("Content-Type", "application/json.*", "application/json")
                    .body(new PactDslJsonBody()
                            .decimalType("amount", new BigDecimal("999.99"))
                            .stringMatcher("currency", "[A-Z]{3}", "USD")
                            .stringValue("cardToken", "tok_declined_insufficient_funds"))
                .willRespondWith()
                    .status(402)
                    .matchHeader("Content-Type", "application/json.*", "application/json")
                    .body(new PactDslJsonBody()
                            .stringValue("status", "DECLINED")
                            .stringType("reason", "INSUFFICIENT_FUNDS"))
                .toPact();
    }

    @Test
    @PactTestFor(pactMethod = "autorizacionRechazada")
    void clienteInterpretaElRechazo(MockServer mockServer) {
        PaymentClient client = new PaymentClient(mockServer.getUrl(), Duration.ofSeconds(5));

        AuthorizeResponse response = client.authorize(
                new AuthorizeRequest(new BigDecimal("999.99"), "USD", "tok_declined_insufficient_funds"));

        assertThat(response.status()).isEqualTo(AuthorizationStatus.DECLINED);
        assertThat(response.reason()).isEqualTo("INSUFFICIENT_FUNDS");
        assertThat(response.authorizationId()).isNull();
    }
}
