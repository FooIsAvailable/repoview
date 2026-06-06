import cors from "@fastify/cors";
import Fastify from "fastify";
import { forgeParamsSchema, forgeQuerySchema, inspectForgeRepository, loadForgeGraph } from "./forgeSource.js";
import { graphRepoSchema, inspectRepoSchema, inspectRepository, loadGraph } from "./gitSource.js";

const port = Number(process.env.PORT ?? 4317);
const host = process.env.HOST ?? "0.0.0.0";

export function buildServer() {
  const app = Fastify({
    logger: true
  });

  app.register(cors, {
    origin: true
  });

  app.get("/api/health", async () => ({
    ok: true
  }));

  app.post("/api/repositories/inspect", async (request, reply) => {
    const parsed = inspectRepoSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "Invalid request", details: parsed.error.flatten() });
    }

    try {
      return await inspectRepository(parsed.data.path, parsed.data.sourceType);
    } catch (error) {
      return reply.code(422).send({ error: errorMessage(error) });
    }
  });

  app.post("/api/repositories/graph", async (request, reply) => {
    const parsed = graphRepoSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "Invalid request", details: parsed.error.flatten() });
    }

    try {
      return await loadGraph(parsed.data.path, parsed.data.limit, parsed.data.sourceType);
    } catch (error) {
      return reply.code(422).send({ error: errorMessage(error) });
    }
  });

  app.get("/api/forge/:owner/:repo/inspect", async (request, reply) => {
    const params = forgeParamsSchema.safeParse(request.params);
    const query = forgeQuerySchema.safeParse(request.query);
    if (!params.success || !query.success) {
      return reply.code(400).send({ error: "Invalid request" });
    }

    try {
      return await inspectForgeRepository(params.data.owner, params.data.repo, query.data.sourceMode);
    } catch (error) {
      return reply.code(422).send({ error: errorMessage(error) });
    }
  });

  app.get("/api/forge/:owner/:repo/graph", async (request, reply) => {
    const params = forgeParamsSchema.safeParse(request.params);
    const query = forgeQuerySchema.safeParse(request.query);
    if (!params.success || !query.success) {
      return reply.code(400).send({ error: "Invalid request" });
    }

    try {
      return await loadForgeGraph(params.data.owner, params.data.repo, query.data.limit, query.data.sourceMode);
    } catch (error) {
      return reply.code(422).send({ error: errorMessage(error) });
    }
  });

  return app;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const app = buildServer();
  await app.listen({ port, host });
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Unknown error";
}
