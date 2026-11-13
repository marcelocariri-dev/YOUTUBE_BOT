export type DomainErrorCode =
  | "INVALID_URL"
  | "INVALID_FORMAT"
  | "EMPTY_SELECTION"
  | "LIMIT_EXCEEDED"
  | "NOT_FOUND"
  | "UNAVAILABLE"
  | "BLOCKED_BY_PROVIDER"
  | "PROVIDER_FAILURE";

export class DomainError extends Error {
  constructor(
    public readonly code: DomainErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "DomainError";
  }
}
