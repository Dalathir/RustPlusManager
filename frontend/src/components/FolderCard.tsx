// Карточка папки с entities

import React, { useState } from 'react';
import { Folder, Power, Trash2, Edit2, ChevronDown, ChevronUp } from 'lucide-react';
import type { Folder as FolderType, Entity } from '../types';

interface FolderCardProps {
  folder: FolderType;
  entities: Entity[];
  onToggleAll?: () => void; // Для Smart Switch папок
  onDelete?: () => void;
  onRename?: (newName: string) => void;
  onRemoveEntity?: (entityId: number) => void;
}

export const FolderCard: React.FC<FolderCardProps> = ({
  folder,
  entities,
  onToggleAll,
  onDelete,
  onRename,
  onRemoveEntity,
}) => {
  const [isExpanded, setIsExpanded] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState(folder.name);

  const canToggleAll = folder.type === 1; // Smart Switch
  const isStorageMonitor = folder.type === 3;

  // Агрегированные предметы для Storage Monitor
  const aggregatedItems = React.useMemo(() => {
    if (!isStorageMonitor) return {};

    const items: Record<number, number> = {};
    entities.forEach((entity) => {
      if (entity.items) {
        entity.items.forEach((item) => {
          items[item.item_id] = (items[item.item_id] || 0) + item.quantity;
        });
      }
    });
    return items;
  }, [entities, isStorageMonitor]);

  const handleRename = () => {
    if (editName.trim() && editName !== folder.name && onRename) {
      onRename(editName.trim());
    }
    setIsEditing(false);
  };

  const allActive = entities.every((e) => e.active);
  const someActive = entities.some((e) => e.active);

  return (
    <div className="folder-card">
      <div className="folder-header">
        <div className="folder-title" onClick={() => setIsExpanded(!isExpanded)}>
          <Folder size={20} />
          {isEditing ? (
            <input
              type="text"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              onBlur={handleRename}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleRename();
                if (e.key === 'Escape') {
                  setEditName(folder.name);
                  setIsEditing(false);
                }
              }}
              autoFocus
              className="folder-name-input"
              onClick={(e) => e.stopPropagation()}
            />
          ) : (
            <h3>{folder.name}</h3>
          )}
          <span className="entity-count">({entities.length})</span>
        </div>
        <div className="folder-actions">
          {onRename && (
            <button
              className="btn-icon"
              onClick={() => setIsEditing(true)}
              title="Переименовать"
            >
              <Edit2 size={16} />
            </button>
          )}
          {onDelete && (
            <button className="btn-icon" onClick={onDelete} title="Удалить папку">
              <Trash2 size={16} />
            </button>
          )}
          <button className="btn-icon" onClick={() => setIsExpanded(!isExpanded)}>
            {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </button>
        </div>
      </div>

      {isExpanded && (
        <div className="folder-body">
          {canToggleAll && onToggleAll && (
            <div className="folder-controls">
              <button className="btn btn-primary btn-block" onClick={onToggleAll}>
                <Power size={16} />
                {allActive ? 'Выключить все' : someActive ? 'Переключить все' : 'Включить все'}
              </button>
            </div>
          )}

          {isStorageMonitor && Object.keys(aggregatedItems).length > 0 && (
            <div className="aggregated-storage">
              <h4>Общий список предметов:</h4>
              <ul className="storage-list">
                {Object.entries(aggregatedItems)
                  .sort(([, a], [, b]) => b - a)
                  .map(([itemId, quantity]) => (
                    <li key={itemId}>
                      <span className="item-id">Item {itemId}</span>
                      <span className="item-quantity">{quantity}</span>
                    </li>
                  ))}
              </ul>
            </div>
          )}

          <div className="folder-entities">
            {entities.map((entity) => (
              <div key={entity.id} className="folder-entity-item">
                <div className="entity-info">
                  <span className="entity-name">{entity.name}</span>
                  <span className={`status-badge ${entity.active ? 'on' : 'off'}`}>
                    {entity.active ? 'ВКЛ' : 'ВЫКЛ'}
                  </span>
                </div>
                {onRemoveEntity && (
                  <button
                    className="btn-icon"
                    onClick={() => onRemoveEntity(entity.id)}
                    title="Убрать из папки"
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
