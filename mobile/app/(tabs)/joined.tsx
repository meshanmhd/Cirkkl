import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { getMyTickets } from "@/src/api/events";
import { UserTicketItem } from "@/src/types";
import { Screen } from "@/src/components/Screen";
import { Button } from "@/src/components/Button";
import { colors, radius, spacing, typography } from "@/src/theme";

export default function JoinedScreen() {
  const router = useRouter();
  const [tickets, setTickets] = useState<UserTicketItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadTickets = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);

    try {
      const res = await getMyTickets();
      setTickets(res.tickets);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load your tickets.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadTickets();
  }, [loadTickets]);

  if (loading) {
    return (
      <Screen>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      </Screen>
    );
  }

  if (error) {
    return (
      <Screen>
        <View style={styles.center}>
          <Ionicons name="alert-circle-outline" size={44} color={colors.danger} />
          <Text style={styles.statusText}>{error}</Text>
          <Button title="Try Again" onPress={() => loadTickets()} />
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <FlatList
        data={tickets}
        keyExtractor={(item) => item.ticketCode}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadTickets(true)}
            tintColor={colors.primary}
          />
        }
        renderItem={({ item }) => (
          <Pressable
            onPress={() => router.push(`/event/${item.eventId}`)}
            style={({ pressed }) => [styles.card, pressed && styles.pressed]}
          >
            <View style={styles.cardHeader}>
              <Text style={styles.eventTitle} numberOfLines={1}>
                {item.eventTitle}
              </Text>
              <View style={styles.statusBadge}>
                <Text style={styles.statusBadgeText}>{item.status.toUpperCase()}</Text>
              </View>
            </View>
            {item.dateStr || item.startDate ? (
              <Text style={styles.meta}>
                {item.dateStr || item.startDate}
                {item.startTime ? ` · ${item.startTime}` : ""}
              </Text>
            ) : null}
            <Text style={styles.ticketCode}>Ticket Code: {item.ticketCode}</Text>
          </Pressable>
        )}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Ionicons name="ticket-outline" size={44} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>No joined events yet</Text>
            <Text style={styles.statusText}>
              Register for an event from the Events tab to see your ticket here.
            </Text>
            <Button
              title="Browse Events"
              onPress={() => router.push("/(tabs)/events")}
              style={styles.browseBtn}
            />
          </View>
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  listContent: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xxl,
    gap: spacing.md,
  },
  empty: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: spacing.xxxl * 2,
    gap: spacing.sm,
  },
  emptyTitle: {
    ...typography.h3,
    marginTop: spacing.sm,
  },
  statusText: {
    ...typography.caption,
    textAlign: "center",
  },
  browseBtn: {
    marginTop: spacing.md,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  pressed: {
    opacity: 0.9,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  eventTitle: {
    ...typography.h3,
    flex: 1,
  },
  statusBadge: {
    backgroundColor: colors.primaryLight,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.full,
  },
  statusBadgeText: {
    ...typography.label,
    color: colors.primary,
  },
  meta: {
    ...typography.caption,
  },
  ticketCode: {
    ...typography.label,
    color: colors.text,
    marginTop: spacing.xs,
  },
});
