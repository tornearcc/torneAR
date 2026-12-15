import React from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator } from 'react-native';
import { NotificationItem } from './types';

interface NotificationsListSectionProps {
  notifications: NotificationItem[];
  openingNotificationId: string | null;
  onOpenNotification: (item: NotificationItem) => void;
}

function formatDate(dateText: string): string {
  const date = new Date(dateText);
  return date.toLocaleString('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function NotificationsListSection({
  notifications,
  openingNotificationId,
  onOpenNotification,
}: NotificationsListSectionProps) {
  if (notifications.length === 0) {
    return (
      <View className="py-2">
        <Text className="font-ui text-sm text-neutral-on-surface-variant">
          No tenés notificaciones por ahora.
        </Text>
      </View>
    );
  }

  return (
    <>
      {notifications.map((item) => {
        const opening = openingNotificationId === item.id;
        return (
          <TouchableOpacity
            key={item.id}
            onPress={() => onOpenNotification(item)}
            activeOpacity={0.9}
            className={"border-b border-surface-variant py-3.5"}
          >
            <View className="flex-row items-start gap-3">
              <View
                className={`mt-1.5 h-2 w-2 rounded-full ${item.is_read ? 'bg-transparent' : 'bg-brand-primary'
                  }`}
              />
              <View className="flex-1">
                <View className="flex-row items-start justify-between gap-3">
                  <Text
                    numberOfLines={2}
                    className={`flex-1 font-uiBold text-sm ${item.is_read ? 'text-neutral-on-surface-variant' : 'text-neutral-on-surface'
                      }`}
                  >
                    {item.title}
                  </Text>
                  <Text className="mt-0.5 font-ui text-[11px] text-neutral-on-surface-variant">
                    {formatDate(item.created_at)}
                  </Text>
                </View>
                {item.body ? (
                  <Text className="mt-1 font-ui text-[13px] leading-[18px] text-neutral-on-surface-variant">
                    {item.body}
                  </Text>
                ) : null}
                {opening ? (
                  <View className="mt-2 flex-row items-center gap-2">
                    <ActivityIndicator size="small" color="#A0AEA3" />
                    <Text className="font-uiBold text-[11px] text-neutral-on-surface-variant">
                      Abriendo...
                    </Text>
                  </View>
                ) : null}
              </View>
            </View>
          </TouchableOpacity>
        );
      })}
    </>
  );
}
