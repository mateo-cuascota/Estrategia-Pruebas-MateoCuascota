package ec.edu.pruebas.payment;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

/**
 * PROVEEDOR: API de pagos simplificada.
 * Sirve para VERIFICAR que el proveedor cumple el contrato Pact definido por el consumidor.
 * <pre>
 *   monto ≤ 0 o sin token            → 400
 *   token que empieza con "tok_declined" → 402 DECLINED / INSUFFICIENT_FUNDS
 *   cualquier otro token             → 200 APPROVED + authorizationId
 * </pre>
 */
@RestController
@RequestMapping("/payments")
public class PaymentController {

    static final String DECLINED_TOKEN_PREFIX = "tok_declined";

    @PostMapping("/authorize")
    public ResponseEntity<AuthorizeResponse> authorize(@RequestBody AuthorizeRequest request) {
        if (request.amount() == null || request.amount().signum() <= 0
                || request.cardToken() == null || request.cardToken().isBlank()) {
            return ResponseEntity.badRequest().build();
        }
        if (request.cardToken().startsWith(DECLINED_TOKEN_PREFIX)) {
            return ResponseEntity.status(HttpStatus.PAYMENT_REQUIRED)
                    .body(AuthorizeResponse.declined("INSUFFICIENT_FUNDS"));
        }
        return ResponseEntity.ok(AuthorizeResponse.approved("AUTH-" + UUID.randomUUID()));
    }
}
