// Карточка entity (Smart Switch, Smart Alarm, Storage Monitor)

import React from 'react';
import { Power, Bell, Package, Trash2 } from 'lucide-react';
import type { Entity } from '../types';

interface EntityCardProps {
  entity: Entity;
  onToggle?: () => void;
  onDelete?: () => void;
}

export const EntityCard: React.FC<EntityCardProps> = ({ entity, onToggle, onDelete }) => {
  const getIcon = () => {
    switch (entity.type) {
      case 1: // Smart Switch
        return <Power size={20} />;
      case 2: // Smart Alarm
        return <Bell size={20} />;
      case 3: // Storage Monitor
        return <Package size={20} />;
      default:
        return <Power size={20} />;
    }
  };

  const getTypeName = () => {
    switch (entity.type) {
      case 1:
        return 'Smart Switch';
      case 2:
        return 'Smart Alarm';
      case 3:
        return 'Storage Monitor';
      default:
        return 'Unknown';
    }
  };

  const canToggle = entity.type === 1; // Только Smart Switch можно переключать

  return (
    <div className={`entity-card ${entity.active ? 'active' : ''}`}>
      <div className="entity-header">
        <div className="entity-icon">{getIcon()}</div>
        <div className="entity-info">
          <h4>{entity.name}</h4>
          <span className="entity-type">{getTypeName()}</span>
        </div>
        {onDelete && (
          <button className="btn-icon" onClick={onDelete} title="Удалить">
            <Trash2 size={16} />
          </button>
        )}
      </div>

      <div className="entity-body">
        <div className="entity-status">
          <span className={`status-indicator ${entity.active ? 'on' : 'off'}`}>
            {entity.active ? 'ВКЛ' : 'ВЫКЛ'}
          </span>
          {entity.type === 3 && entity.capacity !== undefined && (
            <span className="capacity">
              {entity.value} / {entity.capacity}
            </span>
          )}
        </div>

        {entity.type === 3 && entity.items && entity.items.length > 0 && (
          <div className="storage-items">
            <h5>Предметы:</h5>
            <ul>
              {entity.items.slice(0, 3).map((item, idx) => (
                <li key={idx}>
                  Item {item.item_id}: {item.quantity}
                  {item.item_is_blueprint && ' (BP)'}
                </li>
              ))}
              {entity.items.length > 3 && <li>...и еще {entity.items.length - 3}</li>}
            </ul>
          </div>
        )}

        {canToggle && onToggle && (
          <button className="btn btn-primary btn-block" onClick={onToggle}>
            {entity.active ? 'Выключить' : 'Включить'}
          </button>
        )}
      </div>
    </div>
  );
};
