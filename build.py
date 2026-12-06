import json
import sys
from pathlib import Path


def resolve_path(base: str, filename: str) -> str:
    """Если путь относительный — приклеиваем базовую папку."""
    if not filename:
        return ""
    filename = filename.strip()
    if "/" in filename or "\\" in filename:
        return filename  # уже полный путь — не трогаем
    return base + filename


def main():
    script_dir = Path(__file__).parent.resolve()
    remasters_dir = script_dir / "remasters"
    output_file = remasters_dir / "remasters.js"

    if not remasters_dir.exists():
        print(f"❌ Папка не найдена: {remasters_dir}")
        sys.exit(1)

    json_files = sorted(
        p for p in remasters_dir.rglob("*.json")
        if p.is_file() and p.name != "index.json"
    )

    if not json_files:
        print(f"⚠️  В {remasters_dir} не найдено ни одного .json")
        return

    items = []
    errors = []

    for json_path in json_files:
        try:
            with open(json_path, "r", encoding="utf-8") as f:
                data = json.load(f)

            # Базовая директория относительно корня сайта: "remasters/A_Bugs_Life/"
            base = json_path.parent.relative_to(script_dir).as_posix() + "/"

            # Склейка постера
            data["poster"] = resolve_path(base, data.get("poster", ""))

            # Склейка скриншотов
            shots = data.get("screenshots") or []
            data["screenshots"] = [resolve_path(base, s) for s in shots]

            items.append(data)
            print(f"✅ {json_path.relative_to(script_dir)}")
        except json.JSONDecodeError as e:
            errors.append((json_path, f"Ошибка JSON: {e}"))
        except Exception as e:
            errors.append((json_path, f"Ошибка: {e}"))

    items.sort(key=lambda x: (x.get("id") or x.get("title") or "").lower())

    body = ",\n".join(
        "  " + json.dumps(item, ensure_ascii=False, indent=2).replace("\n", "\n  ")
        for item in items
    )
    js_content = f"const remastersData = [\n{body}\n];\n"

    with open(output_file, "w", encoding="utf-8") as f:
        f.write(js_content)

    print()
    print(f"📦 Записано: {output_file}")
    print(f"   Фильмов: {len(items)}")
    if errors:
        print(f"\n❌ Ошибки ({len(errors)}):")
        for path, msg in errors:
            print(f"   - {path.relative_to(script_dir)}: {msg}")


if __name__ == "__main__":
    main()