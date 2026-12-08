package ec.edu.pruebas.payment;

import au.com.dius.pact.provider.junit5.HttpTestTarget;
import au.com.dius.pact.provider.junit5.PactVerificationContext;
import au.com.dius.pact.provider.junit5.PactVerificationInvocationContextProvider;
import au.com.dius.pact.provider.junitsupport.Provider;
import au.com.dius.pact.provider.junitsupport.State;
import au.com.dius.pact.provider.junitsupport.loader.PactFolder;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.TestTemplate;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;

/**
 * Ejercicio C – VERIFICACIÓN del contrato del lado PROVEEDOR.
 * <p>
 * Levanta la aplicación real (PaymentController) en un puerto aleatorio, lee el contrato
 * de la carpeta {@code pacts/} y reproduce cada interacción contra la API real.
 * Si el proveedor cambia su respuesta (renombra un campo, cambia un código HTTP…),
 * esta prueba falla ANTES de llegar a producción.
 * <p>
 * Se genera una prueba por cada interacción del contrato.
 */
@Provider(PaymentClientPactTest.PROVIDER)
@PactFolder("pacts")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class PaymentProviderPactTest {

    @LocalServerPort
    int port;

    @BeforeEach
    void apuntarAlServidor(PactVerificationContext context) {
        context.setTarget(new HttpTestTarget("localhost", port));
    }

    @TestTemplate
    @ExtendWith(PactVerificationInvocationContextProvider.class)
    void verificaCadaInteraccionDelContrato(PactVerificationContext context) {
        context.verifyInteraction();
    }

    // Provider states: preparan los datos que cada interacción necesita.
    // Aquí el resultado depende solo del token de la tarjeta, así que no hay nada que cargar.

    @State(PaymentClientPactTest.ESTADO_CON_FONDOS)
    void tarjetaConFondos() {
        // p. ej. insertar en la BD una tarjeta con saldo
    }

    @State(PaymentClientPactTest.ESTADO_SIN_FONDOS)
    void tarjetaSinFondos() {
        // p. ej. insertar en la BD una tarjeta sin saldo
    }
}
