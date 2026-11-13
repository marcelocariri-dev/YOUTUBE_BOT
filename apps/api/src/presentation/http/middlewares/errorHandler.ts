import type { ErrorRequestHandler, RequestHandler } from "express";
import { ZodError } from "zod";
import { DomainError, type DomainErrorCode } from "../../../domain/index.js";

const STATUS: Record<DomainErrorCode, number> = {
  INVALID_URL: 400,
  INVALID_FORMAT: 400,
  EMPTY_SELECTION: 400,
  LIMIT_EXCEEDED: 413,
  NOT_FOUND: 404,
  UNAVAILABLE: 422,
  BLOCKED_BY_PROVIDER: 503,
  PROVIDER_FAILURE: 502,
};

export const notFound: RequestHandler = (_req, res) => {
  res.status(404).json({ error: { code: "ROUTE_NOT_FOUND", message: "Rota não encontrada." } });
};

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (res.headersSent) return res.destroy();

  if (err instanceof ZodError) {
    return res.status(400).json({
      error: { code: "VALIDATION_ERROR", message: err.issues[0]?.message ?? "Dados inválidos.", issues: err.issues },
    });
  }
  if (err instanceof DomainError) {
    return res.status(STATUS[err.code]).json({ error: { code: err.code, message: err.message } });
  }

  console.error("[api] erro inesperado:", err);
  res.status(500).json({ error: { code: "INTERNAL_ERROR", message: "Erro interno. Tente novamente." } });
};
