import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { TransportDeps } from "../lib/api/client";
import { generateRecipe, listRecipes, setRecipeStatus } from "../lib/api/recipes";

const BASE = "https://api.example.test/api";

function stubFetch(handler: (url: string, init: RequestInit) => Response) {
  const seen: { url: string; init: RequestInit }[] = [];
  const fetchImpl = (async (url: unknown, init?: RequestInit) => {
    seen.push({ url: String(url), init: init ?? {} });
    return handler(String(url), init ?? {});
  }) as typeof fetch;
  return { seen, fetchImpl };
}

function deps(fetchImpl: typeof fetch): TransportDeps {
  return { platform: "web", baseUrl: BASE, fetchImpl };
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const recipe = {
  id: "11111111-1111-4111-8111-111111111111",
  title: "Warm milk",
  description: "Heat the milk.",
  steps: ["Warm it"],
  status: "suggested",
  source: "llm:openai/gpt-4o-mini",
  sourceVersion: "recipe-v1:openai/gpt-4o-mini",
  createdAt: "2026-02-02T12:00:00.000Z",
  updatedAt: "2026-02-02T12:00:00.000Z",
  ingredients: [
    {
      ingredientId: "22222222-2222-4222-8222-222222222222",
      name: "Milk",
      quantity: "1.000",
      unit: "item",
    },
  ],
};

describe("recipe API", () => {
  it("loads a page of recipe history", async () => {
    const { seen, fetchImpl } = stubFetch(() =>
      json({ items: [recipe], nextCursor: null }),
    );
    const page = await listRecipes({ limit: 20 }, deps(fetchImpl));
    assert.equal(seen[0]?.url, `${BASE}/recipes?limit=20`);
    assert.equal(page.items[0]?.title, "Warm milk");
    assert.equal(page.nextCursor, null);
  });

  it("posts a generation request and reads the created recipe", async () => {
    const { seen, fetchImpl } = stubFetch(() => json(recipe, 201));
    const created = await generateRecipe(deps(fetchImpl));
    assert.equal(seen[0]?.url, `${BASE}/recipes`);
    assert.equal(seen[0]?.init.method, "POST");
    assert.equal(created.source, "llm:openai/gpt-4o-mini");
    assert.equal(created.status, "suggested");
  });

  it("sends an accept decision", async () => {
    const { seen, fetchImpl } = stubFetch(() =>
      json({ ...recipe, status: "accepted" }),
    );
    const updated = await setRecipeStatus(recipe.id, "accepted", deps(fetchImpl));
    assert.equal(seen[0]?.url, `${BASE}/recipes/${recipe.id}/status`);
    assert.equal(seen[0]?.init.method, "PUT");
    assert.equal(updated.status, "accepted");
    assert.match(String(seen[0]?.init.body), /"status":"accepted"/);
  });
});
