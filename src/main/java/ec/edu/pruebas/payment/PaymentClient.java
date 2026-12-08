package ec.edu.pruebas.payment;

import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.net.http.HttpClient;
import java.time.Duration;

/**
 * CONSUMIDOR: cliente HTTP del servicio de pagos.
 * <pre>
 *   200 → AuthorizeResponse APPROVED
 *   402 → AuthorizeResponse DECLINED (rechazo de negocio, no es excepción)
 *   otro código, timeout, conexión caída o JSON inválido → PaymentGatewayException
 * </pre>
 */
public class PaymentClient {

    static final String AUTHORIZE_PATH = "/payments/authorize";

    private final RestClient restClient;

    public PaymentClient(String baseUrl, Duration timeout) {
        HttpClient httpClient = HttpClient.newBuilder()
                .version(HttpClient.Version.HTTP_1_1)   // sin intentar el upgrade a HTTP/2 (h2c)
                .connectTimeout(timeout)
                .build();
        JdkClientHttpRequestFactory requestFactory = new JdkClientHttpRequestFactory(httpClient);
        requestFactory.setReadTimeout(timeout);

        this.restClient = RestClient.builder()
                .baseUrl(baseUrl)
                .requestFactory(requestFactory)
                .build();
    }

    public AuthorizeResponse authorize(AuthorizeRequest request) {
        if (request == null) {
            throw new IllegalArgumentException("La solicitud de autorización es obligatoria");
        }
        try {
            return restClient.post()
                    .uri(AUTHORIZE_PATH)
                    .contentType(MediaType.APPLICATION_JSON)
                    .accept(MediaType.APPLICATION_JSON)
                    .body(request)
                    .exchange((req, response) -> {
                        int status = response.getStatusCode().value();
                        if (status == 200 || status == 402) {
                            AuthorizeResponse body = response.bodyTo(AuthorizeResponse.class);
                            if (body == null || body.status() == null) {
                                throw new PaymentGatewayException("Respuesta vacía o incompleta del proveedor", status);
                            }
                            return body;
                        }
                        throw new PaymentGatewayException("El proveedor de pagos respondió HTTP " + status, status);
                    });
        } catch (RestClientException e) {
            // timeout, conexión rechazada/cortada o cuerpo que no se puede leer
            throw new PaymentGatewayException("Sin respuesta válida del proveedor de pagos: " + e.getMessage(), e);
        }
    }
}
