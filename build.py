# build.py — скрипт сборки библиотеки фильмов из отдельных JSON-файлов
# в единый JS-файл (data/library.js) для использования на сайте.
# Поддерживает валидацию полей, нормализацию путей к изображениям,
# сортировку и вывод отчёта об ошибках.

import json
import sys
from pathlib import Path

# ──────────────────────────────────────────────────────────────────────────────
# КОНСТАНТЫ ВАЛИДАЦИИ
# ──────────────────────────────────────────────────────────────────────────────

# Обязательные поля: если хоть одно отсутствует или пустое — фиксируется ошибка.
REQUIRED_FIELDS = ["id", "title", "titleRu", "year", "quality", "description", "poster"]

# Поля, которые должны быть массивами. Если поле отсутствует/None — заменяется на [],
# а если имеет неверный тип — фиксируется ошибка и поле тоже заменяется на [].
ARRAY_FIELDS = ["country", "genres", "director", "actors", "screenshots"]

# Необязательные поля со значениями по умолчанию (ссылки на торрент-трекеры).
# Если поле отсутствует или None — подставляется пустая строка.
OPTIONAL_FIELDS = {"rutracker": "", "nnmclub": ""}


# ──────────────────────────────────────────────────────────────────────────────
# УТИЛИТЫ
# ──────────────────────────────────────────────────────────────────────────────

def clean_keys(data):
    """Рекурсивно убирает пробелы из ключей и значений.

    Работает со словарями, списками и строками:
    - ключи словаря: strip() (пробелы по краям)
    - строковые значения: strip()
    - вложенные структуры обрабатываются рекурсивно
    """
    if isinstance(data, dict):
        # Для каждого ключа/значения: чистим ключ и рекурсивно чистим значение
        return {k.strip(): clean_keys(v) for k, v in data.items()}
    if isinstance(data, list):
        # Рекурсивно чистим каждый элемент списка
        return [clean_keys(i) for i in data]
    if isinstance(data, str):
        # Строку просто обрезаем по краям
        return data.strip()
    # Числа, булевы значения, None — возвращаем как есть
    return data


def resolve_image_path(images_root, folder_name, raw_path, errors, json_path):
    """Разрешает путь к изображению и возвращает относительный путь вида
    'images/screenshots/<папка>/<файл>'.

    Логика:
    1. Если путь пустой — вернуть пустую строку.
    2. Если путь уже начинается с 'images/' — вернуть как есть (уже нормализован).
    3. Иначе взять только имя файла (Path.name) и искать его в папке
       images_root / folder_name (где folder_name — имя JSON-файла без расширения).
    4. Если папка не найдена — попытаться найти папку с таким же именем
       без учёта регистра среди подпапок images_root.
    5. Если папка так и не найдена — записать ошибку и вернуть предполагаемый путь.
    6. Если файл не найден — попытаться найти файл с таким же именем
       без учёта регистра внутри папки.
    7. Если файл не найден — записать ошибку, но всё равно вернуть путь.

    Параметры:
        images_root — Path к корню images/screenshots
        folder_name — имя папки (обычно stem JSON-файла)
        raw_path    — исходное значение поля poster/screenshot из JSON
        errors      — список для накопления ошибок (path, message)
        json_path   — Path к текущему JSON-файлу (для сообщений об ошибках)
    """
    if not raw_path:
        return ""

    raw_path = raw_path.strip()

    # Если путь уже нормализован (начинается с images/) — возвращаем как есть
    if raw_path.startswith("images/"):
        return raw_path

    # Берём только имя файла (отбрасываем любые каталоги из исходного пути)
    filename = Path(raw_path).name

    # Папка, где должен лежать файл: images_root / folder_name
    target_dir = images_root / folder_name

    # Если папки нет — ищем папку с таким же именем без учёта регистра
    if not target_dir.exists() and images_root.exists():
        for d in images_root.iterdir():
            if d.is_dir() and d.name.lower() == folder_name.lower():
                target_dir = d
                break

    # Если папка так и не найдена — фиксируем ошибку и возвращаем предполагаемый путь
    if not target_dir.exists():
        errors.append((json_path, f"Папка скриншотов не найдена: {target_dir}"))
        return f"images/screenshots/{folder_name}/{filename}"

    # Ищем файл внутри папки
    candidate = target_dir / filename

    # Если файла нет — ищем файл с таким же именем без учёта регистра
    if not candidate.exists():
        for f in target_dir.iterdir():
            if f.is_file() and f.name.lower() == filename.lower():
                candidate = f
                break

    # Если файл не найден — фиксируем ошибку (но путь всё равно возвращаем)
    if not candidate.exists():
        errors.append((json_path, f"Файл не найден: {candidate}"))

    # Возвращаем нормализованный относительный путь с реальным именем папки и файла
    return f"images/screenshots/{target_dir.name}/{candidate.name}"


# ──────────────────────────────────────────────────────────────────────────────
# ВАЛИДАЦИЯ И НОРМАЛИЗАЦИЯ ОДНОГО ЭЛЕМЕНТА
# ──────────────────────────────────────────────────────────────────────────────

def validate_item(data, json_path, errors):
    """Проверяет и нормализует один элемент библиотеки (словарь из JSON).

    - Проверяет наличие обязательных полей (REQUIRED_FIELDS).
    - Приводит поля-массивы (ARRAY_FIELDS) к списку.
    - Заполняет необязательные поля (OPTIONAL_FIELDS) значениями по умолчанию.
    - Нормализует поле 'remaster' к булеву значению (по умолчанию False).

    Все проблемы записываются в errors как (json_path, сообщение).
    Функция изменяет data на месте.
    """
    # Проверка обязательных полей: если поля нет или оно пустое — ошибка
    for k in REQUIRED_FIELDS:
        if not data.get(k):
            errors.append((json_path, f"Отсутствует обязательное поле: {k}"))

    # Нормализация полей-массивов
    for k in ARRAY_FIELDS:
        if k not in data or data[k] is None:
            # Поля нет или None — ставим пустой список
            data[k] = []
        elif not isinstance(data[k], list):
            # Поле есть, но это не список — ошибка и замена на []
            errors.append((json_path, f"Поле '{k}' не массив — заменено на []"))
            data[k] = []

    # Нормализация необязательных строковых полей
    for k, default in OPTIONAL_FIELDS.items():
        if k not in data or data[k] is None:
            data[k] = default
        else:
            # Приводим к строке и обрезаем пробелы
            data[k] = str(data[k]).strip()

    # Поле remaster: если его нет или None — False, иначе приводим к bool
    if "remaster" not in data or data["remaster"] is None:
        data["remaster"] = False
    else:
        data["remaster"] = bool(data["remaster"])


# ──────────────────────────────────────────────────────────────────────────────
# СБОРКА БИБЛИОТЕКИ
# ──────────────────────────────────────────────────────────────────────────────

def build_library(script_dir, source_dir, images_dir, output_file):
    """Собирает все JSON-файлы из source_dir в один JS-файл output_file.

    Параметры:
        script_dir  — Path к каталогу скрипта (для относительных путей в логах)
        source_dir  — Path к папке с JSON-файлами (library/)
        images_dir  — Path к папке images/screenshots
        output_file — Path к выходному файлу (data/library.js)

    Алгоритм:
    1. Создаёт нужные каталоги.
    2. Находит все *.json в source_dir, кроме index.json, сортирует по имени.
    3. Если JSON нет — пишет пустой массив и выходит.
    4. Для каждого JSON:
       - читает (utf-8-sig — допускает BOM),
       - чистит ключи/значения,
       - валидирует,
       - проверяет уникальность id,
       - разрешает пути к poster и screenshots,
       - добавляет элемент в список.
    5. Сортирует элементы по id/title (без учёта регистра).
    6. Формирует JS-код 'const libraryData = [...];' с отступами.
    7. Пишет выходной файл.
    8. Выводит статистику и список ошибок.
    """
    # Создаём каталоги, если их нет
    source_dir.mkdir(parents=True, exist_ok=True)
    output_file.parent.mkdir(parents=True, exist_ok=True)

    # Собираем все JSON-файлы, кроме index.json, и сортируем по имени
    json_files = sorted(
        p for p in source_dir.glob("*.json")
        if p.is_file() and p.name != "index.json"
    )

    # Если JSON-файлов нет — пишем пустой массив и выходим
    if not json_files:
        with open(output_file, "w", encoding="utf-8") as f:
            f.write("const libraryData = [];\n")
        print(f"⚠️  Нет JSON в {source_dir.name}/ — создан пустой {output_file.relative_to(script_dir)}")
        return

    # items — список собранных элементов
    # errors — список ошибок (path, message)
    # seen_ids — словарь id -> путь к JSON (для проверки дублей)
    items, errors, seen_ids = [], [], {}

    for json_path in json_files:
        try:
            # Читаем JSON с поддержкой BOM (utf-8-sig)
            with open(json_path, "r", encoding="utf-8-sig") as f:
                raw = json.load(f)

            # Чистим ключи и строковые значения от пробелов по краям
            data = clean_keys(raw)

            # Валидируем и нормализуем элемент
            validate_item(data, json_path, errors)

            # Проверяем уникальность id (или title, если id нет)
            item_id = data.get("id") or data.get("title")
            if item_id in seen_ids:
                errors.append((json_path, f"Дублирующийся id: {item_id}"))
            else:
                seen_ids[item_id] = json_path

            # Имя папки с изображениями = имя JSON-файла без расширения
            folder_name = json_path.stem

            # Разрешаем путь к постеру
            data["poster"] = resolve_image_path(
                images_dir, folder_name, data.get("poster", ""), errors, json_path
            )

            # Разрешаем пути ко всем скриншотам
            data["screenshots"] = [
                resolve_image_path(images_dir, folder_name, s, errors, json_path)
                for s in data.get("screenshots", [])
            ]

            # Добавляем элемент в список
            items.append(data)

            # Логируем: значок 🎬 если remaster=True, иначе пробелы
            mark = "🎬" if data["remaster"] else "  "
            print(f"{mark} {json_path.relative_to(script_dir)}  (remaster={data['remaster']})")

        except json.JSONDecodeError as e:
            # Ошибка парсинга JSON — фиксируем и продолжаем
            errors.append((json_path, f"Ошибка JSON: {e}"))
        except Exception as e:
            # Любая другая ошибка — фиксируем и продолжаем
            errors.append((json_path, f"Ошибка: {e}"))

    # Сортируем элементы по id (или title), без учёта регистра
    items.sort(key=lambda x: (x.get("id") or x.get("title") or "").lower())

    # Формируем тело JS-массива: каждый элемент — JSON с отступом 2 пробела,
    # дополнительно сдвинутый на 2 пробела для вложенности в массив
    body = ",\n".join(
        "  " + json.dumps(item, ensure_ascii=False, indent=2).replace("\n", "\n  ")
        for item in items
    )

    # Пишем выходной JS-файл
    with open(output_file, "w", encoding="utf-8") as f:
        f.write(f"const libraryData = [\n{body}\n];\n")

    # Считаем количество ремастеров для статистики
    remasters_count = sum(1 for it in items if it.get("remaster"))

    # Выводим статистику
    print(f"📦 Записано: {output_file.relative_to(script_dir)} (всего: {len(items)}, ремастеров: {remasters_count})")

    # Если есть ошибки — выводим их списком
    if errors:
        print(f"❌ Ошибки ({len(errors)}):")
        for path, msg in errors:
            print(f"   - {path.relative_to(script_dir)}: {msg}")
    print()


# ──────────────────────────────────────────────────────────────────────────────
# ТОЧКА ВХОДА
# ──────────────────────────────────────────────────────────────────────────────

def main():
    """Точка входа: настраивает кодировку вывода и запускает сборку."""
    # Если stdout не в UTF-8 — пытаемся переключить (важно для Windows-консоли)
    if sys.stdout.encoding and sys.stdout.encoding.lower() != "utf-8":
        try:
            sys.stdout.reconfigure(encoding="utf-8")
        except Exception:
            pass

    # Каталог скрипта (абсолютный путь)
    script_dir = Path(__file__).parent.resolve()

    # Пути к ключевым каталогам
    images_dir = script_dir / "images" / "screenshots"
    data_dir   = script_dir / "data"

    # Создаём data/, если его нет
    data_dir.mkdir(parents=True, exist_ok=True)

    # Запускаем сборку:
    #   source_dir  = library/
    #   output_file = data/library.js
    build_library(script_dir, script_dir / "library", images_dir, data_dir / "library.js")


# Запуск только при непосредственном выполнении файла (не при импорте)
if __name__ == "__main__":
    main()