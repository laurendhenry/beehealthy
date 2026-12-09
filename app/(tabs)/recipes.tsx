import { useRouter } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { colors, radii } from "../../constants/app-theme";
import { useRecipes } from "../../hooks/useRecipes";
import type { Recipe, RecipeStatus } from "../../lib/api/recipes";

const STATUS_LABEL: Record<RecipeStatus, string> = {
  suggested: "Suggested",
  accepted: "Accepted",
  rejected: "Rejected",
};

function RecipeCard({
  recipe,
  pending,
  onDecide,
}: {
  recipe: Recipe;
  pending: boolean;
  onDecide: (status: RecipeStatus) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <Text style={styles.cardTitle}>{recipe.title}</Text>
        <Text style={styles.status}>{STATUS_LABEL[recipe.status]}</Text>
      </View>
      {recipe.description ? <Text style={styles.body}>{recipe.description}</Text> : null}
      <Text style={styles.meta}>
        {recipe.ingredients.map((item) => item.name).join(", ") || "No pantry foods listed"}
      </Text>
      <Pressable accessibilityRole="button" onPress={() => setOpen((value) => !value)}>
        <Text style={styles.link}>{open ? "Hide steps" : "Show steps"}</Text>
      </Pressable>
      {open ? (
        <View style={styles.steps}>
          {recipe.steps.map((step, index) => (
            <Text key={`${recipe.id}-${index}`} style={styles.body}>
              {index + 1}. {step}
            </Text>
          ))}
          {recipe.ingredients.map((item) => (
            <Text key={item.ingredientId} style={styles.meta}>
              {item.quantity ? `${item.quantity} ${item.unit} ` : ""}
              {item.name}
            </Text>
          ))}
        </View>
      ) : null}
      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Accept ${recipe.title}`}
          disabled={pending || recipe.status === "accepted"}
          style={[styles.action, recipe.status === "accepted" && styles.actionOn]}
          onPress={() => onDecide("accepted")}
        >
          <Text style={[styles.actionText, recipe.status === "accepted" && styles.actionTextOn]}>
            Accept
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Reject ${recipe.title}`}
          disabled={pending || recipe.status === "rejected"}
          style={[styles.action, recipe.status === "rejected" && styles.actionOn]}
          onPress={() => onDecide("rejected")}
        >
          <Text style={[styles.actionText, recipe.status === "rejected" && styles.actionTextOn]}>
            Reject
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

export default function RecipesScreen() {
  const recipes = useRecipes();
  const router = useRouter();
  const showSpinner = recipes.access === "loading" || (recipes.loading && recipes.items.length === 0);

  return (
    <SafeAreaView style={styles.page} edges={["top", "left", "right"]} testID="recipes-screen">
      {recipes.access === "locked" ? (
        <View style={styles.gate}>
          <Text style={styles.heading}>Recipes</Text>
          <Text style={styles.title}>Recipes are part of the paid plan.</Text>
          <Text style={styles.body}>
            An active subscription lets you generate a recipe from your pantry and look back at the ones you have already made.
          </Text>
          <Pressable
            accessibilityRole="button"
            style={styles.primary}
            onPress={() => router.push("/profile")}
          >
            <Text style={styles.primaryText}>View plan</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={recipes.items}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.content}
          refreshControl={
            <RefreshControl
              refreshing={recipes.refreshing}
              onRefresh={recipes.refresh}
              tintColor={colors.primary}
              colors={[colors.primary]}
            />
          }
          onEndReached={recipes.loadMore}
          onEndReachedThreshold={0.5}
          ListHeaderComponent={
            <View style={styles.header}>
              <Text style={styles.heading}>Recipes</Text>
              <Text style={styles.body}>
                Generate a recipe from the foods currently in your pantry.
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Generate a recipe"
                disabled={recipes.generating || recipes.access !== "ready"}
                style={[styles.primary, (recipes.generating || recipes.access !== "ready") && styles.disabled]}
                onPress={() => void recipes.generate()}
              >
                {recipes.generating ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.primaryText}>Suggest a recipe</Text>
                )}
              </Pressable>
              {recipes.generateError ? <Text style={styles.error}>{recipes.generateError}</Text> : null}
              {recipes.error ? <Text style={styles.error}>{recipes.error}</Text> : null}
            </View>
          }
          ListEmptyComponent={
            showSpinner ? (
              <ActivityIndicator color={colors.primary} style={styles.spinner} />
            ) : recipes.access === "ready" ? (
              <View style={styles.empty}>
                <Text style={styles.title}>No recipes yet.</Text>
                <Text style={styles.body}>
                  Suggest one when your pantry has foods you want to cook.
                </Text>
              </View>
            ) : undefined
          }
          ListFooterComponent={
            recipes.loadingMore ? (
              <ActivityIndicator color={colors.primary} style={styles.spinner} />
            ) : undefined
          }
          renderItem={({ item }) => (
            <RecipeCard
              recipe={item}
              pending={recipes.pendingId === item.id}
              onDecide={(status) => void recipes.decide(item.id, status)}
            />
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  content: { padding: 20, gap: 12, flexGrow: 1 },
  header: { gap: 8, marginBottom: 8 },
  heading: { fontSize: 28, fontWeight: "700", color: colors.text },
  title: { fontSize: 18, fontWeight: "600", color: colors.text },
  body: { fontSize: 15, lineHeight: 22, color: colors.text },
  meta: { fontSize: 14, lineHeight: 20, color: colors.muted },
  error: { color: "#8C3A32", fontSize: 14 },
  primary: {
    backgroundColor: colors.primary,
    borderRadius: radii.button,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  primaryText: { color: "#fff", fontWeight: "700", fontSize: 16 },
  disabled: { opacity: 0.6 },
  spinner: { marginTop: 24 },
  empty: { gap: 8, paddingVertical: 12 },
  gate: { flex: 1, padding: 20, gap: 12 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    gap: 8,
  },
  cardHeader: { flexDirection: "row", justifyContent: "space-between", gap: 12 },
  cardTitle: { flex: 1, fontSize: 18, fontWeight: "700", color: colors.text },
  status: { color: colors.primary, fontWeight: "600" },
  link: { color: colors.primary, fontWeight: "600" },
  steps: { gap: 4 },
  actions: { flexDirection: "row", gap: 8 },
  action: {
    flex: 1,
    borderRadius: radii.button,
    borderWidth: 1,
    borderColor: colors.border,
    minHeight: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  actionOn: { backgroundColor: colors.paleGreen, borderColor: colors.primary },
  actionText: { color: colors.text, fontWeight: "600" },
  actionTextOn: { color: colors.primary },
});
