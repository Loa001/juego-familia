/** Error de regla de negocio. `code` es estable y la UI puede traducirlo. */
export class DomainError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "DomainError";
  }
}
