/** Mensajes para el personal; las claves son los códigos que devuelven las funciones del servidor. */
export const ERROR_MESSAGES: Record<string, string> = {
  no_autorizado: "Tu sesión no tiene acceso. Vuelve a iniciar sesión.",
  pin_requerido: "Confirma con tu PIN.",
  pin_invalido: "PIN incorrecto.",
  pin_bloqueado: "Demasiados intentos. Espera 5 minutos o pide a administración que reinicie tu PIN.",
  pin_formato: "El PIN debe tener 4 dígitos.",
  sin_pin: "Esta persona aún no tiene PIN. Administración puede asignarlo en el backoffice.",
  personal_no_encontrado: "No se encontró a esa persona en el personal activo.",
  rol_no_permitido: "Tu rol no puede hacer esta acción.",
  visita_no_encontrada: "No se encontró la visita.",
  visita_cerrada: "La visita ya está cerrada.",
  ya_hospitalizado: "El paciente ya está hospitalizado.",
  jaula_ocupada: "Esa jaula ya está ocupada.",
  hospitalizacion_no_activa: "La hospitalización ya terminó.",
  frecuencia_invalida: "Frecuencia no válida.",
  datos_incompletos: "Faltan datos obligatorios.",
  indicacion_no_activa: "La indicación ya no está activa.",
  aplicacion_no_encontrada: "No se encontró esa aplicación.",
  aun_no_toca: "Falta más de una hora para esta aplicación. Si se adelantó, regístrala como aplicación extra.",
  ya_registrada: "Alguien ya registró esta aplicación.",
  estado_invalido: "Estado no válido.",
  motivo_requerido: "Escribe el motivo.",
  valor_requerido: "Captura el valor medido.",
  sin_registro: "No hay registro que deshacer.",
  rango_demasiado_grande: "El rango de fechas es demasiado grande.",
};

export class MvzError extends Error {
  constructor(public code: string, message?: string) {
    super(message ?? ERROR_MESSAGES[code] ?? "Ocurrió un error. Intenta de nuevo.");
    this.name = "MvzError";
  }
}

export function errorMessage(e: unknown): string {
  if (e instanceof MvzError) return e.message;
  if (e instanceof Error && /fetch|network/i.test(e.message)) return "Sin conexión. Revisa el WiFi e intenta de nuevo.";
  return "Ocurrió un error. Intenta de nuevo.";
}
