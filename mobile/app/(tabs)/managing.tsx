import React, { useCallback, useState } from "react";
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { CalendarFold, Settings2 } from "lucide-react-native";
import { useAuth } from "@/src/context/AuthContext";
import { ManagedEventItem } from "@/src/types";
import { Screen } from "@/src/components/Screen";
import { colors, radius, spacing, typography } from "@/src/theme";

function formatEventDate(dateStr: string | null, timeStr?: string | null) {
  if (!dateStr) return "Date TBA";
  const parsed = new Date(dateStr);
  const formatted = Number.isNaN(parsed.getTime())
    ? dateStr
    : parsed.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
  return timeStr ? `${formatted} · ${timeStr}` : formatted;
}

function StatusBadge({ status }: { status: ManagedEventItem["status"] }) {
  const isPublished = status === "published";
  const isCancelled = status === "cancelled";

  return (
    <View
      style={[
        styles.badge,
        isPublished && styles.badgeSuccess,
        isCancelled && styles.badgeDanger,
      ]}
    >
      <Text
        style={[
          styles.badgeText,
          isPublished && styles.badgeTextSuccess,
          isCancelled && styles.badgeTextDanger,
        ]}
      >
        {status.charAt(0).toUpperCase() + status.slice(1)}
      </Text>
    </View>
  );
}

export default function ManagingScreen() {
  const router = useRouter();
  const { managedEvents, refreshManagedEvents } = useAuth();
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await refreshManagedEvents();
    setRefreshing(false);
  }, [refreshManagedEvents]);

  return (
    <Screen>
      <FlatList
        showsVerticalScrollIndicator={false}
        data={managedEvents}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.text}
          />
        }
        ListHeaderComponent={
          <View style={styles.header}>
            <Text style={styles.title}>Managing</Text>
            <Text style={styles.subtitle}>
              {managedEvents.length === 1
                ? "1 event you manage"
                : `${managedEvents.length} events you manage`}
            </Text>
          </View>
        }
        renderItem={({ item }) => (
          <Pressable
            onPress={() => router.push(`/event/${item.id}`)}
            style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
          >
            <View style={styles.cardTop}>
              <StatusBadge status={item.status} />
              <View style={styles.rolePill}>
                <Text style={styles.roleText}>
                  {item.role.charAt(0).toUpperCase() + item.role.slice(1)}
                </Text>
              </View>
            </View>

            <Text style={styles.cardTitle} numberOfLines={2}>
              {item.title}
            </Text>
            <Text style={styles.orgName} numberOfLines={1}>
              {item.organisationName}
            </Text>

            <View style={styles.metaRow}>
              <CalendarFold size={14} color={colors.textSecondary} strokeWidth={1.9} />
              <Text style={styles.metaText} numberOfLines={1}>
                {formatEventDate(item.date, item.time)}
              </Text>
            </View>

            {(item.category || item.price) && (
              <View style={styles.footerRow}>
                {item.category ? (
                  <Text style={styles.categoryText}>{item.category}</Text>
                ) : (
                  <View />
                )}
                {item.price ? (
                  <Text style={styles.priceText}>
                    {item.price === "free" ? "Free" : "Paid"}
                  </Text>
                ) : null}
              </View>
            )}
          </Pressable>
        )}
        ListEmptyComponent={
          <View style={styles.emptyCard}>
            <View style={styles.emptyIconWrap}>
              <Settings2 size={24} color={colors.textSecondary} strokeWidth={1.9} />
            </View>
            <Text style={styles.emptyTitle}>No managed events</Text>
            <Text style={styles.emptySubtitle}>
              Events where you are a manager, volunteer, or viewer will appear here.
            </Text>
          </View>
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  listContent: {
    padding: spacing.lg,
    paddingBottom: 110,
    gap: spacing.md,
  },
  header: {
    marginBottom: spacing.xs,
  },
  title: {
    ...typography.h1,
    fontSize: 28,
  },
  subtitle: {
    ...typography.caption,
    marginTop: 2,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  cardPressed: {
    opacity: 0.78,
  },
  cardTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceMuted,
  },
  badgeSuccess: {
    backgroundColor: colors.successLight,
  },
  badgeDanger: {
    backgroundColor: colors.dangerLight,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: "600",
    color: colors.textSecondary,
  },
  badgeTextSuccess: {
    color: colors.success,
  },
  badgeTextDanger: {
    color: colors.danger,
  },
  rolePill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
  },
  roleText: {
    fontSize: 11,
    fontWeight: "600",
    color: colors.white,
  },
  cardTitle: {
    ...typography.h3,
    fontSize: 17,
  },
  orgName: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 4,
  },
  metaText: {
    ...typography.caption,
    flex: 1,
  },
  footerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: spacing.xs,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  categoryText: {
    ...typography.label,
    color: colors.textSecondary,
  },
  priceText: {
    ...typography.label,
    color: colors.text,
  },
  emptyCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xxl,
    alignItems: "center",
    marginTop: spacing.lg,
  },
  emptyIconWrap: {
    width: 48,
    height: 48,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceMuted,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.md,
  },
  emptyTitle: {
    ...typography.h3,
    marginBottom: spacing.xs,
  },
  emptySubtitle: {
    ...typography.caption,
    textAlign: "center",
  },
});
