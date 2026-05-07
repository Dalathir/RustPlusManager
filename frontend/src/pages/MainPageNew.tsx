// Главная страница с новым интерфейсом

import React, { useState, useEffect } from 'react';
import { Plus } from 'lucide-react';
import { useAppStore } from '../store';
import { useRustPlusAPI } from '../hooks/useRustPlusAPI';
import { ServerTree } from '../components/ServerTree';
import { FolderList } from '../components/FolderList';
import { EntityNameDialog } from '../components/EntityNameDialog';
import { FCMSetup } from '../components/FCMSetup';
import { StorageMonitorView } from '../components/StorageMonitorView';
import { FolderStorageView } from '../components/FolderStorageView';
import { FolderSwitchView } from '../components/FolderSwitchView';
import { SmartAlarmView } from '../components/SmartAlarmView';
import { api } from '../api/rustplus';
import type { EntityType, Entity } from '../types';

export const MainPage: React.FC = () => {
  const {
    fcmCredentials,
    servers,
    entities,
    folders,
    addFolder,
    removeFolder,
    updateFolderName,
    removeEntityFromFolder,
    setEntityName,
    clearFCMCredentials,
    resetAll,
  } = useAppStore();

  const [selectedEntity, setSelectedEntity] = useState<Entity | null>(null);
  const [nameDialog, setNameDialog] = useState<{
    isOpen: boolean;
    entityId: number;
    entityType: number;
    server: string;
  } | null>(null);
  const [folderDialog, setFolderDialog] = useState<{
    isOpen: boolean;
    server: string;
    type: EntityType;
  } | null>(null);
  const [folderName, setFolderName] = useState('');
  const [addToFolderDialog, setAddToFolderDialog] = useState<{
    isOpen: boolean;
    entityId: number;
  } | null>(null);
  const [selectedFolder, setSelectedFolder] = useState<string | null>(null);

  // Обработчик отправки FCM credentials
  const handleFCMSubmit = async (credentials: any) => {
    try {
      await api.startFCM(credentials);
      useAppStore.getState().setFCMCredentials(credentials);
    } catch (error) {
      console.error('Ошибка подключения FCM:', error);
      alert('Ошибка подключения. Проверьте credentials и backend.');
    }
  };

  // Если нет FCM credentials, показываем форму настройки
  if (!fcmCredentials) {
    return <FCMSetup onSubmit={handleFCMSubmit} />;
  }

  // Hook вызываем только когда есть credentials
  return <MainPageContent
    fcmCredentials={fcmCredentials}
    servers={servers}
    entities={entities}
    folders={folders}
    addFolder={addFolder}
    removeFolder={removeFolder}
    updateFolderName={updateFolderName}
    removeEntityFromFolder={removeEntityFromFolder}
    setEntityName={setEntityName}
    resetAll={resetAll}
    selectedEntity={selectedEntity}
    setSelectedEntity={setSelectedEntity}
    nameDialog={nameDialog}
    setNameDialog={setNameDialog}
    folderDialog={folderDialog}
    setFolderDialog={setFolderDialog}
    folderName={folderName}
    setFolderName={setFolderName}
    addToFolderDialog={addToFolderDialog}
    setAddToFolderDialog={setAddToFolderDialog}
    selectedFolder={selectedFolder}
    setSelectedFolder={setSelectedFolder}
  />;
};

const MainPageContent: React.FC<any> = ({
  servers,
  entities,
  folders,
  addFolder,
  removeFolder,
  updateFolderName,
  removeEntityFromFolder,
  setEntityName,
  resetAll,
  selectedEntity,
  setSelectedEntity,
  nameDialog,
  setNameDialog,
  folderDialog,
  setFolderDialog,
  folderName,
  setFolderName,
  addToFolderDialog,
  setAddToFolderDialog,
  selectedFolder,
  setSelectedFolder,
}) => {
  const { toggleEntity, stopEntityListener, confirmEntity } = useRustPlusAPI();

  // Слушаем событие entity_paired для автоматического показа диалога
  useEffect(() => {
    console.log('🎯 Регистрируем обработчик entity_paired в MainPageNew');

    const handleEntityPaired = (data: any) => {
      console.log('🔔 Entity paired event в MainPageNew:', data);
      console.log('Открываем диалог для entity:', data.entity_id);
      setNameDialog({
        isOpen: true,
        entityId: data.entity_id,
        entityType: data.entity_type,
        server: data.server,
      });
      console.log('Диалог установлен');
    };

    api.on('entity_paired', handleEntityPaired);
    console.log('✅ Обработчик entity_paired зарегистрирован');

    return () => {
      console.log('🔄 Отменяем регистрацию обработчика entity_paired');
      api.off('entity_paired', handleEntityPaired);
    };
  }, [setNameDialog]);

  // Обработчик подтверждения имени entity
  const handleEntityNameConfirm = async (name: string) => {
    if (nameDialog) {
      try {
        await confirmEntity(nameDialog.server, nameDialog.entityId, nameDialog.entityType, name);
        // Entity будет добавлен в store через событие entity_confirmed
        setNameDialog(null);
      } catch (error) {
        console.error('Ошибка подтверждения entity:', error);
      }
    }
  };

  // Обработчик клика по entity
  const handleEntityClick = (entity: Entity) => {
    setSelectedEntity(entity);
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

  // Обработчик добавления entity в папку
  const handleAddToFolder = (entityId: number) => {
    setAddToFolderDialog({ isOpen: true, entityId });
  };

  // Обработчик клика по папке
  const handleFolderClick = (folderId: string) => {
    setSelectedFolder(folderId);
    setSelectedEntity(null); // Сбрасываем выбранный entity
  };
  const handleSelectFolder = (folderId: string) => {
    if (addToFolderDialog) {
      const entity = entities[addToFolderDialog.entityId];
      const folder = folders[folderId];

      // Проверяем, что типы совпадают
      if (entity && folder && entity.type === folder.type) {
        // Проверяем, не находится ли entity уже в этой папке
        if (entity.folderId === folderId) {
          alert('Устройство уже находится в этой папке');
          return;
        }

        // Если entity в другой папке, сначала удаляем оттуда
        if (entity.folderId) {
          useAppStore.getState().removeEntityFromFolder(entity.folderId, addToFolderDialog.entityId);
        }

        useAppStore.getState().addEntityToFolder(folderId, addToFolderDialog.entityId);
        setAddToFolderDialog(null);
      } else {
        alert('Тип устройства не совпадает с типом папки');
      }
    }
  };

  return (
    <div className="main-page-new">
      <header className="app-header-new">
        <h1>RustPlus Manager</h1>
        <div className="header-actions">
          <button className="btn btn-secondary btn-sm" onClick={() => setFolderDialog({ isOpen: true, server: Object.keys(servers)[0] || '', type: 1 })}>
            <Plus size={16} />
            Папка Smart Switch
          </button>
          <button className="btn btn-secondary btn-sm" onClick={() => setFolderDialog({ isOpen: true, server: Object.keys(servers)[0] || '', type: 3 })}>
            <Plus size={16} />
            Папка Storage
          </button>
          <button
            className="btn btn-danger btn-sm"
            onClick={() => {
              if (window.confirm('Сбросить FCM credentials? Вам нужно будет ввести их заново.')) {
                resetAll();
              }
            }}
          >
            Сбросить FCM
          </button>
        </div>
      </header>

      <div className="main-content">
        <div className="left-panel">
          <ServerTree
            servers={servers}
            entities={entities}
            onEntityClick={handleEntityClick}
            selectedEntityId={selectedEntity?.id}
            onAddToFolder={handleAddToFolder}
          />
        </div>

        <div className="right-panel">
          {(selectedEntity || (selectedFolder && folders[selectedFolder])) && (
            <div className="detail-panel-inline">
              {selectedEntity && selectedEntity.type === 3 ? (
                <StorageMonitorView entity={entities[selectedEntity.id]} />
              ) : selectedEntity && selectedEntity.type === 2 ? (
                <SmartAlarmView
                  entity={entities[selectedEntity.id]}
                  onDelete={() => {
                    if (window.confirm('Удалить устройство?')) {
                      stopEntityListener(selectedEntity.server, selectedEntity.id);
                      setSelectedEntity(null);
                    }
                  }}
                />
              ) : selectedEntity ? (
                (() => {
                  const currentEntity = entities[selectedEntity.id];
                  const iconMap: Record<number, string> = {
                    1: '988652725',      // Smart Switch
                    2: '-695978112',     // Smart Alarm
                    3: '1149964039',     // Storage Monitor
                  };
                  const itemId = iconMap[currentEntity.type] || '988652725';

                  return (
                    <div className="detail-content">
                      <h3>Детали устройства</h3>
                      <div className="detail-header-with-icon">
                        <img
                          src={`/rust_parsed_items/${itemId}.png`}
                          alt="Entity icon"
                          className="detail-entity-icon"
                          onError={(e) => {
                            (e.target as HTMLImageElement).src = '/rust_parsed_items/placeholder.png';
                          }}
                        />
                        <div className="detail-info">
                          <p><strong>Имя:</strong> {currentEntity.name}</p>
                          <p><strong>ID:</strong> {currentEntity.id}</p>
                          <p><strong>Тип:</strong> {currentEntity.type === 1 ? 'Smart Switch' : currentEntity.type === 2 ? 'Smart Alarm' : 'Storage Monitor'}</p>
                          {currentEntity.type !== 2 && (
                            <p><strong>Статус:</strong> <span className={currentEntity.active ? 'text-on' : 'text-off'}>{currentEntity.active ? 'ВКЛ' : 'ВЫКЛ'}</span></p>
                          )}
                        </div>
                      </div>
                      {currentEntity.type === 1 && (
                        <button className="btn btn-primary btn-block" onClick={() => toggleEntity(currentEntity.server, currentEntity.id)}>
                          {currentEntity.active ? 'Выключить' : 'Включить'}
                        </button>
                      )}
                      <button className="btn btn-danger btn-block" onClick={() => {
                        if (window.confirm('Удалить устройство?')) {
                          stopEntityListener(currentEntity.server, currentEntity.id);
                          setSelectedEntity(null);
                        }
                      }}>
                        Удалить устройство
                      </button>
                    </div>
                  );
                })()

              ) : selectedFolder && folders[selectedFolder] && folders[selectedFolder].type === 3 ? (
                <FolderStorageView folder={folders[selectedFolder]} entities={entities} />
              ) : selectedFolder && folders[selectedFolder] && folders[selectedFolder].type === 1 ? (
                <FolderSwitchView folder={folders[selectedFolder]} entities={entities} onToggleEntity={toggleEntity} />
              ) : null}
            </div>
          )}
        </div>

        <div className="detail-panel">
          <FolderList
            folders={folders}
            entities={entities}
            onToggleAll={handleToggleAllInFolder}
            onDeleteFolder={removeFolder}
            onRenameFolder={updateFolderName}
            onRemoveEntity={removeEntityFromFolder}
            onFolderClick={handleFolderClick}
            selectedFolderId={selectedFolder || undefined}
          />
        </div>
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
              <button type="button" onClick={() => setFolderDialog(null)} className="btn btn-secondary">
                Отмена
              </button>
              <button type="button" onClick={handleCreateFolder} className="btn btn-primary" disabled={!folderName.trim()}>
                Создать
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Диалог добавления в папку */}
      {addToFolderDialog && (
        <div className="dialog-overlay" onClick={() => setAddToFolderDialog(null)}>
          <div className="dialog" onClick={(e) => e.stopPropagation()}>
            <h2>Добавить в папку</h2>
            <p className="dialog-subtitle">
              Выберите папку для устройства {entities[addToFolderDialog.entityId]?.name}
            </p>
            <div className="folder-select-list">
              {Object.entries(folders)
                .filter(([, folder]) => {
                  const entity = entities[addToFolderDialog.entityId];
                  return entity && folder.type === entity.type && folder.server === entity.server;
                })
                .map(([folderId, folder]) => {
                  const entity = entities[addToFolderDialog.entityId];
                  const isInFolder = entity?.folderId === folderId;

                  return (
                    <button
                      key={folderId}
                      className={`folder-select-item ${isInFolder ? 'disabled' : ''}`}
                      onClick={() => !isInFolder && handleSelectFolder(folderId)}
                      disabled={isInFolder}
                    >
                      {folder.name} {isInFolder && '✓ Уже в папке'}
                    </button>
                  );
                })}
              {Object.entries(folders).filter(([, folder]) => {
                const entity = entities[addToFolderDialog.entityId];
                return entity && folder.type === entity.type && folder.server === entity.server;
              }).length === 0 && (
                <div className="tree-empty-child">Нет подходящих папок</div>
              )}
            </div>
            <div className="dialog-actions">
              <button type="button" onClick={() => setAddToFolderDialog(null)} className="btn btn-secondary">
                Отмена
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
