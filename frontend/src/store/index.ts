// Zustand store для управления состоянием приложения

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Server, Entity, Folder, FCMCredentials, EntityType } from '../types';

interface AppState {
  // FCM
  fcmCredentials: FCMCredentials | null;
  setFCMCredentials: (credentials: FCMCredentials) => void;
  clearFCMCredentials: () => void;
  resetAll: () => void;

  // Servers
  servers: Record<string, Server>; // key: "ip:port"
  addServer: (server: Server) => void;
  updateServerConnection: (serverKey: string, connected: boolean) => void;

  // Entities
  entities: Record<number, Entity>; // key: entity_id
  addEntity: (entity: Entity) => void;
  updateEntity: (entityId: number, updates: Partial<Entity>) => void;
  removeEntity: (entityId: number) => void;
  setEntityName: (entityId: number, name: string) => void;

  // Folders
  folders: Record<string, Folder>; // key: folder_id
  addFolder: (folder: Folder) => void;
  removeFolder: (folderId: string) => void;
  addEntityToFolder: (folderId: string, entityId: number) => void;
  removeEntityFromFolder: (folderId: string, entityId: number) => void;
  updateFolderName: (folderId: string, name: string) => void;

  // Helpers
  getEntitiesByServer: (serverKey: string) => Entity[];
  getEntitiesInFolder: (folderId: string) => Entity[];
  getEntitiesNotInFolder: (serverKey: string, type?: EntityType) => Entity[];
  getFoldersByServer: (serverKey: string) => Folder[];

  // Aggregated storage items for Storage Monitor folders
  getAggregatedStorageItems: (folderId: string) => Record<number, number>; // item_id -> total quantity

  // Clear all data
  clearAll: () => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      // Initial state
      fcmCredentials: null,
      servers: {},
      entities: {},
      folders: {},

      // FCM actions
      setFCMCredentials: (credentials) => set({ fcmCredentials: credentials }),
      clearFCMCredentials: () => set({ fcmCredentials: null }),

      // Server actions
      addServer: (server) =>
        set((state) => ({
          servers: { ...state.servers, [server.key]: server },
        })),

      updateServerConnection: (serverKey, connected) =>
        set((state) => ({
          servers: {
            ...state.servers,
            [serverKey]: { ...state.servers[serverKey], connected },
          },
        })),

      // Entity actions
      addEntity: (entity) =>
        set((state) => ({
          entities: { ...state.entities, [entity.id]: entity },
        })),

      updateEntity: (entityId, updates) =>
        set((state) => ({
          entities: {
            ...state.entities,
            [entityId]: { ...state.entities[entityId], ...updates },
          },
        })),

      removeEntity: (entityId) =>
        set((state) => {
          const newEntities = { ...state.entities };
          delete newEntities[entityId];
          return { entities: newEntities };
        }),

      setEntityName: (entityId, name) =>
        set((state) => ({
          entities: {
            ...state.entities,
            [entityId]: { ...state.entities[entityId], name },
          },
        })),

      // Folder actions
      addFolder: (folder) =>
        set((state) => ({
          folders: { ...state.folders, [folder.id]: folder },
        })),

      removeFolder: (folderId) =>
        set((state) => {
          const newFolders = { ...state.folders };
          const folder = newFolders[folderId];

          // Remove folderId from entities
          const newEntities = { ...state.entities };
          folder.entityIds.forEach((entityId) => {
            if (newEntities[entityId]) {
              newEntities[entityId] = { ...newEntities[entityId], folderId: undefined };
            }
          });

          delete newFolders[folderId];
          return { folders: newFolders, entities: newEntities };
        }),

      addEntityToFolder: (folderId, entityId) =>
        set((state) => {
          const folder = state.folders[folderId];
          if (!folder || folder.entityIds.includes(entityId)) return state;

          return {
            folders: {
              ...state.folders,
              [folderId]: {
                ...folder,
                entityIds: [...folder.entityIds, entityId],
              },
            },
            entities: {
              ...state.entities,
              [entityId]: { ...state.entities[entityId], folderId },
            },
          };
        }),

      removeEntityFromFolder: (folderId, entityId) =>
        set((state) => {
          const folder = state.folders[folderId];
          if (!folder) return state;

          return {
            folders: {
              ...state.folders,
              [folderId]: {
                ...folder,
                entityIds: folder.entityIds.filter((id) => id !== entityId),
              },
            },
            entities: {
              ...state.entities,
              [entityId]: { ...state.entities[entityId], folderId: undefined },
            },
          };
        }),

      updateFolderName: (folderId, name) =>
        set((state) => ({
          folders: {
            ...state.folders,
            [folderId]: { ...state.folders[folderId], name },
          },
        })),

      // Helper functions
      getEntitiesByServer: (serverKey) => {
        const state = get();
        return Object.values(state.entities).filter((e) => e.server === serverKey);
      },

      getEntitiesInFolder: (folderId) => {
        const state = get();
        const folder = state.folders[folderId];
        if (!folder) return [];
        return folder.entityIds.map((id) => state.entities[id]).filter(Boolean);
      },

      getEntitiesNotInFolder: (serverKey, type) => {
        const state = get();
        return Object.values(state.entities).filter(
          (e) => e.server === serverKey && !e.folderId && (!type || e.type === type)
        );
      },

      getFoldersByServer: (serverKey) => {
        const state = get();
        return Object.values(state.folders).filter((f) => f.server === serverKey);
      },

      getAggregatedStorageItems: (folderId) => {
        const entities = get().getEntitiesInFolder(folderId);
        const aggregated: Record<number, number> = {};

        entities.forEach((entity) => {
          if (entity.items) {
            entity.items.forEach((item) => {
              aggregated[item.item_id] = (aggregated[item.item_id] || 0) + item.quantity;
            });
          }
        });

        return aggregated;
      },

      clearAll: () =>
        set({
          servers: {},
          entities: {},
          folders: {},
        }),

      resetAll: () =>
        set({
          fcmCredentials: null,
          servers: {},
          entities: {},
          folders: {},
        }),
    }),
    {
      name: 'rustplus-storage',
      partialize: (state) => ({
        fcmCredentials: state.fcmCredentials,
        folders: state.folders,
        entities: state.entities, // Сохраняем entities с пользовательскими именами
      }),
    }
  )
);
