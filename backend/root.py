from fastapi import FastAPI, WebSocket, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
from pydantic import BaseModel
import asyncio
import json
from typing import Dict, Optional
import logging
import threading
from pathlib import Path

from rustplus import FCMListener, ServerDetails, RustSocket
from rustplus.events import EntityEventPayload as EntityEventManager
from rustplus.identification import RegisteredListener

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Путь к файлу с данными пользователей
USERS_DATA_FILE = Path(__file__).parent / "users_data.json"

# Функции для работы с хранилищем
def load_users_data() -> dict:
    """Загрузить данные всех пользователей из файла"""
    try:
        if USERS_DATA_FILE.exists():
            with open(USERS_DATA_FILE, 'r', encoding='utf-8') as f:
                data = json.load(f)
                logger.info(f"Загружены данные {len(data)} пользователей")
                return data
        return {}
    except Exception as e:
        logger.error(f"Ошибка загрузки данных пользователей: {e}")
        return {}

def save_users_data(data: dict):
    """Сохранить данные всех пользователей в файл"""
    try:
        with open(USERS_DATA_FILE, 'w', encoding='utf-8') as f:
            json.dump(data, f, indent=2, ensure_ascii=False)
        logger.info(f"Сохранены данные {len(data)} пользователей")
    except Exception as e:
        logger.error(f"Ошибка сохранения данных пользователей: {e}")

def save_user_data(steam_id: str, servers: dict, entities: dict):
    """Сохранить данные конкретного пользователя"""
    all_data = load_users_data()
    all_data[steam_id] = {
        'servers': servers,
        'entities': entities
    }
    save_users_data(all_data)

def get_user_data(steam_id: str) -> Optional[dict]:
    """Получить данные конкретного пользователя"""
    all_data = load_users_data()
    return all_data.get(steam_id)

# Подавляем ошибки RequestError('not_found') из rustplus
def custom_exception_handler(loop, context):
    exception = context.get('exception')
    if exception:
        # Игнорируем RequestError с not_found - это нормальная ситуация для уничтоженных объектов
        if 'RequestError' in str(type(exception).__name__) and 'not_found' in str(exception):
            logger.info(f"Объект не найден (уничтожен), игнорируем ошибку")
            return
    # Для остальных ошибок используем стандартный обработчик
    loop.default_exception_handler(context)

# Патч для автоматического создания event loop в потоках
class AutoEventLoopPolicy(asyncio.DefaultEventLoopPolicy):
    def get_event_loop(self):
        try:
            return super().get_event_loop()
        except RuntimeError:
            # Создаем новый event loop если его нет
            loop = self.new_event_loop()
            self.set_event_loop(loop)
            # Устанавливаем кастомный обработчик исключений
            loop.set_exception_handler(custom_exception_handler)
            return loop

asyncio.set_event_loop_policy(AutoEventLoopPolicy())

main_loop = None


@asynccontextmanager
async def lifespan(app: FastAPI):
    global main_loop
    main_loop = asyncio.get_running_loop()
    # Устанавливаем кастомный обработчик исключений для главного loop
    main_loop.set_exception_handler(custom_exception_handler)
    yield
    # Cleanup при остановке
    for user_data in users.values():
        await user_data.cleanup()


app = FastAPI(lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Разрешаем все origins для тестирования
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class Manager:
    def __init__(self):
        self.connections: Dict[int, WebSocket] = {}

    async def send_to_user(self, user_id: int, msg: dict):
        """Отправить сообщение конкретному пользователю"""
        ws = self.connections.get(user_id)
        if ws:
            try:
                await ws.send_text(json.dumps(msg))
            except Exception as e:
                logger.error(f"Ошибка отправки сообщения пользователю {user_id}: {e}")
                del self.connections[user_id]


manager = Manager()


class UserSession:
    """Сессия пользователя с FCM, серверами и entities"""

    def __init__(self, user_id: int, fcm_listener, steam_id: str = None):
        self.user_id = user_id
        self.steam_id = steam_id  # Steam ID пользователя
        self.fcm_listener = fcm_listener
        self.servers: Dict[str, ServerDetails] = {}
        self.rust_sockets: Dict[str, RustSocket] = {}
        self.entity_listeners: Dict[str, RegisteredListener] = {}  # key: "server_key:entity_id"
        self.entity_states: Dict[str, bool] = {}  # Храним последнее состояние entity
        self.socket_thread = None
        self.socket_loop = None

    def set_steam_id(self, steam_id: str):
        """Установить Steam ID и загрузить сохраненные данные"""
        self.steam_id = steam_id
        logger.info(f"Steam ID установлен для user {self.user_id}: {steam_id}")

        # Загружаем сохраненные данные
        user_data = get_user_data(steam_id)
        if user_data:
            logger.info(f"Найдены сохраненные данные для Steam ID {steam_id}")
            # Восстанавливаем серверы
            saved_servers = user_data.get('servers', {})
            for server_key, server_info in saved_servers.items():
                self.servers[server_key] = ServerDetails(
                    server_info['ip'],
                    server_info['port'],
                    server_info['player_id'],
                    server_info['player_token']
                )
            logger.info(f"Восстановлено {len(self.servers)} серверов")

            # Запускаем автоматическое восстановление подключений в фоне
            if main_loop:
                asyncio.run_coroutine_threadsafe(
                    self.restore_saved_data(),
                    main_loop
                )

            # Возвращаем информацию о сохраненных данных
            return {
                'servers': list(saved_servers.keys()),
                'entities': user_data.get('entities', {})
            }
        return None

    async def restore_saved_data(self):
        """Автоматически переподключиться к сохраненным серверам и восстановить слушатели"""
        if not self.steam_id:
            logger.warning(f"Невозможно восстановить данные: Steam ID не установлен")
            return

        user_data = get_user_data(self.steam_id)
        if not user_data:
            logger.info(f"Нет сохраненных данных для восстановления")
            return

        logger.info(f"Начинаем восстановление данных для Steam ID {self.steam_id}")

        # Переподключаемся к серверам
        saved_servers = user_data.get('servers', {})
        for server_key, server_info in saved_servers.items():
            try:
                server_details = self.servers.get(server_key)
                if server_details:
                    logger.info(f"Переподключение к серверу {server_key}...")
                    await self.connect_to_server(server_key, server_details)
                    # Небольшая задержка между подключениями
                    await asyncio.sleep(0.5)
            except Exception as e:
                logger.error(f"Ошибка переподключения к серверу {server_key}: {e}")

        # Восстанавливаем слушатели entities
        saved_entities = user_data.get('entities', {})
        logger.info(f"Найдено {len(saved_entities)} сохраненных entities для восстановления")
        for listener_key, entity_info in saved_entities.items():
            try:
                server_key = entity_info['server']
                entity_id = entity_info['entity_id']

                # Определяем тип entity (по умолчанию 1 - Smart Switch)
                entity_type = entity_info.get('entity_type', 1)

                logger.info(f"Восстановление слушателя для entity {entity_id} (тип {entity_type}) на сервере {server_key}...")
                await self.add_entity_listener(server_key, entity_id, entity_type)
                # Небольшая задержка между созданием слушателей
                await asyncio.sleep(0.3)
            except Exception as e:
                logger.error(f"Ошибка восстановления слушателя {listener_key}: {e}")

        logger.info(f"Восстановление данных завершено: {len(self.rust_sockets)} серверов, {len(self.entity_listeners)} слушателей")

    def save_data(self):
        """Сохранить данные пользователя"""
        if not self.steam_id:
            logger.warning(f"Невозможно сохранить данные user {self.user_id}: Steam ID не установлен")
            return

        # Сериализуем серверы
        servers_data = {}
        for server_key, server_details in self.servers.items():
            servers_data[server_key] = {
                'ip': server_details.ip,
                'port': server_details.port,
                'player_id': server_details.player_id,
                'player_token': server_details.player_token
            }

        # Сериализуем entities с сохранением типа устройства
        entities_data = {}
        for listener_key, listener in self.entity_listeners.items():
            # listener_key имеет формат "ip:port:entity_id", разделяем с конца
            parts = listener_key.rsplit(':', 1)
            if len(parts) == 2:
                server_key, entity_id = parts
                # Пытаемся получить тип entity из кэша или используем значение по умолчанию
                entity_type = getattr(listener, 'entity_type', 1)
                entities_data[listener_key] = {
                    'server': server_key,
                    'entity_id': int(entity_id),
                    'entity_type': entity_type
                }

        logger.info(f"Сохраняем данные: {len(servers_data)} серверов, {len(entities_data)} entities")
        logger.info(f"Entity listeners в памяти: {list(self.entity_listeners.keys())}")
        logger.info(f"Entities для сохранения: {list(entities_data.keys())}")
        save_user_data(self.steam_id, servers_data, entities_data)
        logger.info(f"Данные пользователя {self.steam_id} сохранены")

    def _start_socket_thread(self):
        """Запуск отдельного потока с event loop для RustSocket"""
        if self.socket_thread is None or not self.socket_thread.is_alive():
            def run_loop():
                self.socket_loop = asyncio.new_event_loop()
                asyncio.set_event_loop(self.socket_loop)
                # Устанавливаем кастомный обработчик исключений для socket_loop
                self.socket_loop.set_exception_handler(custom_exception_handler)
                logger.info(f"🔄 Запущен отдельный event loop для RustSocket user {self.user_id}")
                self.socket_loop.run_forever()

            self.socket_thread = threading.Thread(target=run_loop, daemon=True)
            self.socket_thread.start()
            # Ждем пока loop запустится
            import time
            time.sleep(0.2)

    async def connect_to_server(self, server_key: str, server_details: ServerDetails):
        """Подключение к серверу Rust и настройка обработчиков событий"""
        try:
            # Запускаем отдельный поток с event loop если еще не запущен
            self._start_socket_thread()

            # Создаем socket в отдельном event loop
            async def _connect():
                socket = RustSocket(server_details)
                await socket.connect()
                self.rust_sockets[server_key] = socket
                logger.info(f"✅ RustSocket подключен к {server_key} в отдельном потоке")

                # Держим соединение открытым
                while True:
                    await asyncio.sleep(1)

            # Запускаем подключение в отдельном loop
            asyncio.run_coroutine_threadsafe(_connect(), self.socket_loop)

            # Ждем немного чтобы подключение установилось
            import time
            time.sleep(1)

            logger.info(f"User {self.user_id} подключен к серверу {server_key}")

            # Отправляем уведомление клиенту
            await manager.send_to_user(self.user_id, {
                "type": "server_connected",
                "server": server_key
            })

            return self.rust_sockets.get(server_key)
        except Exception as e:
            logger.error(f"Ошибка подключения к серверу {server_key}: {e}")
            raise

    async def _keep_socket_alive(self, socket: RustSocket, server_key: str):
        """Фоновая задача для поддержания соединения"""
        logger.info(f"🔄 Запущена задача поддержания соединения для {server_key}")
        try:
            while True:
                await asyncio.sleep(30)  # Проверяем каждые 30 секунд
                # Просто держим event loop активным
        except asyncio.CancelledError:
            logger.info(f"⏹️ Задача поддержания соединения для {server_key} остановлена")
        except Exception as e:
            logger.error(f"Ошибка в задаче поддержания соединения для {server_key}: {e}")

    async def add_entity_listener(self, server_key: str, entity_id: int, entity_type: str):
        """Создание слушателя для entity через глобальный EntityEventManager"""
        logger.info(f"🎯 add_entity_listener вызван для entity {entity_id} (тип {entity_type}) на сервере {server_key}")
        socket = self.rust_sockets.get(server_key)
        server_details = self.servers.get(server_key)

        logger.info(f"Socket существует: {socket is not None}, Server details существует: {server_details is not None}")

        if not socket or not server_details:
            # Пытаемся подключиться
            if not server_details:
                raise ValueError(f"Сервер {server_key} не найден")
            logger.info(f"Подключаемся к серверу {server_key}...")
            socket = await self.connect_to_server(server_key, server_details)

        listener_key = f"{server_key}:{entity_id}"
        logger.info(f"Listener key: {listener_key}")

        # Создаем обработчик события
        async def on_entity_event(payload):
            try:
                logger.info(f"🔔 Событие entity {entity_id}: value={payload.value}, payload={payload}")

                # Для Storage Monitor логируем все доступные атрибуты
                if entity_type == 3 or entity_type == '3':
                    logger.info(f"Storage Monitor {entity_id} детали:")
                    logger.info(f"  - value: {payload.value}")
                    logger.info(f"  - capacity: {getattr(payload, 'capacity', None)}")
                    logger.info(f"  - items: {getattr(payload, 'items', None)}")

                    # Логируем детали каждого предмета
                    items = getattr(payload, 'items', [])
                    if items:
                        for idx, item in enumerate(items):
                            logger.info(f"  - Item {idx}: {item}")
                            logger.info(f"    - Атрибуты: {dir(item)}")
                            logger.info(f"    - item_id: {getattr(item, 'item_id', None)}")
                            logger.info(f"    - quantity: {getattr(item, 'quantity', None)}")
                            logger.info(f"    - item_is_blueprint: {getattr(item, 'item_is_blueprint', None)}")

                    logger.info(f"  - has_protection: {getattr(payload, 'has_protection', None)}")
                    logger.info(f"  - protection_expiry: {getattr(payload, 'protection_expiry', None)}")

                # Сохраняем текущее состояние
                self.entity_states[listener_key] = payload.value

                # Конвертируем items в JSON-сериализуемый формат
                items_list = []
                if hasattr(payload, 'items') and payload.items:
                    for item in payload.items:
                        items_list.append({
                            'item_id': getattr(item, 'item_id', None),
                            'quantity': getattr(item, 'quantity', None),
                            'item_is_blueprint': getattr(item, 'item_is_blueprint', False)
                        })

                logger.info(f"📦 Отправляем items_list: {items_list} (длина: {len(items_list)})")

                # Отправляем обновление клиенту при изменении entity
                # value - это числовое значение (0/1 для switch, количество для storage)
                # active - это булево состояние (включен/выключен)
                message_to_send = {
                    "type": "entity_update",
                    "server": server_key,
                    "entity_id": entity_id,
                    "entity_type": entity_type,
                    "value": payload.value,
                    "active": bool(payload.value),  # Преобразуем в булево
                    "capacity": getattr(payload, 'capacity', None),
                    "items": items_list  # Отправляем сконвертированный список
                }
                logger.info(f"📤 Отправляем сообщение на фронт: {message_to_send}")

                asyncio.run_coroutine_threadsafe(
                    manager.send_to_user(self.user_id, message_to_send),
                    main_loop
                )
            except Exception as e:
                # Если объект не найден, отправляем уведомление на фронт
                if "not_found" in str(e).lower():
                    logger.info(f"Entity {entity_id} не отвечает, отправляем уведомление на фронт")
                    asyncio.run_coroutine_threadsafe(
                        manager.send_to_user(self.user_id, {
                            "type": "entity_not_responding",
                            "server": server_key,
                            "entity_id": entity_id,
                            "message": "Объект не отвечает (возможно уничтожен)"
                        }),
                        main_loop
                    )
                else:
                    logger.info(f"Ошибка обработки события entity {entity_id}: {e}")

        # Регистрируем через глобальный менеджер
        listener = RegisteredListener(str(entity_id), on_entity_event)
        # Сохраняем тип устройства в listener для последующего сохранения
        listener.entity_type = entity_type
        EntityEventManager.HANDLER_LIST.register(listener, server_details)

        # Активируем подписку через get_entity_info в отдельном loop
        async def _activate():
            try:
                info = await socket.get_entity_info(entity_id)
                self.entity_states[listener_key] = info.value
                logger.info(f"Начальное состояние entity {entity_id}: {info.value}")
                logger.info(f"Полная информация entity {entity_id}: {info}")

                # Конвертируем items в JSON-сериализуемый формат
                items_list = []
                if hasattr(info, 'items') and info.items:
                    for item in info.items:
                        items_list.append({
                            'item_id': getattr(item, 'item_id', None),
                            'quantity': getattr(item, 'quantity', None),
                            'item_is_blueprint': getattr(item, 'item_is_blueprint', False)
                        })

                logger.info(f"📦 Начальное состояние - items_list: {items_list} (длина: {len(items_list)})")

                # Отправляем начальное состояние на фронтенд
                initial_message = {
                    "type": "entity_update",
                    "server": server_key,
                    "entity_id": entity_id,
                    "entity_type": entity_type,
                    "value": info.value,
                    "active": bool(info.value),
                    "capacity": getattr(info, 'capacity', None),
                    "items": items_list
                }
                logger.info(f"📤 Отправляем начальное состояние на фронт: {initial_message}")

                asyncio.run_coroutine_threadsafe(
                    manager.send_to_user(self.user_id, initial_message),
                    main_loop
                )
                logger.info(f"Отправлено начальное состояние entity {entity_id} на фронтенд")
            except Exception as e:
                if "not_found" in str(e).lower():
                    logger.info(f"Entity {entity_id} не найден при активации")
                    asyncio.run_coroutine_threadsafe(
                        manager.send_to_user(self.user_id, {
                            "type": "entity_not_responding",
                            "server": server_key,
                            "entity_id": entity_id,
                            "message": "Объект не отвечает (возможно уничтожен)"
                        }),
                        main_loop
                    )
                else:
                    logger.info(f"Не удалось получить начальное состояние entity {entity_id}: {e}")
                self.entity_states[listener_key] = False

        asyncio.run_coroutine_threadsafe(_activate(), self.socket_loop)

        # Сохраняем ссылку на обработчик
        self.entity_listeners[listener_key] = listener
        logger.info(f"Слушатель создан для entity {entity_id} на сервере {server_key}")

        # Сохраняем данные после добавления слушателя
        self.save_data()

    async def toggle_entity(self, server_key: str, entity_id: int):
        """Переключение состояния entity на противоположное"""
        socket = self.rust_sockets.get(server_key)
        if not socket:
            raise ValueError(f"Нет подключения к серверу {server_key}")

        listener_key = f"{server_key}:{entity_id}"

        # Проверяем тип устройства - Storage Monitor (тип 3) нельзя переключать
        # Сначала пытаемся получить информацию об устройстве
        future = asyncio.run_coroutine_threadsafe(
            socket.get_entity_info(entity_id),
            self.socket_loop
        )
        try:
            info = future.result(timeout=5)
            info_str = str(info)

            # Проверяем на ошибку
            if "Error Propagating" in info_str or "not_found" in info_str.lower():
                logger.info(f"Entity {entity_id} не найден")
                await self.stop_entity_listener(server_key, entity_id)
                raise ValueError(f"Entity {entity_id} не найден (возможно уничтожен)")

            # Проверяем тип устройства
            if "type=StorageMonitor" in info_str or "type=Storage" in info_str:
                raise ValueError(f"Storage Monitor нельзя переключать")

            if "type=Alarm" in info_str:
                raise ValueError(f"Smart Alarm нельзя переключать")

        except ValueError:
            raise
        except Exception as e:
            logger.error(f"Ошибка получения информации об entity {entity_id}: {e}")
            raise ValueError(f"Не удалось получить информацию об устройстве")

        # Получаем текущее состояние из info или кэша
        current_state = info.value if info else self.entity_states.get(listener_key)

        if current_state is None:
            current_state = False

        # Переключаем на противоположное
        new_state = not current_state

        # Выполняем команду в отдельном loop и ждем подтверждения
        async def _toggle():
            try:
                # Отправляем команду переключения
                await socket.set_entity_value(entity_id, new_state)
                # Проверяем что объект существует
                info = await socket.get_entity_info(entity_id)
                logger.info(f"Получен ответ от get_entity_info: {info}")

                # Проверяем на ошибку в ответе
                info_str = str(info)
                if "Error Propagating" in info_str or "not_found" in info_str.lower():
                    logger.info(f"Entity {entity_id} не найден (ответ содержит ошибку)")
                    raise ValueError(f"Entity {entity_id} не найден")

                # Возвращаем реальное состояние с сервера
                return info.value
            except ValueError:
                # Пробрасываем ValueError дальше
                raise
            except Exception as e:
                # Ловим другие ошибки
                logger.info(f"Исключение в _toggle: {type(e).__name__}: {e}")
                if "not_found" in str(e).lower() or "RequestError" in str(type(e).__name__):
                    raise ValueError(f"Entity {entity_id} не найден")
                raise

        future = asyncio.run_coroutine_threadsafe(_toggle(), self.socket_loop)
        try:
            actual_state = future.result(timeout=5)
            # Обновляем кэш реальным состоянием с сервера
            self.entity_states[listener_key] = actual_state
            logger.info(f"Entity {entity_id} на {server_key}: переключен на {'включен' if actual_state else 'выключен'}")
            return actual_state
        except ValueError as e:
            # Объект не найден
            logger.info(f"Entity {entity_id} не найден при переключении, удаляем слушатель")
            await self.stop_entity_listener(server_key, entity_id)
            # НЕ отправляем WebSocket уведомление - фронтенд получит ошибку через HTTP
            raise ValueError(f"Entity {entity_id} не найден (возможно уничтожен)")
        except Exception as e:
            error_msg = str(e)
            # Проверяем на not_found в других типах исключений
            if "not_found" in error_msg.lower() or "RequestError" in str(type(e).__name__):
                logger.info(f"Entity {entity_id} не найден при переключении (RequestError), удаляем слушатель")
                await self.stop_entity_listener(server_key, entity_id)
                # НЕ отправляем WebSocket уведомление - фронтенд получит ошибку через HTTP
                raise ValueError(f"Entity {entity_id} не найден (возможно уничтожен)")
            raise

    async def stop_entity_listener(self, server_key: str, entity_id: int):
        """Остановка слушателя entity"""
        listener_key = f"{server_key}:{entity_id}"
        listener = self.entity_listeners.get(listener_key)

        if listener:
            server_details = self.servers.get(server_key)
            if server_details:
                # Отменяем регистрацию из глобального менеджера
                EntityEventManager.HANDLER_LIST.unregister(listener, server_details)

            del self.entity_listeners[listener_key]
            logger.info(f"Слушатель для entity {entity_id} остановлен")

            # Сохраняем изменения
            self.save_data()

    async def cleanup(self):
        """Очистка ресурсов"""
        # Отменяем регистрацию всех слушателей
        for listener_key, listener in self.entity_listeners.items():
            server_key = listener_key.split(':')[0]
            server_details = self.servers.get(server_key)
            if server_details:
                try:
                    EntityEventManager.HANDLER_LIST.unregister(listener, server_details)
                except Exception as e:
                    logger.error(f"Ошибка отмены регистрации {listener_key}: {e}")

        self.entity_listeners.clear()

        # Отключаем все сокеты
        for server_key, socket in self.rust_sockets.items():
            try:
                await socket.disconnect()
                logger.info(f"Отключено от сервера {server_key}")
            except Exception as e:
                logger.error(f"Ошибка отключения от {server_key}: {e}")

        self.rust_sockets.clear()
        logger.info(f"Ресурсы пользователя {self.user_id} очищены")


class FCM(FCMListener):
    def __init__(self, user_id: int, fcm_data):
        # Адаптируем формат данных для FCMListener
        # Ожидаемый формат: {"fcm": {"token": "..."}, "gcm": {"androidId": "...", "securityToken": "..."}}
        super().__init__(fcm_data)
        self.user_id = user_id
        self.steam_id_extracted = False

    def on_notification(self, obj, notification, data_message):
        # Извлекаем Steam ID из первого сообщения (если еще не извлекли)
        user_session = users.get(self.user_id)
        if user_session and not self.steam_id_extracted:
            # Steam ID можно получить из playerId в уведомлениях
            body = json.loads(notification.get('body', '{}'))
            player_id = body.get('playerId')

            if player_id and not user_session.steam_id:
                # Устанавливаем Steam ID (это автоматически загрузит серверы и запустит восстановление)
                user_session.set_steam_id(player_id)
                self.steam_id_extracted = True
                logger.info(f"Steam ID {player_id} автоматически определен из FCM уведомления")

                # Отправляем клиенту информацию о начале восстановления данных
                saved_data = get_user_data(player_id)
                if saved_data:
                    loop = main_loop
                    if loop:
                        message = {
                            "type": "user_data_loaded",
                            "steam_id": player_id,
                            "servers": list(saved_data.get('servers', {}).keys()),
                            "entities": saved_data.get('entities', {}),
                            "entities_count": len(saved_data.get('entities', {})),
                            "message": "Восстановление данных начато автоматически"
                        }
                        logger.info(f"Отправляем user_data_loaded: {message}")
                        asyncio.run_coroutine_threadsafe(
                            manager.send_to_user(self.user_id, message),
                            loop
                        )

        logger.info(f"FCM уведомление для user {self.user_id}: {notification}")

        # Логируем channelId для отладки
        channel_id = notification.get('channelId')
        logger.info(f"Channel ID: {channel_id}")

        body = json.loads(notification['body'])

        if not user_session:
            return

        # Получаем event loop из главного потока
        loop = main_loop
        if not loop:
            logger.error("Main loop не доступен")
            return

        if notification.get('channelId') == 'pairing':
            if body['type'] == 'server':
                ip = body['ip']
                port = body['port']
                player_id = body['playerId']
                player_token = body['playerToken']
                server_key = f'{ip}:{port}'

                server_details = ServerDetails(ip, port, player_id, player_token)
                user_session.servers[server_key] = server_details

                # Сохраняем данные
                user_session.save_data()

                # Отправляем клиенту информацию о сервере
                asyncio.run_coroutine_threadsafe(
                    manager.send_to_user(self.user_id, {
                        "type": "server_paired",
                        "server": server_key,
                        "player_id": player_id
                    }),
                    loop
                )

            elif body.get('type') == 'entity':
                ip = f"{body['ip']}:{body['port']}"
                entity_id = int(body['entityId'])
                entity_type = int(body['entityType'])
                entity_name = body.get('entityName', f'Entity {entity_id}')

                logger.info(f"🔔 Получено уведомление о паре entity {entity_id} (тип {entity_type}) на сервере {ip}")
                logger.info(f"Сервер {ip} в списке серверов: {ip in user_session.servers}")
                logger.info(f"Список серверов: {list(user_session.servers.keys())}")

                if ip in user_session.servers:
                    logger.info(f"📤 Отправляем entity_paired на фронтенд для entity {entity_id}")
                    # Отправляем на frontend запрос на подтверждение
                    asyncio.run_coroutine_threadsafe(
                        manager.send_to_user(self.user_id, {
                            "type": "entity_paired",
                            "server": ip,
                            "entity_id": entity_id,
                            "entity_type": entity_type,
                            "entity_name": entity_name
                        }),
                        loop
                    )
                    logger.info(f"✅ entity_paired отправлен на фронтенд")
                else:
                    logger.warning(f"⚠️ Сервер {ip} не найден в списке серверов пользователя")
        else:
            # Другие уведомления (алармы, события и т.д.)
            asyncio.run_coroutine_threadsafe(
                manager.send_to_user(self.user_id, {
                    "type": "notification",
                    "data": body
                }),
                loop
            )


users: Dict[int, UserSession] = {}



# Pydantic модели для API
class FCMCredentials(BaseModel):
    fcm_credentials: dict


class EntityListener(BaseModel):
    server: str
    entity_id: int
    entity_type: str


class EntityToggle(BaseModel):
    server: str
    entity_id: int


# WebSocket endpoint
@app.websocket("/ws/{user_id}")
async def ws(websocket: WebSocket, user_id: int):
    await websocket.accept()
    manager.connections[user_id] = websocket
    logger.info(f"WebSocket подключен для user {user_id}")
    try:
        while True:
            data = await websocket.receive_text()
            # Можно обрабатывать команды от клиента
            try:
                msg = json.loads(data)
                logger.info(f"Получено сообщение от user {user_id}: {msg}")
            except:
                pass
    except Exception as e:
        logger.error(f"WebSocket ошибка для user {user_id}: {e}")
    finally:
        if user_id in manager.connections:
            del manager.connections[user_id]
        logger.info(f"WebSocket отключен для user {user_id}")


# API endpoints
@app.post("/start/{user_id}")
async def start_fcm(user_id: int, data: FCMCredentials):
    """Запуск FCM listener для пользователя"""
    try:
        # Если пользователь уже существует, возвращаем его текущее состояние
        if user_id in users:
            logger.info(f"User {user_id} уже существует, возвращаем текущее состояние")
            user_session = users[user_id]
            response = {
                "ok": True,
                "message": "FCM уже запущен, возвращаем текущее состояние",
                "user_id": user_id,
                "servers": list(user_session.servers.keys()),
                "connected_servers": list(user_session.rust_sockets.keys()),
                "active_listeners": len(user_session.entity_listeners)
            }

            # Если Steam ID уже известен, добавляем его в ответ
            if user_session.steam_id:
                logger.info(f"Steam ID известен: {user_session.steam_id}")
                response["steam_id"] = user_session.steam_id

                # Отправляем клиенту информацию о загруженных данных через WebSocket
                saved_data = get_user_data(user_session.steam_id)
                if saved_data:
                    message = {
                        "type": "user_data_loaded",
                        "steam_id": user_session.steam_id,
                        "servers": list(saved_data.get('servers', {}).keys()),
                        "entities": saved_data.get('entities', {}),  # Отправляем полные данные entities
                        "entities_count": len(saved_data.get('entities', {})),
                        "message": "Данные восстановлены из существующей сессии"
                    }
                    logger.info(f"Отправляем user_data_loaded через WebSocket для user {user_id}: {message}")
                    await manager.send_to_user(user_id, message)
                else:
                    logger.info(f"Нет сохраненных данных для Steam ID {user_session.steam_id}")
            else:
                logger.info(f"Steam ID еще не установлен для user {user_id}")

            return response

        fcm_listener = FCM(user_id, data.fcm_credentials)

        # Запускаем FCM в отдельном потоке
        def run_fcm():
            fcm_listener.start()

        fcm_thread = threading.Thread(target=run_fcm, daemon=True)
        fcm_thread.start()

        user_session = UserSession(user_id, fcm_listener)
        users[user_id] = user_session

        logger.info(f"FCM запущен для user {user_id}")
        return {"ok": True, "message": "FCM listener запущен"}
    except Exception as err:
        logger.error(f"Ошибка запуска FCM для user {user_id}: {err}")
        return {"error": str(err)}


@app.post("/stop/{user_id}")
async def stop_fcm(user_id: int):
    """Остановка FCM listener для пользователя"""
    user_session = users.get(user_id)
    if not user_session:
        raise HTTPException(status_code=404, detail="Пользователь не найден")

    await user_session.cleanup()
    del users[user_id]

    logger.info(f"FCM остановлен для user {user_id}")
    return {"ok": True, "message": "FCM listener остановлен"}


@app.post("/connect/{user_id}")
async def connect_server(user_id: int, server_key: str):
    """Подключение к серверу Rust"""
    user_session = users.get(user_id)
    if not user_session:
        raise HTTPException(status_code=404, detail="Пользователь не найден")

    server_details = user_session.servers.get(server_key)
    if not server_details:
        raise HTTPException(status_code=404, detail="Сервер не найден")

    try:
        await user_session.connect_to_server(server_key, server_details)
        return {"ok": True, "message": f"Подключено к серверу {server_key}"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/entity/listen/{user_id}")
async def add_entity_listener(user_id: int, data: EntityListener):
    """Добавить слушатель для entity"""
    user_session = users.get(user_id)
    if not user_session:
        raise HTTPException(status_code=404, detail="Пользователь не найден")

    try:
        await user_session.add_entity_listener(data.server, data.entity_id, data.entity_type)
        return {"ok": True, "message": f"Слушатель добавлен для entity {data.entity_id}"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/entity/confirm/{user_id}")
async def confirm_entity(user_id: int, server: str, entity_id: int, entity_type: int, name: str):
    """Подтвердить добавление entity с именем"""
    logger.info(f"🔔 Получен запрос на подтверждение entity {entity_id} с именем '{name}'")
    user_session = users.get(user_id)
    if not user_session:
        raise HTTPException(status_code=404, detail="Пользователь не найден")

    try:
        logger.info(f"📝 Создаем слушатель для entity {entity_id} (тип {entity_type}) на сервере {server}")
        await user_session.add_entity_listener(server, entity_id, entity_type)

        # Отправляем клиенту подтверждение с именем
        await manager.send_to_user(user_id, {
            "type": "entity_confirmed",
            "server": server,
            "entity_id": entity_id,
            "entity_type": entity_type,
            "name": name
        })

        logger.info(f"✅ Entity {entity_id} подтвержден и слушатель создан")
        return {"ok": True, "message": f"Entity {entity_id} добавлен с именем {name}"}
    except Exception as e:
        logger.error(f"❌ Ошибка подтверждения entity {entity_id}: {e}")
        raise HTTPException(status_code=500, detail=str(e))
        await manager.send_to_user(user_id, {
            "type": "entity_confirmed",
            "server": server,
            "entity_id": entity_id,
            "entity_type": entity_type,
            "name": name
        })

        return {"ok": True, "message": f"Entity {entity_id} добавлен с именем {name}"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/entity/toggle/{user_id}")
async def toggle_entity(user_id: int, data: EntityToggle):
    """Переключение состояния entity на противоположное"""
    user_session = users.get(user_id)
    if not user_session:
        raise HTTPException(status_code=404, detail="Пользователь не найден")

    try:
        new_state = await user_session.toggle_entity(data.server, data.entity_id)
        return {
            "ok": True,
            "message": f"Entity {data.entity_id} переключен на {'включен' if new_state else 'выключен'}",
            "new_state": new_state
        }
    except ValueError as e:
        # Объект не найден (уничтожен)
        raise HTTPException(status_code=404, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.delete("/entity/listen/{user_id}")
async def stop_entity_listener(user_id: int, server: str, entity_id: int):
    """Остановить слушатель entity"""
    user_session = users.get(user_id)
    if not user_session:
        raise HTTPException(status_code=404, detail="Пользователь не найден")

    try:
        await user_session.stop_entity_listener(server, entity_id)
        return {"ok": True, "message": f"Слушатель для entity {entity_id} остановлен"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/status/{user_id}")
async def get_status(user_id: int):
    """Получить статус пользователя"""
    user_session = users.get(user_id)
    if not user_session:
        raise HTTPException(status_code=404, detail="Пользователь не найден")

    return {
        "user_id": user_id,
        "servers": list(user_session.servers.keys()),
        "connected_servers": list(user_session.rust_sockets.keys()),
        "active_listeners": len(user_session.entity_listeners)
    }


@app.get("/health")
async def health():
    """Health check endpoint"""
    return {
        "status": "ok",
        "active_users": len(users),
        "timestamp": asyncio.get_event_loop().time()
    }


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="localhost", port=8000)