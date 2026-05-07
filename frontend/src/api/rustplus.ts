// API клиент для RustPlus Backend

import type { FCMCredentials } from '../types';

const API_URL = 'http://localhost:8000';
const WS_URL = 'ws://localhost:8000';

export class RustPlusAPI {
  private userId: number;
  private ws: WebSocket | null = null;
  private eventHandlers: Map<string, Array<(data: any) => void>> = new Map();
  private reconnectTimeout: NodeJS.Timeout | null = null;

  constructor(userId: number = 1) {
    this.userId = userId;
  }

  // WebSocket методы
  connectWebSocket(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(`${WS_URL}/ws/${this.userId}`);

      this.ws.onopen = () => {
        console.log('WebSocket подключен');
        resolve();
      };

      this.ws.onerror = (error) => {
        console.error('WebSocket ошибка:', error);
        reject(error);
      };

      this.ws.onmessage = (event) => {
        const data = JSON.parse(event.data);
        console.log('Получено сообщение:', data);
        this.handleMessage(data);
      };

      this.ws.onclose = () => {
        console.log('WebSocket отключен');
        // Автоматическое переподключение через 5 секунд
        this.reconnectTimeout = setTimeout(() => {
          console.log('Переподключение WebSocket...');
          this.connectWebSocket().catch(console.error);
        }, 5000);
      };
    });
  }

  disconnectWebSocket() {
    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }

  private handleMessage(data: any) {
    const handlers = this.eventHandlers.get(data.type);
    if (handlers) {
      handlers.forEach(handler => handler(data));
    }
  }

  on(eventType: string, handler: (data: any) => void) {
    if (!this.eventHandlers.has(eventType)) {
      this.eventHandlers.set(eventType, []);
    }
    this.eventHandlers.get(eventType)!.push(handler);
  }

  off(eventType: string, handler?: (data: any) => void) {
    if (!handler) {
      // Удаляем все обработчики для этого типа события
      this.eventHandlers.delete(eventType);
    } else {
      // Удаляем конкретный обработчик
      const handlers = this.eventHandlers.get(eventType);
      if (handlers) {
        const index = handlers.indexOf(handler);
        if (index > -1) {
          handlers.splice(index, 1);
        }
        if (handlers.length === 0) {
          this.eventHandlers.delete(eventType);
        }
      }
    }
  }

  // REST API методы
  async startFCM(fcmCredentials: FCMCredentials) {
    const response = await fetch(`${API_URL}/start/${this.userId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fcm_credentials: fcmCredentials }),
    });
    return await response.json();
  }

  async stopFCM() {
    const response = await fetch(`${API_URL}/stop/${this.userId}`, {
      method: 'POST',
    });
    return await response.json();
  }

  async connectToServer(serverKey: string) {
    const response = await fetch(
      `${API_URL}/connect/${this.userId}?server_key=${encodeURIComponent(serverKey)}`,
      { method: 'POST' }
    );
    return await response.json();
  }

  async addEntityListener(server: string, entityId: number, entityType: number) {
    const response = await fetch(`${API_URL}/entity/listen/${this.userId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        server,
        entity_id: entityId,
        entity_type: entityType,
      }),
    });
    return await response.json();
  }

  async confirmEntity(server: string, entityId: number, entityType: number, name: string) {
    const response = await fetch(
      `${API_URL}/entity/confirm/${this.userId}?server=${encodeURIComponent(server)}&entity_id=${entityId}&entity_type=${entityType}&name=${encodeURIComponent(name)}`,
      { method: 'POST' }
    );
    return await response.json();
  }

  async toggleEntity(server: string, entityId: number) {
    const response = await fetch(`${API_URL}/entity/toggle/${this.userId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        server,
        entity_id: entityId,
      }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.detail || `HTTP ${response.status}`);
    }

    return await response.json();
  }

  async stopEntityListener(server: string, entityId: number) {
    const response = await fetch(
      `${API_URL}/entity/listen/${this.userId}?server=${encodeURIComponent(server)}&entity_id=${entityId}`,
      { method: 'DELETE' }
    );
    return await response.json();
  }

  async getStatus() {
    const response = await fetch(`${API_URL}/status/${this.userId}`);
    return await response.json();
  }

  async healthCheck() {
    const response = await fetch(`${API_URL}/health`);
    return await response.json();
  }
}

// Singleton instance
export const api = new RustPlusAPI();
