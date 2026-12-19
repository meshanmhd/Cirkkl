import React, { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { usePathname, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Bell, Ticket } from "lucide-react-native";
import { colors, radius } from "@/src/theme";

const PILL_HEIGHT = 46;
const PILL_PADDING = 4;
const ITEM_SIZE = PILL_HEIGHT - PILL_PADDING * 2 - 2;

interface TopActionPillProps {
  hasUnreadNotifications?: boolean;
}

export function TopActionPill({ hasUnreadNotifications = true }: TopActionPillProps) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const pathname = usePathname();
  const [bellSelected, setBellSelected] = useState(false);

  const isPillVisible =
    pathname === "/" ||
    pathname === "/index" ||
    pathname === "/joined" ||
    pathname === "/notifications";
  const isTicketActive = !bellSelected && pathname === "/joined";
  const isBellActive = bellSelected || pathname === "/notifications";

  useEffect(() => {
    setBellSelected(false);
  }, [pathname]);

  if (!isPillVisible) {
    return null;
  }

  const topOffset = Math.max(insets.top, 12) + 6;

  const handleBellPress = () => {
    setBellSelected((prev) => !prev);
  };

  const handleTicketPress = () => {
    setBellSelected(false);
    router.push("/(tabs)/joined");
  };

  return (
    <View pointerEvents="box-none" style={[styles.wrapper, { top: topOffset }]}>
      <View style={styles.pill}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Notifications"
          accessibilityState={{ selected: isBellActive }}
          onPress={handleBellPress}
          style={({ pressed }) => [
            styles.item,
            isBellActive && styles.itemSelected,
            pressed && !isBellActive && styles.itemPressed,
          ]}
        >
          <Bell
            size={19}
            color={isBellActive ? colors.white : colors.text}
            strokeWidth={isBellActive ? 2.1 : 1.9}
          />
          {hasUnreadNotifications && (
            <View
              style={[
                styles.redDot,
                { borderColor: isBellActive ? colors.primary : colors.surface },
              ]}
            />
          )}
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="My tickets"
          accessibilityState={{ selected: isTicketActive }}
          onPress={handleTicketPress}
          style={({ pressed }) => [
            styles.item,
            isTicketActive && styles.itemSelected,
            pressed && !isTicketActive && styles.itemPressed,
          ]}
        >
          <View style={styles.ticketRotate}>
            <Ticket
              size={19}
              color={isTicketActive ? colors.white : colors.text}
              strokeWidth={isTicketActive ? 2.1 : 1.9}
            />
          </View>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: "absolute",
    right: 16,
    zIndex: 20,
  },
  pill: {
    height: PILL_HEIGHT,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surface,
    borderRadius: radius.full,
    paddingHorizontal: PILL_PADDING,
    gap: 2,
    borderWidth: 1,
    borderColor: colors.border,
    boxShadow: "0 0 18px 0 rgba(17, 17, 17, 0.08)",
  },
  item: {
    width: ITEM_SIZE,
    height: ITEM_SIZE,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  itemSelected: {
    backgroundColor: colors.primary,
  },
  itemPressed: {
    backgroundColor: colors.surfaceMuted,
  },
  redDot: {
    position: "absolute",
    top: 7,
    right: 8,
    width: 8,
    height: 8,
    borderRadius: radius.full,
    backgroundColor: colors.danger,
    borderWidth: 1.5,
  },
  ticketRotate: {
    transform: [{ rotate: "90deg" }],
  },
});
