// Компонент для отображения папки Smart Switch

import React, { useState } from 'react';
import { Folder, Power } from 'lucide-react';
import type { Folder as FolderType, Entity } from '../types';

interface FolderSwitchViewProps {
  folder: FolderType;
  entities: Record<number, Entity>;
  onToggleEntity: (server: string, entityId: number) => Promise<void>;
}

export const FolderSwitchView: React.FC<FolderSwitchViewProps> = ({
  folder,
  entities,
  onToggleEntity,
}) => {
  const [syncing, setSyncing] = useState(false);
  const [targetState, setTargetState] = useState<'on' | 'off'>('on');

  // Получаем все entity из папки
  const folderEntities = folder.entityIds.map((id) => entities[id]).filter(Boolean);

  // Определяем состояние папки
  const allActive = folderEntities.every((e) => e.active);
  const allInactive = folderEntities.every((e) => !e.active);
  const someActive = folderEntities.some((e) => e.active);
  const allSameState = allActive || allInactive;

  // Синхронизация всех выключателей
  const handleSynchronize = async () => {
    setSyncing(true);
    const targetActive = targetState === 'on';

    try {
      for (const entity of folderEntities) {
        if (entity.active !== targetActive) {
          await onToggleEntity(entity.server, entity.id);
          // Небольшая задержка между переключениями
          await new Promise(resolve => setTimeout(resolve, 300));
        }
      }
    } catch (error) {
      console.error('Ошибка синхронизации:', error);
    } finally {
      setSyncing(false);
    }
  };

  // Переключить все на противоположное состояние
  const handleToggleAll = async () => {
    setSyncing(true);
    try {
      for (const entity of folderEntities) {
        await onToggleEntity(entity.server, entity.id);
        // Небольшая задержка между переключениями
        await new Promise(resolve => setTimeout(resolve, 300));
      }
    } catch (error) {
      console.error('Ошибка переключения:', error);
    } finally {
      setSyncing(false);
    }
  };

  // Получаем иконку для Smart Switch
  const getEntityIcon = () => {
    const itemId = '988652725'; // Smart Switch
    return (
      <img
        src={`/rust_parsed_items/${itemId}.png`}
        alt="Smart Switch icon"
        style={{ width: '48px', height: '48px', objectFit: 'contain' }}
        onError={(e) => {
          (e.target as HTMLImageElement).src = '/rust_parsed_items/placeholder.png';
        }}
      />
    );
  };

  return (
    <div className="folder-switch-view">
      <div className="storage-header">
        <Folder size={20} />
        <h3>{folder.name}</h3>
        <span className="storage-capacity">
          {folderEntities.length} устройств
        </span>
      </div>

      {/* Кнопки управления */}
      <div className="sync-controls">
        {/* Кнопка "Переключить все" - всегда доступна */}
        <button
          className="btn btn-primary btn-block"
          onClick={handleToggleAll}
          disabled={syncing}
        >
          <Power size={16} />
          {syncing ? 'Переключение...' : 'Переключить все'}
        </button>

        {/* Синхронизация - доступна только при разных состояниях */}
        <div className="sync-control-row">
          <select
            className="sync-state-select"
            value={targetState}
            onChange={(e) => setTargetState(e.target.value as 'on' | 'off')}
            disabled={syncing || allSameState}
          >
            <option value="on">ВКЛ</option>
            <option value="off">ВЫКЛ</option>
          </select>
          <button
            className="btn btn-primary btn-sync"
            onClick={handleSynchronize}
            disabled={syncing || allSameState}
          >
            <Power size={16} />
            {syncing ? 'Синхронизация...' : 'Синхронизировать'}
          </button>
        </div>

        <p className="sync-hint">
          {allActive
            ? 'Все выключатели включены'
            : allInactive
            ? 'Все выключатели выключены'
            : 'Часть выключателей включена'}
        </p>
      </div>

      {/* Список карточек Smart Switch */}
      <div className="switch-cards-list">
        {folderEntities.length === 0 ? (
          <div className="storage-empty">Нет устройств</div>
        ) : (
          folderEntities.map((entity) => (
            <div key={entity.id} className="switch-card">
              <div className="switch-card-header">
                {getEntityIcon()}
                <div className="switch-card-info">
                  <h4>{entity.name}</h4>
                  <p className="switch-card-id">ID: {entity.id}</p>
                  <p className="switch-card-status">
                    Статус:{' '}
                    <span className={entity.active ? 'text-on' : 'text-off'}>
                      {entity.active ? 'ВКЛ' : 'ВЫКЛ'}
                    </span>
                  </p>
                </div>
              </div>
              <button
                className="btn btn-primary btn-block"
                onClick={() => onToggleEntity(entity.server, entity.id)}
              >
                {entity.active ? 'Выключить' : 'Включить'}
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
