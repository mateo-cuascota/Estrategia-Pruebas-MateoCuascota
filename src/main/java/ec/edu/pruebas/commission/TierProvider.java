package ec.edu.pruebas.commission;

import java.util.List;

/**
 * Fuente de los tramos de comisión (podría venir de una BD, un archivo o una API).
 * En las pruebas unitarias se simula con Mockito.
 * Los tramos deben venir ordenados de menor a mayor límite superior.
 */
public interface TierProvider {

    List<CommissionTier> getTiers();
}
