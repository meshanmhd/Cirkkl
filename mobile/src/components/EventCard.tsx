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
  const isPaid = event.price === "paid";
  const priceLabel = isPaid
    ? event.priceAmount != null
      ? `₹${event.priceAmount}`
      : "Paid"
    : "Free";

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      {/* 16:9 Image & Free/Paid Badge */}
      <View style={styles.imageWrapper}>
        {event.image ? (
          <Image source={{ uri: event.image }} style={styles.image} resizeMode="cover" />
        ) : (
          <View style={[styles.image, styles.imagePlaceholder]}>
            <Ionicons name="calendar-outline" size={32} color={colors.textMuted} />
          </View>
        )}

        <View
          style={[
            styles.priceBadge,
            isPaid ? styles.paidBadge : styles.freeBadge,
          ]}
        >
          <Text style={[styles.priceText, isPaid ? styles.paidText : styles.freeText]}>
            {priceLabel}
          </Text>
        </View>
      </View>

      {/* Details */}
      <View style={styles.content}>
        {/* Title with signature #cfe467 left accent bar */}
        <View style={styles.titleBlock}>
          <View style={styles.accentBar} />
          <View style={styles.titleTextWrap}>
            <View style={styles.orgRow}>
              {event.visibility === "private" ? (
                <Ionicons name="lock-closed" size={11} color={colors.textSecondary} />
              ) : null}
              {event.organizer ? (
                <Text style={styles.organizer} numberOfLines={1}>
                  {event.organizer}
                </Text>
              ) : null}
            </View>
            <Text style={styles.title} numberOfLines={1}>
              {event.title}
            </Text>
          </View>
        </View>

        {/* Icon-box metadata rows matching web EventCard */}
        <View style={styles.metaList}>
          {event.time ? (
            <View style={styles.metaRow}>
              <View style={styles.iconBox}>
                <Ionicons name="time-outline" size={16} color={colors.text} />
              </View>
              <View style={styles.metaTextWrap}>
                <Text style={styles.metaLabel}>Time</Text>
                <Text style={styles.metaValue} numberOfLines={1}>
                  {event.time}
                </Text>
              </View>
            </View>
          ) : null}

          <View style={styles.metaRow}>
            <View style={styles.iconBox}>
              <Ionicons name="calendar-outline" size={16} color={colors.text} />
            </View>
            <View style={styles.metaTextWrap}>
              <Text style={styles.metaLabel}>Date</Text>
              <Text style={styles.metaValue} numberOfLines={1}>
                {event.date}
              </Text>
            </View>
          </View>

          <View style={styles.metaRow}>
            <View style={styles.iconBox}>
              <Ionicons name="location-outline" size={16} color={colors.text} />
            </View>
            <View style={styles.metaTextWrap}>
              <Text style={styles.metaLabel}>Venue</Text>
              <Text style={styles.metaValue} numberOfLines={1}>
                {event.location}
              </Text>
            </View>
          </View>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
    marginBottom: spacing.lg,
  },
  pressed: {
    borderColor: colors.borderHover,
    opacity: 0.96,
  },
  imageWrapper: {
    position: "relative",
    width: "100%",
    aspectRatio: 16 / 9,
    backgroundColor: colors.surfaceMuted,
  },
  image: {
    width: "100%",
    height: "100%",
  },
  imagePlaceholder: {
    alignItems: "center",
    justifyContent: "center",
  },
  priceBadge: {
    position: "absolute",
    top: spacing.md,
    right: spacing.md,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  freeBadge: {
    backgroundColor: "rgba(255, 255, 255, 0.95)",
    borderColor: "rgba(229, 229, 234, 0.8)",
  },
  paidBadge: {
    backgroundColor: "rgba(17, 17, 17, 0.92)",
    borderColor: "rgba(255, 255, 255, 0.12)",
  },
  priceText: {
    fontSize: 11,
    fontWeight: "600",
    letterSpacing: 0.3,
  },
  freeText: {
    color: colors.text,
  },
  paidText: {
    color: colors.white,
  },
  content: {
    padding: spacing.xl,
    gap: spacing.lg,
  },
  titleBlock: {
    position: "relative",
    paddingLeft: 14,
    minHeight: 44,
    justifyContent: "center",
  },
  accentBar: {
    position: "absolute",
    left: 0,
    top: 2,
    bottom: 2,
    width: 4,
    borderRadius: radius.full,
    backgroundColor: colors.accent,
  },
  titleTextWrap: {
    gap: 2,
  },
  orgRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  organizer: {
    fontSize: 10.5,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.6,
    color: colors.textSecondary,
  },
  title: {
    ...typography.h3,
  },
  metaList: {
    gap: spacing.md,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  metaTextWrap: {
    flex: 1,
    justifyContent: "center",
  },
  metaLabel: {
    fontSize: 12,
    fontWeight: "500",
    color: colors.textSecondary,
  },
  metaValue: {
    fontSize: 13,
    fontWeight: "500",
    color: colors.text,
  },
});
