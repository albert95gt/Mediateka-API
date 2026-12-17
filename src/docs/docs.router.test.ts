import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import express from "express";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { app } from "../app.ts";
import { errorHandler } from "../middleware/error-handler.ts";
import {
  OPENAPI_FILE,
  createDocsRouter,
  readApiDescription,
} from "./docs.router.ts";

const HTTP_METHODS = [
  "get",
  "put",
  "post",
  "delete",
  "options",
  "head",
  "patch",
  "trace",
];

// The documentation page is not part of the API, so the description leaves it
// out.
const DOCS_PAGE = "GET /docs";

// The part of an Express router layer that the endpoint check reads.
// `rawPath` is internal to Express: the types do not declare it.
type Layer = {
  rawPath?: unknown;
  route?: { path: unknown; methods: Record<string, boolean> };
  handle: { stack?: Layer[] };
};

function toPath(value: unknown): string {
  if (typeof value !== "string") {
    throw new Error("Cannot read the path of a route from the Express router");
  }
  return value === "/" ? "" : value;
}

function codeEndpoints(stack: Layer[], prefix = ""): string[] {
  return stack.flatMap((layer) => {
    const { route } = layer;
    if (route !== undefined) {
      const path = prefix + toPath(route.path);
      return Object.keys(route.methods).map(
        (method) =>
          `${method.toUpperCase()} ${path.replace(/:(\w+)/g, "{$1}") || "/"}`,
      );
    }
    return layer.handle.stack === undefined
      ? []
      : codeEndpoints(layer.handle.stack, prefix + toPath(layer.rawPath));
  });
}

function describedEndpoints(): string[] {
  const { paths } = readApiDescription(OPENAPI_FILE);
  return Object.entries(paths).flatMap(([path, item]) =>
    Object.keys(item)
      .filter((key) => HTTP_METHODS.includes(key))
      .map((method) => `${method.toUpperCase()} ${path}`),
  );
}

describe("docs/openapi.yaml", () => {
  it("has the same endpoints as the code", () => {
    const inCode = codeEndpoints(app.router.stack as unknown as Layer[]).filter(
      (endpoint) => endpoint !== DOCS_PAGE,
    );

    expect(inCode).not.toHaveLength(0);
    expect(describedEndpoints().sort()).toEqual(inCode.sort());
  });
});

describe("GET /docs", () => {
  it("opens the page without a session", async () => {
    const res = await request(app).get("/docs").redirects(1);

    expect(res.status).toBe(200);
    expect(res.type).toBe("text/html");
    expect(res.text).toContain("swagger-ui");
  });

  // The Swagger UI package has its own page, which loads the Petstore demo.
  it("redirects the page of the Swagger UI package to /docs/", async () => {
    const res = await request(app).get("/docs/index.html");

    expect(res.status).toBe(302);
    expect(res.headers["location"]).toBe("/docs/");
  });

  it("does not serve the Petstore settings of the Swagger UI package", async () => {
    const res = await request(app).get("/docs/swagger-initializer.js");

    expect(res.status).toBe(404);
  });
});

describe("other requests under /docs", () => {
  it.each([
    ["get", "/docs/nope"],
    ["get", "/docs/a/b"],
    ["get", "/docs/openapi.yaml"],
    ["post", "/docs"],
    ["delete", "/docs/x"],
  ] as const)("returns 404 for %s %s", async (method, path) => {
    const res = await request(app)[method](path);

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ message: "Route not found" });
  });
});

describe("GET /docs without a usable description", () => {
  let dir = "";

  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "mediateka-docs-"));
  });

  afterAll(() => {
    rmSync(dir, { recursive: true });
  });

  function getDocs(file: string) {
    const testApp = express();
    testApp.use("/docs", createDocsRouter(file));
    testApp.use(errorHandler);
    return request(testApp).get("/docs");
  }

  it("returns 503 when the file is missing", async () => {
    const res = await getDocs(join(dir, "missing.yaml"));

    expect(res.status).toBe(503);
    expect(res.body).toEqual({ message: "API documentation is unavailable" });
  });

  it.each([
    ["is not valid YAML", "openapi: [3.1.0"],
    ["is empty", ""],
    ["has no paths", "openapi: 3.1.0"],
  ])("returns 503 when the file %s", async (_case, content) => {
    const file = join(dir, "damaged.yaml");
    writeFileSync(file, content);

    const res = await getDocs(file);

    expect(res.status).toBe(503);
  });
});
