import { YtdlError } from "@distube/ytdl-core";
import { DomainError } from "../../domain/index.js";

/** Converte erros da biblioteca em erros do domínio, para a API não vazar detalhes do provedor. */
export function translateYtdlError(error: unknown): Error {
  if (error instanceof DomainError || !YtdlError.is(error)) {
    return error instanceof Error ? error : new Error(String(error));
  }

  switch (error.code) {
    case "INVALID_URL":
      return new DomainError("INVALID_URL", "Link do YouTube inválido.");
    case "NOT_FOUND":
      return new DomainError("NOT_FOUND", "Vídeo ou playlist não encontrado.");
    case "PRIVATE":
      return new DomainError("UNAVAILABLE", "Este conteúdo é privado.");
    case "AGE_RESTRICTED":
      return new DomainError("UNAVAILABLE", "Vídeo com restrição de idade (configure YT_COOKIES_PATH).");
    case "MEMBERS_ONLY":
    case "PREMIUM_ONLY":
      return new DomainError("UNAVAILABLE", "Conteúdo exclusivo para membros ou Premium.");
    case "REGION_BLOCKED":
      return new DomainError("UNAVAILABLE", "Vídeo bloqueado nesta região.");
    case "NOT_STARTED":
      return new DomainError("UNAVAILABLE", "A estreia ou live ainda não começou.");
    case "NO_FORMAT":
      return new DomainError("UNAVAILABLE", "Nenhum formato disponível para download.");
    case "BOT_CHECK":
    case "RATE_LIMITED":
    case "AUTH_FAILED":
      return new DomainError("BLOCKED_BY_PROVIDER", "O YouTube bloqueou temporariamente as requisições. Tente mais tarde.");
    case "REQUEST_FAILED":
    case "PLAYER_SOLVE_FAILED":
      console.error("[youtube]", error.message);
      return new DomainError("PROVIDER_FAILURE", "Não foi possível falar com o YouTube agora. Tente novamente.");
    default:
      return error;
  }
}
