// Hook для работы с RustPlus API

import { useEffect, useCallback } from 'react';
import { api } from '../api/rustplus';
import { useAppStore } from '../store';
import { EntityType } from '../types';
import type {
  ServerPairedMessage,
  ServerConnectedMessage,
  EntityPairedMessage,
  EntityUpdateMessage,
  UserDataLoadedMessage,
  EntityNotRespondingMessage,
} from '../types';

export const useRustPlusAPI = () => {
  const {
    fcmCredentials,
    setFCMCredentials,
    addServer,
    updateServerConnection,
    addEntity,
    updateEntity,
    removeEntity,
  } = useAppStore();

  // Инициализация WebSocket и обработчиков
  useEffect(() => {
    const initAPI = async () => {
      try {
        // Подключаем WebSocket
        await api.connectWebSocket();

        // Регистрируем обработчики событий
        api.on('server_paired', (data: ServerPairedMessage) => {
          console.log('Сервер спарен:', data.server);
          addServer({
            key: data.server,
            ip: data.server.split(':')[0],
            port: data.server.split(':')[1],
            player_id: data.player_id,
            player_token: '',
            connected: false,
          });
          // Автоматически подключаемся к серверу
          api.connectToServer(data.server);
        });

        api.on('server_connected', (data: ServerConnectedMessage) => {
          console.log('Подключено к серверу:', data.server);
          updateServerConnection(data.server, true);
        });

        api.on('entity_paired', (data: EntityPairedMessage) => {
          console.log('Entity спарен:', data.entity_id);
          console.log('Entity paired data:', data);
          // НЕ добавляем entity в store автоматически
          // Entity будет добавлен после подтверждения пользователя в диалоге
          // Событие обрабатывается в MainPageNew.tsx для показа диалога
        });

        api.on('entity_update', (data: EntityUpdateMessage) => {
          console.log('Entity обновлен:', data.entity_id, data.active);
          console.log('Entity type:', data.entity_type);
          console.log('Capacity:', data.capacity);
          console.log('Items:', data.items);
          console.log('Items length:', data.items?.length);
          updateEntity(data.entity_id, {
            value: data.value,
            active: data.active,
            capacity: data.capacity,
            items: data.items,
          });
        });

        api.on('user_data_loaded', (data: UserDataLoadedMessage) => {
          console.log('Данные пользователя загружены:', data);

          // Восстанавливаем серверы
          data.servers.forEach((serverKey) => {
            addServer({
              key: serverKey,
              ip: serverKey.split(':')[0],
              port: serverKey.split(':')[1],
              player_id: data.steam_id,
              player_token: '',
              connected: true,
            });
          });

          // Восстанавливаем entities
          if (data.entities) {
            Object.entries(data.entities).forEach(([key, entityData]) => {
              const entityId = entityData.entity_id;
              const existingEntity = useAppStore.getState().entities[entityId];

              // Если entity уже есть в store (из localStorage), обновляем только данные с бэкенда
              if (existingEntity) {
                updateEntity(entityId, {
                  server: entityData.server,
                  type: entityData.entity_type as EntityType,
                });
              } else {
                // Если entity новый, создаём с дефолтным именем
                addEntity({
                  id: entityId,
                  server: entityData.server,
                  type: entityData.entity_type as EntityType,
                  name: `Entity ${entityId}`,
                  value: 0,
                  active: false,
                });
              }
            });
          }
        });

        api.on('entity_not_responding', (data: EntityNotRespondingMessage) => {
          console.warn('Entity не отвечает:', data.entity_id);
          removeEntity(data.entity_id);
        });

        api.on('entity_confirmed', (data: any) => {
          console.log('Entity подтвержден:', data.entity_id, data.name);
          // Добавляем entity в store после подтверждения
          addEntity({
            id: data.entity_id,
            server: data.server,
            type: data.entity_type as EntityType,
            name: data.name,
            value: 0,
            active: false,
          });
        });
      } catch (error) {
        console.error('Ошибка инициализации API:', error);
      }
    };

    initAPI();

    // Cleanup
    return () => {
      api.disconnectWebSocket();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // Запускаем только один раз

  // Отдельный эффект для автоматического запуска FCM при наличии credentials
  useEffect(() => {
    const startFCMIfNeeded = async () => {
      if (fcmCredentials) {
        console.log('Запускаем FCM с credentials...');
        try {
          await api.startFCM(fcmCredentials);
        } catch (error) {
          console.error('Ошибка запуска FCM:', error);
        }
      }
    };

    startFCMIfNeeded();
  }, [fcmCredentials]); // Запускаем при изменении fcmCredentials

  // Методы для работы с API
  const startFCM = useCallback(async (credentials: any) => {
    setFCMCredentials(credentials);
    return await api.startFCM(credentials);
  }, [setFCMCredentials]);

  const toggleEntity = useCallback(async (server: string, entityId: number) => {
    return await api.toggleEntity(server, entityId);
  }, []);

  const stopEntityListener = useCallback(async (server: string, entityId: number) => {
    await api.stopEntityListener(server, entityId);
    removeEntity(entityId);
  }, [removeEntity]);

  const confirmEntity = useCallback(async (server: string, entityId: number, entityType: number, name: string) => {
    return await api.confirmEntity(server, entityId, entityType, name);
  }, []);

  return {
    startFCM,
    toggleEntity,
    stopEntityListener,
    confirmEntity,
  };
};
