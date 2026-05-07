// Компонент для отображения Smart Alarm

import React from 'react';
import type { Entity } from '../types';

interface SmartAlarmViewProps {
  entity: Entity;
  onDelete: () => void;
}

export const SmartAlarmView: React.FC<SmartAlarmViewProps> = ({ entity, onDelete }) => {
  const getEntityIcon = () => {
    const itemId = '-695978112'; // Smart Alarm
    return (
      <img
        src={`/rust_parsed_items/${itemId}.png`}
        alt="Smart Alarm icon"
        className="detail-entity-icon"
        onError={(e) => {
          (e.target as HTMLImageElement).src = '/rust_parsed_items/placeholder.png';
        }}
      />
    );
  };

  return (
    <div className="smart-alarm-view">
      <div className="detail-content">
        <h3>Детали устройства</h3>
        <div className="detail-header-with-icon">
          {getEntityIcon()}
          <div className="detail-info">
            <p><strong>Имя:</strong> {entity.name}</p>
            <p><strong>ID:</strong> {entity.id}</p>
            <p><strong>Тип:</strong> Smart Alarm</p>
          </div>
        </div>
        <button className="btn btn-danger btn-block" onClick={onDelete}>
          Удалить устройство
        </button>
      </div>
    </div>
  );
};
