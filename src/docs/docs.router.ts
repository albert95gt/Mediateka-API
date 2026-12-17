import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Router } from "express";
import createError from "http-errors";
import swaggerUi from "swagger-ui-express";
import { parse } from "yaml";
import { logger } from "../logger.ts";
import { notFound } from "../middleware/not-found.ts";

export const OPENAPI_FILE = fileURLToPath(
  new URL("../../docs/openapi.yaml", import.meta.url),
);

type ApiDescription = {
  openapi: string;
  paths: Record<string, object>;
};

function isApiDescription(value: unknown): value is ApiDescription {
  return (
    typeof value === "object" &&
    value !== null &&
    "openapi" in value &&
    typeof value.openapi === "string" &&
    "paths" in value &&
    typeof value.paths === "object" &&
    value.paths !== null
  );
}

export function readApiDescription(file: string): ApiDescription {
  const description: unknown = parse(readFileSync(file, "utf8"));
  if (!isApiDescription(description)) {
    throw new Error(`${file} is not an OpenAPI description`);
  }
  return description;
}

// The file is read once. A missing or damaged file must not stop the server:
// only the page becomes unavailable.
export function createDocsRouter(file: string): Router {
  const router = Router();
  try {
    const description = readApiDescription(file);
    // `swaggerUi.serve` serves the whole Swagger UI package, including its own
    // page, which shows the Petstore demo API.
    router.use("/index.html", (req, res) => {
      res.redirect(req.baseUrl.replace(/index\.html$/i, ""));
    });
    router.use("/swagger-initializer.js", notFound);
    router.use(swaggerUi.serve);
    router.get(
      "/",
      swaggerUi.setup(description, {
        customSiteTitle: "Mediateka API",
        // Do not send the description to the online Swagger validator.
        swaggerOptions: { validatorUrl: null },
      }),
    );
  } catch (error) {
    logger.error({ err: error }, "API documentation is unavailable");
    router.use(() => {
      throw createError(503, "API documentation is unavailable", {
        expose: true,
      });
    });
  }
  return router;
}
