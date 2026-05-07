# Rust+ Web Interface

Веб-интерфейс для управления устройствами в игре Rust через Rust+ API.

## Возможности

- Управление Smart Switch, Smart Alarm и Storage Monitor
- Мониторинг состояния устройств в реальном времени
- Отображение иконок предметов из игры

## Требования

- Python 3.8+
- Node.js 16+
- Установленная игра Rust (для парсинга иконок)

## Установка

### 1. Backend (Python)

```bash

pip install -r requirements.txt
```

### 2. Frontend (React + Vite)

```bash
cd frontend
npm install
```

### 3. Парсинг иконок из игры

Для отображения иконок предметов необходимо извлечь их из файлов игры:

1. Откройте файл `backend/parserRust.py`
2. Измените путь к игре на строке 5:
   ```python
   items_path = Path(r"C:\Program Files (x86)\Steam\steamapps\common\Rust\Bundles\items")
   ```
   Замените на ваш путь к папке с игрой.

3. Запустите скрипт:
   ```bash
   cd backend
   python parserRust.py
   ```

4. Иконки будут сохранены в папку `rust_parsed_items` в корне проекта.

## 4. Запуск

### Backend

```bash
cd backend
.venv\Scripts\activate  # Windows
python root.py
```

Сервер запустится на `http://localhost:8000`

### Frontend

```bash
cd frontend
npm run dev
```

Интерфейс будет доступен на `http://localhost:5173`

### 5. Настройка FCM credentials

Для работы с Rust+ API необходимо получить FCM токены:

1. Установите расширение для браузера:
   [RustPlus.py Link Companion](https://chromewebstore.google.com/detail/rustpluspy-link-companion/gojhnmnggbnflhdcpcemeahejhcimnlf)

2. Авторизуйтесь через Steam в расширении

3. Получите FCM credentials и вставть их на стринце авторизации:

```json
{
  "expo_push_token": "ExponentPushToken[ваш_токен]",
  "fcm_credentials": {
    "fcm": {
      "token": "ваш_fcm_токен"
    },
    "gcm": {
      "androidId": "ваш_android_id",
      "securityToken": "ваш_security_token"
    }
  },
  "rustplus_auth_token": "ваш_auth_токен"
}
```

## Использование

1. Откройте веб-интерфейс
2. Введите FCM credentials из файла конфигурации
3. В игре используйте команду `/pair` для подключения серверов
4. Используйте Smart Switch/Alarm для привязки устройств
5. Управляйте устройствами через веб-интерфейс

## Структура проекта

```
.
├── backend/
│   ├── root.py              # Основной FastAPI сервер
│   ├── parserRust.py        # Скрипт парсинга иконок
│   └── rustplus.py.config.json  # FCM credentials
├── frontend/
│   ├── src/
│   │   ├── App.tsx          # Главный компонент
│   │   └── ...
│   └── package.json
└── rust_parsed_items/       # Иконки предметов (создается после парсинга)
```

## Troubleshooting

### Иконки не отображаются
- Убедитесь, что запустили `parserRust.py` и папка `rust_parsed_items` содержит файлы `.png`
- Проверьте путь к игре в скрипте парсинга

### Не приходят уведомления
- Проверьте правильность FCM credentials
- Убедитесь, что расширение установлено и авторизовано
- Проверьте логи backend сервера

### Устройства не переключаются
- Убедитесь, что сервер подключен (зеленый индикатор)
- Проверьте, что устройство не было уничтожено в игре
- Storage Monitor и Smart Alarm нельзя переключать вручную
