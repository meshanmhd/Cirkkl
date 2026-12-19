import React from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { EventSummary } from "@/src/types";
import { colors, radius, spacing, typography } from "@/src/theme";

interface EventCardProps {
  event: EventSummary;
  onPress: () => void;
}

export function EventCard({ event, onPress }: EventCardProps) {
  const priceLabel =
    event.price === "free"
      ? "Free"
      : event.priceAmount != null
      ? `₹${event.priceAmount}`
      : "Paid";

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      {event.image ? (
        <Image source={{ uri: event.image }} style={styles.image} resizeMode="cover" />
      ) : (
        <View style={[styles.image, styles.imagePlaceholder]}>
          <Ionicons name="calendar-outline" size={32} color={colors.textMuted} />
        </View>
      )}

      <View style={styles.content}>
        <View style={styles.badgeRow}>
          <View style={styles.categoryBadge}>
            <Text style={styles.categoryText}>{event.category}</Text>
          </View>
          <View
            style={[
              styles.priceBadge,
              event.price === "free" ? styles.freeBadge : styles.paidBadge,
            ]}
          >
            <Text
              style={[
                styles.priceText,
                event.price === "free" ? styles.freeText : styles.paidText,
              ]}
            >
              {priceLabel}
            </Text>
          </View>
        </View>

        <Text style={styles.title} numberOfLines={2}>
          {event.title}
        </Text>

        {event.tagline ? (
          <Text style={styles.tagline} numberOfLines={1}>
            {event.tagline}
          </Text>
        ) : null}

        <View style={styles.metaList}>
          <View style={styles.metaItem}>
            <Ionicons name="calendar-outline" size={14} color={colors.textSecondary} />
            <Text style={styles.metaText} numberOfLines={1}>
              {event.date}
              {event.time ? ` · ${event.time}` : ""}
            </Text>
          </View>
          <View style={styles.metaItem}>
            <Ionicons name="location-outline" size={14} color={colors.textSecondary} />
            <Text style={styles.metaText} numberOfLines={1}>
              {event.location}
            </Text>
          </View>
          <View style={styles.metaItem}>
            <Ionicons name="people-outline" size={14} color={colors.textSecondary} />
            <Text style={styles.metaText} numberOfLines={1}>
              {event.organizer}
            </Text>
          </View>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
    marginBottom: spacing.lg,
  },
  pressed: {
    opacity: 0.92,
  },
  image: {
    width: "100%",
    height: 168,
    backgroundColor: colors.surfaceMuted,
  },
  imagePlaceholder: {
    alignItems: "center",
    justifyContent: "center",
  },
  content: {
    padding: spacing.lg,
    gap: spacing.sm,
  },
  badgeRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  categoryBadge: {
    backgroundColor: colors.primaryLight,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.full,
  },
  categoryText: {
    ...typography.label,
    color: colors.primary,
  },
  priceBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.full,
  },
  freeBadge: {
    backgroundColor: colors.successLight,
  },
  paidBadge: {
    backgroundColor: colors.warningLight,
  },
  priceText: {
    ...typography.label,
  },
  freeText: {
    color: colors.success,
  },
  paidText: {
    color: colors.warning,
  },
  title: {
    ...typography.h3,
  },
  tagline: {
    ...typography.caption,
  },
  metaList: {
    gap: 4,
    marginTop: spacing.xs,
  },
  metaItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  metaText: {
    ...typography.caption,
    flex: 1,
  },
});
