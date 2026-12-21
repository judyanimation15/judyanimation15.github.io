import json
import sys
from pathlib import Path


REQUIRED_FIELDS = ["id", "title", "titleRu", "year", "description", "poster"]
ARRAY_FIELDS    = ["country", "genres", "director", "actors", "screenshots"]
OPTIONAL_FIELDS = {"rutracker": "", "nnmclub": ""}


def resolve_image_path(images_root: Path, folder_name: str, raw_path: str, errors: list, json_path: Path) -> str:
    """Формирует путь вида 'images/screenshots/<folder>/<filename>'."""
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


def validate_item(data: dict, json_path: Path, errors: list) -> None:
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


def build_collection(script_dir: Path, source_dir: Path, images_dir: Path,
                     output_file: Path, var_name: str, label: str):
    source_dir.mkdir(parents=True, exist_ok=True)

    json_files = sorted(
        p for p in source_dir.glob("*.json")
        if p.is_file() and p.name != "index.json"
    )

    if not json_files:
        with open(output_file, "w", encoding="utf-8") as f:
            f.write(f"const {var_name} = [];\n")
        print(f"⚠️  [{label}] Нет JSON-файлов — создан пустой {output_file.relative_to(script_dir)}")
        return

    items = []
    errors = []
    seen_ids = {}

    for json_path in json_files:
        try:
            with open(json_path, "r", encoding="utf-8-sig") as f:
                data = json.load(f)

            validate_item(data, json_path, errors)

            item_id = data.get("id") or data.get("title")
            if item_id in seen_ids:
                errors.append((json_path, f"Дублирующийся id: {item_id} (уже есть в {seen_ids[item_id].name})"))
            else:
                seen_ids[item_id] = json_path

            folder_name = json_path.stem
            data["poster"] = resolve_image_path(images_dir, folder_name, data.get("poster", ""), errors, json_path)

            data["screenshots"] = [
                resolve_image_path(images_dir, folder_name, s, errors, json_path)
                for s in data.get("screenshots", [])
            ]

            items.append(data)
            print(f"✅ [{label}] {json_path.relative_to(script_dir)}")

        except json.JSONDecodeError as e:
            errors.append((json_path, f"Ошибка JSON: {e}"))
        except Exception as e:
            errors.append((json_path, f"Ошибка: {e}"))

    items.sort(key=lambda x: (x.get("id") or x.get("title") or "").lower())

    body = ",\n".join(
        "  " + json.dumps(item, ensure_ascii=False, indent=2).replace("\n", "\n  ")
        for item in items
    )
    js_content = f"const {var_name} = [\n{body}\n];\n"

    with open(output_file, "w", encoding="utf-8") as f:
        f.write(js_content)

    print(f"📦 Записано: {output_file.relative_to(script_dir)} ({label}: {len(items)})")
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
    data_dir = script_dir / "data"
    data_dir.mkdir(parents=True, exist_ok=True)

    build_collection(
        script_dir=script_dir,
        source_dir=script_dir / "remasters",
        images_dir=images_dir,
        output_file=data_dir / "remasters.js",
        var_name="remastersData",
        label="Ремастеры",
    )

    build_collection(
        script_dir=script_dir,
        source_dir=script_dir / "library",
        images_dir=images_dir,
        output_file=data_dir / "library.js",
        var_name="libraryData",
        label="Библиотека",
    )


if __name__ == "__main__":
    main()
