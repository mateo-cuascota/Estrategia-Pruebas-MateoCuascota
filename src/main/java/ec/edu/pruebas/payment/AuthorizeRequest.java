package ec.edu.pruebas.payment;

import java.math.BigDecimal;

/**
 * Cuerpo de POST /payments/authorize.
 *
 * @param amount    monto a autorizar
 * @param currency  código ISO 4217 (USD, EUR…)
 * @param cardToken token de la tarjeta (nunca el número real)
 */
public record AuthorizeRequest(BigDecimal amount, String currency, String cardToken) {
}
