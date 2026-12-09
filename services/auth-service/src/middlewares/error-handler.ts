import { ErrorRequestHandler, RequestHandler } from "express";
import { AppError } from "../errors";
import { ZodError } from "zod";



export const notFound: RequestHandler = (_req, res) => {
  res.status(404).json({ error: { message: "Route not found" } });
};


export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({ error: { message: err.message } });
    return;
  }
  if (err instanceof ZodError) {
    res.status(400).json({
      error: {
        message: "Validation failed",
        details: err.issues.map((i) => ({
          path: i.path.map(String).join("."),
          message: i.message,
        })),
      },
    });
    return;
  }
  if ((err as { type?: string })?.type === "entity.parse.failed") {
    res.status(400).json({ error: { message: "Invalid JSON body" } });
    return;
  }
  req.log.error(err);
  res.status(500).json({ error: { message: "Internal server error" } });
};