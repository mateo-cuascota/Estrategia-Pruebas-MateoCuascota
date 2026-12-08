package ec.edu.pruebas;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

/**
 * Clase principal de Spring Boot.
 * Las pruebas @DataJpaTest la buscan para saber qué paquetes escanear.
 */
@SpringBootApplication
public class EstrategiaPruebasApplication {

    public static void main(String[] args) {
        SpringApplication.run(EstrategiaPruebasApplication.class, args);
    }
}
