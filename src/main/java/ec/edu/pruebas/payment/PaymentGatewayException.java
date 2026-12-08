package ec.edu.pruebas.payment;

/**
 * Error técnico al hablar con el proveedor de pagos
 * (5xx, 4xx inesperado, timeout, conexión caída o respuesta ilegible).
 * Un pago RECHAZADO (402) no es un error técnico: se devuelve como DECLINED.
 */
public class PaymentGatewayException extends RuntimeException {

    /** Código HTTP recibido, o -1 si no hubo respuesta. */
    private final int statusCode;

    public PaymentGatewayException(String message, int statusCode) {
        super(message);
        this.statusCode = statusCode;
    }

    public PaymentGatewayException(String message, Throwable cause) {
        super(message, cause);
        this.statusCode = -1;
    }

    public int getStatusCode() {
        return statusCode;
    }
}
