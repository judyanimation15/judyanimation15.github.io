import json
import os
import sys
from pathlib import Path

def main():
    script_dir = Path(__file__).parent.resolve()
    remasters_dir = script_dir / "remasters"
    index_file = remasters_dir / "index.json"

    if not remasters_dir.exists():
        print(f"❌ Папка не найдена: {remasters_dir}")
        sys.exit(1)

    if not remasters_dir.is_dir():
        print(f"❌ {remasters_dir} — не директория")
        sys.exit(1)

    # Собираем пути к JSON-файлам
    json_paths = []
    missing = []

    # Перебираем только подпапки (не файлы в корне remasters)
    for folder in sorted(remasters_dir.iterdir()):
        if not folder.is_dir():
            continue

        # Ожидаемый JSON: имя папки + .json
        expected_json = folder / f"{folder.name}.json"

        if expected_json.exists() and expected_json.is_file():
            # Путь в формате с прямыми слешами (для URL/fetch)
            rel_path = f"remasters/{folder.name}/{folder.name}.json"
            json_paths.append(rel_path)
        else:
            missing.append(folder.name)

    # Сортируем список для предсказуемого порядка
    json_paths.sort()

    # Записываем index.json
    with open(index_file, "w", encoding="utf-8") as f:
        json.dump(json_paths, f, ensure_ascii=False, indent=2)

    # Отчёт
    print(f"✅ Сгенерирован: {index_file}")
    print(f"   Найдено фильмов: {len(json_paths)}")

    if missing:
        print(f"\n⚠️  Папки без JSON-файла ({len(missing)}):")
        for name in missing:
            print(f"   - {name}  (ожидается: {name}/{name}.json)")

if __name__ == "__main__":
    main()