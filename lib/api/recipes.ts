import {
  ApiError,
  apiRequest,
  type TransportDeps,
} from "./client";

export { ApiError };

/**
 * Recipe recommendations (paths relative to `/api`).
 * Every route requires an active subscription.
 * - GET  /recipes                 paginated history, newest first
 * - POST /recipes                 generate one recipe from the pantry
 * - PUT  /recipes/:id/status      suggested | accepted | rejected
 */

export type RecipeStatus = "suggested" | "accepted" | "rejected";

export type RecipeIngredient = {
  ingredientId: string;
  name: string;
  quantity: string | null;
  unit: string;
};

export type Recipe = {
  id: string;
  title: string;
  description: string | null;
  steps: string[];
  status: RecipeStatus;
  source: string;
  sourceVersion: string;
  createdAt: string;
  updatedAt: string;
  ingredients: RecipeIngredient[];
};

export type RecipePage = {
  items: Recipe[];
  nextCursor: string | null;
};

const STATUSES: readonly RecipeStatus[] = ["suggested", "accepted", "rejected"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function unexpected(message: string): never {
  throw new ApiError({ status: 200, code: "UNKNOWN", message });
}

function assertIngredient(value: unknown): RecipeIngredient {
  if (!isRecord(value) || typeof value.ingredientId !== "string" || typeof value.name !== "string") {
    unexpected("Unexpected recipe ingredient");
  }
  return {
    ingredientId: value.ingredientId,
    name: value.name,
    quantity: typeof value.quantity === "string" ? value.quantity : null,
    unit: typeof value.unit === "string" ? value.unit : "item",
  };
}

export function assertRecipe(value: unknown): Recipe {
  if (!isRecord(value) || typeof value.id !== "string" || typeof value.title !== "string") {
    unexpected("Unexpected recipe response");
  }
  const status = value.status;
  if (typeof status !== "string" || !STATUSES.includes(status as RecipeStatus)) {
    unexpected("Unexpected recipe status");
  }
  return {
    id: value.id,
    title: value.title,
    description: typeof value.description === "string" ? value.description : null,
    steps: Array.isArray(value.steps)
      ? value.steps.filter((step): step is string => typeof step === "string")
      : [],
    status: status as RecipeStatus,
    source: typeof value.source === "string" ? value.source : "",
    sourceVersion: typeof value.sourceVersion === "string" ? value.sourceVersion : "",
    createdAt: typeof value.createdAt === "string" ? value.createdAt : "",
    updatedAt: typeof value.updatedAt === "string" ? value.updatedAt : "",
    ingredients: Array.isArray(value.ingredients) ? value.ingredients.map(assertIngredient) : [],
  };
}

export async function listRecipes(
  options: { limit?: number; cursor?: string | null } = {},
  deps?: TransportDeps,
): Promise<RecipePage> {
  const params = new URLSearchParams();
  params.set("limit", String(options.limit ?? 20));
  if (options.cursor) params.set("cursor", options.cursor);
  const raw = await apiRequest<unknown>(`/recipes?${params.toString()}`, { method: "GET" }, deps);
  if (!isRecord(raw) || !Array.isArray(raw.items)) unexpected("Unexpected recipe history");
  return {
    items: raw.items.map(assertRecipe),
    nextCursor: typeof raw.nextCursor === "string" ? raw.nextCursor : null,
  };
}

export async function generateRecipe(deps?: TransportDeps): Promise<Recipe> {
  const raw = await apiRequest<unknown>(
    "/recipes",
    { method: "POST", timeoutMs: 35_000 },
    deps,
  );
  return assertRecipe(raw);
}

export async function setRecipeStatus(
  id: string,
  status: RecipeStatus,
  deps?: TransportDeps,
): Promise<Recipe> {
  const raw = await apiRequest<unknown>(
    `/recipes/${encodeURIComponent(id)}/status`,
    { method: "PUT", body: { status } },
    deps,
  );
  return assertRecipe(raw);
}

export function isSubscriptionRequired(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 403 || error.code === "SUBSCRIPTION_REQUIRED");
}
