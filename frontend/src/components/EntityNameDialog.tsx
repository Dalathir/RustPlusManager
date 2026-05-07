// Диалог для ввода имени entity при pairing

import React, { useState } from 'react';

interface EntityNameDialogProps {
  isOpen: boolean;
  entityId: number;
  entityType: number;
  onConfirm: (name: string) => void;
  onCancel: () => void;
}

export const EntityNameDialog: React.FC<EntityNameDialogProps> = ({
  isOpen,
  entityId,
  entityType,
  onConfirm,
  onCancel,
}) => {
  const [name, setName] = useState('');

  const typeNames: Record<number, string> = {
    1: 'Smart Switch',
    2: 'Smart Alarm',
    3: 'Storage Monitor',
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim()) {
      onConfirm(name.trim());
      setName('');
    }
  };

  if (!isOpen) return null;

  return (
    <div className="dialog-overlay" onClick={onCancel}>
      <div className="dialog" onClick={(e) => e.stopPropagation()}>
        <h2>Назовите устройство</h2>
        <p className="dialog-subtitle">
          {typeNames[entityType] || 'Device'} (ID: {entityId})
        </p>
        <form onSubmit={handleSubmit}>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Введите имя устройства"
            autoFocus
            className="dialog-input"
          />
          <div className="dialog-actions">
            <button type="button" onClick={onCancel} className="btn btn-secondary">
              Отмена
            </button>
            <button type="submit" className="btn btn-primary" disabled={!name.trim()}>
              Сохранить
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
