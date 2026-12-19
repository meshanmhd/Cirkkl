import React, { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import type { Tabs } from "expo-router";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import {
  CalendarFold,
  Compass,
  House,
  Search,
  Settings2,
  User,
  type LucideIcon,
} from "lucide-react-native";
import { useAuth } from "@/src/context/AuthContext";
import { colors, radius } from "@/src/theme";

type TabBarProps = Parameters<NonNullable<React.ComponentProps<typeof Tabs>["tabBar"]>>[0];

const TAB_ICONS: Record<string, LucideIcon> = {
  index: House,
  events: CalendarFold,
  organisation: Compass,
  managing: Settings2,
  profile: User,
};

const VISIBLE_TABS = new Set(Object.keys(TAB_ICONS));
const PILL_PADDING = 5;
const PILL_BORDER = 1;
const ROW_GAP = 10;
const BAR_HEIGHT = 66;
const INDICATOR_HEIGHT = BAR_HEIGHT - PILL_PADDING * 2;
const SLIDE_DURATION_MS = 220;

export function FloatingTabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
  insets,
}: TabBarProps) {
  const bottomOffset = Math.max(insets.bottom, 14);
  const { isManagingEvents } = useAuth();
  const [pillWidth, setPillWidth] = useState(0);
  const [searchSelected, setSearchSelected] = useState(false);
  const hasInitialized = useRef(false);

  const visibleRoutes = state.routes.filter((route) => {
    if (!VISIBLE_TABS.has(route.name)) return false;
    if (route.name === "managing" && !isManagingEvents) return false;
    return true;
  });
  const currentKey = state.routes[state.index]?.key;
  const activeVisibleIndex = Math.max(
    0,
    visibleRoutes.findIndex((route) => route.key === currentKey),
  );

  const trackInset = PILL_PADDING + PILL_BORDER;
  const trackWidth = Math.max(0, pillWidth - trackInset * 2);
  const tabWidth = visibleRoutes.length > 0 ? trackWidth / visibleRoutes.length : 0;

  const indicatorX = useSharedValue(0);
  const indicatorWidth = useSharedValue(0);

  useEffect(() => {
    if (pillWidth <= 0 || tabWidth <= 0) return;

    const targetX = searchSelected
      ? pillWidth + ROW_GAP + PILL_PADDING
      : trackInset + activeVisibleIndex * tabWidth;
    const targetWidth = searchSelected ? INDICATOR_HEIGHT : tabWidth;

    if (!hasInitialized.current) {
      hasInitialized.current = true;
      indicatorX.value = targetX;
      indicatorWidth.value = targetWidth;
      return;
    }

    const timingConfig = {
      duration: SLIDE_DURATION_MS,
      easing: Easing.out(Easing.cubic),
    };
    indicatorX.value = withTiming(targetX, timingConfig);
    indicatorWidth.value = withTiming(targetWidth, timingConfig);
  }, [
    activeVisibleIndex,
    pillWidth,
    searchSelected,
    tabWidth,
    trackInset,
    indicatorX,
    indicatorWidth,
  ]);

  const indicatorStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: indicatorX.value }],
    width: indicatorWidth.value,
  }));

  const handleSearchPress = () => {
    setSearchSelected((prev) => !prev);
  };

  return (
    <View pointerEvents="box-none" style={[styles.wrapper, { bottom: bottomOffset }]}>
      <View style={styles.row}>
        {/* Background surfaces */}
        <View pointerEvents="none" style={styles.bgRow}>
          <View
            style={styles.pillBg}
            onLayout={(e) => setPillWidth(e.nativeEvent.layout.width)}
          />
          <View style={styles.searchBg} />
        </View>

        {/* Single sliding black indicator spanning pill -> search */}
        {tabWidth > 0 && (
          <Animated.View
            pointerEvents="none"
            style={[styles.activeIndicator, indicatorStyle]}
          />
        )}

        {/* Interactive icons layer */}
        <View style={styles.fgRow}>
          <View style={styles.pillFg}>
            {visibleRoutes.map((route) => {
              const isFocused = !searchSelected && route.key === currentKey;
              const { options } = descriptors[route.key];
              const Icon = TAB_ICONS[route.name];

              const onPress = () => {
                const wasSearchSelected = searchSelected;
                setSearchSelected(false);
                const event = emitter.emit({
                  type: "tabPress",
                  target: route.key,
                  canPreventDefault: true,
                });

                if ((wasSearchSelected || route.key !== currentKey) && !event.defaultPrevented) {
                  navigateToTab(route.key);
                }
              };

              const onLongPress = () => {
                emitter.emit({
                  type: "tabLongPress",
                  target: route.key,
                });
              };

              return (
                <Pressable
                  key={route.key}
                  accessibilityRole="tab"
                  accessibilityState={isFocused ? { selected: true } : { selected: false }}
                  accessibilityLabel={options.tabBarAccessibilityLabel ?? options.title ?? route.name}
                  onPress={onPress}
                  onLongPress={onLongPress}
                  style={({ pressed }) => [
                    styles.tabItem,
                    pressed && !isFocused && styles.tabItemPressed,
                  ]}
                >
                  <Icon
                    size={22}
                    color={isFocused ? colors.white : colors.textSecondary}
                    strokeWidth={isFocused ? 2.2 : 1.85}
                  />
                </Pressable>
              );
            })}
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Search"
            accessibilityState={{ selected: searchSelected }}
            onPress={handleSearchPress}
            style={({ pressed }) => [
              styles.searchFg,
              pressed && !searchSelected && styles.tabItemPressed,
            ]}
          >
            <Search
              size={22}
              color={searchSelected ? colors.white : colors.textSecondary}
              strokeWidth={searchSelected ? 2.2 : 1.85}
            />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const ambientBlur = {
  boxShadow: "0 0 18px 0 rgba(17, 17, 17, 0.08)",
};

const styles = StyleSheet.create({
  wrapper: {
    position: "absolute",
    left: 16,
    right: 16,
    alignItems: "center",
  },
  row: {
    width: "100%",
    maxWidth: 440,
    height: BAR_HEIGHT,
    position: "relative",
  },
  bgRow: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: ROW_GAP,
    zIndex: 0,
  },
  pillBg: {
    flex: 1,
    height: BAR_HEIGHT,
    backgroundColor: colors.surface,
    borderRadius: radius.full,
    borderWidth: PILL_BORDER,
    borderColor: colors.border,
    ...ambientBlur,
  },
  searchBg: {
    width: BAR_HEIGHT,
    height: BAR_HEIGHT,
    backgroundColor: colors.surface,
    borderRadius: radius.full,
    borderWidth: PILL_BORDER,
    borderColor: colors.border,
    ...ambientBlur,
  },
  activeIndicator: {
    position: "absolute",
    left: 0,
    top: PILL_PADDING,
    height: INDICATOR_HEIGHT,
    backgroundColor: colors.primary,
    borderRadius: radius.full,
    zIndex: 1,
  },
  fgRow: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: ROW_GAP,
    zIndex: 2,
  },
  pillFg: {
    flex: 1,
    height: BAR_HEIGHT,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: PILL_PADDING + PILL_BORDER,
  },
  tabItem: {
    flex: 1,
    height: INDICATOR_HEIGHT,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  tabItemPressed: {
    opacity: 0.65,
  },
  searchFg: {
    width: BAR_HEIGHT,
    height: BAR_HEIGHT,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
});
