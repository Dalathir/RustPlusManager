// Компонент для ввода FCM credentials

import React, { useState } from 'react';
import { Key } from 'lucide-react';

interface FCMSetupProps {
  onSubmit: (credentials: any) => void;
}

export const FCMSetup: React.FC<FCMSetupProps> = ({ onSubmit }) => {
  const [credentials, setCredentials] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    try {
      const parsed = JSON.parse(credentials);
      onSubmit(parsed);
    } catch (err) {
      setError('Неверный формат JSON');
    }
  };

  return (
    <div className="fcm-setup">
      <div className="fcm-setup-card">
        <div className="fcm-header">
          <Key size={48} />
          <h1>RustPlus Manager</h1>
          <p>Введите FCM credentials для начала работы</p>
        </div>

        <form onSubmit={handleSubmit}>
          <textarea
            value={credentials}
            onChange={(e) => setCredentials(e.target.value)}
            placeholder='{"keys": {...}, "fcm": {...}, "gcm": {...}}'
            rows={10}
            className="fcm-input"
          />
          {error && <div className="error-message">{error}</div>}
          <button type="submit" className="btn btn-primary btn-block" disabled={!credentials.trim()}>
            Подключиться
          </button>
        </form>

        <div className="fcm-help">
          <h3>Как получить FCM credentials?</h3>
          <ol>
            <li>Используйте инструмент для получения FCM токенов</li>
            <li>Скопируйте JSON с credentials</li>
            <li>Вставьте в поле выше</li>
          </ol>
        </div>
      </div>
    </div>
  );
};
