// Компонент для отображения суммарного содержимого папки Storage Monitor

import React, { useState, useEffect } from 'react';
import { Folder, Package, ChevronDown, ChevronRight } from 'lucide-react';
import type { Folder as FolderType, Entity } from '../types';

interface FolderStorageViewProps {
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

interface AggregatedItem {
  item_id: number;
  quantity: number;
  info: ItemInfo | null;
}

interface AggregatedItemStats {
  item_id: number;
  totalQuantity: number;
  locations: ItemLocation[];
  info: ItemInfo | null;
}

export const FolderStorageView: React.FC<FolderStorageViewProps> = ({ folder, entities }) => {
  const [itemsInfo, setItemsInfo] = useState<Record<number, ItemInfo>>({});
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [expandedItems, setExpandedItems] = useState<Set<number>>(new Set());

  // Получаем все entity из папки
  const folderEntities = folder.entityIds.map((id) => entities[id]).filter(Boolean);

  // Собираем все предметы из всех Storage Monitor в папке (каждый слот отдельно)
  const allSlots: AggregatedItem[] = [];
  let totalCapacity = 0;
  let totalUsed = 0;

  folderEntities.forEach((entity) => {
    if (entity.items) {
      entity.items.forEach((item) => {
        allSlots.push({
          item_id: item.item_id,
          quantity: item.quantity,
          info: null, // Будет загружено позже
        });
      });
      totalUsed += entity.items.length;
    }
    if (entity.capacity !== undefined) {
      totalCapacity += entity.capacity;
    }
  });

  // Загружаем информацию о предметах
  useEffect(() => {
    const loadItemsInfo = async () => {
      const itemIds = [...new Set(allSlots.map(slot => slot.item_id))];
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

  // Агрегируем статистику по предметам с расположением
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

  // Обновляем info в aggregatedStats
  Object.values(aggregatedStats).forEach((stat) => {
    stat.info = itemsInfo[stat.item_id] || null;
  });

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
  const getItemsByCategory = (): Record<string, AggregatedItem[]> => {
    const grouped: Record<string, AggregatedItem[]> = {};

    allSlots.forEach((slot) => {
      const info = itemsInfo[slot.item_id];
      const category = info?.Category || 'Unknown';

      if (!grouped[category]) {
        grouped[category] = [];
      }

      grouped[category].push({
        item_id: slot.item_id,
        quantity: slot.quantity,
        info,
      });
    });

    // Сортируем предметы в каждой категории по количеству (убывание)
    Object.values(grouped).forEach((items) => {
      items.sort((a, b) => b.quantity - a.quantity);
    });

    return grouped;
  };

  const itemsByCategory = getItemsByCategory();
  const categories = Object.keys(itemsByCategory).sort();

  // Все предметы для режима "All"
  const allItems: AggregatedItem[] = allSlots.map((slot) => ({
    item_id: slot.item_id,
    quantity: slot.quantity,
    info: itemsInfo[slot.item_id] || null,
  }));

  const renderItem = (item: AggregatedItem, index: number) => (
    <div key={index} className="storage-item">
      <div className="storage-item-icon">
        <img
          src={`/rust_parsed_items/${item.item_id}.png`}
          alt={item.info?.Name || `Item ${item.item_id}`}
          onError={(e) => {
            (e.target as HTMLImageElement).src = '/rust_parsed_items/placeholder.png';
          }}
        />
      </div>
      <div className="storage-item-info">
        <div className="storage-item-name">
          {item.info?.Name || `Unknown Item (${item.item_id})`}
        </div>
        <div className="storage-item-quantity">x{item.quantity}</div>
      </div>
    </div>
  );

  return (
    <div className="storage-monitor-view folder-storage-view">
      <div className="storage-header">
        <Folder size={20} />
        <h3>{folder.name}</h3>
        <span className="storage-capacity">
          {totalUsed} / {totalCapacity}
        </span>
        <span className="storage-monitors-count">
          <Package size={16} />
          {folderEntities.length} monitors
        </span>
      </div>

      <div className="storage-category-tabs">
        <button
          className={`category-tab ${selectedCategory === 'All' ? 'active' : ''}`}
          onClick={() => setSelectedCategory('All')}
        >
          All ({allItems.length})
        </button>
        {categories.map((category) => (
          <button
            key={category}
            className={`category-tab ${selectedCategory === category ? 'active' : ''}`}
            onClick={() => setSelectedCategory(category)}
          >
            {category} ({itemsByCategory[category].length})
          </button>
        ))}
      </div>

      <div className="storage-items-container">
        {selectedCategory === 'All' ? (
          <div className="storage-items-list">
            {allItems.length === 0 ? (
              <div className="storage-empty">Пусто</div>
            ) : (
              allItems.map((item, index) => renderItem(item, index))
            )}
          </div>
        ) : (
          <div className="storage-category-group">
            <div className="storage-items-list">
              {itemsByCategory[selectedCategory]?.map((item, index) => renderItem(item, index))}
            </div>
          </div>
        )}
      </div>

      {/* Статистика с расположением */}
      <div className="storage-stats-section">
        <h4>Статистика</h4>
        <div className="storage-stats-list-compact">
          {sortedStats.map((stat) => {
            const isExpanded = expandedItems.has(stat.item_id);
            return (
              <div key={stat.item_id} className="storage-stat-item-compact">
                <div
                  className="storage-stat-header-compact"
                  onClick={() => toggleItem(stat.item_id)}
                >
                  <div className="storage-stat-icon-small">
                    <img
                      src={`/rust_parsed_items/${stat.item_id}.png`}
                      alt={stat.info?.Name || `Item ${stat.item_id}`}
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = '/rust_parsed_items/placeholder.png';
                      }}
                    />
                  </div>
                  <div className="storage-stat-info-compact">
                    <div className="storage-stat-name-compact">
                      {stat.info?.Name || `Unknown Item (${stat.item_id})`}
                    </div>
                    <div className="storage-stat-total-compact">x{stat.totalQuantity}</div>
                  </div>
                  <div className="storage-stat-expand-small">
                    {isExpanded ? '▼' : '▶'}
                  </div>
                </div>

                {isExpanded && (
                  <div className="storage-stat-locations-compact">
                    {stat.locations.map((location) => (
                      <div key={location.entityId} className="location-item-compact">
                        <span className="location-name-compact">{location.entityName}</span>
                        <span className="location-quantity-compact">x{location.quantity}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
