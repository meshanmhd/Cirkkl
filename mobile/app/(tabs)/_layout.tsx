import React from "react";
import { View } from "react-native";
import { Tabs } from "expo-router";
import { FloatingTabBar } from "@/src/components/FloatingTabBar";
import { TopActionPill } from "@/src/components/TopActionPill";

export default function TabLayout() {
  return (
    <View style={{ flex: 1 }}>
      <Tabs
        tabBar={(props) => <FloatingTabBar {...props} />}
        screenOptions={{
          headerShown: false,
          tabBarShowLabel: false,
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: "Home",
          }}
        />
        <Tabs.Screen
          name="events"
          options={{
            title: "Events",
          }}
        />
        <Tabs.Screen
          name="organisation"
          options={{
            title: "Organisation",
          }}
        />
        <Tabs.Screen
          name="managing"
          options={{
            title: "Managing",
          }}
        />
        <Tabs.Screen
          name="profile"
          options={{
            title: "Profile",
          }}
        />
        <Tabs.Screen
          name="joined"
          options={{
            href: null,
            title: "Joined",
          }}
        />
      </Tabs>
      <TopActionPill />
    </View>
  );
}
