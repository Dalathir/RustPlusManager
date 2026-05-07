// Компонент для отображения содержимого Storage Monitor

import React, { useState, useEffect } from 'react';
import { Package, ChevronDown, ChevronRight } from 'lucide-react';
import type { Entity } from '../types';

interface StorageMonitorViewProps {
  entity: Entity;
  showLocations?: boolean;
}

interface ItemInfo {
  itemid: number;
  Name: string;
  Category: string;
}

interface ItemWithInfo {
  item_id: number;
  quantity: number;
  info: ItemInfo | null;
}

export const StorageMonitorView: React.FC<StorageMonitorViewProps> = ({ entity, showLocations = false }) => {
  const [itemsInfo, setItemsInfo] = useState<Record<number, ItemInfo>>({});
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(new Set(['All']));
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [expandedItems, setExpandedItems] = useState<Set<number>>(new Set());

  // Логируем entity при каждом рендере
  useEffect(() => {
    console.log('StorageMonitorView entity:', entity);
    console.log('Entity items:', entity.items);
    console.log('Entity items length:', entity.items?.length);
    console.log('Entity capacity:', entity.capacity);
    console.log('Entity value:', entity.value);
  }, [entity]);

  // Загружаем информацию о предметах
  useEffect(() => {
    const loadItemsInfo = async () => {
      if (!entity.items) return;

      const newItemsInfo: Record<number, ItemInfo> = {};

      for (const item of entity.items) {
        try {
          const response = await fetch(`/rust_parsed_items/${item.item_id}.json`);
          if (response.ok) {
            const info = await response.json();
            newItemsInfo[item.item_id] = info;
          }
        } catch (error) {
          console.error(`Ошибка загрузки информации о предмете ${item.item_id}:`, error);
        }
      }

      setItemsInfo(newItemsInfo);
    };

    loadItemsInfo();
  }, [entity.items]);

  // Группируем предметы по категориям
  const getItemsByCategory = (): Record<string, ItemWithInfo[]> => {
    if (!entity.items) return {};

    const grouped: Record<string, ItemWithInfo[]> = {};

    entity.items.forEach((item, index) => {
      const info = itemsInfo[item.item_id];
      const category = info?.Category || 'Unknown';

      if (!grouped[category]) {
        grouped[category] = [];
      }

      grouped[category].push({
        item_id: item.item_id,
        quantity: item.quantity,
        info,
      });
    });

    // Сортируем предметы в каждой категории по количеству (убывание)
    Object.values(grouped).forEach((items) => {
      items.sort((a, b) => b.quantity - a.quantity);
    });

    return grouped;
  };

  const toggleCategory = (category: string) => {
    const newExpanded = new Set(expandedCategories);
    if (newExpanded.has(category)) {
      newExpanded.delete(category);
    } else {
      newExpanded.add(category);
    }
    setExpandedCategories(newExpanded);
  };

  const itemsByCategory = getItemsByCategory();
  const categories = Object.keys(itemsByCategory).sort();

  // Все предметы для режима "All"
  const allItems: ItemWithInfo[] = entity.items?.map((item, index) => ({
    item_id: item.item_id,
    quantity: item.quantity,
    info: itemsInfo[item.item_id] || null,
  })) || [];

  // Агрегируем статистику по предметам
  const aggregatedStats: Record<number, { totalQuantity: number; info: ItemInfo | null }> = {};
  entity.items?.forEach((item) => {
    if (!aggregatedStats[item.item_id]) {
      aggregatedStats[item.item_id] = {
        totalQuantity: 0,
        info: itemsInfo[item.item_id] || null,
      };
    }
    aggregatedStats[item.item_id].totalQuantity += item.quantity;
  });

  const sortedStats = Object.entries(aggregatedStats)
    .map(([itemId, stat]) => ({
      item_id: Number(itemId),
      ...stat,
    }))
    .sort((a, b) => b.totalQuantity - a.totalQuantity);

  const toggleItem = (itemId: number) => {
    const newExpanded = new Set(expandedItems);
    if (newExpanded.has(itemId)) {
      newExpanded.delete(itemId);
    } else {
      newExpanded.add(itemId);
    }
    setExpandedItems(newExpanded);
  };

  const renderItem = (item: ItemWithInfo, index: number) => (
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
    <div className="storage-monitor-view">
      <div className="storage-header">
        <Package size={20} />
        <h3>{entity.name}</h3>
        <span className="storage-capacity">
          {entity.items?.length || 0} / {entity.capacity || 0}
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

      {/* Статистика */}
      <div className="storage-stats-section">
        <h4>Статистика</h4>
        <div className="storage-stats-list-compact">
          {sortedStats.map((stat) => (
            <div key={stat.item_id} className="storage-stat-item-compact">
              <div className="storage-stat-header-compact">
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
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
