// Главная страница приложения

import React, { useState, useEffect } from 'react';
import { Plus, Server as ServerIcon } from 'lucide-react';
import { useAppStore } from '../store';
import { useRustPlusAPI } from '../hooks/useRustPlusAPI';
import { EntityCard } from '../components/EntityCard';
import { FolderCard } from '../components/FolderCard';
import { EntityNameDialog } from '../components/EntityNameDialog';
import { FCMSetup } from '../components/FCMSetup';
import { api } from '../api/rustplus';
import type { EntityType } from '../types';

export const MainPage: React.FC = () => {
  const {
    fcmCredentials,
    servers,
    entities,
    folders,
    getEntitiesNotInFolder,
    getFoldersByServer,
    addFolder,
    removeFolder,
    updateFolderName,
    addEntityToFolder,
    removeEntityFromFolder,
    setEntityName,
  } = useAppStore();

  const { startFCM, toggleEntity, stopEntityListener, confirmEntity } = useRustPlusAPI();

  // Состояние для диалога именования entity
  const [nameDialog, setNameDialog] = useState<{
    isOpen: boolean;
    entityId: number;
    entityType: number;
    server: string;
  } | null>(null);

  // Состояние для создания папки
  const [folderDialog, setFolderDialog] = useState<{
    isOpen: boolean;
    server: string;
    type: EntityType;
  } | null>(null);

  const [folderName, setFolderName] = useState('');

  // Обработчик отправки FCM credentials
  const handleFCMSubmit = async (credentials: any) => {
    try {
      await startFCM(credentials);
    } catch (error) {
      console.error('Ошибка подключения FCM:', error);
      alert('Ошибка подключения. Проверьте credentials и backend.');
    }
  };

  // Если нет FCM credentials, показываем форму настройки
  if (!fcmCredentials) {
    return <FCMSetup onSubmit={handleFCMSubmit} />;
  }

  // Слушаем событие entity_paired для автоматического показа диалога
  useEffect(() => {
    const handleEntityPaired = (data: any) => {
      setNameDialog({
        isOpen: true,
        entityId: data.entity_id,
        entityType: data.entity_type,
        server: data.server,
      });
    };

    api.on('entity_paired', handleEntityPaired);

    return () => {
      api.off('entity_paired');
    };
  }, []);

  // Обработчик подтверждения имени entity
  const handleEntityNameConfirm = async (name: string) => {
    if (nameDialog) {
      try {
        await confirmEntity(nameDialog.server, nameDialog.entityId, nameDialog.entityType, name);
        setEntityName(nameDialog.entityId, name);
        setNameDialog(null);
      } catch (error) {
        console.error('Ошибка подтверждения entity:', error);
      }
    }
  };

  // Обработчик переключения entity
  const handleToggleEntity = async (server: string, entityId: number) => {
    try {
      await toggleEntity(server, entityId);
    } catch (error) {
      console.error('Ошибка переключения entity:', error);
    }
  };

  // Обработчик удаления entity
  const handleDeleteEntity = async (server: string, entityId: number) => {
    if (window.confirm('Удалить устройство?')) {
      try {
        await stopEntityListener(server, entityId);
      } catch (error) {
        console.error('Ошибка удаления entity:', error);
      }
    }
  };

  // Обработчик создания папки
  const handleCreateFolder = () => {
    if (folderDialog && folderName.trim()) {
      const folderId = `${folderDialog.server}:${Date.now()}`;
      addFolder({
        id: folderId,
        server: folderDialog.server,
        name: folderName.trim(),
        type: folderDialog.type,
        entityIds: [],
      });
      setFolderName('');
      setFolderDialog(null);
    }
  };

  // Обработчик переключения всех entity в папке
  const handleToggleAllInFolder = async (folderId: string) => {
    const folder = folders[folderId];
    if (!folder || folder.type !== 1) return;

    const folderEntities = folder.entityIds.map((id) => entities[id]).filter(Boolean);
    const allActive = folderEntities.every((e) => e.active);

    for (const entity of folderEntities) {
      if (entity.active === allActive) {
        try {
          await toggleEntity(entity.server, entity.id);
        } catch (error) {
          console.error(`Ошибка переключения entity ${entity.id}:`, error);
        }
      }
    }
  };

  // Обработчик добавления entity в папку
  const handleAddToFolder = (folderId: string, entityId: number) => {
    addEntityToFolder(folderId, entityId);
  };

  const serverKeys = Object.keys(servers);

  return (
    <div className="main-page">
      <header className="app-header">
        <h1>RustPlus Manager</h1>
      </header>

      <div className="content">
        {serverKeys.length === 0 ? (
          <div className="empty-state">
            <p>Нет подключенных серверов</p>
            <p className="hint">Спарьте сервер через RustPlus приложение</p>
          </div>
        ) : (
          serverKeys.map((serverKey) => {
            const server = servers[serverKey];
            const serverFolders = getFoldersByServer(serverKey);
            const unfoldered = getEntitiesNotInFolder(serverKey);

            return (
              <div key={serverKey} className="server-section">
                <div className="server-header">
                  <ServerIcon size={24} />
                  <h2>{server.ip}:{server.port}</h2>
                  <span className={`connection-status ${server.connected ? 'connected' : 'disconnected'}`}>
                    {server.connected ? 'Подключен' : 'Отключен'}
                  </span>
                </div>

                {/* Папки */}
                {serverFolders.length > 0 && (
                  <div className="folders-section">
                    <h3>Папки</h3>
                    {serverFolders.map((folder) => {
                      const folderEntities = folder.entityIds
                        .map((id) => entities[id])
                        .filter(Boolean);

                      return (
                        <FolderCard
                          key={folder.id}
                          folder={folder}
                          entities={folderEntities}
                          onToggleAll={
                            folder.type === 1
                              ? () => handleToggleAllInFolder(folder.id)
                              : undefined
                          }
                          onDelete={() => {
                            if (window.confirm(`Удалить папку "${folder.name}"?`)) {
                              removeFolder(folder.id);
                            }
                          }}
                          onRename={(newName) => updateFolderName(folder.id, newName)}
                          onRemoveEntity={(entityId) =>
                            removeEntityFromFolder(folder.id, entityId)
                          }
                        />
                      );
                    })}
                  </div>
                )}

                {/* Кнопки создания папок */}
                <div className="folder-actions">
                  <button
                    className="btn btn-secondary"
                    onClick={() =>
                      setFolderDialog({ isOpen: true, server: serverKey, type: 1 })
                    }
                  >
                    <Plus size={16} />
                    Папка Smart Switch
                  </button>
                  <button
                    className="btn btn-secondary"
                    onClick={() =>
                      setFolderDialog({ isOpen: true, server: serverKey, type: 3 })
                    }
                  >
                    <Plus size={16} />
                    Папка Storage Monitor
                  </button>
                </div>

                {/* Устройства вне папок */}
                {unfoldered.length > 0 && (
                  <div className="entities-section">
                    <h3>Устройства</h3>
                    <div className="entities-grid">
                      {unfoldered.map((entity) => (
                        <EntityCard
                          key={entity.id}
                          entity={entity}
                          onToggle={
                            entity.type === 1
                              ? () => handleToggleEntity(entity.server, entity.id)
                              : undefined
                          }
                          onDelete={() => handleDeleteEntity(entity.server, entity.id)}
                        />
                      ))}
                    </div>

                    {/* Кнопки добавления в папки */}
                    {serverFolders.length > 0 && (
                      <div className="add-to-folder-section">
                        <h4>Добавить в папку:</h4>
                        {unfoldered.map((entity) => (
                          <div key={entity.id} className="add-to-folder-row">
                            <span className="entity-name">{entity.name}</span>
                            <div className="folder-buttons">
                              {serverFolders
                                .filter((f) => f.type === entity.type)
                                .map((folder) => (
                                  <button
                                    key={folder.id}
                                    className="btn btn-sm"
                                    onClick={() => handleAddToFolder(folder.id, entity.id)}
                                  >
                                    {folder.name}
                                  </button>
                                ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Диалог именования entity */}
      {nameDialog && (
        <EntityNameDialog
          isOpen={nameDialog.isOpen}
          entityId={nameDialog.entityId}
          entityType={nameDialog.entityType}
          onConfirm={handleEntityNameConfirm}
          onCancel={() => setNameDialog(null)}
        />
      )}

      {/* Диалог создания папки */}
      {folderDialog && (
        <div className="dialog-overlay" onClick={() => setFolderDialog(null)}>
          <div className="dialog" onClick={(e) => e.stopPropagation()}>
            <h2>Создать папку</h2>
            <p className="dialog-subtitle">
              {folderDialog.type === 1 ? 'Smart Switch' : 'Storage Monitor'}
            </p>
            <input
              type="text"
              value={folderName}
              onChange={(e) => setFolderName(e.target.value)}
              placeholder="Введите название папки"
              autoFocus
              className="dialog-input"
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleCreateFolder();
                if (e.key === 'Escape') setFolderDialog(null);
              }}
            />
            <div className="dialog-actions">
              <button
                type="button"
                onClick={() => setFolderDialog(null)}
                className="btn btn-secondary"
              >
                Отмена
              </button>
              <button
                type="button"
                onClick={handleCreateFolder}
                className="btn btn-primary"
                disabled={!folderName.trim()}
              >
                Создать
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
