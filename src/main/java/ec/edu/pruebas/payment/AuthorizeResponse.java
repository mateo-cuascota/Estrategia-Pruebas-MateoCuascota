package ec.edu.pruebas.payment;

/**
 * Respuesta de POST /payments/authorize.
 * <ul>
 *   <li>200 → {@code authorizationId} + {@code APPROVED}</li>
 *   <li>402 → {@code DECLINED} + {@code reason}</li>
 * </ul>
 */
public record AuthorizeResponse(String authorizationId, AuthorizationStatus status, String reason) {

    public static AuthorizeResponse approved(String authorizationId) {
        return new AuthorizeResponse(authorizationId, AuthorizationStatus.APPROVED, null);
    }

    public static AuthorizeResponse declined(String reason) {
        return new AuthorizeResponse(null, AuthorizationStatus.DECLINED, reason);
    }
}
