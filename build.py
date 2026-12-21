import json
import sys
from pathlib import Path

REQUIRED_FIELDS = ["id", "title", "titleRu", "year", "description", "poster"]
ARRAY_FIELDS    = ["country", "genres", "director", "actors", "screenshots"]
OPTIONAL_FIELDS = {"rutracker": "", "nnmclub": ""}


def clean_keys(data):
    """Рекурсивно убирает пробелы из ключей и значений."""
    if isinstance(data, dict):
        return {k.strip(): clean_keys(v) for k, v in data.items()}
    if isinstance(data, list):
        return [clean_keys(i) for i in data]
    if isinstance(data, str):
        return data.strip()
    return data


def resolve_image_path(images_root, folder_name, raw_path, errors, json_path):
    if not raw_path:
        return ""
    raw_path = raw_path.strip()
    if raw_path.startswith("images/"):
        return raw_path
    filename = Path(raw_path).name
    target_dir = images_root / folder_name
    if not target_dir.exists() and images_root.exists():
        for d in images_root.iterdir():
            if d.is_dir() and d.name.lower() == folder_name.lower():
                target_dir = d
                break
    if not target_dir.exists():
        errors.append((json_path, f"Папка скриншотов не найдена: {target_dir}"))
        return f"images/screenshots/{folder_name}/{filename}"
    candidate = target_dir / filename
    if not candidate.exists():
        for f in target_dir.iterdir():
            if f.is_file() and f.name.lower() == filename.lower():
                candidate = f
                break
    if not candidate.exists():
        errors.append((json_path, f"Файл не найден: {candidate}"))
    return f"images/screenshots/{target_dir.name}/{candidate.name}"


def validate_item(data, json_path, errors):
    for k in REQUIRED_FIELDS:
        if not data.get(k):
            errors.append((json_path, f"Отсутствует обязательное поле: {k}"))
    for k in ARRAY_FIELDS:
        if k not in data or data[k] is None:
            data[k] = []
        elif not isinstance(data[k], list):
            errors.append((json_path, f"Поле '{k}' не массив — заменено на []"))
            data[k] = []
    for k, default in OPTIONAL_FIELDS.items():
        if k not in data or data[k] is None:
            data[k] = default
        else:
            data[k] = str(data[k]).strip()
    # Поле remaster: если его нет — false
    if "remaster" not in data or data["remaster"] is None:
        data["remaster"] = False
    else:
        data["remaster"] = bool(data["remaster"])


def build_library(script_dir, source_dir, images_dir, output_file):
    source_dir.mkdir(parents=True, exist_ok=True)
    output_file.parent.mkdir(parents=True, exist_ok=True)

    json_files = sorted(
        p for p in source_dir.glob("*.json")
        if p.is_file() and p.name != "index.json"
    )
    if not json_files:
        with open(output_file, "w", encoding="utf-8") as f:
            f.write("const libraryData = [];\n")
        print(f"⚠️  Нет JSON в {source_dir.name}/ — создан пустой {output_file.relative_to(script_dir)}")
        return

    items, errors, seen_ids = [], [], {}
    for json_path in json_files:
        try:
            with open(json_path, "r", encoding="utf-8-sig") as f:
                raw = json.load(f)
            # Чистим ключи и значения
            data = clean_keys(raw)
            validate_item(data, json_path, errors)
            item_id = data.get("id") or data.get("title")
            if item_id in seen_ids:
                errors.append((json_path, f"Дублирующийся id: {item_id}"))
            else:
                seen_ids[item_id] = json_path
            folder_name = json_path.stem
            data["poster"] = resolve_image_path(images_dir, folder_name, data.get("poster", ""), errors, json_path)
            data["screenshots"] = [
                resolve_image_path(images_dir, folder_name, s, errors, json_path)
                for s in data.get("screenshots", [])
            ]
            items.append(data)
            mark = "🎬" if data["remaster"] else "  "
            print(f"{mark} {json_path.relative_to(script_dir)}  (remaster={data['remaster']})")
        except json.JSONDecodeError as e:
            errors.append((json_path, f"Ошибка JSON: {e}"))
        except Exception as e:
            errors.append((json_path, f"Ошибка: {e}"))

    items.sort(key=lambda x: (x.get("id") or x.get("title") or "").lower())
    body = ",\n".join(
        "  " + json.dumps(item, ensure_ascii=False, indent=2).replace("\n", "\n  ")
        for item in items
    )
    with open(output_file, "w", encoding="utf-8") as f:
        f.write(f"const libraryData = [\n{body}\n];\n")

    remasters_count = sum(1 for it in items if it.get("remaster"))
    print(f"📦 Записано: {output_file.relative_to(script_dir)} (всего: {len(items)}, ремастеров: {remasters_count})")
    if errors:
        print(f"❌ Ошибки ({len(errors)}):")
        for path, msg in errors:
            print(f"   - {path.relative_to(script_dir)}: {msg}")
    print()


def main():
    if sys.stdout.encoding and sys.stdout.encoding.lower() != "utf-8":
        try:
            sys.stdout.reconfigure(encoding="utf-8")
        except Exception:
            pass
    script_dir = Path(__file__).parent.resolve()
    images_dir = script_dir / "images" / "screenshots"
    data_dir   = script_dir / "data"
    data_dir.mkdir(parents=True, exist_ok=True)
    build_library(script_dir, script_dir / "library", images_dir, data_dir / "library.js")


if __name__ == "__main__":
    main()