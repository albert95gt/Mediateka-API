import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { app } from "../app.ts";
import { prisma } from "../db/prisma.ts";
import { applyCompletionRule } from "./completion-rule.ts";

// An agent keeps the session cookie between requests, like a browser.
let agent = request.agent(app);

beforeEach(async () => {
  // Sessions and media items are deleted together with their user.
  await prisma.user.deleteMany();

  agent = request.agent(app);
  await agent
    .post("/auth/register")
    .send({ email: "user@example.com", password: "password123" });
});

describe("POST /media", () => {
  it("creates an item with the planned status by default", async () => {
    const res = await agent
      .post("/media")
      .send({ title: "Dune", type: "book" });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      title: "Dune",
      type: "book",
      status: "planned",
      rating: null,
      completedAt: null,
    });
  });

  it("sets the completion date when creating a completed item", async () => {
    await agent
      .post("/media")
      .send({ title: "Dune", type: "book", status: "completed", rating: 5 });

    const item = await prisma.mediaItem.findFirstOrThrow();
    expect(item.completedAt).toBeInstanceOf(Date);
  });

  it("rejects an item without a title", async () => {
    const res = await agent.post("/media").send({ type: "book" });

    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty("errors.title");
  });
});

describe("GET /media/:id", () => {
  it("returns an item by id", async () => {
    await agent.post("/media").send({ title: "Dune", type: "book" });
    const item = await prisma.mediaItem.findFirstOrThrow();

    const res = await agent.get(`/media/${item.id}`);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: item.id, title: "Dune" });
  });

  it("returns 404 for an item that does not exist", async () => {
    const res = await agent.get("/media/999999");

    expect(res.status).toBe(404);
  });
});

describe("PATCH /media/:id", () => {
  it("updates the title of an item", async () => {
    await agent.post("/media").send({ title: "Dune", type: "book" });
    const item = await prisma.mediaItem.findFirstOrThrow();

    const res = await agent
      .patch(`/media/${item.id}`)
      .send({ title: "Dune Messiah" });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ title: "Dune Messiah", type: "book" });
  });

  it("rejects an empty update", async () => {
    await agent.post("/media").send({ title: "Dune", type: "book" });
    const item = await prisma.mediaItem.findFirstOrThrow();

    const res = await agent.patch(`/media/${item.id}`).send({});

    expect(res.status).toBe(400);
  });
});

describe("DELETE /media/:id", () => {
  it("deletes an item", async () => {
    await agent.post("/media").send({ title: "Dune", type: "book" });
    const item = await prisma.mediaItem.findFirstOrThrow();

    const res = await agent.delete(`/media/${item.id}`);

    expect(res.status).toBe(204);
    expect(await prisma.mediaItem.count()).toBe(0);
  });
});

describe("GET /media", () => {
  it("returns 401 without a session", async () => {
    const res = await request(app).get("/media");

    expect(res.status).toBe(401);
  });

  it("lists the newest items first by default", async () => {
    await agent.post("/media").send({ title: "First", type: "book" });
    await agent.post("/media").send({ title: "Second", type: "book" });
    await agent.post("/media").send({ title: "Third", type: "book" });

    const res = await agent.get("/media");

    expect(res.body).toMatchObject({
      items: [{ title: "Third" }, { title: "Second" }, { title: "First" }],
    });
  });

  it("filters items by status", async () => {
    await agent
      .post("/media")
      .send({ title: "Dune", type: "book", status: "completed" });
    await agent
      .post("/media")
      .send({ title: "Hades", type: "game", status: "planned" });

    const res = await agent.get("/media?status=completed");

    expect(res.body).toMatchObject({
      items: [{ title: "Dune" }],
      totalItems: 1,
    });
  });

  it("returns the requested page with the totals", async () => {
    await agent.post("/media").send({ title: "First", type: "book" });
    await agent.post("/media").send({ title: "Second", type: "book" });
    await agent.post("/media").send({ title: "Third", type: "book" });

    const res = await agent.get("/media?page=2&perPage=2");

    expect(res.body).toMatchObject({
      items: [{ title: "First" }],
      page: 2,
      perPage: 2,
      totalItems: 3,
      totalPages: 2,
    });
  });

  it("rejects an invalid page number", async () => {
    const res = await agent.get("/media?page=0");

    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty("errors.page");
  });
});

describe("GET /media sorted by rating", () => {
  function addItem(title: string, rating?: number, status = "completed") {
    return agent.post("/media").send({ title, type: "book", status, rating });
  }

  function titles(res: { body: { items: { title: string }[] } }): string[] {
    return res.body.items.map((item) => item.title);
  }

  // Writes directly to set createdAt, which the API always sets to now.
  async function addItemAt(title: string, rating: number | null, date: string) {
    const user = await prisma.user.findUniqueOrThrow({
      where: { email: "user@example.com" },
    });
    const createdAt = new Date(date);
    const changes =
      rating === null
        ? { status: "planned" as const }
        : { status: "completed" as const, rating };
    const state = applyCompletionRule(null, changes, createdAt);
    return prisma.mediaItem.create({
      data: { title, type: "book", ...state, userId: user.id, createdAt },
    });
  }

  beforeEach(async () => {
    await addItem("Low", 2);
    await addItem("Planned", undefined, "planned");
    await addItem("High", 5);
    await addItem("Completed unrated");
    await addItem("Mid", 3);
  });

  it("sorts by the highest rating first, unrated items last", async () => {
    const res = await agent.get("/media?sort=rating_desc");

    expect(titles(res)).toEqual([
      "High",
      "Mid",
      "Low",
      "Completed unrated",
      "Planned",
    ]);
  });

  it("treats sort=rating as rating_desc", async () => {
    const res = await agent.get("/media?sort=rating");

    expect(titles(res)).toEqual([
      "High",
      "Mid",
      "Low",
      "Completed unrated",
      "Planned",
    ]);
  });

  it("sorts by the lowest rating first, unrated items still last", async () => {
    const res = await agent.get("/media?sort=rating_asc");

    expect(titles(res)).toEqual([
      "Low",
      "Mid",
      "High",
      "Completed unrated",
      "Planned",
    ]);
  });

  it("orders equal ratings newest first in both directions", async () => {
    await prisma.mediaItem.deleteMany();
    // The newer item gets the lower id, so an order by id alone would fail.
    const newer = await addItemAt("Newer four", 4, "2026-02-01T00:00:00Z");
    await addItemAt("Unrated", null, "2026-03-01T00:00:00Z");
    const older = await addItemAt("Older four", 4, "2026-01-01T00:00:00Z");
    expect(older.id).toBeGreaterThan(newer.id);

    const desc = await agent.get("/media?sort=rating_desc");
    const asc = await agent.get("/media?sort=rating_asc");

    expect(titles(desc)).toEqual(["Newer four", "Older four", "Unrated"]);
    expect(titles(asc)).toEqual(["Newer four", "Older four", "Unrated"]);
  });

  it("orders equal ratings and equal dates by the higher id first", async () => {
    await prisma.mediaItem.deleteMany();
    const date = "2026-01-01T00:00:00Z";
    const first = await addItemAt("First id", 4, date);
    const second = await addItemAt("Second id", 4, date);
    expect(second.id).toBeGreaterThan(first.id);

    const desc = await agent.get("/media?sort=rating_desc");
    const asc = await agent.get("/media?sort=rating_asc");

    expect(titles(desc)).toEqual(["Second id", "First id"]);
    expect(titles(asc)).toEqual(["Second id", "First id"]);
  });

  it("filters by status before sorting and paginating", async () => {
    const query = "/media?status=completed&sort=rating_desc&perPage=2";

    const page1 = await agent.get(`${query}&page=1`);
    const page2 = await agent.get(`${query}&page=2`);

    expect(titles(page1)).toEqual(["High", "Mid"]);
    expect(titles(page2)).toEqual(["Low", "Completed unrated"]);
    expect(page2.body).toMatchObject({
      page: 2,
      perPage: 2,
      totalItems: 4,
      totalPages: 2,
    });
  });

  it("keeps the newest-first order without the sort parameter", async () => {
    const res = await agent.get("/media");

    expect(titles(res)).toEqual([
      "Mid",
      "Completed unrated",
      "High",
      "Planned",
      "Low",
    ]);
  });

  it("orders a list of only unrated items newest first", async () => {
    await addItem("Planned 2", undefined, "planned");

    const desc = await agent.get("/media?status=planned&sort=rating_desc");
    const asc = await agent.get("/media?status=planned&sort=rating_asc");

    expect(titles(desc)).toEqual(["Planned 2", "Planned"]);
    expect(titles(asc)).toEqual(["Planned 2", "Planned"]);
  });

  it("returns an empty page after the last one", async () => {
    const res = await agent.get("/media?sort=rating_desc&page=9");

    expect(res.body).toEqual({
      items: [],
      page: 9,
      perPage: 20,
      totalItems: 5,
      totalPages: 1,
    });
  });

  it("returns an empty list when the user has no items", async () => {
    await prisma.mediaItem.deleteMany();

    const res = await agent.get("/media?sort=rating_desc");

    expect(res.body).toEqual({
      items: [],
      page: 1,
      perPage: 20,
      totalItems: 0,
      totalPages: 0,
    });
  });

  it("ignores a misspelled sort parameter", async () => {
    const res = await agent.get("/media?sortt=rating_asc");

    expect(res.status).toBe(200);
    expect(titles(res)).toEqual([
      "Mid",
      "Completed unrated",
      "High",
      "Planned",
      "Low",
    ]);
  });

  it("leaves out another user's items", async () => {
    const otherAgent = request.agent(app);
    await otherAgent
      .post("/auth/register")
      .send({ email: "other@example.com", password: "password123" });
    await otherAgent
      .post("/media")
      .send({ title: "Other", type: "book", status: "completed", rating: 5 });

    const res = await agent.get("/media?sort=rating_desc");

    expect(titles(res)).not.toContain("Other");
    expect(res.body).toHaveProperty("totalItems", 5);
  });

  it("rejects an invalid sort value", async () => {
    const res = await agent.get("/media?sort=title");

    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty("errors.sort");
    expect(res.body).toHaveProperty(
      "message",
      expect.stringMatching(/^sort: /),
    );
  });
});

describe("GET /media filtered by type", () => {
  const types = ["book", "movie", "series", "game"] as const;

  function titles(res: { body: { items: { title: string }[] } }): string[] {
    return res.body.items.map((item) => item.title);
  }

  // Six items of each type, created round by round, so the types interleave
  // in the newest-first order.
  beforeEach(async () => {
    const rounds = [
      { name: "low", status: "completed", rating: 2 },
      { name: "planned", status: "planned" },
      { name: "high", status: "completed", rating: 5 },
      { name: "in progress", status: "in_progress" },
      { name: "unrated", status: "completed" },
      { name: "mid", status: "completed", rating: 3 },
    ];
    for (const { name, ...fields } of rounds) {
      for (const type of types) {
        await agent
          .post("/media")
          .send({ title: `${type} ${name}`, type, ...fields });
      }
    }
  });

  it.each(types)(
    "returns only items of type %s, newest first",
    async (type) => {
      const res = await agent.get(`/media?type=${type}`);

      expect(res.status).toBe(200);
      expect(titles(res)).toEqual([
        `${type} mid`,
        `${type} unrated`,
        `${type} in progress`,
        `${type} high`,
        `${type} planned`,
        `${type} low`,
      ]);
      expect(res.body).toMatchObject({ totalItems: 6, totalPages: 1 });
    },
  );

  it("returns items of every type without the type parameter", async () => {
    const res = await agent.get("/media?perPage=100");

    const body = res.body as { items: { type: string }[] };
    const returnedTypes = new Set(body.items.map((item) => item.type));
    expect(returnedTypes).toEqual(new Set(types));
    expect(res.body).toHaveProperty("totalItems", 24);
  });

  it("combines the type and status filters", async () => {
    const res = await agent.get("/media?type=movie&status=completed");

    expect(titles(res)).toEqual([
      "movie mid",
      "movie unrated",
      "movie high",
      "movie low",
    ]);
    expect(res.body).toMatchObject({ totalItems: 4, totalPages: 1 });
  });

  it("sorts the items of the type by rating", async () => {
    const res = await agent.get("/media?type=book&sort=rating_asc");

    expect(titles(res)).toEqual([
      "book low",
      "book mid",
      "book high",
      "book unrated",
      "book in progress",
      "book planned",
    ]);
  });

  it("filters by type and status before sorting and paginating", async () => {
    const query = "/media?type=series&status=completed&sort=rating_desc";

    const page1 = await agent.get(`${query}&perPage=3&page=1`);
    const page2 = await agent.get(`${query}&perPage=3&page=2`);

    expect(titles(page1)).toEqual(["series high", "series mid", "series low"]);
    expect(titles(page2)).toEqual(["series unrated"]);
    expect(page2.body).toMatchObject({
      page: 2,
      perPage: 3,
      totalItems: 4,
      totalPages: 2,
    });
  });

  it("paginates the items of the type newest first", async () => {
    const res = await agent.get("/media?type=game&perPage=4&page=2");

    expect(titles(res)).toEqual(["game planned", "game low"]);
    expect(res.body).toMatchObject({ totalItems: 6, totalPages: 2 });
  });

  it("returns an empty page after the last one", async () => {
    const res = await agent.get("/media?type=book&perPage=5&page=3");

    expect(res.body).toEqual({
      items: [],
      page: 3,
      perPage: 5,
      totalItems: 6,
      totalPages: 2,
    });
  });

  it("returns an empty list when no item has the type", async () => {
    await prisma.mediaItem.deleteMany({ where: { type: "game" } });

    const res = await agent.get("/media?type=game");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      items: [],
      page: 1,
      perPage: 20,
      totalItems: 0,
      totalPages: 0,
    });
  });

  it("returns an empty list when no item has both the type and the status", async () => {
    await prisma.mediaItem.deleteMany({
      where: { type: "movie", status: "in_progress" },
    });

    const res = await agent.get("/media?type=movie&status=in_progress");

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ items: [], totalItems: 0 });
  });

  it("leaves out another user's items of the type", async () => {
    const otherAgent = request.agent(app);
    await otherAgent
      .post("/auth/register")
      .send({ email: "other@example.com", password: "password123" });
    await otherAgent.post("/media").send({ title: "Other", type: "book" });

    const res = await agent.get("/media?type=book");

    expect(titles(res)).not.toContain("Other");
    expect(res.body).toHaveProperty("totalItems", 6);
  });

  it("ignores a misspelled type parameter", async () => {
    const res = await agent.get("/media?typ=book");

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("totalItems", 24);
  });

  it.each([
    ["an unknown type", "type=video"],
    ["a type in another letter case", "type=Book"],
    ["an empty type", "type="],
    ["a repeated type", "type=book&type=movie"],
  ])("rejects %s", async (_name, query) => {
    const res = await agent.get(`/media?${query}`);

    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty("errors.type");
    expect(res.body).toHaveProperty(
      "message",
      expect.stringMatching(/^type: /),
    );
  });
});

describe("another user's items", () => {
  beforeEach(async () => {
    const otherAgent = request.agent(app);
    await otherAgent
      .post("/auth/register")
      .send({ email: "other@example.com", password: "password123" });
    await otherAgent.post("/media").send({ title: "Hades", type: "game" });
  });

  it("returns 404 when reading another user's item", async () => {
    const item = await prisma.mediaItem.findFirstOrThrow();

    const res = await agent.get(`/media/${item.id}`);

    expect(res.status).toBe(404);
  });

  it("returns 404 and changes nothing when updating another user's item", async () => {
    const item = await prisma.mediaItem.findFirstOrThrow();

    const res = await agent.patch(`/media/${item.id}`).send({ title: "Mine" });

    expect(res.status).toBe(404);
    expect(await prisma.mediaItem.findFirstOrThrow()).toEqual(item);
  });

  it("returns 404 and keeps the item when deleting another user's item", async () => {
    const item = await prisma.mediaItem.findFirstOrThrow();

    const res = await agent.delete(`/media/${item.id}`);

    expect(res.status).toBe(404);
    expect(await prisma.mediaItem.count()).toBe(1);
  });

  it("lists only the user's own items", async () => {
    await agent.post("/media").send({ title: "Dune", type: "book" });

    const res = await agent.get("/media");

    expect(res.body).toMatchObject({
      items: [{ title: "Dune" }],
      totalItems: 1,
    });
  });
});
