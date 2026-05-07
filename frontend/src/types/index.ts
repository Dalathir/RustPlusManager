// Типы для RustPlus приложения

export interface Server {
  key: string; // "ip:port"
  ip: string;
  port: string;
  player_id: string;
  player_token: string;
  connected: boolean;
}

export interface Entity {
  id: number;
  server: string; // "ip:port"
  type: EntityType;
  name: string; // Пользовательское имя
  value: number;
  active: boolean;
  capacity?: number;
  items?: StorageItem[];
  folderId?: string; // ID папки, если entity в папке
}

export interface StorageItem {
  item_id: number;
  quantity: number;
  item_is_blueprint: boolean;
}

export enum EntityType {
  SmartSwitch = 1,
  SmartAlarm = 2,
  StorageMonitor = 3,
}

export interface Folder {
  id: string;
  name: string;
  type: EntityType;
  entityIds: number[]; // ID entities в папке
  server: string; // "ip:port"
}

export interface FCMCredentials {
  keys: {
    privateKey: string;
    publicKey: string;
    authSecret: string;
  };
  fcm: {
    token: string;
    pushSet: string;
  };
}

// WebSocket события
export interface WSMessage {
  type: 'server_paired' | 'server_connected' | 'entity_paired' | 'entity_update' | 'user_data_loaded' | 'notification' | 'entity_not_responding';
}

export interface ServerPairedMessage extends WSMessage {
  type: 'server_paired';
  server: string;
  player_id: string;
}

export interface ServerConnectedMessage extends WSMessage {
  type: 'server_connected';
  server: string;
}

export interface EntityPairedMessage extends WSMessage {
  type: 'entity_paired';
  server: string;
  entity_id: number;
  entity_type: number;
}

export interface EntityUpdateMessage extends WSMessage {
  type: 'entity_update';
  server: string;
  entity_id: number;
  entity_type: number;
  value: number;
  active: boolean;
  capacity?: number;
  items?: StorageItem[];
}

export interface UserDataLoadedMessage extends WSMessage {
  type: 'user_data_loaded';
  steam_id: string;
  servers: string[];
  entities: Record<string, {
    server: string;
    entity_id: number;
    entity_type: number;
  }>;
  entities_count: number;
  message: string;
}

export interface EntityNotRespondingMessage extends WSMessage {
  type: 'entity_not_responding';
  server: string;
  entity_id: number;
  message: string;
}
