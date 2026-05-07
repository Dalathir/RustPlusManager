// Список папок с раскрывающимися элементами

import React, { useState } from 'react';
import { Folder, ChevronDown, ChevronRight, Power, Trash2, Edit2 } from 'lucide-react';
import type { Folder as FolderType, Entity } from '../types';

interface FolderListProps {
  folders: Record<string, FolderType>;
  entities: Record<number, Entity>;
  onToggleAll?: (folderId: string) => void;
  onDeleteFolder?: (folderId: string) => void;
  onRenameFolder?: (folderId: string, newName: string) => void;
  onRemoveEntity?: (folderId: string, entityId: number) => void;
  onFolderClick?: (folderId: string) => void;
  selectedFolderId?: string;
}

export const FolderList: React.FC<FolderListProps> = ({
  folders,
  entities,
  onToggleAll,
  onDeleteFolder,
  onRenameFolder,
  onRemoveEntity,
  onFolderClick,
  selectedFolderId,
}) => {
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set());
  const [editingFolder, setEditingFolder] = useState<string | null>(null);
  const [editName, setEditName] = useState('');

  const toggleFolder = (folderId: string) => {
    const newExpanded = new Set(expandedFolders);
    if (newExpanded.has(folderId)) {
      newExpanded.delete(folderId);
    } else {
      newExpanded.add(folderId);
    }
    setExpandedFolders(newExpanded);
  };

  const startEdit = (folderId: string, currentName: string) => {
    setEditingFolder(folderId);
    setEditName(currentName);
  };

  const handleRename = (folderId: string) => {
    if (editName.trim() && onRenameFolder) {
      onRenameFolder(folderId, editName.trim());
    }
    setEditingFolder(null);
  };

  const getFolderEntities = (folder: FolderType) => {
    return folder.entityIds.map((id) => entities[id]).filter(Boolean);
  };

  return (
    <div className="folder-list">
      <h2 className="tree-header">Папки</h2>
      {Object.keys(folders).length === 0 ? (
        <div className="tree-empty">Нет папок</div>
      ) : (
        <div className="tree-list">
          {Object.entries(folders).map(([folderId, folder]) => {
            const isExpanded = expandedFolders.has(folderId);
            const folderEntities = getFolderEntities(folder);
            const allActive = folderEntities.every((e) => e.active);
            const someActive = folderEntities.some((e) => e.active);

            return (
              <div key={folderId} className="tree-node folder-node">
                <div
                  className={`tree-node-header ${selectedFolderId === folderId ? 'selected' : ''}`}
                  onClick={() => {
                    toggleFolder(folderId);
                    // Вызываем onFolderClick для всех типов папок
                    if (onFolderClick) {
                      onFolderClick(folderId);
                    }
                  }}
                >
                  {isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                  <Folder size={16} />
                  {editingFolder === folderId ? (
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      onBlur={() => handleRename(folderId)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleRename(folderId);
                        if (e.key === 'Escape') setEditingFolder(null);
                      }}
                      autoFocus
                      className="folder-name-input-inline"
                      onClick={(e) => e.stopPropagation()}
                    />
                  ) : (
                    <span className="tree-node-title">{folder.name}</span>
                  )}
                  <span className="tree-node-count">({folderEntities.length})</span>
                  <div className="tree-node-actions" onClick={(e) => e.stopPropagation()}>
                    {onRenameFolder && (
                      <button
                        className="btn-icon-small"
                        onClick={() => startEdit(folderId, folder.name)}
                        title="Переименовать"
                      >
                        <Edit2 size={14} />
                      </button>
                    )}
                    {onDeleteFolder && (
                      <button
                        className="btn-icon-small"
                        onClick={() => {
                          if (window.confirm(`Удалить папку "${folder.name}"?`)) {
                            onDeleteFolder(folderId);
                          }
                        }}
                        title="Удалить"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>

                {isExpanded && (
                  <div className="tree-node-children">
                    {folder.type === 1 && onToggleAll && (
                      <button
                        className="btn btn-sm btn-primary folder-toggle-btn"
                        onClick={() => onToggleAll(folderId)}
                      >
                        <Power size={14} />
                        {allActive ? 'Выключить все' : someActive ? 'Переключить' : 'Включить все'}
                      </button>
                    )}

                    {folderEntities.length === 0 ? (
                      <div className="tree-empty-child">Нет устройств</div>
                    ) : (
                      folderEntities.map((entity) => (
                        <div key={entity.id} className="folder-entity-item">
                          <span className="entity-name">{entity.name}</span>
                          {entity.type === 1 && (
                            <span className={`status-badge ${entity.active ? 'on' : 'off'}`}>
                              {entity.active ? '●' : '○'}
                            </span>
                          )}
                          {onRemoveEntity && (
                            <button
                              className="btn-icon-small"
                              onClick={() => onRemoveEntity(folderId, entity.id)}
                              title="Убрать из папки"
                            >
                              <Trash2 size={12} />
                            </button>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
