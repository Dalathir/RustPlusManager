// Дерево серверов с entities

import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Server as ServerIcon, Power, Bell, Package, FolderPlus } from 'lucide-react';
import type { Server, Entity } from '../types';

interface ServerTreeProps {
  servers: Record<string, Server>;
  entities: Record<number, Entity>;
  onEntityClick?: (entity: Entity) => void;
  selectedEntityId?: number;
  onAddToFolder?: (entityId: number) => void;
}

export const ServerTree: React.FC<ServerTreeProps> = ({
  servers,
  entities,
  onEntityClick,
  selectedEntityId,
  onAddToFolder,
}) => {
  const [expandedServers, setExpandedServers] = useState<Set<string>>(new Set());

  const toggleServer = (serverKey: string) => {
    const newExpanded = new Set(expandedServers);
    if (newExpanded.has(serverKey)) {
      newExpanded.delete(serverKey);
    } else {
      newExpanded.add(serverKey);
    }
    setExpandedServers(newExpanded);
  };

  const getEntityIcon = (type: number) => {
    const iconMap: Record<number, string> = {
      1: '988652725',      // Smart Switch
      2: '-695978112',     // Smart Alarm
      3: '1149964039',     // Storage Monitor
    };

    const itemId = iconMap[type] || '988652725';

    return (
      <img
        src={`/rust_parsed_items/${itemId}.png`}
        alt="Entity icon"
        style={{ width: '30px', height: '30px', objectFit: 'contain' }}
        onError={(e) => {
          (e.target as HTMLImageElement).src = '/rust_parsed_items/placeholder.png';
        }}
      />
    );
  };

  const getServerEntities = (serverKey: string) => {
    return Object.values(entities).filter((e) => e.server === serverKey);
  };

  return (
    <div className="server-tree">
      <h2 className="tree-header">Серверы</h2>
      {Object.keys(servers).length === 0 ? (
        <div className="tree-empty">Нет серверов</div>
      ) : (
        <div className="tree-list">
          {Object.entries(servers).map(([serverKey, server]) => {
            const isExpanded = expandedServers.has(serverKey);
            const serverEntities = getServerEntities(serverKey);

            return (
              <div key={serverKey} className="tree-node">
                <div
                  className={`tree-node-header ${server.connected ? 'connected' : 'disconnected'}`}
                  onClick={() => toggleServer(serverKey)}
                >
                  {isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                  <ServerIcon size={16} />
                  <span className="tree-node-title">
                    {server.ip}:{server.port}
                  </span>
                  <span className="tree-node-count">({serverEntities.length})</span>
                </div>

                {isExpanded && (
                  <div className="tree-node-children">
                    {serverEntities.length === 0 ? (
                      <div className="tree-empty-child">Нет устройств</div>
                    ) : (
                      serverEntities.map((entity) => (
                        <div
                          key={entity.id}
                          className={`tree-entity ${selectedEntityId === entity.id ? 'selected' : ''} ${
                            entity.active ? 'active' : ''
                          } ${entity.type === 1 ? 'smart-switch' : ''}`}
                        >
                          <div className="tree-entity-content" onClick={() => onEntityClick?.(entity)}>
                            {getEntityIcon(entity.type)}
                            <span className="tree-entity-name">{entity.name}</span>
                          </div>
                          {onAddToFolder && (
                            <button
                              className="btn-icon-small"
                              onClick={(e) => {
                                e.stopPropagation();
                                onAddToFolder(entity.id);
                              }}
                              title="Добавить в папку"
                            >
                              <FolderPlus size={14} />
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
