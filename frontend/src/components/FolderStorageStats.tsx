// Компонент для отображения статистики папки Storage Monitor

import React, { useState, useEffect } from 'react';
import { Package, ChevronDown, ChevronRight } from 'lucide-react';
import type { Folder as FolderType, Entity } from '../types';

interface FolderStorageStatsProps {
  folder: FolderType;
  entities: Record<number, Entity>;
}

interface ItemInfo {
  itemid: number;
  Name: string;
  Category: string;
}

interface ItemLocation {
  entityId: number;
  entityName: string;
  quantity: number;
}

interface AggregatedItemStats {
  item_id: number;
  totalQuantity: number;
  locations: ItemLocation[];
  info: ItemInfo | null;
}

export const FolderStorageStats: React.FC<FolderStorageStatsProps> = ({ folder, entities }) => {
  const [itemsInfo, setItemsInfo] = useState<Record<number, ItemInfo>>({});
  const [expandedItems, setExpandedItems] = useState<Set<number>>(new Set());

  // Получаем все entity из папки
  const folderEntities = folder.entityIds.map((id) => entities[id]).filter(Boolean);

  // Агрегируем статистику по предметам
  const aggregatedStats: Record<number, AggregatedItemStats> = {};

  folderEntities.forEach((entity) => {
    if (entity.items) {
      entity.items.forEach((item) => {
        if (!aggregatedStats[item.item_id]) {
          aggregatedStats[item.item_id] = {
            item_id: item.item_id,
            totalQuantity: 0,
            locations: [],
            info: null,
          };
        }

        aggregatedStats[item.item_id].totalQuantity += item.quantity;

        // Проверяем, есть ли уже этот контейнер в локациях
        const existingLocation = aggregatedStats[item.item_id].locations.find(
          (loc) => loc.entityId === entity.id
        );

        if (existingLocation) {
          existingLocation.quantity += item.quantity;
        } else {
          aggregatedStats[item.item_id].locations.push({
            entityId: entity.id,
            entityName: entity.name,
            quantity: item.quantity,
          });
        }
      });
    }
  });

  // Загружаем информацию о предметах
  useEffect(() => {
    const loadItemsInfo = async () => {
      const itemIds = Object.keys(aggregatedStats).map(Number);
      if (itemIds.length === 0) return;

      const newItemsInfo: Record<number, ItemInfo> = {};

      for (const itemId of itemIds) {
        try {
          const response = await fetch(`/rust_parsed_items/${itemId}.json`);
          if (response.ok) {
            const info = await response.json();
            newItemsInfo[itemId] = info;
          }
        } catch (error) {
          console.error(`Ошибка загрузки информации о предмете ${itemId}:`, error);
        }
      }

      setItemsInfo(newItemsInfo);
    };

    loadItemsInfo();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [folder.entityIds.length, JSON.stringify(entities)]);

  // Обновляем info в aggregatedStats
  Object.values(aggregatedStats).forEach((stat) => {
    stat.info = itemsInfo[stat.item_id] || null;
  });

  // Сортируем по общему количеству
  const sortedStats = Object.values(aggregatedStats).sort(
    (a, b) => b.totalQuantity - a.totalQuantity
  );

  const toggleItem = (itemId: number) => {
    const newExpanded = new Set(expandedItems);
    if (newExpanded.has(itemId)) {
      newExpanded.delete(itemId);
    } else {
      newExpanded.add(itemId);
    }
    setExpandedItems(newExpanded);
  };

  return (
    <div className="storage-stats-view">
      <div className="storage-header">
        <Package size={20} />
        <h3>{folder.name} - Статистика</h3>
        <span className="storage-monitors-count">
          <Package size={16} />
          {folderEntities.length} контейнеров
        </span>
      </div>

      <div className="storage-stats-list">
        {sortedStats.length === 0 ? (
          <div className="storage-empty">Нет предметов</div>
        ) : (
          sortedStats.map((stat) => {
            const isExpanded = expandedItems.has(stat.item_id);
            return (
              <div key={stat.item_id} className="storage-stat-item">
                <div
                  className="storage-stat-header"
                  onClick={() => toggleItem(stat.item_id)}
                >
                  <div className="storage-stat-icon">
                    <img
                      src={`/rust_parsed_items/${stat.item_id}.png`}
                      alt={stat.info?.Name || `Item ${stat.item_id}`}
                      onError={(e) => {
                        (e.target as HTMLImageElement).src =
                          '/rust_parsed_items/placeholder.png';
                      }}
                    />
                  </div>
                  <div className="storage-stat-info">
                    <div className="storage-stat-name">
                      {stat.info?.Name || `Unknown Item (${stat.item_id})`}
                    </div>
                    <div className="storage-stat-total">
                      Всего: x{stat.totalQuantity}
                    </div>
                  </div>
                  <div className="storage-stat-expand">
                    {isExpanded ? <ChevronDown size={20} /> : <ChevronRight size={20} />}
                  </div>
                </div>

                {isExpanded && (
                  <div className="storage-stat-locations">
                    <h4>Расположение:</h4>
                    <ul>
                      {stat.locations.map((location) => (
                        <li key={location.entityId}>
                          <span className="location-name">{location.entityName}</span>
                          <span className="location-quantity">x{location.quantity}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
