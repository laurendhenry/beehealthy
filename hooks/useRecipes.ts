import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";

import { useAppData } from "../context/AppDataContext";
import { ApiError as PantryApiError, getCurrentUser } from "../lib/api/pantry";
import {
  ApiError,
  generateRecipe,
  isSubscriptionRequired,
  listRecipes,
  setRecipeStatus,
  type Recipe,
  type RecipeStatus,
} from "../lib/api/recipes";

const PAGE_LIMIT = 20;

export type RecipeAccess = "loading" | "locked" | "ready";

export type UseRecipesResult = {
  access: RecipeAccess;
  items: Recipe[];
  loading: boolean;
  loadingMore: boolean;
  refreshing: boolean;
  generating: boolean;
  error: string | null;
  generateError: string | null;
  pendingId: string | null;
  hasMore: boolean;
  refresh: () => void;
  loadMore: () => void;
  generate: () => Promise<void>;
  decide: (id: string, status: RecipeStatus) => Promise<void>;
};

function message(error: unknown, fallback: string): string {
  if (error instanceof ApiError || error instanceof PantryApiError) return error.message;
  if (error instanceof Error && error.name === "AbortError") return fallback;
  return error instanceof Error && error.message ? error.message : fallback;
}

export function useRecipes(): UseRecipesResult {
  const { userId } = useAppData();
  const [access, setAccess] = useState<RecipeAccess>("loading");
  const [items, setItems] = useState<Recipe[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);

  const loadPage = useCallback(async (nextCursor: string | null, mode: "reset" | "append") => {
    if (mode === "reset") setLoading(true);
    else setLoadingMore(true);
    try {
      const page = await listRecipes({ limit: PAGE_LIMIT, cursor: nextCursor });
      setItems((current) => (mode === "reset" ? page.items : [...current, ...page.items]));
      setCursor(page.nextCursor);
      setHasMore(page.nextCursor !== null);
      setError(null);
      setAccess("ready");
    } catch (err) {
      if (isSubscriptionRequired(err)) {
        setAccess("locked");
        setItems([]);
        return;
      }
      setAccess("ready");
      setError(message(err, "Couldn't load your recipes. Pull to refresh and try again."));
    } finally {
      setLoading(false);
      setLoadingMore(false);
      setRefreshing(false);
    }
  }, []);

  const reload = useCallback(async () => {
    if (userId === null) {
      setAccess("loading");
      setItems([]);
      return;
    }
    setError(null);
    try {
      const current = await getCurrentUser();
      if (!current.subscription.active) {
        setAccess("locked");
        setItems([]);
        setLoading(false);
        setRefreshing(false);
        return;
      }
      await loadPage(null, "reset");
    } catch (err) {
      setLoading(false);
      setRefreshing(false);
      if (isSubscriptionRequired(err)) {
        setAccess("locked");
        setItems([]);
        return;
      }
      setAccess("ready");
      setError(message(err, "Couldn't load your recipes. Pull to refresh and try again."));
    }
  }, [loadPage, userId]);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  const refresh = useCallback(() => {
    setRefreshing(true);
    void reload();
  }, [reload]);

  const loadMore = useCallback(() => {
    if (loading || loadingMore || !hasMore || access !== "ready") return;
    void loadPage(cursor, "append");
  }, [access, cursor, hasMore, loadPage, loading, loadingMore]);

  const generate = useCallback(async () => {
    setGenerating(true);
    setGenerateError(null);
    try {
      await generateRecipe();
      await loadPage(null, "reset");
    } catch (err) {
      if (isSubscriptionRequired(err)) {
        setAccess("locked");
        setItems([]);
        return;
      }
      setGenerateError(message(err, "Couldn't generate a recipe. Try again."));
    } finally {
      setGenerating(false);
    }
  }, [loadPage]);

  const decide = useCallback(async (id: string, status: RecipeStatus) => {
    setPendingId(id);
    try {
      const updated = await setRecipeStatus(id, status);
      setItems((current) => current.map((item) => (item.id === id ? updated : item)));
    } catch (err) {
      if (isSubscriptionRequired(err)) {
        setAccess("locked");
        setItems([]);
        return;
      }
      setError(message(err, "Couldn't update that recipe. Try again."));
    } finally {
      setPendingId(null);
    }
  }, []);

  return {
    access,
    items,
    loading,
    loadingMore,
    refreshing,
    generating,
    error,
    generateError,
    pendingId,
    hasMore,
    refresh,
    loadMore,
    generate,
    decide,
  };
}
