import json
import shutil
from pathlib import Path
# Замените на путь вашего расположения игры чтобы спарсить все иконки
items_path = Path(r"вашь путь\Steam\steamapps\common\Rust\Bundles\items")
output_path = Path("../rust_parsed_items")
output_path.mkdir(exist_ok=True)

for json_file in items_path.glob("*.json"):
    with open(json_file, encoding='utf-8') as f:
        data = json.load(f)

    item_id = data.get('itemid')
    item_name = data.get('Name')
    item_category = data.get('Category')

    if item_id and item_name:
        with open(output_path / f"{item_id}.json", 'w', encoding='utf-8') as f:
            json.dump({
                "itemid": item_id,
                "Name": item_name,
                "Category": item_category
            }, f, ensure_ascii=False, indent=2)

        png_file = json_file.with_suffix('.png')
        if png_file.is_file():
            shutil.copy2(png_file, output_path / f"{item_id}.png")